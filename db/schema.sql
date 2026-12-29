PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

-- 0. Global App State (current business date for daily rollover, connected Google Sheet IDs)
CREATE TABLE IF NOT EXISTS app_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- 1. AntBox Internal Team (Rohit Admin & Account Managers)
CREATE TABLE IF NOT EXISTS antbox_users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('admin', 'account_manager')),
  title TEXT NOT NULL,
  avatar_seed INTEGER NOT NULL DEFAULT 12,
  avatar_url TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'in' CHECK (status IN ('in', 'leave', 'out')),
  clock_in TEXT DEFAULT '09:00',
  clock_out TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2. Client Companies (Light, Qapita, Kutlerri)
CREATE TABLE IF NOT EXISTS clients (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  model TEXT NOT NULL CHECK (model IN ('Task-based', 'Target-based', 'Internal Review')),
  am_user_id TEXT NOT NULL REFERENCES antbox_users(id),
  head_name TEXT NOT NULL,
  industry TEXT NOT NULL,
  sheet_last_sync TEXT,
  leave_policy TEXT NOT NULL,
  tool_access_policy TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 3. Teams / Capsules inside each Client
CREATE TABLE IF NOT EXISTS client_teams (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  manager_name TEXT NOT NULL,
  manager_email TEXT,
  manager_avatar_url TEXT DEFAULT '',
  seats INTEGER NOT NULL DEFAULT 5,
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE(client_id, name)
);

-- 4. Master Candidates Table (ALL AntBox candidates, synced with people.theantbox.com HRMS)
CREATE TABLE IF NOT EXISTS candidates (
  id TEXT PRIMARY KEY,
  emp_id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'Intern',
  avatar_seed INTEGER NOT NULL DEFAULT 0,
  avatar_url TEXT DEFAULT '',
  hrms_status TEXT NOT NULL DEFAULT 'in' CHECK (hrms_status IN ('in', 'leave', 'out')),
  clock_in TEXT DEFAULT '',
  clock_out TEXT DEFAULT '',
  shift_label TEXT DEFAULT '2:00 – 10:00 PM',
  paid_leave_balance REAL NOT NULL DEFAULT 8.5,
  sick_leave_balance REAL NOT NULL DEFAULT 4.0,
  hrms_user_id TEXT DEFAULT '',
  hrms_last_synced_at TEXT DEFAULT '',
  weekly_score INTEGER,
  monthly_score INTEGER,
  trend_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 5. Client Deployments (Maps candidates -> client + team + manager + alias + client_email + IIM manager + cohort)
CREATE TABLE IF NOT EXISTS client_deployments (
  id TEXT PRIMARY KEY,
  candidate_id TEXT NOT NULL UNIQUE REFERENCES candidates(id) ON DELETE CASCADE,
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  team_id TEXT NOT NULL REFERENCES client_teams(id) ON DELETE CASCADE,
  alias TEXT DEFAULT '',
  client_email TEXT DEFAULT '',
  iim_manager TEXT DEFAULT '',
  cohort TEXT DEFAULT '',
  calling_status TEXT DEFAULT '',
  deployed_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 6. Daily Action Items (Light — 3 states: not_started, in_progress, completed + auto next-day rollover)
CREATE TABLE IF NOT EXISTS action_items (
  id TEXT PRIMARY KEY,
  candidate_id TEXT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  work_date TEXT NOT NULL DEFAULT '2026-12-22',
  rolled_over_from TEXT DEFAULT '',
  title TEXT NOT NULL,
  tag TEXT NOT NULL DEFAULT 'Daily',
  status TEXT NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started', 'in_progress', 'completed')),
  manager_reviewed INTEGER NOT NULL DEFAULT 0 CHECK (manager_reviewed IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 7. Qapita Standard Metrics (shared sheet benchmarks) & Candidate Actual Values + Dump Audit Log
CREATE TABLE IF NOT EXISTS qapita_standard_metrics (
  metric_key TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  standard_value REAL NOT NULL,
  weight REAL NOT NULL,
  sheet_column TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS qapita_metrics (
  candidate_id TEXT PRIMARY KEY REFERENCES candidates(id) ON DELETE CASCADE,
  calls INTEGER NOT NULL DEFAULT 0,
  calls_target INTEGER NOT NULL DEFAULT 50,
  demos INTEGER NOT NULL DEFAULT 0,
  demos_target INTEGER NOT NULL DEFAULT 5,
  followups INTEGER NOT NULL DEFAULT 0,
  followups_target INTEGER NOT NULL DEFAULT 30,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS qapita_metric_dumps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  candidate_id TEXT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  dump_date TEXT NOT NULL,
  calls INTEGER NOT NULL DEFAULT 0,
  demos INTEGER NOT NULL DEFAULT 0,
  followups INTEGER NOT NULL DEFAULT 0,
  computed_score INTEGER NOT NULL DEFAULT 0,
  synced_to_sheet INTEGER NOT NULL DEFAULT 0 CHECK (synced_to_sheet IN (0, 1)),
  sync_note TEXT DEFAULT '',
  dumped_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 8. Google Calendar Meetings (Read-only per candidate)
CREATE TABLE IF NOT EXISTS calendar_events (
  id TEXT PRIMARY KEY,
  candidate_id TEXT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  title TEXT NOT NULL,
  host TEXT NOT NULL,
  is_next INTEGER NOT NULL DEFAULT 0 CHECK (is_next IN (0, 1))
);

-- 9. Candidate Leave Requests & History
CREATE TABLE IF NOT EXISTS leaves (
  id TEXT PRIMARY KEY,
  candidate_id TEXT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  dates TEXT NOT NULL,
  day_indices_json TEXT NOT NULL DEFAULT '[]',
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  manager_checked INTEGER NOT NULL DEFAULT 0 CHECK (manager_checked IN (0, 1)),
  decided_by TEXT DEFAULT '',
  source TEXT NOT NULL DEFAULT 'IMS' CHECK (source IN ('IMS', 'HRMS')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 9b. Manager Leaves (Visible to Managers & Rohit Admin ONLY — NEVER visible to interns)
CREATE TABLE IF NOT EXISTS manager_leaves (
  id TEXT PRIMARY KEY,
  manager_name TEXT NOT NULL,
  manager_role TEXT NOT NULL,
  client_id TEXT REFERENCES clients(id) ON DELETE SET NULL,
  dates TEXT NOT NULL,
  day_indices_json TEXT NOT NULL DEFAULT '[]',
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Approved' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 10. Tickets (Intern -> Managers, and Managers <-> Managers; NO Intern <-> Intern)
CREATE TABLE IF NOT EXISTS tickets (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('New candidate', 'Removal', 'Replacement', 'Tool access', 'General')),
  subject TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_by_role TEXT NOT NULL DEFAULT 'manager' CHECK (created_by_role IN ('candidate', 'manager', 'antbox')),
  assigned_to TEXT NOT NULL,
  cc_to TEXT DEFAULT '',
  client_id TEXT REFERENCES clients(id) ON DELETE SET NULL,
  target_candidate_id TEXT REFERENCES candidates(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'Forwarded', 'Resolved')),
  priority TEXT NOT NULL DEFAULT 'Normal' CHECK (priority IN ('Low', 'Normal', 'High')),
  is_replacement INTEGER NOT NULL DEFAULT 0 CHECK (is_replacement IN (0, 1)),
  created_label TEXT NOT NULL DEFAULT 'Just now',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ticket_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id TEXT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  author TEXT NOT NULL,
  message TEXT NOT NULL,
  time_label TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 11. Full-Fledged AntBox People HRMS Connector (https://people.theantbox.com/)
CREATE TABLE IF NOT EXISTS hrms_connection_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  base_url TEXT NOT NULL DEFAULT 'https://people.theantbox.com',
  auth_mode TEXT NOT NULL DEFAULT 'api_key' CHECK (auth_mode IN ('api_key', 'bearer', 'session_cookie', 'webhook_only')),
  api_key TEXT DEFAULT '',
  session_cookie TEXT DEFAULT '',
  webhook_secret TEXT NOT NULL DEFAULT 'antbox-hrms-webhook-secret',
  external_db_url TEXT DEFAULT '',
  employees_path TEXT NOT NULL DEFAULT '/api/ims-sync/employees',
  attendance_path TEXT NOT NULL DEFAULT '/api/ims-sync/attendance',
  clock_path TEXT NOT NULL DEFAULT '/api/ims-sync/clock',
  leaves_path TEXT NOT NULL DEFAULT '/api/ims-sync/leaves',
  auto_sync_enabled INTEGER NOT NULL DEFAULT 0 CHECK (auto_sync_enabled IN (0, 1)),
  poll_interval_sec INTEGER NOT NULL DEFAULT 60,
  last_probe_at TEXT DEFAULT '',
  last_probe_status TEXT DEFAULT 'not_tested',
  last_probe_detail TEXT DEFAULT 'Click Test Live Connection to probe https://people.theantbox.com/',
  last_sync_at TEXT DEFAULT '',
  last_sync_summary TEXT DEFAULT 'Ready for live HRMS sync'
);

CREATE TABLE IF NOT EXISTS hrms_attendance_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  candidate_id TEXT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  work_date TEXT NOT NULL,
  shift_label TEXT DEFAULT '2:00 – 10:00 PM',
  status TEXT NOT NULL CHECK (status IN ('in', 'out', 'leave')),
  clock_in TEXT DEFAULT '',
  clock_out TEXT DEFAULT '',
  elapsed_minutes INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'IMS',
  sync_status TEXT NOT NULL DEFAULT 'synced' CHECK (sync_status IN ('synced', 'queued_for_hrms', 'failed')),
  external_ref TEXT DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(candidate_id, work_date)
);

CREATE TABLE IF NOT EXISTS hrms_outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  candidate_id TEXT REFERENCES candidates(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  target_url TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'synced', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  synced_at TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS hrms_sync_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_code TEXT NOT NULL UNIQUE,
  candidate_id TEXT REFERENCES candidates(id) ON DELETE SET NULL,
  direction TEXT NOT NULL DEFAULT 'people.theantbox.com ↔ IMS',
  message TEXT NOT NULL,
  time_label TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Indexes for fast RBAC & dashboard queries
CREATE INDEX IF NOT EXISTS idx_deployments_client ON client_deployments(client_id);
CREATE INDEX IF NOT EXISTS idx_deployments_team ON client_deployments(team_id);
CREATE INDEX IF NOT EXISTS idx_action_items_candidate_date ON action_items(candidate_id, work_date);
CREATE INDEX IF NOT EXISTS idx_leaves_candidate ON leaves(candidate_id);
CREATE INDEX IF NOT EXISTS idx_tickets_client_status ON tickets(client_id, status);
CREATE INDEX IF NOT EXISTS idx_hrms_attendance_date ON hrms_attendance_records(work_date, candidate_id);
CREATE INDEX IF NOT EXISTS idx_hrms_outbox_status ON hrms_outbox(status);

-- Relational Views matching the 4 Excel / Google Sheet Workbook Tabs
CREATE VIEW IF NOT EXISTS v_all_teams AS
SELECT
  d.client_id AS client,
  c.id AS candidate_id,
  c.emp_id,
  c.name,
  d.alias AS light_alias,
  d.client_email AS light_email,
  t.name AS team,
  t.manager_name AS manager,
  d.iim_manager,
  cl.head_name AS head,
  c.email,
  c.role,
  d.calling_status,
  d.cohort,
  c.hrms_status
FROM client_deployments d
JOIN candidates c ON c.id = d.candidate_id
JOIN client_teams t ON t.id = d.team_id
JOIN clients cl ON cl.id = d.client_id;

CREATE VIEW IF NOT EXISTS v_light_table AS
SELECT light_alias AS alias, name AS real_name, email AS antbox_email, light_email, team, manager, iim_manager, head, candidate_id, hrms_status
FROM v_all_teams WHERE client = 'Light';

CREATE VIEW IF NOT EXISTS v_qapita_table AS
SELECT name, email, role, cohort, calling_status, team, manager, candidate_id, hrms_status
FROM v_all_teams WHERE client = 'Qapita';

CREATE VIEW IF NOT EXISTS v_kutlerri_table AS
SELECT name, team, manager, iim_manager, head, candidate_id, hrms_status
FROM v_all_teams WHERE client = 'Kutlerri';
