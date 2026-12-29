import crypto from "node:crypto";
import pg from "pg";

const { Pool } = pg;

let hrmsPool = null;
let hrmsPoolUrl = "";
let lastAutoSyncMs = 0;

function todayStartIST() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());
  const year = Number(parts.find(p => p.type === "year")?.value);
  const month = Number(parts.find(p => p.type === "month")?.value);
  const day = Number(parts.find(p => p.type === "day")?.value);
  return new Date(Date.UTC(year, month - 1, day));
}

function formatISTTime(dateInput) {
  if (!dateInput) return "";
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(d);
}

function formatShortDate(dateInput) {
  if (!dateInput) return "";
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "Asia/Kolkata" });
}

function genId(prefix = "ims") {
  return `${prefix}_${crypto.randomBytes(10).toString("hex")}`;
}

export async function resolveHrmsPool(db) {
  // 1. Explicit HRMS_DATABASE_URL env var
  let url = process.env.HRMS_DATABASE_URL || "";

  // 2. Or saved in hrms_connection_config.external_db_url
  if (!url && db) {
    try {
      const cfg = await db.get("SELECT external_db_url FROM hrms_connection_config WHERE id = 1");
      if (cfg?.external_db_url && /^postgres(ql)?:\/\//i.test(cfg.external_db_url)) {
        url = cfg.external_db_url;
      }
    } catch {}
  }

  // 3. Or reuse the main Postgres pool if DATABASE_URL itself hosts AntBox People's Prisma tables!
  if (!url && db?.engine === "postgres" && db.pool) {
    return { pool: db.pool, sharedWithMain: true };
  }

  if (!url || !/^postgres(ql)?:\/\//i.test(url)) return null;

  if (hrmsPool && hrmsPoolUrl === url) {
    return { pool: hrmsPool, sharedWithMain: false };
  }
  if (hrmsPool) {
    try { await hrmsPool.end(); } catch {}
  }
  const isLocal = /localhost|127\.0\.0\.1/i.test(url);
  hrmsPool = new Pool({
    connectionString: url,
    ssl: isLocal ? false : { rejectUnauthorized: false },
    max: 4,
    idleTimeoutMillis: 15000,
    connectionTimeoutMillis: 8000
  });
  hrmsPoolUrl = url;
  return { pool: hrmsPool, sharedWithMain: false };
}

export async function hasAntBoxPeopleTables(pool) {
  try {
    const res = await pool.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name IN ('Employee', 'AttendanceRecord', 'AttendancePunch', 'LeaveRequest')
    `);
    const names = new Set(res.rows.map(r => r.table_name));
    return names.has("Employee") && names.has("AttendanceRecord");
  } catch {
    return false;
  }
}

export async function probeHrmsDatabase(db) {
  const resolved = await resolveHrmsPool(db);
  if (!resolved) return { connected: false, reason: "no_postgres_url" };
  const hasTables = await hasAntBoxPeopleTables(resolved.pool);
  if (!hasTables) return { connected: false, reason: "tables_not_found" };

  const empRes = await resolved.pool.query(`SELECT COUNT(*)::int AS cnt FROM public."Employee"`);
  const today = todayStartIST();
  const attRes = await resolved.pool.query(
    `SELECT COUNT(*)::int AS cnt FROM public."AttendanceRecord" WHERE "workDate" = $1`,
    [today]
  );
  return {
    connected: true,
    sharedWithMain: resolved.sharedWithMain,
    employeeCount: empRes.rows[0]?.cnt || 0,
    todayAttendanceCount: attRes.rows[0]?.cnt || 0
  };
}

// LIVE READ: Sync Attendance, Leave Balances, Leave Requests & Company Events from AntBox People PostgreSQL -> IMS
export async function syncFromAntBoxPeopleDb(db, { force = false } = {}) {
  const nowMs = Date.now();
  if (!force && nowMs - lastAutoSyncMs < 15000) {
    return { skipped: true, connected: true };
  }

  const resolved = await resolveHrmsPool(db);
  if (!resolved) return { connected: false, synced: 0 };

  const hasTables = await hasAntBoxPeopleTables(resolved.pool);
  if (!hasTables) return { connected: false, synced: 0 };

  const pool = resolved.pool;
  const today = todayStartIST();
  const year = today.getUTCFullYear();
  const workDateStr = today.toISOString().slice(0, 10);

  // Fetch all HRMS employees (including profilePhoto)
  const empRes = await pool.query(`
    SELECT id, email, "personalEmail", "employeeId", "firstName", "lastName", "workMode", status, "profilePhoto"
    FROM public."Employee"
  `);
  const empByEmail = new Map();
  for (const row of empRes.rows) {
    if (row.email) empByEmail.set(row.email.trim().toLowerCase(), row);
    if (row.personalEmail && !empByEmail.has(row.personalEmail.trim().toLowerCase())) {
      empByEmail.set(row.personalEmail.trim().toLowerCase(), row);
    }
  }
  if (!empByEmail.size) return { connected: true, synced: 0 };

  // Also extract Google OAuth profile photos from NextAuth Account.id_token if available
  const oauthPhotoByEmail = new Map();
  try {
    const accRes = await pool.query(`
      SELECT u.email AS user_email, e.email AS emp_email, a.id_token
      FROM public."Account" a
      JOIN public."User" u ON u.id = a."userId"
      LEFT JOIN public."Employee" e ON e."userId" = u.id
      WHERE a.provider = 'google' AND a.id_token IS NOT NULL AND a.id_token <> ''
    `);
    for (const r of accRes.rows) {
      try {
        const parts = String(r.id_token || "").split(".");
        if (parts.length < 2) continue;
        const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
        const pic = String(payload?.picture || "").replace(/=s\d+(-c)?$/i, "=s256-c");
        if (!pic) continue;
        if (r.user_email) oauthPhotoByEmail.set(r.user_email.trim().toLowerCase(), pic);
        if (r.emp_email) oauthPhotoByEmail.set(r.emp_email.trim().toLowerCase(), pic);
      } catch {}
    }
  } catch { /* optional */ }

  // Fetch today's attendance records + punches
  const attRes = await pool.query(`
    SELECT ar.id, ar."employeeId", ar."checkIn", ar."checkOut", ar."totalHours", ar.status,
           (
             SELECT ap."punchType"
             FROM public."AttendancePunch" ap
             WHERE ap."attendanceId" = ar.id
             ORDER BY ap."punchedAt" DESC
             LIMIT 1
           ) AS last_punch_type,
           (
             SELECT ap."punchedAt"
             FROM public."AttendancePunch" ap
             WHERE ap."attendanceId" = ar.id
             ORDER BY ap."punchedAt" DESC
             LIMIT 1
           ) AS last_punched_at
    FROM public."AttendanceRecord" ar
    WHERE ar."workDate" = $1
  `, [today]);
  const attByEmpId = new Map(attRes.rows.map(r => [r.employeeId, r]));

  // Fetch leave balances for current year
  const balByEmpId = new Map();
  try {
    const balRes = await pool.query(`
      SELECT lb."employeeId", lt.code, lt.name, lb.allocated, lb.used, lb.carryover
      FROM public."LeaveBalance" lb
      JOIN public."LeaveType" lt ON lt.id = lb."leaveTypeId"
      WHERE lb.year = $1
    `, [year]);
    for (const r of balRes.rows) {
      if (!balByEmpId.has(r.employeeId)) balByEmpId.set(r.employeeId, { paid: null, sick: null });
      const entry = balByEmpId.get(r.employeeId);
      const remaining = Math.max(0, Number(r.allocated || 0) + Number(r.carryover || 0) - Number(r.used || 0));
      const code = String(r.code || "").toUpperCase();
      if (code.includes("SICK") || code === "SL") entry.sick = Number(remaining.toFixed(1));
      else if (code.includes("PAID") || code === "PL" || code === "CL" || code === "EL") entry.paid = Number(remaining.toFixed(1));
    }
  } catch { /* optional table */ }

  // Fetch active / upcoming leave requests
  const leaveByEmpId = new Map();
  const approvedTodayEmpIds = new Set();
  try {
    const lvRes = await pool.query(`
      SELECT lr.id, lr."employeeId", lr."startDate", lr."endDate", lr.reason, lr.status, lt.code AS leave_code
      FROM public."LeaveRequest" lr
      JOIN public."LeaveType" lt ON lt.id = lr."leaveTypeId"
      WHERE lr."endDate" >= $1::date - INTERVAL '14 days'
        AND lr.status IN ('PENDING', 'APPROVED', 'REJECTED')
      ORDER BY lr."createdAt" DESC
      LIMIT 100
    `, [workDateStr]);
    for (const lv of lvRes.rows) {
      if (!leaveByEmpId.has(lv.employeeId)) leaveByEmpId.set(lv.employeeId, []);
      leaveByEmpId.get(lv.employeeId).push(lv);
      const start = new Date(lv.startDate);
      const end = new Date(lv.endDate);
      if (lv.status === "APPROVED" && lv.leave_code !== "WFH" && start <= today && end >= today) {
        approvedTodayEmpIds.add(lv.employeeId);
      }
    }
  } catch { /* optional */ }

  // Apply matches to IMS candidates & antbox_users
  const candidates = await db.all("SELECT id, email, avatar_url, hrms_status, clock_in, clock_out, shift_label, paid_leave_balance, sick_leave_balance FROM candidates");
  let matchedCount = 0;

  for (const cand of candidates) {
    const emailKey = String(cand.email || "").toLowerCase();
    const emp = empByEmail.get(emailKey);
    if (!emp) continue;
    matchedCount++;

    const att = attByEmpId.get(emp.id);
    const bal = balByEmpId.get(emp.id);
    const hrmsPhoto = String(emp.profilePhoto || "").trim() || oauthPhotoByEmail.get(emailKey) || "";
    const nextAvatarUrl = hrmsPhoto
      ? (/googleusercontent\.com/i.test(hrmsPhoto) ? hrmsPhoto.replace(/=s\d+(-c)?$/i, "=s256-c") : hrmsPhoto)
      : (cand.avatar_url || "");
    let nextStatus = "out";
    let clockIn = "";
    let clockOut = "";

    if (approvedTodayEmpIds.has(emp.id)) {
      nextStatus = "leave";
    } else if (att) {
      clockIn = formatISTTime(att.checkIn);
      clockOut = formatISTTime(att.checkOut);
      if (att.last_punch_type === "IN" || (att.checkIn && !att.checkOut)) {
        nextStatus = "in";
      } else {
        nextStatus = "out";
      }
    }

    const paidBal = bal?.paid != null ? bal.paid : cand.paid_leave_balance;
    const sickBal = bal?.sick != null ? bal.sick : cand.sick_leave_balance;

    await db.run(
      `UPDATE candidates
       SET hrms_status = ?, clock_in = ?, clock_out = ?,
           paid_leave_balance = ?, sick_leave_balance = ?,
           avatar_url = ?,
           hrms_user_id = ?, hrms_last_synced_at = datetime('now')
       WHERE id = ?`,
      nextStatus, clockIn, clockOut, paidBal, sickBal, nextAvatarUrl, emp.id, cand.id
    );

    await db.run(
      `INSERT INTO hrms_attendance_records
       (candidate_id, work_date, shift_label, status, clock_in, clock_out, elapsed_minutes, source, sync_status, external_ref, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'AntBox People', 'synced', ?, datetime('now'))
       ON CONFLICT(candidate_id, work_date) DO UPDATE SET
         status = excluded.status,
         clock_in = excluded.clock_in,
         clock_out = excluded.clock_out,
         elapsed_minutes = excluded.elapsed_minutes,
         source = 'AntBox People',
         sync_status = 'synced',
         external_ref = excluded.external_ref,
         updated_at = datetime('now')`,
      cand.id, workDateStr, cand.shift_label || "2:00 – 10:00 PM",
      nextStatus, clockIn, clockOut,
      att?.totalHours ? Math.round(Number(att.totalHours) * 60) : 0,
      att?.id || emp.id
    );

    // Mirror HRMS LeaveRequests into IMS leaves
    const empLeaves = leaveByEmpId.get(emp.id) || [];
    for (const lv of empLeaves) {
      const niceStart = formatShortDate(lv.startDate);
      const niceEnd = formatShortDate(lv.endDate);
      const dateStr = niceStart === niceEnd ? niceStart : `${niceStart}–${niceEnd}`;
      const mappedStatus = lv.status === "APPROVED" ? "Approved" : lv.status === "REJECTED" ? "Rejected" : "Pending";
      await db.run(
        `INSERT INTO leaves (id, candidate_id, dates, day_indices_json, reason, status, manager_checked, decided_by, source)
         VALUES (?, ?, ?, '[1]', ?, ?, 1, 'AntBox People', 'HRMS')
         ON CONFLICT(id) DO UPDATE SET status = excluded.status, dates = excluded.dates, reason = excluded.reason`,
        `hrms-${lv.id}`, cand.id, dateStr, lv.reason || "Leave via AntBox People", mappedStatus
      );
    }
  }

  // Also sync AntBox internal staff (Rohit, Ishita, Sukhman, Rahul)
  const staff = await db.all("SELECT id, email, avatar_url FROM antbox_users");
  for (const u of staff) {
    const emailKey = String(u.email || "").toLowerCase();
    const emp = empByEmail.get(emailKey);
    if (!emp) continue;
    const att = attByEmpId.get(emp.id);
    const hrmsPhoto = String(emp.profilePhoto || "").trim() || oauthPhotoByEmail.get(emailKey) || "";
    const nextAvatarUrl = hrmsPhoto
      ? (/googleusercontent\.com/i.test(hrmsPhoto) ? hrmsPhoto.replace(/=s\d+(-c)?$/i, "=s256-c") : hrmsPhoto)
      : (u.avatar_url || "");
    if (att) {
      const nextStatus = (att.last_punch_type === "IN" || (att.checkIn && !att.checkOut)) ? "in" : "out";
      await db.run(
        "UPDATE antbox_users SET status = ?, clock_in = ?, clock_out = ?, avatar_url = ? WHERE id = ?",
        nextStatus, formatISTTime(att.checkIn), formatISTTime(att.checkOut), nextAvatarUrl, u.id
      );
    } else if (nextAvatarUrl && nextAvatarUrl !== (u.avatar_url || "")) {
      await db.run("UPDATE antbox_users SET avatar_url = ? WHERE id = ?", nextAvatarUrl, u.id);
    }
  }

  // Update status banner
  const summary = `Live connected · ${matchedCount} team members synced with AntBox People`;
  await db.run(
    `UPDATE hrms_connection_config
     SET last_probe_at = datetime('now'),
         last_probe_status = 'connected_live',
         last_probe_detail = ?,
         last_sync_at = datetime('now'),
         last_sync_summary = ?
     WHERE id = 1`,
    summary, summary
  );

  lastAutoSyncMs = nowMs;
  return { connected: true, synced: matchedCount, summary };
}

// LIVE WRITE: Push IMS Clock In / Clock Out directly into AntBox People PostgreSQL (AttendanceRecord + AttendancePunch)
export async function pushClockToAntBoxPeopleDb(db, { email, status }) {
  const resolved = await resolveHrmsPool(db);
  if (!resolved) return { pushed: false, reason: "no_hrms_db" };
  const hasTables = await hasAntBoxPeopleTables(resolved.pool);
  if (!hasTables) return { pushed: false, reason: "tables_not_found" };

  const pool = resolved.pool;
  const empRes = await pool.query(
    `SELECT id, "employeeId", "firstName", "lastName" FROM public."Employee" WHERE LOWER(email) = LOWER($1) LIMIT 1`,
    [email]
  );
  const emp = empRes.rows[0];
  if (!emp) return { pushed: false, reason: "employee_not_found" };

  const workDate = todayStartIST();
  const now = new Date();
  const punchType = status === "in" ? "IN" : "OUT";
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    await client.query(`SELECT id FROM public."Employee" WHERE id = $1 FOR UPDATE`, [emp.id]);

    let recRes = await client.query(
      `SELECT id, "checkIn", "checkOut" FROM public."AttendanceRecord" WHERE "employeeId" = $1 AND "workDate" = $2`,
      [emp.id, workDate]
    );
    let recordId = recRes.rows[0]?.id;
    if (!recordId) {
      recordId = genId("imsatt");
      await client.query(
        `INSERT INTO public."AttendanceRecord" (id, "employeeId", "workDate", "checkIn", status, "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, $6, $6)`,
        [recordId, emp.id, workDate, punchType === "IN" ? now : null, punchType === "IN" ? "INCOMPLETE" : "PRESENT", now]
      );
    }

    const punchId = genId("imspunch");
    await client.query(
      `INSERT INTO public."AttendancePunch" (id, "attendanceId", "employeeId", "punchType", "punchedAt", location, device, "isAssumed", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4::"PunchType", $5, 'REMOTE', 'AntBox IMS', false, $5, $5)`,
      [punchId, recordId, emp.id, punchType, now]
    );

    const punchesRes = await client.query(
      `SELECT "punchType", "punchedAt" FROM public."AttendancePunch" WHERE "attendanceId" = $1 ORDER BY "punchedAt" ASC`,
      [recordId]
    );
    const punches = punchesRes.rows;
    let totalMs = 0;
    let openIn = null;
    for (const p of punches) {
      if (p.punchType === "IN") openIn = new Date(p.punchedAt);
      else if (openIn) {
        totalMs += new Date(p.punchedAt).getTime() - openIn.getTime();
        openIn = null;
      }
    }
    const totalHours = Math.round((totalMs / 3600000) * 100) / 100;
    const firstIn = punches.find(p => p.punchType === "IN")?.punchedAt || null;
    const lastOut = [...punches].reverse().find(p => p.punchType === "OUT")?.punchedAt || null;
    const isIncomplete = punches.at(-1)?.punchType === "IN";

    await client.query(
      `UPDATE public."AttendanceRecord"
       SET "checkIn" = $1, "checkOut" = $2, "totalHours" = $3, status = $4, "updatedAt" = $5
       WHERE id = $6`,
      [firstIn, isIncomplete ? null : lastOut, totalHours, isIncomplete ? "INCOMPLETE" : "PRESENT", now, recordId]
    );

    await client.query("COMMIT");
    return { pushed: true, recordId, punchId, punchType, totalHours };
  } catch (err) {
    try { await client.query("ROLLBACK"); } catch {}
    return { pushed: false, reason: err.message };
  } finally {
    client.release();
  }
}

// LIVE WRITE: Push Leave Request / Decision into AntBox People PostgreSQL
export async function pushLeaveToAntBoxPeopleDb(db, { email, startDate, endDate, reason }) {
  const resolved = await resolveHrmsPool(db);
  if (!resolved || !(await hasAntBoxPeopleTables(resolved.pool))) return { pushed: false };

  try {
    const empRes = await resolved.pool.query(
      `SELECT id FROM public."Employee" WHERE LOWER(email) = LOWER($1) LIMIT 1`,
      [email]
    );
    const emp = empRes.rows[0];
    if (!emp) return { pushed: false };

    const ltRes = await resolved.pool.query(
      `SELECT id FROM public."LeaveType" ORDER BY CASE WHEN UPPER(code) IN ('PAID','PL','CL') THEN 0 ELSE 1 END LIMIT 1`
    );
    const lt = ltRes.rows[0];
    if (!lt) return { pushed: false };

    const id = genId("imslv");
    const now = new Date();
    const sDate = new Date(startDate + "T00:00:00Z");
    const eDate = new Date((endDate || startDate) + "T00:00:00Z");
    const days = Math.max(1, Math.round((eDate - sDate) / 86400000) + 1);

    await resolved.pool.query(
      `INSERT INTO public."LeaveRequest" (id, "employeeId", "leaveTypeId", "startDate", "endDate", days, reason, status, "sickPaidDays", "sickLopDays", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'PENDING'::"LeaveStatus", 0, 0, $8, $8)`,
      [id, emp.id, lt.id, sDate, eDate, days, reason, now]
    );
    return { pushed: true, hrmsLeaveId: id };
  } catch {
    return { pushed: false };
  }
}

export async function updateLeaveInAntBoxPeopleDb(db, { leaveId, decision, approverEmail }) {
  if (!String(leaveId || "").startsWith("hrms-")) return { pushed: false };
  const resolved = await resolveHrmsPool(db);
  if (!resolved || !(await hasAntBoxPeopleTables(resolved.pool))) return { pushed: false };

  const realId = leaveId.replace(/^hrms-/, "");
  const mapped = decision === "Approved" ? "APPROVED" : "REJECTED";
  try {
    let approverId = null;
    if (approverEmail) {
      const aRes = await resolved.pool.query(
        `SELECT id FROM public."Employee" WHERE LOWER(email) = LOWER($1) LIMIT 1`,
        [approverEmail]
      );
      approverId = aRes.rows[0]?.id || null;
    }
    await resolved.pool.query(
      `UPDATE public."LeaveRequest"
       SET status = $1::"LeaveStatus", "approverId" = COALESCE($2, "approverId"), "approvedAt" = NOW(), "updatedAt" = NOW()
       WHERE id = $3`,
      [mapped, approverId, realId]
    );
    return { pushed: true };
  } catch {
    return { pushed: false };
  }
}
