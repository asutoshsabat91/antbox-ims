import crypto from "node:crypto";
import { getDb } from "../db/database.mjs";

const TIMEOUT_MS = 7000;

export function getHrmsConfig(db) {
  const row = db.prepare("SELECT * FROM hrms_connection_config WHERE id = 1").get();
  if (row) return row;
  db.prepare("INSERT OR IGNORE INTO hrms_connection_config (id) VALUES (1)").run();
  return db.prepare("SELECT * FROM hrms_connection_config WHERE id = 1").get();
}

export function getHrmsConfigPublic(db) {
  const cfg = getHrmsConfig(db);
  const outboxStats = db.prepare(`
    SELECT
      SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
      SUM(CASE WHEN status = 'synced' THEN 1 ELSE 0 END) AS synced,
      SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed
    FROM hrms_outbox
  `).get();
  return {
    baseUrl: cfg.base_url,
    authMode: cfg.auth_mode,
    hasApiKey: Boolean(cfg.api_key),
    hasSessionCookie: Boolean(cfg.session_cookie),
    hasExternalDbUrl: Boolean(cfg.external_db_url),
    webhookSecretPreview: cfg.webhook_secret ? cfg.webhook_secret.slice(0, 6) + "••••" : "",
    employeesPath: cfg.employees_path,
    attendancePath: cfg.attendance_path,
    clockPath: cfg.clock_path,
    leavesPath: cfg.leaves_path,
    autoSyncEnabled: Boolean(cfg.auto_sync_enabled),
    pollIntervalSec: cfg.poll_interval_sec,
    lastProbeAt: cfg.last_probe_at || "",
    lastProbeStatus: cfg.last_probe_status || "not_tested",
    lastProbeDetail: cfg.last_probe_detail || "",
    lastSyncAt: cfg.last_sync_at || "",
    lastSyncSummary: cfg.last_sync_summary || "",
    outbox: {
      pending: Number(outboxStats?.pending || 0),
      synced: Number(outboxStats?.synced || 0),
      failed: Number(outboxStats?.failed || 0)
    }
  };
}

export function updateHrmsConfig(db, body = {}) {
  const cur = getHrmsConfig(db);
  const baseUrl = String(body.baseUrl ?? cur.base_url).trim().replace(/\/+$/, "") || "https://people.theantbox.com";
  const authMode = ["api_key", "bearer", "session_cookie", "webhook_only"].includes(body.authMode) ? body.authMode : cur.auth_mode;
  const apiKey = body.apiKey !== undefined && body.apiKey !== "••••••••" ? String(body.apiKey).trim() : cur.api_key;
  const sessionCookie = body.sessionCookie !== undefined && body.sessionCookie !== "••••••••" ? String(body.sessionCookie).trim() : cur.session_cookie;
  const webhookSecret = body.webhookSecret !== undefined && body.webhookSecret !== "" ? String(body.webhookSecret).trim() : cur.webhook_secret;
  const externalDbUrl = body.externalDbUrl !== undefined && body.externalDbUrl !== "••••••••" ? String(body.externalDbUrl).trim() : cur.external_db_url;
  const employeesPath = String(body.employeesPath ?? cur.employees_path).trim() || "/api/ims-sync/employees";
  const attendancePath = String(body.attendancePath ?? cur.attendance_path).trim() || "/api/ims-sync/attendance";
  const clockPath = String(body.clockPath ?? cur.clock_path).trim() || "/api/ims-sync/clock";
  const leavesPath = String(body.leavesPath ?? cur.leaves_path).trim() || "/api/ims-sync/leaves";
  const autoSyncEnabled = body.autoSyncEnabled !== undefined ? (body.autoSyncEnabled ? 1 : 0) : cur.auto_sync_enabled;
  const pollIntervalSec = Math.max(15, Number(body.pollIntervalSec ?? cur.poll_interval_sec) || 60);

  db.prepare(`
    UPDATE hrms_connection_config SET
      base_url = ?, auth_mode = ?, api_key = ?, session_cookie = ?,
      webhook_secret = ?, external_db_url = ?,
      employees_path = ?, attendance_path = ?, clock_path = ?, leaves_path = ?,
      auto_sync_enabled = ?, poll_interval_sec = ?
    WHERE id = 1
  `).run(baseUrl, authMode, apiKey, sessionCookie, webhookSecret, externalDbUrl, employeesPath, attendancePath, clockPath, leavesPath, autoSyncEnabled, pollIntervalSec);

  return getHrmsConfigPublic(db);
}

function buildAuthHeaders(cfg, payloadStr = "") {
  const headers = {
    "Accept": "application/json",
    "User-Agent": "AntBox-IMS-Connector/1.0"
  };
  if (payloadStr) {
    headers["Content-Type"] = "application/json";
    if (cfg.webhook_secret) {
      headers["X-AntBox-Signature"] = crypto.createHmac("sha256", cfg.webhook_secret).update(payloadStr).digest("hex");
      headers["X-HRMS-Secret"] = cfg.webhook_secret;
    }
  }
  if (cfg.auth_mode === "bearer" && cfg.api_key) {
    headers["Authorization"] = `Bearer ${cfg.api_key}`;
  } else if (cfg.auth_mode === "api_key" && cfg.api_key) {
    headers["X-API-Key"] = cfg.api_key;
    headers["Authorization"] = `Bearer ${cfg.api_key}`;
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
  return true; // Allow local demo calls when neither header is supplied
}

// Live HTTPS probe to https://people.theantbox.com/ + configured attendance endpoint
export async function probeAntBoxPeople(db) {
  const cfg = getHrmsConfig(db);
  const started = Date.now();
  const nowStr = new Date().toISOString().slice(0, 19).replace("T", " ");
  let status = "reachable_auth_required";
  let detail = "";
  let portalHttp = 0;
  let apiHttp = 0;
  let platform = "AntBox People (Next.js / Vercel)";

  try {
    const rootRes = await fetchWithTimeout(cfg.base_url + "/", { method: "GET" });
    portalHttp = rootRes.status;
    const serverHdr = rootRes.headers.get("server") || "";
    const locHdr = rootRes.headers.get("location") || "";
    const setCookie = rootRes.headers.get("set-cookie") || "";
    if (serverHdr) platform = `AntBox People (${serverHdr}${setCookie.includes("authjs") ? " · Auth.js Google OAuth" : ""})`;

    const apiUrl = cfg.base_url + cfg.attendance_path;
    const apiRes = await fetchWithTimeout(apiUrl, { method: "GET", headers: buildAuthHeaders(cfg) });
    apiHttp = apiRes.status;
    const ct = apiRes.headers.get("content-type") || "";

    if (apiRes.ok && ct.includes("application/json")) {
      status = "connected_live";
      detail = `Live JSON API connected at ${apiUrl} (HTTP ${apiHttp}, ${Date.now() - started}ms). Two-way HRMS sync active.`;
    } else if (apiHttp === 401 || apiHttp === 403 || apiHttp === 307 || locHdr.includes("/login")) {
      status = "reachable_auth_required";
      detail = `${platform} is live (HTTP ${portalHttp}, ${Date.now() - started}ms), protected by Auth.js Google OAuth. Add your HRMS API Key / Auth.js session token or install the Next.js /api/ims-sync bridge route on people.theantbox.com to enable live API sync.`;
    } else if (apiHttp === 404) {
      status = "reachable_bridge_needed";
      detail = `${platform} is live (${Date.now() - started}ms), but ${cfg.attendance_path} returned 404. Deploy the included /api/ims-sync bridge route on people.theantbox.com or update endpoint paths.`;
    } else {
      status = "reachable_auth_required";
      detail = `${platform} responded HTTP ${portalHttp} (API ${apiHttp}, ${Date.now() - started}ms).`;
    }
  } catch (err) {
    status = "offline_or_blocked";
    detail = `Could not reach ${cfg.base_url} directly (${err.message}). Outbox queue & local SQLite persistence remain active.`;
  }

  db.prepare(`
    UPDATE hrms_connection_config SET last_probe_at = ?, last_probe_status = ?, last_probe_detail = ? WHERE id = 1
  `).run(nowStr, status, detail);

  return { ok: true, status, portalHttp, apiHttp, platform, latencyMs: Date.now() - started, detail, config: getHrmsConfigPublic(db) };
}

// Push an IMS clock event outbound to https://people.theantbox.com/ (with persistent outbox fallback)
export async function pushClockToAntBoxPeople(db, { candidate, status, clockIn, clockOut, workDate }) {
  const cfg = getHrmsConfig(db);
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

  const info = db.prepare(`
    INSERT INTO hrms_outbox (candidate_id, event_type, payload_json, target_url, status, attempts)
    VALUES (?, ?, ?, ?, 'pending', 0)
  `).run(candidate.id, payload.event, payloadStr, targetUrl);
  const outboxId = Number(info.lastInsertRowid);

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
        db.prepare("UPDATE hrms_outbox SET status = 'synced', attempts = attempts + 1, synced_at = datetime('now'), last_error = '' WHERE id = ?").run(outboxId);
      } else {
        lastError = `HTTP ${res.status} from ${targetUrl}`;
        db.prepare("UPDATE hrms_outbox SET status = 'pending', attempts = attempts + 1, last_error = ? WHERE id = ?").run(lastError, outboxId);
      }
    } catch (err) {
      lastError = err.message;
      db.prepare("UPDATE hrms_outbox SET status = 'pending', attempts = attempts + 1, last_error = ? WHERE id = ?").run(lastError, outboxId);
    }
  } else {
    lastError = "Queued in persistent outbox (add people.theantbox.com API key or session cookie to push live)";
    db.prepare("UPDATE hrms_outbox SET last_error = ? WHERE id = ?").run(lastError, outboxId);
  }

  db.prepare(`
    INSERT INTO hrms_attendance_records (candidate_id, work_date, shift_label, status, clock_in, clock_out, elapsed_minutes, source, sync_status, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'IMS', ?, datetime('now'))
    ON CONFLICT(candidate_id, work_date) DO UPDATE SET
      status = excluded.status,
      clock_in = excluded.clock_in,
      clock_out = excluded.clock_out,
      source = 'IMS',
      sync_status = excluded.sync_status,
      updated_at = datetime('now')
  `).run(candidate.id, workDate, candidate.shift_label || "2:00 – 10:00 PM", status, clockIn, clockOut, status === "in" ? 1 : 480, syncStatus);

  return { outboxId, syncStatus, targetUrl, lastError };
}

// Flush all pending/failed outbox rows to people.theantbox.com
export async function flushHrmsOutbox(db) {
  const cfg = getHrmsConfig(db);
  const rows = db.prepare("SELECT * FROM hrms_outbox WHERE status IN ('pending', 'failed') ORDER BY id ASC LIMIT 50").all();
  let flushed = 0, remaining = 0;

  for (const row of rows) {
    try {
      const res = await fetchWithTimeout(row.target_url, {
        method: "POST",
        headers: buildAuthHeaders(cfg, row.payload_json),
        body: row.payload_json
      });
      if (res.ok) {
        db.prepare("UPDATE hrms_outbox SET status = 'synced', attempts = attempts + 1, synced_at = datetime('now'), last_error = '' WHERE id = ?").run(row.id);
        if (row.candidate_id) {
          db.prepare("UPDATE hrms_attendance_records SET sync_status = 'synced' WHERE candidate_id = ?").run(row.candidate_id);
        }
        flushed++;
      } else {
        db.prepare("UPDATE hrms_outbox SET status = 'failed', attempts = attempts + 1, last_error = ? WHERE id = ?").run(`HTTP ${res.status}`, row.id);
        remaining++;
      }
    } catch (err) {
      db.prepare("UPDATE hrms_outbox SET status = 'failed', attempts = attempts + 1, last_error = ? WHERE id = ?").run(err.message, row.id);
      remaining++;
    }
  }
  return { ok: true, attempted: rows.length, flushed, remaining, config: getHrmsConfigPublic(db) };
}

// Reconcile bulk employee/attendance/balance records from AntBox People JSON or CSV
export function importHrmsRecords(db, records = [], sourceLabel = "people.theantbox.com Import") {
  const workDate = db.prepare("SELECT value FROM app_state WHERE key = 'current_work_date'").get()?.value || new Date().toISOString().slice(0, 10);
  const nowHHMM = new Date().toTimeString().slice(0, 5);
  let matched = 0, updated = 0, unmatched = 0;

  db.exec("BEGIN");
  try {
    for (const rec of records) {
      const empId = String(rec.empId || rec.emp_id || "").trim();
      const email = String(rec.email || "").trim().toLowerCase();
      const cand = empId
        ? db.prepare("SELECT * FROM candidates WHERE emp_id = ?").get(empId)
        : email
          ? db.prepare("SELECT * FROM candidates WHERE lower(email) = ?").get(email)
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

      db.prepare(`
        UPDATE candidates SET
          hrms_status = ?, clock_in = ?, clock_out = ?, shift_label = ?,
          paid_leave_balance = ?, sick_leave_balance = ?, hrms_user_id = ?,
          hrms_last_synced_at = datetime('now')
        WHERE id = ?
      `).run(status, clockIn, clockOut, shiftLabel, paidBal, sickBal, hrmsUserId, cand.id);

      db.prepare(`
        INSERT INTO hrms_attendance_records (candidate_id, work_date, shift_label, status, clock_in, clock_out, elapsed_minutes, source, sync_status, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'synced', datetime('now'))
        ON CONFLICT(candidate_id, work_date) DO UPDATE SET
          shift_label = excluded.shift_label, status = excluded.status,
          clock_in = excluded.clock_in, clock_out = excluded.clock_out,
          source = excluded.source, sync_status = 'synced', updated_at = datetime('now')
      `).run(cand.id, workDate, shiftLabel, status, clockIn, clockOut, Number(rec.elapsedMinutes || 0), sourceLabel);
      updated++;
    }

    const cnt = db.prepare("SELECT COUNT(*) AS cnt FROM hrms_sync_events").get().cnt;
    const summary = `Synced ${updated}/${records.length} records from ${sourceLabel}`;
    db.prepare("INSERT OR IGNORE INTO hrms_sync_events (event_code, candidate_id, direction, message, time_label) VALUES (?, NULL, 'people.theantbox.com → IMS', ?, ?)")
      .run(`EVT-${9950 + cnt}`, summary, nowHHMM);
    db.prepare("UPDATE hrms_connection_config SET last_sync_at = datetime('now'), last_sync_summary = ? WHERE id = 1").run(summary);

    db.exec("COMMIT");
    return { ok: true, total: records.length, matched, updated, unmatched, summary };
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

// Live Pull from https://people.theantbox.com/ configured API endpoints
export async function pullFromAntBoxPeople(db) {
  const cfg = getHrmsConfig(db);
  const url = cfg.base_url + cfg.attendance_path;
  try {
    const res = await fetchWithTimeout(url, { method: "GET", headers: buildAuthHeaders(cfg) });
    const ct = res.headers.get("content-type") || "";
    if (!res.ok || !ct.includes("application/json")) {
      const detail = `people.theantbox.com returned HTTP ${res.status} (${ct || "redirect"}). Configure API Key / Auth.js Session Cookie or deploy the /api/ims-sync bridge route.`;
      db.prepare("UPDATE hrms_connection_config SET last_probe_status = 'reachable_auth_required', last_probe_detail = ? WHERE id = 1").run(detail);
      return { ok: false, live: false, status: res.status, message: detail, config: getHrmsConfigPublic(db) };
    }
    const data = await res.json();
    const list = Array.isArray(data) ? data : (data.records || data.attendance || data.employees || []);
    const imported = importHrmsRecords(db, list, "people.theantbox.com Live API");
    db.prepare("UPDATE hrms_connection_config SET last_probe_status = 'connected_live', last_probe_at = datetime('now') WHERE id = 1").run();
    return { ok: true, live: true, ...imported, config: getHrmsConfigPublic(db) };
  } catch (err) {
    return { ok: false, live: false, message: `Live pull failed: ${err.message}`, config: getHrmsConfigPublic(db) };
  }
}

// Background auto-sync poller
export function startHrmsScheduler(dbPath) {
  let timer = null;
  const tick = async () => {
    try {
      const db = getDb(dbPath);
      const cfg = getHrmsConfig(db);
      if (cfg.auto_sync_enabled && (cfg.api_key || cfg.session_cookie)) {
        await pullFromAntBoxPeople(db);
        await flushHrmsOutbox(db);
      }
    } catch { /* silent background poll */ }
  };
  timer = setInterval(tick, 60000);
  timer.unref?.();
  return () => clearInterval(timer);
}
