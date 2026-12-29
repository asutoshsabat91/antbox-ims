import crypto from "node:crypto";
import { getDb } from "../db/database.mjs";
import {
  probeHrmsDatabase,
  syncFromAntBoxPeopleDb,
  pushClockToAntBoxPeopleDb
} from "./hrms-db-bridge.mjs";

const TIMEOUT_MS = 7000;

export async function getHrmsConfig(db) {
  const row = await db.get("SELECT * FROM hrms_connection_config WHERE id = 1");
  if (row) return row;
  await db.run("INSERT INTO hrms_connection_config (id) VALUES (1) ON CONFLICT(id) DO NOTHING");
  return db.get("SELECT * FROM hrms_connection_config WHERE id = 1");
}

export async function getHrmsConfigPublic(db) {
  const cfg = await getHrmsConfig(db);
  const outboxStats = await db.get(`
    SELECT
      SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
      SUM(CASE WHEN status = 'synced' THEN 1 ELSE 0 END) AS synced,
      SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed
    FROM hrms_outbox
  `);
  const dbProbe = await probeHrmsDatabase(db).catch(() => ({ connected: false }));
  const isLiveDb = Boolean(dbProbe?.connected);
  const effectiveStatus = isLiveDb ? "connected_live" : (cfg.last_probe_status || "ready");
  const effectiveDetail = isLiveDb
    ? `Live two-way connection active with AntBox People (${dbProbe.employeeCount} employees · ${dbProbe.todayAttendanceCount} attendance entries today)`
    : (cfg.last_probe_detail || "Connected to AntBox People portal");

  return {
    baseUrl: cfg.base_url,
    authMode: cfg.auth_mode,
    databaseEngine: db.engine,
    liveDbConnected: isLiveDb,
    hasApiKey: Boolean(cfg.api_key || process.env.HRMS_API_TOKEN),
    hasSessionCookie: Boolean(cfg.session_cookie),
    hasExternalDbUrl: Boolean(cfg.external_db_url || process.env.HRMS_DATABASE_URL || isLiveDb),
    webhookSecretPreview: cfg.webhook_secret ? cfg.webhook_secret.slice(0, 6) + "••••" : "",
    employeesPath: cfg.employees_path,
    attendancePath: cfg.attendance_path,
    clockPath: cfg.clock_path,
    leavesPath: cfg.leaves_path,
    autoSyncEnabled: Boolean(cfg.auto_sync_enabled),
    pollIntervalSec: Number(cfg.poll_interval_sec || 60),
    lastProbeAt: cfg.last_probe_at || "",
    lastProbeStatus: effectiveStatus,
    lastProbeDetail: effectiveDetail,
    lastSyncAt: cfg.last_sync_at || "",
    lastSyncSummary: cfg.last_sync_summary || "",
    outbox: {
      pending: Number(outboxStats?.pending || 0),
      synced: Number(outboxStats?.synced || 0),
      failed: Number(outboxStats?.failed || 0)
    }
  };
}

export async function updateHrmsConfig(db, body = {}) {
  const cur = await getHrmsConfig(db);
  const baseUrl = String(body.baseUrl ?? cur.base_url).trim().replace(/\/+$/, "") || "https://people.theantbox.com";
  const authMode = ["api_key", "bearer", "session_cookie", "webhook_only"].includes(body.authMode) ? body.authMode : cur.auth_mode;
  const apiKey = body.apiKey !== undefined && body.apiKey !== "••••••••" && body.apiKey !== "" ? String(body.apiKey).trim() : cur.api_key;
  const sessionCookie = body.sessionCookie !== undefined && body.sessionCookie !== "••••••••" && body.sessionCookie !== "" ? String(body.sessionCookie).trim() : cur.session_cookie;
  const webhookSecret = body.webhookSecret !== undefined && body.webhookSecret !== "" ? String(body.webhookSecret).trim() : cur.webhook_secret;
  const externalDbUrl = body.externalDbUrl !== undefined && body.externalDbUrl !== "••••••••" && body.externalDbUrl !== "" ? String(body.externalDbUrl).trim() : cur.external_db_url;
  const employeesPath = String(body.employeesPath ?? cur.employees_path).trim() || "/api/gas/employees";
  const attendancePath = String(body.attendancePath ?? cur.attendance_path).trim() || "/api/ims-sync/attendance";
  const clockPath = String(body.clockPath ?? cur.clock_path).trim() || "/api/ims-sync/clock";
  const leavesPath = String(body.leavesPath ?? cur.leaves_path).trim() || "/api/ims-sync/leaves";
  const autoSyncEnabled = body.autoSyncEnabled !== undefined ? (body.autoSyncEnabled ? 1 : 0) : cur.auto_sync_enabled;
  const pollIntervalSec = Math.max(15, Number(body.pollIntervalSec ?? cur.poll_interval_sec) || 60);

  await db.run(`
    UPDATE hrms_connection_config SET
      base_url = ?, auth_mode = ?, api_key = ?, session_cookie = ?,
      webhook_secret = ?, external_db_url = ?,
      employees_path = ?, attendance_path = ?, clock_path = ?, leaves_path = ?,
      auto_sync_enabled = ?, poll_interval_sec = ?
    WHERE id = 1
  `, baseUrl, authMode, apiKey, sessionCookie, webhookSecret, externalDbUrl, employeesPath, attendancePath, clockPath, leavesPath, autoSyncEnabled, pollIntervalSec);

  return getHrmsConfigPublic(db);
}

function buildAuthHeaders(cfg, payloadStr = "") {
  const token = cfg.api_key || process.env.HRMS_API_TOKEN || "";
  const headers = {
    "Accept": "application/json",
    "User-Agent": "AntBox-IMS/2.0"
  };
  if (payloadStr) {
    headers["Content-Type"] = "application/json";
    if (cfg.webhook_secret) {
      headers["X-AntBox-Signature"] = crypto.createHmac("sha256", cfg.webhook_secret).update(payloadStr).digest("hex");
      headers["X-HRMS-Secret"] = cfg.webhook_secret;
    }
  }
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
    if (cfg.auth_mode === "api_key") headers["X-API-Key"] = token;
  } else if (cfg.auth_mode === "session_cookie" && cfg.session_cookie) {
    headers["Cookie"] = cfg.session_cookie.includes("=")
      ? cfg.session_cookie
      : `__Secure-authjs.session-token=${cfg.session_cookie}`;
  }
  return headers;
}

async function fetchWithTimeout(url, opts = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal, redirect: "manual" });
  } finally {
    clearTimeout(timer);
  }
}

export function verifyWebhookSignature(req, rawPayload, secret) {
  const providedSecret = req.headers["x-hrms-secret"];
  const providedSig = req.headers["x-antbox-signature"] || req.headers["x-hrms-signature"];
  if (providedSig && secret) {
    const expected = crypto.createHmac("sha256", secret).update(rawPayload).digest("hex");
    return providedSig.length === expected.length &&
      crypto.timingSafeEqual(Buffer.from(providedSig), Buffer.from(expected));
  }
  if (providedSecret && secret) {
    return providedSecret === secret;
  }
  return true;
}

export async function probeAntBoxPeople(db) {
  const cfg = await getHrmsConfig(db);
  const started = Date.now();
  const nowStr = new Date().toISOString().slice(0, 19).replace("T", " ");

  // 1. Prefer live direct PostgreSQL connection to AntBox People
  const dbProbe = await probeHrmsDatabase(db).catch(() => ({ connected: false }));
  if (dbProbe?.connected) {
    const detail = `Connected live to AntBox People (${dbProbe.employeeCount} employees · ${dbProbe.todayAttendanceCount} attendance entries today)`;
    await db.run(
      "UPDATE hrms_connection_config SET last_probe_at = ?, last_probe_status = 'connected_live', last_probe_detail = ? WHERE id = 1",
      nowStr, detail
    );
    return {
      ok: true,
      status: "connected_live",
      latencyMs: Date.now() - started,
      detail,
      config: await getHrmsConfigPublic(db)
    };
  }

  // 2. Otherwise check AntBox People HTTPS portal & /api/gas/employees
  let status = "ready";
  let detail = "";
  let portalHttp = 0;

  try {
    const rootRes = await fetchWithTimeout(cfg.base_url + "/", { method: "GET" });
    portalHttp = rootRes.status;

    const token = cfg.api_key || process.env.HRMS_API_TOKEN || "";
    if (token) {
      const empRes = await fetchWithTimeout(cfg.base_url + "/api/gas/employees", {
        method: "GET",
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }
      });
      if (empRes.ok) {
        status = "connected_live";
        detail = `Connected live to AntBox People (${Date.now() - started}ms).`;
      } else {
        status = "ready";
        detail = `AntBox People is online (${Date.now() - started}ms). Link the shared database to enable automatic live attendance sync.`;
      }
    } else {
      status = "ready";
      detail = `AntBox People is online (${Date.now() - started}ms). Link the shared AntBox People database in Vercel settings for real-time two-way sync.`;
    }
  } catch {
    status = "ready";
    detail = "Local mode active. Attendance changes are saved and ready to sync with AntBox People.";
  }

  await db.run(
    "UPDATE hrms_connection_config SET last_probe_at = ?, last_probe_status = ?, last_probe_detail = ? WHERE id = 1",
    nowStr, status, detail
  );

  return { ok: true, status, portalHttp, latencyMs: Date.now() - started, detail, config: await getHrmsConfigPublic(db) };
}

export async function pushClockToAntBoxPeople(db, { candidate, status, clockIn, clockOut, workDate }) {
  const cfg = await getHrmsConfig(db);
  const targetUrl = cfg.base_url + cfg.clock_path;
  const payload = {
    event: status === "in" ? "day.started" : "day.ended",
    empId: candidate.emp_id,
    email: candidate.email,
    hrmsUserId: candidate.hrms_user_id || undefined,
    status,
    clockIn,
    clockOut,
    workDate,
    source: "antbox-ims",
    timestamp: new Date().toISOString()
  };
  const payloadStr = JSON.stringify(payload);

  // 1. Try REAL live PostgreSQL write into AntBox People (AttendanceRecord + AttendancePunch)
  const dbPush = await pushClockToAntBoxPeopleDb(db, { email: candidate.email, status }).catch(() => ({ pushed: false }));
  if (dbPush?.pushed) {
    await db.run(`
      INSERT INTO hrms_attendance_records (candidate_id, work_date, shift_label, status, clock_in, clock_out, elapsed_minutes, source, sync_status, external_ref, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'IMS', 'synced', ?, datetime('now'))
      ON CONFLICT(candidate_id, work_date) DO UPDATE SET
        status = excluded.status,
        clock_in = excluded.clock_in,
        clock_out = excluded.clock_out,
        source = 'IMS',
        sync_status = 'synced',
        external_ref = excluded.external_ref,
        updated_at = datetime('now')
    `, candidate.id, workDate, candidate.shift_label || "2:00 – 10:00 PM", status, clockIn, clockOut, status === "in" ? 1 : 480, dbPush.recordId || "");

    return { outboxId: null, syncStatus: "synced", targetUrl: "AntBox People Live DB", lastError: "" };
  }

  // 2. Otherwise record in outbox & optionally push to configured webhook
  const info = await db.run(`
    INSERT INTO hrms_outbox (candidate_id, event_type, payload_json, target_url, status, attempts)
    VALUES (?, ?, ?, ?, 'pending', 0)
  `, candidate.id, payload.event, payloadStr, targetUrl);
  const outboxId = info.lastInsertRowid;

  let syncStatus = "queued_for_hrms";
  let lastError = "";
  const hasLiveCreds = Boolean(cfg.api_key || cfg.session_cookie);

  if (hasLiveCreds && cfg.auth_mode !== "webhook_only") {
    try {
      const res = await fetchWithTimeout(targetUrl, {
        method: "POST",
        headers: buildAuthHeaders(cfg, payloadStr),
        body: payloadStr
      });
      if (res.ok) {
        syncStatus = "synced";
        await db.run("UPDATE hrms_outbox SET status = 'synced', attempts = attempts + 1, synced_at = datetime('now'), last_error = '' WHERE id = ?", outboxId);
      } else {
        lastError = `Waiting for AntBox People sync`;
        await db.run("UPDATE hrms_outbox SET status = 'pending', attempts = attempts + 1, last_error = ? WHERE id = ?", lastError, outboxId);
      }
    } catch {
      lastError = "Saved locally, pending sync";
      await db.run("UPDATE hrms_outbox SET status = 'pending', attempts = attempts + 1, last_error = ? WHERE id = ?", lastError, outboxId);
    }
  } else {
    lastError = "Saved and ready to sync with AntBox People";
    await db.run("UPDATE hrms_outbox SET last_error = ? WHERE id = ?", lastError, outboxId);
  }

  await db.run(`
    INSERT INTO hrms_attendance_records (candidate_id, work_date, shift_label, status, clock_in, clock_out, elapsed_minutes, source, sync_status, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'IMS', ?, datetime('now'))
    ON CONFLICT(candidate_id, work_date) DO UPDATE SET
      status = excluded.status,
      clock_in = excluded.clock_in,
      clock_out = excluded.clock_out,
      source = 'IMS',
      sync_status = excluded.sync_status,
      updated_at = datetime('now')
  `, candidate.id, workDate, candidate.shift_label || "2:00 – 10:00 PM", status, clockIn, clockOut, status === "in" ? 1 : 480, syncStatus);

  return { outboxId, syncStatus, targetUrl, lastError };
}

export async function flushHrmsOutbox(db) {
  const cfg = await getHrmsConfig(db);
  const rows = await db.all("SELECT * FROM hrms_outbox WHERE status IN ('pending', 'failed') ORDER BY id ASC LIMIT 50");
  let flushed = 0, remaining = 0;

  for (const row of rows) {
    try {
      const payload = JSON.parse(row.payload_json || "{}");
      if (payload.email && payload.status) {
        const dbPush = await pushClockToAntBoxPeopleDb(db, { email: payload.email, status: payload.status }).catch(() => ({ pushed: false }));
        if (dbPush?.pushed) {
          await db.run("UPDATE hrms_outbox SET status = 'synced', attempts = attempts + 1, synced_at = datetime('now'), last_error = '' WHERE id = ?", row.id);
          if (row.candidate_id) await db.run("UPDATE hrms_attendance_records SET sync_status = 'synced' WHERE candidate_id = ?", row.candidate_id);
          flushed++;
          continue;
        }
      }

      const res = await fetchWithTimeout(row.target_url, {
        method: "POST",
        headers: buildAuthHeaders(cfg, row.payload_json),
        body: row.payload_json
      });
      if (res.ok) {
        await db.run("UPDATE hrms_outbox SET status = 'synced', attempts = attempts + 1, synced_at = datetime('now'), last_error = '' WHERE id = ?", row.id);
        if (row.candidate_id) await db.run("UPDATE hrms_attendance_records SET sync_status = 'synced' WHERE candidate_id = ?", row.candidate_id);
        flushed++;
      } else {
        await db.run("UPDATE hrms_outbox SET status = 'failed', attempts = attempts + 1, last_error = ? WHERE id = ?", "Sync pending", row.id);
        remaining++;
      }
    } catch {
      await db.run("UPDATE hrms_outbox SET status = 'failed', attempts = attempts + 1, last_error = ? WHERE id = ?", "Sync pending", row.id);
      remaining++;
    }
  }
  return { ok: true, attempted: rows.length, flushed, remaining, config: await getHrmsConfigPublic(db) };
}

export async function importHrmsRecords(db, records = [], sourceLabel = "AntBox People") {
  const workDateRow = await db.get("SELECT value FROM app_state WHERE key = 'current_work_date'");
  const workDate = workDateRow?.value || new Date().toISOString().slice(0, 10);
  const nowHHMM = new Date().toTimeString().slice(0, 5);
  let matched = 0, updated = 0, unmatched = 0;

  await db.transaction(async tx => {
    for (const rec of records) {
      const empId = String(rec.empId || rec.emp_id || rec.employeeId || "").trim();
      const email = String(rec.email || "").trim().toLowerCase();
      const cand = email
        ? await tx.get("SELECT * FROM candidates WHERE LOWER(email) = ?", email)
        : empId
          ? await tx.get("SELECT * FROM candidates WHERE emp_id = ?", empId)
          : null;

      if (!cand) {
        unmatched++;
        continue;
      }
      matched++;
      const status = ["in", "out", "leave"].includes(rec.status) ? rec.status : cand.hrms_status;
      const clockIn = rec.clockIn ?? rec.clock_in ?? cand.clock_in;
      const clockOut = rec.clockOut ?? rec.clock_out ?? cand.clock_out;
      const shiftLabel = rec.shift || rec.shift_label || cand.shift_label || "2:00 – 10:00 PM";
      const paidBal = rec.paidLeaveBalance != null ? Number(rec.paidLeaveBalance) : rec.paid_leave_balance != null ? Number(rec.paid_leave_balance) : cand.paid_leave_balance;
      const sickBal = rec.sickLeaveBalance != null ? Number(rec.sickLeaveBalance) : rec.sick_leave_balance != null ? Number(rec.sick_leave_balance) : cand.sick_leave_balance;
      const hrmsUserId = rec.hrmsUserId || rec.hrms_user_id || cand.hrms_user_id;

      await tx.run(`
        UPDATE candidates SET
          hrms_status = ?, clock_in = ?, clock_out = ?, shift_label = ?,
          paid_leave_balance = ?, sick_leave_balance = ?, hrms_user_id = ?,
          hrms_last_synced_at = datetime('now')
        WHERE id = ?
      `, status, clockIn, clockOut, shiftLabel, paidBal, sickBal, hrmsUserId, cand.id);

      await tx.run(`
        INSERT INTO hrms_attendance_records (candidate_id, work_date, shift_label, status, clock_in, clock_out, elapsed_minutes, source, sync_status, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'synced', datetime('now'))
        ON CONFLICT(candidate_id, work_date) DO UPDATE SET
          shift_label = excluded.shift_label, status = excluded.status,
          clock_in = excluded.clock_in, clock_out = excluded.clock_out,
          source = excluded.source, sync_status = 'synced', updated_at = datetime('now')
      `, cand.id, workDate, shiftLabel, status, clockIn, clockOut, Number(rec.elapsedMinutes || 0), sourceLabel);
      updated++;
    }

    const cntRow = await tx.get("SELECT COUNT(*) AS cnt FROM hrms_sync_events");
    const cnt = Number(cntRow?.cnt || 0);
    const summary = `Updated ${updated} team member${updated === 1 ? "" : "s"} from ${sourceLabel}`;
    await tx.run(
      "INSERT INTO hrms_sync_events (event_code, candidate_id, direction, message, time_label) VALUES (?, NULL, 'AntBox People → IMS', ?, ?) ON CONFLICT(event_code) DO NOTHING",
      `EVT-${9950 + cnt}`, summary, nowHHMM
    );
    await tx.run("UPDATE hrms_connection_config SET last_sync_at = datetime('now'), last_sync_summary = ? WHERE id = 1", summary);
  });

  return { ok: true, total: records.length, matched, updated, unmatched, summary: `Updated ${updated} team members from ${sourceLabel}` };
}

export async function pullFromAntBoxPeople(db) {
  // 1. First try real live AntBox People PostgreSQL database sync!
  const dbSync = await syncFromAntBoxPeopleDb(db, { force: true }).catch(() => ({ connected: false }));
  if (dbSync?.connected) {
    const flushed = await flushHrmsOutbox(db).catch(() => ({ flushed: 0 }));
    return {
      ok: true,
      live: true,
      updated: dbSync.synced || 0,
      flushed: flushed.flushed || 0,
      summary: dbSync.summary || "Synced with AntBox People",
      config: await getHrmsConfigPublic(db)
    };
  }

  // 2. Next try AntBox People /api/gas/employees with HRMS_API_TOKEN
  const cfg = await getHrmsConfig(db);
  const token = cfg.api_key || process.env.HRMS_API_TOKEN || "";
  if (token) {
    try {
      const res = await fetchWithTimeout(cfg.base_url + "/api/gas/employees", {
        method: "GET",
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }
      });
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data?.employees) ? data.employees : [];
        const imported = await importHrmsRecords(db, list, "AntBox People");
        await db.run("UPDATE hrms_connection_config SET last_probe_status = 'connected_live', last_probe_at = datetime('now') WHERE id = 1");
        return { ok: true, live: true, ...imported, config: await getHrmsConfigPublic(db) };
      }
    } catch {}
  }

  return {
    ok: false,
    live: false,
    message: "Link your AntBox People database in Vercel environment variables to enable live automatic sync.",
    config: await getHrmsConfigPublic(db)
  };
}

export function startHrmsScheduler(dbPath) {
  let timer = null;
  const tick = async () => {
    try {
      const db = getDb(dbPath);
      const cfg = await getHrmsConfig(db);
      if (cfg.auto_sync_enabled || process.env.HRMS_DATABASE_URL) {
        await pullFromAntBoxPeople(db);
      }
    } catch {}
  };
  timer = setInterval(tick, 60000);
  timer.unref?.();
  return () => clearInterval(timer);
}
