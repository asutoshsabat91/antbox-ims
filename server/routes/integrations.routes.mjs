import crypto from "node:crypto";
import { seedDatabase } from "../../db/seed.mjs";
import { getAppState } from "../queries.mjs";
import {
  getHrmsConfig, getHrmsConfigPublic, updateHrmsConfig,
  probeAntBoxPeople, pushClockToAntBoxPeople, pullFromAntBoxPeople,
  flushHrmsOutbox, importHrmsRecords, verifyWebhookSignature
} from "../hrms-connector.mjs";
import { pushClockToAntBoxPeopleDb } from "../hrms-db-bridge.mjs";
import { syncProfilePhotosFromWorkEmails, pushProfilePhotoToAntBoxPeopleDb, getGoogleOAuthConfig } from "../photo-sync.mjs";
import { HttpError } from "../router.mjs";

function parseCsvText(csvText) {
  const lines = String(csvText || "").trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map(h => h.replace(/^"|"$/g, "").trim());
  return lines.slice(1).map(line => {
    const cols = line.split(",").map(c => c.replace(/^"|"$/g, "").trim());
    const obj = {};
    headers.forEach((h, i) => { obj[h] = cols[i] ?? ""; });
    return obj;
  });
}

export function registerIntegrationRoutes(router) {
  router.get("/api/integrations/hrms/config", async ({ db }) => ({
    ok: true,
    config: await getHrmsConfigPublic(db)
  }));

  router.patch("/api/integrations/hrms/config", async ({ db, persona, body }) => {
    if (persona.dashboard !== "AntBox") {
      throw new HttpError(403, "Only AntBox leadership can update connection settings.");
    }
    const config = await updateHrmsConfig(db, body);
    return { ok: true, config };
  });

  router.post("/api/integrations/hrms/probe", async ({ db, persona }) => {
    if (persona.dashboard === "Candidate") throw new HttpError(403, "Forbidden");
    return probeAntBoxPeople(db);
  });

  router.post("/api/integrations/hrms/pull", async ({ db, persona }) => {
    if (persona.dashboard === "Candidate") throw new HttpError(403, "Forbidden");
    return pullFromAntBoxPeople(db);
  });

  router.post("/api/integrations/hrms/flush-outbox", async ({ db, persona }) => {
    if (persona.dashboard !== "AntBox") throw new HttpError(403, "Only AntBox team can sync pending events.");
    return flushHrmsOutbox(db);
  });

  router.post("/api/integrations/hrms/import", async ({ db, persona, body }) => {
    if (persona.dashboard !== "AntBox") throw new HttpError(403, "Only AntBox team can import attendance records.");
    let records = [];
    if (Array.isArray(body.records)) records = body.records;
    else if (typeof body.csv === "string" && body.csv.trim()) records = parseCsvText(body.csv);
    else if (typeof body.json === "string" && body.json.trim()) {
      try {
        const parsed = JSON.parse(body.json);
        records = Array.isArray(parsed) ? parsed : (parsed.records || parsed.employees || []);
      } catch {
        throw new HttpError(400, "Could not read the pasted data.");
      }
    }
    if (!records.length) throw new HttpError(400, "Please paste at least one attendance row.");
    return importHrmsRecords(db, records, body.source || "AntBox People");
  });

  // Two-way Attendance Clock In / Clock Out (writes directly to AntBox People DB when connected!)
  router.post("/api/attendance/clock", async ({ db, persona, body }) => {
    const now = new Date().toTimeString().slice(0, 5);
    const state = await getAppState(db);
    const candidateId = body.candidateId || persona.candidateId;

    if (persona.dashboard === "Candidate" && candidateId !== persona.candidateId) {
      throw new HttpError(403, "You can only update your own attendance.");
    }

    if (candidateId) {
      const cand = await db.get("SELECT * FROM candidates WHERE id = ?", candidateId);
      if (!cand) throw new HttpError(404, "Team member not found.");

      const nextStatus = body.status || (cand.hrms_status === "in" ? "out" : "in");
      if (!["in", "out"].includes(nextStatus)) throw new HttpError(400, "Status must be 'in' or 'out'.");

      const clockIn = nextStatus === "in" ? now : cand.clock_in;
      const clockOut = nextStatus === "out" ? now : "";

      await db.run(
        "UPDATE candidates SET hrms_status = ?, clock_in = ?, clock_out = ?, hrms_last_synced_at = datetime('now') WHERE id = ?",
        nextStatus, clockIn, clockOut, cand.id
      );

      const pushRes = await pushClockToAntBoxPeople(db, {
        candidate: cand,
        status: nextStatus,
        clockIn,
        clockOut,
        workDate: state.currentWorkDate
      });

      const cntRow = await db.get("SELECT COUNT(*) AS cnt FROM hrms_sync_events");
      const cnt = Number(cntRow?.cnt || 0);
      const eventCode = `EVT-${9920 + cnt}`;
      const msg = `${cand.name} ${nextStatus === "in" ? "started their day" : "ended their day"}${pushRes.syncStatus === "synced" ? " · synced with AntBox People" : ""}`;

      await db.run(
        "INSERT INTO hrms_sync_events (event_code, candidate_id, direction, message, time_label) VALUES (?, ?, 'IMS → AntBox People', ?, ?) ON CONFLICT(event_code) DO NOTHING",
        eventCode, cand.id, msg, now
      );

      return {
        ok: true,
        direction: "IMS → AntBox People",
        syncStatus: pushRes.syncStatus,
        outboxId: pushRes.outboxId,
        eventCode,
        candidateId: cand.id,
        status: nextStatus,
        clockIn,
        clockOut
      };
    }

    // AntBox core staff clock in/out
    const staff = await db.get("SELECT * FROM antbox_users WHERE name = ?", persona.name);
    if (staff) {
      const nextStatus = body.status || (staff.status === "in" ? "out" : "in");
      const clockIn = nextStatus === "in" ? now : staff.clock_in;
      const clockOut = nextStatus === "out" ? now : "";
      await db.run("UPDATE antbox_users SET status = ?, clock_in = ?, clock_out = ? WHERE id = ?", nextStatus, clockIn, clockOut, staff.id);
      const dbPush = await pushClockToAntBoxPeopleDb(db, { email: staff.email, status: nextStatus }).catch(() => ({ pushed: false }));
      const cntRow = await db.get("SELECT COUNT(*) AS cnt FROM hrms_sync_events");
      const eventCode = `EVT-${9920 + Number(cntRow?.cnt || 0)}`;
      await db.run(
        "INSERT INTO hrms_sync_events (event_code, candidate_id, direction, message, time_label) VALUES (?, NULL, 'IMS → AntBox People', ?, ?) ON CONFLICT(event_code) DO NOTHING",
        eventCode, `${staff.name} ${nextStatus === "in" ? "started their day" : "ended their day"}`, now
      );
      return {
        ok: true,
        direction: "IMS → AntBox People",
        syncStatus: dbPush?.pushed ? "synced" : "queued_for_hrms",
        eventCode,
        staffId: staff.id,
        status: nextStatus,
        clockIn,
        clockOut
      };
    }

    throw new HttpError(400, "Please sign in to record attendance.");
  });

  // Two-way inbound update from AntBox People
  router.post("/api/integrations/hrms/webhook", async ({ db, req, body }) => {
    const cfg = await getHrmsConfig(db);
    if (!verifyWebhookSignature(req, JSON.stringify(body || {}), cfg.webhook_secret)) {
      throw new HttpError(401, "Invalid signature.");
    }

    const cand = body.candidateId
      ? await db.get("SELECT * FROM candidates WHERE id = ?", body.candidateId)
      : body.empId
        ? await db.get("SELECT * FROM candidates WHERE emp_id = ?", body.empId)
        : await db.get("SELECT * FROM candidates WHERE LOWER(email) = ?", String(body.email || "").toLowerCase());

    if (!cand) throw new HttpError(404, "Team member not found.");

    const now = new Date().toTimeString().slice(0, 5);
    const state = await getAppState(db);
    const nextStatus = body.status || (cand.hrms_status === "in" ? "out" : "in");
    if (!["in", "out", "leave"].includes(nextStatus)) throw new HttpError(400, "Invalid status.");

    const clockIn = nextStatus === "in" ? (body.timestamp || now) : cand.clock_in;
    const clockOut = nextStatus === "out" ? (body.timestamp || now) : "";
    const paidBal = body.paidLeaveBalance != null ? Number(body.paidLeaveBalance) : cand.paid_leave_balance;
    const sickBal = body.sickLeaveBalance != null ? Number(body.sickLeaveBalance) : cand.sick_leave_balance;
    const shiftLabel = body.shift || cand.shift_label || "2:00 – 10:00 PM";

    await db.run(`
      UPDATE candidates SET
        hrms_status = ?, clock_in = ?, clock_out = ?, shift_label = ?,
        paid_leave_balance = ?, sick_leave_balance = ?, hrms_last_synced_at = datetime('now')
      WHERE id = ?
    `, nextStatus, clockIn, clockOut, shiftLabel, paidBal, sickBal, cand.id);

    await db.run(`
      INSERT INTO hrms_attendance_records (candidate_id, work_date, shift_label, status, clock_in, clock_out, elapsed_minutes, source, sync_status, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'AntBox People', 'synced', datetime('now'))
      ON CONFLICT(candidate_id, work_date) DO UPDATE SET
        shift_label = excluded.shift_label, status = excluded.status,
        clock_in = excluded.clock_in, clock_out = excluded.clock_out,
        source = 'AntBox People', sync_status = 'synced', updated_at = datetime('now')
    `, cand.id, state.currentWorkDate, shiftLabel, nextStatus, clockIn, clockOut, Number(body.elapsedMinutes || 0));

    if (body.leave && body.leave.dates) {
      await db.run(`
        INSERT INTO leaves (id, candidate_id, dates, day_indices_json, reason, status, manager_checked, decided_by, source)
        VALUES (?, ?, ?, ?, ?, ?, 1, ?, 'HRMS')
        ON CONFLICT(id) DO UPDATE SET status = excluded.status, dates = excluded.dates
      `,
        body.leave.id || `lv-hrms-${Date.now()}`,
        cand.id,
        body.leave.dates,
        JSON.stringify(body.leave.dayIdx || [2]),
        body.leave.reason || "Synced from AntBox People",
        body.leave.status || "Approved",
        body.leave.decidedBy || "AntBox HR"
      );
    }

    const cntRow = await db.get("SELECT COUNT(*) AS cnt FROM hrms_sync_events");
    const eventCode = body.eventCode || `EVT-${9920 + Number(cntRow?.cnt || 0)}`;
    const msg = `${cand.name} ${nextStatus === "in" ? "started their day" : nextStatus === "out" ? "ended their day" : "is on approved leave"} on AntBox People`;

    await db.run(
      "INSERT INTO hrms_sync_events (event_code, candidate_id, direction, message, time_label) VALUES (?, ?, 'AntBox People → IMS', ?, ?) ON CONFLICT(event_code) DO NOTHING",
      eventCode, cand.id, msg, now
    );
    await db.run("UPDATE hrms_connection_config SET last_sync_at = datetime('now'), last_sync_summary = ? WHERE id = 1", msg);

    return { ok: true, direction: "AntBox People → IMS", eventCode, candidateId: cand.id, status: nextStatus, clockIn, clockOut, paidLeaveBalance: paidBal, sickLeaveBalance: sickBal };
  });

  router.post("/api/integrations/sheets/sync", async ({ db, persona }) => {
    if (persona.dashboard === "Candidate") throw new HttpError(403, "Forbidden");
    const stamp = "Updated " + new Date().toTimeString().slice(0, 5) + " by " + persona.name;
    await db.run("UPDATE clients SET sheet_last_sync = ? WHERE id = 'Qapita'", stamp);
    return { ok: true, sheetLastSync: stamp };
  });

  router.get("/api/avatar/:kind/:id", async ({ db, params, res }) => {
    const { kind, id } = params;
    let raw = "";
    if (kind === "candidate") {
      const row = await db.get("SELECT avatar_url FROM candidates WHERE id = ?", id);
      raw = row?.avatar_url || "";
    } else if (kind === "staff") {
      const row = await db.get("SELECT avatar_url FROM antbox_users WHERE id = ?", id);
      raw = row?.avatar_url || "";
    } else if (kind === "team") {
      const row = await db.get("SELECT manager_avatar_url FROM client_teams WHERE id = ?", id);
      raw = row?.manager_avatar_url || "";
    }
    if (!raw) {
      res.writeHead(404);
      return res.end();
    }
    const m = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s.exec(raw);
    if (m) {
      const buf = Buffer.from(m[2], "base64");
      res.writeHead(200, {
        "Content-Type": m[1],
        "Content-Length": buf.length,
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800"
      });
      return res.end(buf);
    }
    if (/^https?:\/\//i.test(raw)) {
      res.writeHead(302, { Location: raw, "Cache-Control": "public, max-age=3600" });
      return res.end();
    }
    res.writeHead(404);
    res.end();
  });

  router.get("/api/auth/google-photos/start", async ({ req, res }) => {
    const oauth = getGoogleOAuthConfig(req);
    if (!oauth.configured) {
      throw new HttpError(400, "Add GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET in Vercel Environment Variables first.");
    }
    const secret = process.env.SESSION_SECRET || "antbox-ims-dev-session-secret";
    const ts = String(Date.now());
    const sig = crypto.createHmac("sha256", secret).update(ts).digest("base64url");
    const state = `${ts}.${sig}`;
    const params = new URLSearchParams({
      client_id: oauth.clientId,
      redirect_uri: oauth.redirectUri,
      response_type: "code",
      access_type: "offline",
      prompt: "consent",
      include_granted_scopes: "true",
      scope: "https://www.googleapis.com/auth/admin.directory.user.readonly https://www.googleapis.com/auth/directory.readonly",
      state
    });
    res.writeHead(302, { Location: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}` });
    res.end();
  });

  router.get("/api/auth/google-photos/callback", async ({ db, req, res, query }) => {
    const code = query.get("code") || "";
    const state = query.get("state") || "";
    const errParam = query.get("error") || "";
    if (errParam || !code) {
      res.writeHead(302, { Location: `/?photoSyncError=${encodeURIComponent(errParam || "cancelled")}` });
      return res.end();
    }
    const secret = process.env.SESSION_SECRET || "antbox-ims-dev-session-secret";
    const [ts, sig] = state.split(".");
    const expected = ts ? crypto.createHmac("sha256", secret).update(ts).digest("base64url") : "";
    if (!ts || !sig || sig !== expected || Date.now() - Number(ts) > 15 * 60 * 1000) {
      res.writeHead(302, { Location: "/?photoSyncError=invalid_state" });
      return res.end();
    }
    const oauth = getGoogleOAuthConfig(req);
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: oauth.clientId,
        client_secret: oauth.clientSecret,
        redirect_uri: oauth.redirectUri,
        grant_type: "authorization_code"
      })
    });
    const tokenData = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !tokenData.access_token) {
      res.writeHead(302, { Location: `/?photoSyncError=${encodeURIComponent(tokenData.error_description || tokenData.error || "token_exchange_failed")}` });
      return res.end();
    }
    if (tokenData.refresh_token) {
      await db.run(
        "INSERT INTO app_state (key, value) VALUES ('google_photos_refresh_token', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        tokenData.refresh_token
      );
    }
    const result = await syncProfilePhotosFromWorkEmails(db, {
      includeGravatar: false,
      oauthAccessToken: tokenData.access_token
    });
    res.writeHead(302, {
      Location: `/?photosSynced=${result.totalWithPhotos}&gws=${result.fromGoogleWorkspace}&err=${encodeURIComponent(result.googleWorkspaceError || "")}`
    });
    res.end();
  });

  router.post("/api/photos/sync", async ({ db, persona, body }) => {
    if (persona.dashboard !== "AntBox") {
      throw new HttpError(403, "Only AntBox leadership can sync work email profile photos.");
    }
    return syncProfilePhotosFromWorkEmails(db, { includeGravatar: body?.includeGravatar !== false });
  });

  router.patch("/api/people/photo", async ({ db, persona, body }) => {
    const photoUrl = String(body?.photoUrl || "").trim();
    if (photoUrl && !/^(https:\/\/|data:image\/(jpeg|jpg|png|webp);base64,)/i.test(photoUrl)) {
      throw new HttpError(400, "Please provide a valid image upload or https:// image URL.");
    }
    if (photoUrl.length > 350000) {
      throw new HttpError(400, "Image is too large. Please choose a smaller photo.");
    }

    const targetCandidateId = body?.candidateId || (persona.dashboard === "Candidate" ? persona.candidateId : null);
    const targetStaffId = body?.staffId || null;

    if (targetCandidateId) {
      const isSelf = persona.dashboard === "Candidate" && persona.candidateId === targetCandidateId;
      if (!isSelf && persona.dashboard !== "AntBox") {
        throw new HttpError(403, "You can only update your own photo.");
      }
      const cand = await db.get("SELECT id, email FROM candidates WHERE id = ?", targetCandidateId);
      if (!cand) throw new HttpError(404, "Team member not found.");
      await db.run("UPDATE candidates SET avatar_url = ? WHERE id = ?", photoUrl, cand.id);
      if (photoUrl) await pushProfilePhotoToAntBoxPeopleDb(db, { email: cand.email, photoUrl }).catch(() => {});
      return { ok: true, candidateId: cand.id, avatarUrl: photoUrl };
    }

    if (targetStaffId || persona.dashboard === "AntBox") {
      const staff = targetStaffId
        ? await db.get("SELECT id, email FROM antbox_users WHERE id = ?", targetStaffId)
        : await db.get("SELECT id, email FROM antbox_users WHERE LOWER(email) = LOWER(?)", persona.email);
      if (!staff) throw new HttpError(404, "Staff profile not found.");
      await db.run("UPDATE antbox_users SET avatar_url = ? WHERE id = ?", photoUrl, staff.id);
      if (photoUrl) await pushProfilePhotoToAntBoxPeopleDb(db, { email: staff.email, photoUrl }).catch(() => {});
      return { ok: true, staffId: staff.id, avatarUrl: photoUrl };
    }

    throw new HttpError(400, "Specify a profile to update.");
  });

  router.post("/api/integrations/reset-demo", async ({ db, persona }) => {
    if (persona.dashboard !== "AntBox") throw new HttpError(403, "Only AntBox leadership can reset sample data.");
    await seedDatabase(db.__path, { reset: true });
    return { ok: true, reset: true };
  });
}
