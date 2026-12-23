import { seedDatabase } from "../../db/seed.mjs";
import { getAppState } from "../queries.mjs";
import {
  getHrmsConfig, getHrmsConfigPublic, updateHrmsConfig,
  probeAntBoxPeople, pushClockToAntBoxPeople, pullFromAntBoxPeople,
  flushHrmsOutbox, importHrmsRecords, verifyWebhookSignature
} from "../hrms-connector.mjs";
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
  // 1. Read & Update AntBox People HRMS Connection Settings (https://people.theantbox.com/)
  router.get("/api/integrations/hrms/config", ({ db }) => ({
    ok: true,
    config: getHrmsConfigPublic(db)
  }));

  router.patch("/api/integrations/hrms/config", ({ db, persona, body }) => {
    if (persona.dashboard !== "AntBox") {
      throw new HttpError(403, "Only Rohit (Admin) or AntBox AM can configure the AntBox People HRMS connection.");
    }
    const config = updateHrmsConfig(db, body);
    return { ok: true, config };
  });

  // 2. Live HTTPS Probe to https://people.theantbox.com/
  router.post("/api/integrations/hrms/probe", async ({ db, persona }) => {
    if (persona.dashboard === "Candidate") throw new HttpError(403, "Forbidden");
    return await probeAntBoxPeople(db);
  });

  // 3. Live Pull from https://people.theantbox.com/ configured API endpoints
  router.post("/api/integrations/hrms/pull", async ({ db, persona }) => {
    if (persona.dashboard === "Candidate") throw new HttpError(403, "Forbidden");
    return await pullFromAntBoxPeople(db);
  });

  // 4. Retry/Flush Outbound Clock Queue -> https://people.theantbox.com/
  router.post("/api/integrations/hrms/flush-outbox", async ({ db, persona }) => {
    if (persona.dashboard !== "AntBox") throw new HttpError(403, "Only AntBox Admin/AM can flush HRMS outbox.");
    return await flushHrmsOutbox(db);
  });

  // 5. Bulk Import JSON or CSV Export from https://people.theantbox.com/
  router.post("/api/integrations/hrms/import", ({ db, persona, body }) => {
    if (persona.dashboard !== "AntBox") throw new HttpError(403, "Only AntBox Admin/AM can bulk-import HRMS records.");
    let records = [];
    if (Array.isArray(body.records)) records = body.records;
    else if (typeof body.csv === "string" && body.csv.trim()) records = parseCsvText(body.csv);
    else if (typeof body.json === "string" && body.json.trim()) {
      try {
        const parsed = JSON.parse(body.json);
        records = Array.isArray(parsed) ? parsed : (parsed.records || parsed.employees || []);
      } catch {
        throw new HttpError(400, "Invalid JSON payload for HRMS import.");
      }
    }
    if (!records.length) throw new HttpError(400, "Provide at least one record via records[], csv, or json.");
    return importHrmsRecords(db, records, body.source || "people.theantbox.com Bulk Import");
  });

  // 6. TWO-WAY Attendance Sync: IMS -> AntBox People HRMS (Start my day / End my day)
  router.post("/api/attendance/clock", async ({ db, persona, body }) => {
    const now = new Date().toTimeString().slice(0, 5);
    const state = getAppState(db);
    const candidateId = body.candidateId || persona.candidateId;

    if (persona.dashboard === "Candidate" && candidateId !== persona.candidateId) {
      throw new HttpError(403, "Candidates can only clock in/out for themselves.");
    }

    if (candidateId) {
      const cand = db.prepare("SELECT * FROM candidates WHERE id = ?").get(candidateId);
      if (!cand) throw new HttpError(404, "Candidate not found.");

      const nextStatus = body.status || (cand.hrms_status === "in" ? "out" : "in");
      if (!["in", "out"].includes(nextStatus)) throw new HttpError(400, "status must be 'in' or 'out'.");

      const clockIn = nextStatus === "in" ? now : cand.clock_in;
      const clockOut = nextStatus === "out" ? now : "";

      db.prepare("UPDATE candidates SET hrms_status = ?, clock_in = ?, clock_out = ?, hrms_last_synced_at = datetime('now') WHERE id = ?")
        .run(nextStatus, clockIn, clockOut, cand.id);

      const pushRes = await pushClockToAntBoxPeople(db, {
        candidate: cand,
        status: nextStatus,
        clockIn,
        clockOut,
        workDate: state.currentWorkDate
      });

      const cnt = db.prepare("SELECT COUNT(*) AS cnt FROM hrms_sync_events").get().cnt;
      const eventCode = `EVT-${9920 + cnt}`;
      const msg = `${cand.name} (${cand.emp_id}) ${nextStatus === "in" ? "started day" : "ended day"} in IMS · ${pushRes.syncStatus === "synced" ? "pushed live to people.theantbox.com" : "saved & queued in HRMS outbox"}`;

      db.prepare("INSERT OR IGNORE INTO hrms_sync_events (event_code, candidate_id, direction, message, time_label) VALUES (?, ?, 'IMS → people.theantbox.com', ?, ?)")
        .run(eventCode, cand.id, msg, now);

      return {
        ok: true,
        direction: "IMS → people.theantbox.com",
        syncStatus: pushRes.syncStatus,
        outboxId: pushRes.outboxId,
        eventCode,
        candidateId: cand.id,
        status: nextStatus,
        clockIn,
        clockOut
      };
    }

    // AntBox staff clock in/out (Rohit / AM)
    const staff = db.prepare("SELECT * FROM antbox_users WHERE name = ?").get(persona.name);
    if (staff) {
      const nextStatus = body.status || (staff.status === "in" ? "out" : "in");
      const clockIn = nextStatus === "in" ? now : staff.clock_in;
      const clockOut = nextStatus === "out" ? now : "";
      db.prepare("UPDATE antbox_users SET status = ?, clock_in = ?, clock_out = ? WHERE id = ?")
        .run(nextStatus, clockIn, clockOut, staff.id);
      const cnt = db.prepare("SELECT COUNT(*) AS cnt FROM hrms_sync_events").get().cnt;
      const eventCode = `EVT-${9920 + cnt}`;
      db.prepare("INSERT OR IGNORE INTO hrms_sync_events (event_code, candidate_id, direction, message, time_label) VALUES (?, NULL, 'IMS → people.theantbox.com', ?, ?)")
        .run(eventCode, `${staff.name} ${nextStatus === "in" ? "started day" : "ended day"} in IMS · synced to AntBox People`, now);
      return { ok: true, direction: "IMS → people.theantbox.com", eventCode, staffId: staff.id, status: nextStatus, clockIn, clockOut };
    }

    throw new HttpError(400, "Specify candidateId or sign in as a Candidate/AntBox user.");
  });

  // 7. TWO-WAY Inbound Webhook: https://people.theantbox.com/ -> IMS (attendance, leave, & balance sync)
  router.post("/api/integrations/hrms/webhook", ({ db, req, body }) => {
    const cfg = getHrmsConfig(db);
    if (!verifyWebhookSignature(req, JSON.stringify(body || {}), cfg.webhook_secret)) {
      throw new HttpError(401, "Invalid X-HRMS-Secret or X-AntBox-Signature header.");
    }

    const cand = body.candidateId
      ? db.prepare("SELECT * FROM candidates WHERE id = ?").get(body.candidateId)
      : body.empId
        ? db.prepare("SELECT * FROM candidates WHERE emp_id = ?").get(body.empId)
        : db.prepare("SELECT * FROM candidates WHERE lower(email) = ?").get(String(body.email || "").toLowerCase());

    if (!cand) throw new HttpError(404, "Candidate not matched by candidateId, empId, or email.");

    const now = new Date().toTimeString().slice(0, 5);
    const state = getAppState(db);
    const nextStatus = body.status || (cand.hrms_status === "in" ? "out" : "in");
    if (!["in", "out", "leave"].includes(nextStatus)) throw new HttpError(400, "Invalid HRMS status.");

    const clockIn = nextStatus === "in" ? (body.timestamp || now) : cand.clock_in;
    const clockOut = nextStatus === "out" ? (body.timestamp || now) : "";
    const paidBal = body.paidLeaveBalance != null ? Number(body.paidLeaveBalance) : cand.paid_leave_balance;
    const sickBal = body.sickLeaveBalance != null ? Number(body.sickLeaveBalance) : cand.sick_leave_balance;
    const shiftLabel = body.shift || cand.shift_label || "2:00 – 10:00 PM";

    db.prepare(`
      UPDATE candidates SET
        hrms_status = ?, clock_in = ?, clock_out = ?, shift_label = ?,
        paid_leave_balance = ?, sick_leave_balance = ?, hrms_last_synced_at = datetime('now')
      WHERE id = ?
    `).run(nextStatus, clockIn, clockOut, shiftLabel, paidBal, sickBal, cand.id);

    db.prepare(`
      INSERT INTO hrms_attendance_records (candidate_id, work_date, shift_label, status, clock_in, clock_out, elapsed_minutes, source, sync_status, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'AntBox People HRMS', 'synced', datetime('now'))
      ON CONFLICT(candidate_id, work_date) DO UPDATE SET
        shift_label = excluded.shift_label, status = excluded.status,
        clock_in = excluded.clock_in, clock_out = excluded.clock_out,
        source = 'AntBox People HRMS', sync_status = 'synced', updated_at = datetime('now')
    `).run(cand.id, state.currentWorkDate, shiftLabel, nextStatus, clockIn, clockOut, Number(body.elapsedMinutes || 0));

    // Optional leave approval synced from people.theantbox.com (e.g., Kutlerri HRMS leave)
    if (body.leave && body.leave.dates) {
      db.prepare(`
        INSERT OR REPLACE INTO leaves (id, candidate_id, dates, day_indices_json, reason, status, manager_checked, decided_by, source)
        VALUES (?, ?, ?, ?, ?, ?, 1, ?, 'HRMS')
      `).run(
        body.leave.id || `lv-hrms-${Date.now()}`,
        cand.id,
        body.leave.dates,
        JSON.stringify(body.leave.dayIdx || [2]),
        body.leave.reason || "Synced from AntBox People",
        body.leave.status || "Approved",
        body.leave.decidedBy || "AntBox HR"
      );
    }

    const cnt = db.prepare("SELECT COUNT(*) AS cnt FROM hrms_sync_events").get().cnt;
    const eventCode = body.eventCode || `EVT-${9920 + cnt}`;
    const msg = `${cand.name} (${cand.emp_id}) ${nextStatus === "in" ? "started day" : nextStatus === "out" ? "ended day" : "on approved leave"} on people.theantbox.com · synced to IMS`;

    db.prepare("INSERT OR IGNORE INTO hrms_sync_events (event_code, candidate_id, direction, message, time_label) VALUES (?, ?, 'people.theantbox.com → IMS', ?, ?)")
      .run(eventCode, cand.id, msg, now);
    db.prepare("UPDATE hrms_connection_config SET last_sync_at = datetime('now'), last_sync_summary = ? WHERE id = 1").run(msg);

    return { ok: true, direction: "people.theantbox.com → IMS", eventCode, candidateId: cand.id, status: nextStatus, clockIn, clockOut, paidLeaveBalance: paidBal, sickLeaveBalance: sickBal };
  });

  // 8. Sync timestamp for Qapita Shared Google Sheet
  router.post("/api/integrations/sheets/sync", ({ db, persona }) => {
    if (persona.dashboard === "Candidate") throw new HttpError(403, "Forbidden");
    const stamp = "Synced " + new Date().toTimeString().slice(0, 5) + " by " + persona.name;
    db.prepare("UPDATE clients SET sheet_last_sync = ? WHERE id = 'Qapita'").run(stamp);
    return { ok: true, sheetLastSync: stamp };
  });

  // 9. Admin Demo Reset (re-seeds SQLite cleanly)
  router.post("/api/integrations/reset-demo", ({ db, persona }) => {
    if (persona.dashboard !== "AntBox") throw new HttpError(403, "Only Rohit (Admin) or AntBox AM can reset demo DB.");
    seedDatabase(db.__path, { reset: true });
    return { ok: true, reset: true };
  });
}
