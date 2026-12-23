import { attachScores, DEFAULT_QAPITA_STANDARDS } from "./scoring.mjs";

export function getAppState(db) {
  const rows = db.prepare("SELECT key, value FROM app_state").all();
  const map = Object.fromEntries(rows.map(r => [r.key, r.value]));
  return {
    currentWorkDate: map.current_work_date || "2026-12-23",
    masterSheetId: map.master_sheet_id || "1CELkILlj04aYJEK9NxNsSTEdzh1-JJCSIVFDIQ1W948",
    qapitaSheetId: map.qapita_sheet_id || "1cMWWSf7JjirQUxXWPwe0pZMDd7-ZZ31aMabWeymWIa4"
  };
}

export function fetchQapitaStandards(db) {
  const rows = db.prepare("SELECT * FROM qapita_standard_metrics ORDER BY sort_order, metric_key").all();
  if (!rows.length) return DEFAULT_QAPITA_STANDARDS;
  return rows.map(r => ({
    key: r.metric_key,
    label: r.label,
    standard: r.standard_value,
    weight: r.weight,
    sheetColumn: r.sheet_column
  }));
}

export function fetchQapitaDumps(db, limit = 20) {
  return db.prepare(`
    SELECT d.*, c.name AS candidate_name
    FROM qapita_metric_dumps d
    JOIN candidates c ON c.id = d.candidate_id
    ORDER BY d.id DESC
    LIMIT ?
  `).all(limit).map(r => ({
    id: r.id,
    candidateId: r.candidate_id,
    candidateName: r.candidate_name,
    dumpDate: r.dump_date,
    calls: r.calls,
    demos: r.demos,
    followups: r.followups,
    computedScore: r.computed_score,
    syncedToSheet: Boolean(r.synced_to_sheet),
    syncNote: r.sync_note || "",
    dumpedBy: r.dumped_by,
    createdAt: r.created_at
  }));
}

export function rolloverIncompleteTasks(db, targetDate = null) {
  const state = getAppState(db);
  const fromDate = state.currentWorkDate;
  let nextDate = targetDate;
  if (!nextDate) {
    const d = new Date(fromDate + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + 1);
    nextDate = d.toISOString().slice(0, 10);
  }
  if (nextDate <= fromDate) return { rolledCount: 0, fromDate, nextDate: fromDate };

  db.exec("BEGIN");
  try {
    const info = db.prepare(`
      UPDATE action_items
      SET work_date = ?, rolled_over_from = CASE WHEN rolled_over_from = '' THEN ? ELSE rolled_over_from END
      WHERE work_date <= ? AND status IN ('not_started', 'in_progress')
    `).run(nextDate, fromDate, fromDate);

    db.prepare("INSERT OR REPLACE INTO app_state (key, value) VALUES ('current_work_date', ?)").run(nextDate);
    db.exec("COMMIT");
    return { rolledCount: info.changes, fromDate, nextDate };
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function fetchAllCandidatesJoined(db) {
  const state = getAppState(db);
  const standards = fetchQapitaStandards(db);

  const rows = db.prepare(`
    SELECT
      c.id, c.emp_id, c.name, c.email, c.role, c.avatar_seed,
      c.hrms_status, c.clock_in, c.clock_out,
      c.shift_label, c.paid_leave_balance, c.sick_leave_balance, c.hrms_user_id, c.hrms_last_synced_at,
      c.weekly_score, c.monthly_score, c.trend_json,
      d.client_id, d.team_id, d.alias, d.client_email, d.iim_manager, d.cohort, d.calling_status,
      t.name AS team_name, t.manager_name,
      cl.model AS client_model, cl.head_name,
      u.name AS am_name,
      ar.sync_status AS att_sync_status, ar.elapsed_minutes AS att_elapsed_min
    FROM candidates c
    LEFT JOIN client_deployments d ON d.candidate_id = c.id
    LEFT JOIN client_teams t ON t.id = d.team_id
    LEFT JOIN clients cl ON cl.id = d.client_id
    LEFT JOIN antbox_users u ON u.id = cl.am_user_id
    LEFT JOIN hrms_attendance_records ar ON ar.candidate_id = c.id AND ar.work_date = ?
    ORDER BY c.id
  `).all(state.currentWorkDate);

  const tasksByCand = new Map();
  for (const t of db.prepare(
    "SELECT id, candidate_id, work_date, rolled_over_from, title, tag, status, manager_reviewed FROM action_items WHERE work_date = ? ORDER BY created_at, id"
  ).all(state.currentWorkDate)) {
    if (!tasksByCand.has(t.candidate_id)) tasksByCand.set(t.candidate_id, []);
    tasksByCand.get(t.candidate_id).push({
      id: t.id,
      text: t.title,
      tag: t.tag,
      status: t.status,
      done: t.status === "completed",
      workDate: t.work_date,
      rolledOverFrom: t.rolled_over_from || "",
      reviewed: Boolean(t.manager_reviewed)
    });
  }

  const metricsByCand = new Map();
  for (const m of db.prepare("SELECT * FROM qapita_metrics").all()) {
    metricsByCand.set(m.candidate_id, {
      calls: m.calls, calls_target: m.calls_target,
      demos: m.demos, demos_target: m.demos_target,
      followups: m.followups, followups_target: m.followups_target
    });
  }

  const calByCand = new Map();
  for (const ev of db.prepare("SELECT * FROM calendar_events ORDER BY start_time").all()) {
    if (!calByCand.has(ev.candidate_id)) calByCand.set(ev.candidate_id, []);
    calByCand.get(ev.candidate_id).push({
      id: ev.id, time: ev.start_time, end: ev.end_time, title: ev.title, host: ev.host, now: Boolean(ev.is_next)
    });
  }

  return rows.map(r => attachScores({
    id: r.id,
    empId: r.emp_id,
    name: r.name,
    email: r.email,
    role: r.role,
    av: r.avatar_seed,
    status: r.hrms_status,
    clockIn: r.clock_in || "",
    clockOut: r.clock_out || "",
    shiftLabel: r.shift_label || "2:00 – 10:00 PM",
    paidLeaveBalance: r.paid_leave_balance ?? 8.5,
    sickLeaveBalance: r.sick_leave_balance ?? 4.0,
    hrmsUserId: r.hrms_user_id || "",
    hrmsLastSyncedAt: r.hrms_last_synced_at || "",
    attendanceSyncStatus: r.att_sync_status || "synced",
    elapsedMinutes: r.att_elapsed_min || 0,
    weeklyScoreBase: r.weekly_score,
    monthlyScoreBase: r.monthly_score,
    trend: r.trend_json ? JSON.parse(r.trend_json) : null,
    client: r.client_id || null,
    clientModel: r.client_model || null,
    teamId: r.team_id || null,
    team: r.team_name || "AntBox Bench Pool",
    manager: r.manager_name || "Rohit",
    alias: r.alias || "",
    clientEmail: r.client_email || "",
    iimManager: r.iim_manager || "",
    head: r.head_name || "",
    amName: r.am_name || "Rohit",
    cohort: r.cohort || "",
    callingStatus: r.calling_status || "",
    actionItems: tasksByCand.get(r.id) || [],
    metrics: metricsByCand.get(r.id) || null,
    calendar: calByCand.get(r.id) || []
  }, standards));
}

export function fetchCandidateById(db, candidateId) {
  return fetchAllCandidatesJoined(db).find(c => c.id === candidateId) || null;
}

export function fetchClientsWithTeams(db) {
  const clients = db.prepare(`
    SELECT cl.*, u.name AS am_name
    FROM clients cl
    JOIN antbox_users u ON u.id = cl.am_user_id
    ORDER BY CASE cl.id WHEN 'Light' THEN 1 WHEN 'Qapita' THEN 2 ELSE 3 END
  `).all();

  const teams = db.prepare("SELECT * FROM client_teams ORDER BY sort_order, name").all();

  return clients.map(cl => ({
    id: cl.id,
    name: cl.name,
    model: cl.model,
    amUserId: cl.am_user_id,
    am: cl.am_name,
    head: cl.head_name,
    industry: cl.industry,
    sheetLastSync: cl.sheet_last_sync,
    leavePolicy: cl.leave_policy,
    toolAccessPolicy: cl.tool_access_policy,
    teams: teams.filter(t => t.client_id === cl.id).map(t => ({
      id: t.id, name: t.name, manager: t.manager_name, managerEmail: t.manager_email, seats: t.seats
    }))
  }));
}

export function fetchAntBoxUsers(db) {
  const users = db.prepare("SELECT * FROM antbox_users ORDER BY id").all();
  const clients = db.prepare("SELECT id, am_user_id FROM clients").all();
  return users.map(u => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    title: u.title,
    av: u.avatar_seed,
    status: u.status,
    clockIn: u.clock_in || "09:00",
    clockOut: u.clock_out || "",
    clientsManaged: u.role === "admin"
      ? clients.map(c => c.id)
      : clients.filter(c => c.am_user_id === u.id).map(c => c.id)
  }));
}
