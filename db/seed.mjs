import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getDb, initSchema, closeDb, DEFAULT_DB_PATH } from "./database.mjs";

// [alias, name, team, manager, iimManager, head, antboxEmail, lightEmail]
const LIGHT_RAW = [
  ["Sydney","Shinjini Majumdar","CSM","Kristine","","Ron","shinjini.majumdar@theantbox.com","sydney.m@light.inc"],
  ["Sasha","Smriti Rajgopal","CSM","Kristine","","Ron","smriti.rajgopal@theantbox.com","sasha.r@light.inc"],
  ["Rosa","Rojalini Panda","CSM","Kristine","","Ron","rojalini.panda@theantbox.com","rosa.p@light.inc"],
  ["Pablo","Piyus Pattanaik","CSM","Kristine","","Ron","piyus.pattanaik@theantbox.com",""],
  ["Riley","Roshni Rai","CSM","Kristine","","Ron","roshni.rai@theantbox.com",""],
  ["Troy","Tanishq Choudhury","L&D / Knowledge Base","Kristine","","Ron","tanishq.choudhury@theantbox.com","troy.c@light.inc"],
  ["Scott","Sayantan Sahoo","L&D / Knowledge Base","Kristine","","Ron","sayantan.sahoo@theantbox.com","scott@light.inc"],
  ["Arlo","Aranya Dutta","L&D / Knowledge Base","Kristine","","Ron","aranya.dutta@theantbox.com","arlo@light.inc"],
  ["Bianca","Bhavya V Srivastava","L&D / Knowledge Base","Kristine","","Ron","bhavya.srivastava@theantbox.com",""],
  ["Philips P","Piyush Pandey","Implementation","Rasmus","Habib Koubaa","Ron","piyush.pandey@theantbox.com","philips.p@light.inc"],
  ["Aaron A","Sheikh Asif Arhaan","Implementation","Rasmus","Riko Pattni","Ron","sheikh.asif@theantbox.com","aaron.a@light.inc"],
  ["Sky D","Suhani Dwivedi","Implementation","Rasmus","Vlad Goga","Ron","suhani.dwivedi@theantbox.com","sky.d@light.inc"],
  ["Zac M","Md Zaid","Implementation","Rasmus","Ateeq Sheikh","Ron","md.zaid@theantbox.com","zac.m@light.in"],
  ["BREE","Bhumika Sahu","Implementation","Rasmus","Montelle Henry Mcdonald","Ron","bhumika.sahu@theantbox.com","bree.s@light.inc"],
  ["SUZIE","Shruthi Pasupathy","Implementation","Rasmus","","Ron","p.shruthi@theantbox.com","suzie.p@light.inc"],
  ["Luca","Swetabh Suman","ACE (Agentic Customer Engineer)","Tom","","Ron","swetabh.suman@theantbox.com",""],
  ["Hudson","Absar Ali","ACE (Agentic Customer Engineer)","Tom","","Ron","absar.ali@theantbox.com",""],
  ["Kai","Udayaditya Prabhat","ACE (Agentic Customer Engineer)","Tom","","Ron","udayaditya.prabhat@theantbox.com",""],
  ["Steve","Mohammad Zeeshan Ahmad","ACE (Agentic Customer Engineer)","Tom","","Ron","mohammad.zeeshan.ahmad@theantbox.com",""],
  ["Axel","Aayush Kumar Gupta","ACE (Agentic Customer Engineer)","Tom","","Ron","aayush.kumar.gupta@theantbox.com",""],
  ["Chloe","Sidhi Tripathy","PEA (Partner Enablement Associate)","Laura","","Ron","sidhi.tripathy@theantbox.com",""],
  ["Anthony Y","Ankur Yadav","Integration","Ryan","","Ron","ankur.yadav@theantbox.com","anthony.y@light.inc"],
  ["Sia K","Sreeja Konar","Integration","Ryan","","Ron","sreeja.konar@theantbox.com","sia.k@light.inc"],
  ["Shawn S","Shourya Singh","Integration","Ryan","","Ron","shourya.singh@theantbox.com","shawn.s@light.inc"],
  ["Ronnie S","Raunit Singh","Integration","Ryan","","Ron","raunit.singh@theantbox.com","ronnie.s@light.inc"],
  ["Berlin","Kunal Tripathi","Simulation","Amar","","Ron","kunal.tripathi@theantbox.com",""],
  ["Elliot","Sarthak Singh","Simulation","Amar","","Ron","sarthak.singh@theantbox.com",""],
  ["Erwin","Bishesh Patnaik","Simulation","Amar","","Ron","bishesh.patnaik@theantbox.com",""],
  ["Austin","Vitthal Krishna","Simulation","Amar","","Ron","vitthal.krishna@theantbox.com",""],
  ["Haze","Himangi Mahoto","OA (Operations Associate)","Fredrik","","Ron","himangi.mahoto@theantbox.com",""],
  ["Drew","Dhruv Mishra","OA (Operations Associate)","Fredrik","","Ron","dhruv.mishra@theantbox.com",""],
  ["Sam","Sambit Kumar Das","CSM","Kristine","","Ron","sambit.das@theantbox.com","sam.kd@light.inc"],
  ["IRIS","Ishika Verma","Implementation","Rasmus","","Ron","ishika.verma@theantbox.com","iris.v@light.inc"],
  ["ALEX","Ankit Kumar","Implementation","Rasmus","","Ron","ankit.kumar@theantbox.com","alex.k@light.inc"]
];

const QAPITA_RAW = [
  ["Arunima Mukhopadhyay","arunima.mukhopadhyay@theantbox.com","Intern","Active","Cohort 2 — Ramped"],
  ["Devjoyti Jana","devjoyti.jana@theantbox.com","Intern","Active","Cohort 2 — Ramped"],
  ["Divyanshu Ojha","divyanshu.ojha@theantbox.com","Intern","Active","Cohort 2 — Ramped"],
  ["Payal Majumdar","payal.majumdar@theantbox.com","Intern","Active","Cohort 2 — Ramped"],
  ["Swagat Nayak","swagat.nayak@theantbox.com","Intern","Active","Cohort 2 — Ramped"],
  ["Arkadeep Karmakar","arkadeep.karmakar@theantbox.com","Intern","Ramping","Cohort 3 — New"],
  ["Saswat Mahapatra","saswat.mahapatra@theantbox.com","Intern","Ramping","Cohort 3 — New"],
  ["Sudhansu Mohapatra","sudhansu.mohapatra@theantbox.com","Intern","Ramping","Cohort 3 — New"],
  ["Soumya Rautray","soumya.rautray@theantbox.com","Intern","Not started","Cohort 3 — New"],
  ["Monjita Sarkar","monjita.sarkar@theantbox.com","Intern","Not started","Cohort 3 — New"]
];

const SAMPLE_TASKS_BY_TEAM = {
  "CSM": ["Prepare QBR slide deck for enterprise accounts", "Follow up on 4 open onboarding tickets", "Log customer health notes in HubSpot"],
  "L&D / Knowledge Base": ["Update Light Help Center workflows", "Draft Loom walkthrough for invoice rules", "Audit outdated KB articles"],
  "Implementation": ["Configure multi-entity chart of accounts", "Validate ERP trial balance migration sheet", "Run UAT sign-off checklist with IIM Manager", "Document edge-case FX mapping rules"],
  "ACE (Agentic Customer Engineer)": ["Tune agentic prompt guardrails for AP triage", "Benchmark 20 test cases on staging", "Review customer edge-case telemetry"],
  "PEA (Partner Enablement Associate)": ["Update partner enablement playbook", "Track certification completions for 3 partners", "Prep co-marketing brief"],
  "Integration": ["Test webhook payload retry logic", "Verify NetSuite sync schema diff", "Document OAuth token refresh flow"],
  "Simulation": ["Run end-to-end sandbox demo data seed", "Validate multi-currency ledger simulation", "Clean up demo tenant presets"],
  "OA (Operations Associate)": ["Reconcile weekly ops tracker", "Audit SLA turnaround times across pods", "Update vendor access checklist"]
};

const CLOCK_TIMES = ["08:54","08:58","09:02","09:05","09:09","09:12","09:15","09:18","09:22","09:27","09:31"];
export const INITIAL_WORK_DATE = "2026-12-23";

const slugEmail = name =>
  name.toLowerCase().replace(/[^a-z\s]/g, "").trim().replace(/\s+/g, ".") + "@theantbox.com";

export function seedDatabase(dbPath = DEFAULT_DB_PATH, { reset = false } = {}) {
  if (reset) {
    closeDb();
    for (const suffix of ["", "-wal", "-shm"]) {
      const f = dbPath + suffix;
      if (fs.existsSync(f)) fs.unlinkSync(f);
    }
  }

  const db = getDb(dbPath);
  initSchema(db);

  const existing = db.prepare("SELECT COUNT(*) AS cnt FROM candidates").get().cnt;
  if (existing > 0 && !reset) {
    // Ensure hrms_connection_config singleton always exists
    db.prepare(`
      INSERT OR IGNORE INTO hrms_connection_config (id, base_url, api_key, session_cookie, webhook_secret, external_db_url)
      VALUES (1, ?, ?, ?, ?, ?)
    `).run(
      (process.env.HRMS_BASE_URL || "https://people.theantbox.com").replace(/\/+$/, ""),
      process.env.HRMS_API_KEY || "",
      process.env.HRMS_SESSION_COOKIE || "",
      process.env.HRMS_WEBHOOK_SECRET || "antbox-hrms-webhook-secret",
      process.env.HRMS_DATABASE_URL || ""
    );
    return { seeded: false, candidates: existing };
  }

  db.exec("BEGIN");
  try {
    // 0. App State & HRMS Connection Config
    const insState = db.prepare("INSERT OR REPLACE INTO app_state (key, value) VALUES (?, ?)");
    insState.run("current_work_date", INITIAL_WORK_DATE);
    insState.run("master_sheet_id", process.env.MASTER_TEAMS_SHEET_ID || "1L00IwzEeDb6m3dvnGTjyStt5f3RnjSZlTHKAGKZUun8");
    insState.run("qapita_sheet_id", process.env.QAPITA_METRICS_SHEET_ID || "1cMWWSf7JjirQUxXWPwe0pZMDd7-ZZ31aMabWeymWIa4");

    db.prepare(`
      INSERT OR REPLACE INTO hrms_connection_config
      (id, base_url, auth_mode, api_key, session_cookie, webhook_secret, external_db_url, employees_path, attendance_path, clock_path, leaves_path, auto_sync_enabled, poll_interval_sec, last_probe_status, last_probe_detail, last_sync_summary)
      VALUES (1, ?, 'api_key', ?, ?, ?, ?, '/api/ims-sync/employees', '/api/ims-sync/attendance', '/api/ims-sync/clock', '/api/ims-sync/leaves', 0, 60, 'ready', 'Configured for https://people.theantbox.com (AntBox People · Next.js + Auth.js)', '42 employees mapped by @theantbox.com email & Emp ID')
    `).run(
      (process.env.HRMS_BASE_URL || "https://people.theantbox.com").replace(/\/+$/, ""),
      process.env.HRMS_API_KEY || "",
      process.env.HRMS_SESSION_COOKIE || "",
      process.env.HRMS_WEBHOOK_SECRET || "antbox-hrms-webhook-secret",
      process.env.HRMS_DATABASE_URL || ""
    );

    // 1. AntBox Users (Rohit Admin + Account Managers)
    const insUser = db.prepare(
      "INSERT OR REPLACE INTO antbox_users (id, name, email, role, title, avatar_seed, status, clock_in, clock_out) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );
    insUser.run("abx-1", "Rohit", "rohit@theantbox.com", "admin", "Admin (AntBox Owner)", 12, "in", "08:50", "");
    insUser.run("abx-2", "Ishita Pattnaik", "ishita.pattnaik@theantbox.com", "account_manager", "Account Manager (Light)", 13, "in", "09:00", "");
    insUser.run("abx-3", "Neha Kapoor", "neha@theantbox.com", "account_manager", "Account Manager (Qapita)", 15, "in", "09:05", "");
    insUser.run("abx-4", "Rahul Sharma", "rahul@theantbox.com", "account_manager", "Account Manager (Kutlerri)", 14, "in", "09:10", "");

    // 2. Clients
    const insClient = db.prepare(
      "INSERT OR REPLACE INTO clients (id, name, model, am_user_id, head_name, industry, sheet_last_sync, leave_policy, tool_access_policy) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );
    insClient.run(
      "Light", "Light", "Task-based", "abx-2", "Ron", "AI Finance & ERP", null,
      "AntBox AM (Ishita Pattnaik) approves/rejects leave. Client Manager sees request read-only.",
      "Intern -> Manager or Client Manager -> AntBox AM tickets."
    );
    insClient.run(
      "Qapita", "Qapita", "Target-based", "abx-3", "Qapita Manager",
      "Equity & Cap-Table SaaS · Single Team / Single Manager", "Today, 09:00 AM",
      "Qapita Manager approves/rejects directly (AntBox not required).",
      "Intern -> Manager or Manager <-> AntBox AM tickets."
    );
    insClient.run(
      "Kutlerri", "Kutlerri", "Internal Review", "abx-4", "Kutlerri Head",
      "No IMS Score · Leave via people.theantbox.com · Tools Internal", null,
      "Intern emails manager -> applies on people.theantbox.com -> HR confirms -> shown in IMS.",
      "Handled internally by Kutlerri outside IMS."
    );

    // 3. Client Teams
    const insTeam = db.prepare(
      "INSERT OR REPLACE INTO client_teams (id, client_id, name, manager_name, manager_email, seats, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)"
    );
    const teamsDef = [
      ["team-light-csm", "Light", "CSM", "Kristine", "kristine@light.inc", 6, 1],
      ["team-light-ld", "Light", "L&D / Knowledge Base", "Kristine", "kristine@light.inc", 5, 2],
      ["team-light-impl", "Light", "Implementation", "Rasmus", "rasmus@light.inc", 7, 3],
      ["team-light-ace", "Light", "ACE (Agentic Customer Engineer)", "Tom", "tom@light.inc", 6, 4],
      ["team-light-pea", "Light", "PEA (Partner Enablement Associate)", "Laura", "laura@light.inc", 2, 5],
      ["team-light-int", "Light", "Integration", "Ryan", "ryan@light.inc", 5, 6],
      ["team-light-sim", "Light", "Simulation", "Amar", "amar@light.inc", 5, 7],
      ["team-light-oa", "Light", "OA (Operations Associate)", "Fredrik", "fredrik@light.inc", 3, 8],
      ["team-qapita-main", "Qapita", "Qapita Calling Team", "Qapita Manager", "manager@qapita.com", 12, 1],
      ["team-kutlerri-pod", "Kutlerri", "Kutlerri Launch Pod", "Kutlerri Manager", "manager@kutlerri.com", 3, 1]
    ];
    const teamIdByName = new Map();
    for (const row of teamsDef) {
      insTeam.run(...row);
      teamIdByName.set(`${row[1]}|${row[2]}`, row[0]);
    }

    // 3b. Qapita Standard Metrics (shared sheet standards)
    const insStd = db.prepare(
      "INSERT OR REPLACE INTO qapita_standard_metrics (metric_key, label, standard_value, weight, sheet_column, sort_order) VALUES (?, ?, ?, ?, ?, ?)"
    );
    insStd.run("calls", "Outbound Calls", 50, 0.40, "Col C", 1);
    insStd.run("demos", "Demos Booked", 5, 0.35, "Col D", 2);
    insStd.run("followups", "Follow-ups", 30, 0.25, "Col E", 3);

    // 4. Master Candidates + Deployments + Attendance Records + Tasks + Metrics + Calendar
    const insCand = db.prepare(`
      INSERT OR REPLACE INTO candidates
      (id, emp_id, name, email, role, avatar_seed, hrms_status, clock_in, clock_out, shift_label, paid_leave_balance, sick_leave_balance, hrms_user_id, hrms_last_synced_at, weekly_score, monthly_score, trend_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insDep = db.prepare(
      "INSERT OR REPLACE INTO client_deployments (id, candidate_id, client_id, team_id, alias, client_email, iim_manager, cohort, calling_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );
    const insAtt = db.prepare(`
      INSERT OR REPLACE INTO hrms_attendance_records
      (candidate_id, work_date, shift_label, status, clock_in, clock_out, elapsed_minutes, source, sync_status, external_ref)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'synced', ?)
    `);
    const insTask = db.prepare(
      "INSERT OR REPLACE INTO action_items (id, candidate_id, work_date, rolled_over_from, title, tag, status, manager_reviewed) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    );
    const insMetric = db.prepare(
      "INSERT OR REPLACE INTO qapita_metrics (candidate_id, calls, calls_target, demos, demos_target, followups, followups_target) VALUES (?, ?, 50, ?, 5, ?, 30)"
    );
    const insCal = db.prepare(
      "INSERT OR REPLACE INTO calendar_events (id, candidate_id, start_time, end_time, title, host, is_next) VALUES (?, ?, ?, ?, ?, ?, ?)"
    );

    // Unassigned AntBox Bench Candidate: Natasha
    insCand.run(
      "cand-natasha", "ABX-0001", "Natasha", "natasha@theantbox.com",
      "Candidate (AntBox Pool)", 11, "in", "09:00", "", "10:00 AM – 6:30 PM", 9.0, 4.0, "ppl_0001", INITIAL_WORK_DATE + " 09:00", null, null, null
    );
    insAtt.run("cand-natasha", INITIAL_WORK_DATE, "10:00 AM – 6:30 PM", "in", "09:00", "", 222, "AntBox People HRMS", "ppl_att_0001");

    // Light (34 interns) — Shift 2:00 – 10:00 PM (matching people.theantbox.com!)
    LIGHT_RAW.forEach(([alias, name, team, manager, iimManager, _head, antboxEmail, lightEmail], idx) => {
      const id = `cand-l-${idx + 1}`;
      const status = idx === 4 || idx === 17 ? "leave" : (idx === 14 || idx === 28 ? "out" : "in");
      const baseTasks = SAMPLE_TASKS_BY_TEAM[team] || SAMPLE_TASKS_BY_TEAM["CSM"];
      const doneCount = idx % 4 === 0 ? baseTasks.length : Math.max(1, baseTasks.length - 2);
      const daily = Math.round((doneCount / baseTasks.length) * 100);
      const trend = [Math.max(55, daily - 12), Math.max(60, daily - 5), Math.min(100, daily + 6), daily];
      const clkIn = status === "in" ? CLOCK_TIMES[idx % CLOCK_TIMES.length] : "";
      const clkOut = status === "out" ? "22:05 (prev)" : "";
      const paidBal = Number((8.5 - (idx % 3) * 0.5).toFixed(1));
      const sickBal = Number((4.0 - (idx % 2) * 0.5).toFixed(1));

      insCand.run(
        id, `ABX-L${101 + idx}`, name, antboxEmail || slugEmail(name), "Intern", idx % 18,
        status, clkIn, clkOut, "2:00 – 10:00 PM", paidBal, sickBal,
        `ppl_L${101 + idx}`, INITIAL_WORK_DATE + " " + (clkIn || "09:00"),
        Math.min(98, daily + 8), Math.min(96, daily + 4), JSON.stringify(trend)
      );
      insDep.run(
        `dep-l-${idx + 1}`, id, "Light", teamIdByName.get(`Light|${team}`),
        alias, lightEmail || "", iimManager, "", ""
      );
      insAtt.run(id, INITIAL_WORK_DATE, "2:00 – 10:00 PM", status, clkIn, clkOut, status === "in" ? 210 + (idx * 7) % 90 : 0, "AntBox People HRMS", `ppl_att_L${101 + idx}`);
      baseTasks.forEach((title, ti) => {
        let taskStatus = "not_started";
        if (ti < doneCount) taskStatus = "completed";
        else if (ti === doneCount) taskStatus = "in_progress";
        const rolledFrom = ti === 0 && idx % 3 === 0 ? "2026-12-22" : "";
        insTask.run(`${id}-t${ti}`, id, INITIAL_WORK_DATE, rolledFrom, title, team.split(" ")[0], taskStatus, ti === 0 ? 1 : 0);
      });
      insCal.run(`${id}-cal1`, id, "14:00", "14:20", `Light ${team.split(" ")[0]} Daily Stand-up`, manager, 0);
      insCal.run(`${id}-cal2`, id, "16:30", "17:15", iimManager ? `Implementation Sync w/ ${iimManager}` : `${team.split(" ")[0]} Sprint Review`, iimManager || manager, 1);
      insCal.run(`${id}-cal3`, id, "19:00", "19:30", "AntBox Proof-of-Work Check-in", "Ishita Pattnaik", 0);
    });

    // Qapita (10 interns — single team, single manager)
    QAPITA_RAW.forEach(([name, email, role, callingStatus, cohort], idx) => {
      const id = `cand-q-${idx + 1}`;
      const status = idx === 3 ? "leave" : (callingStatus === "Not started" && idx === 9 ? "out" : "in");
      const isRamped = cohort.includes("Cohort 2");
      const calls = callingStatus === "Not started" ? 0 : (isRamped ? 42 + ((idx * 3) % 10) : 28 + ((idx * 4) % 12));
      const demos = callingStatus === "Not started" ? 0 : (isRamped ? 4 + (idx % 3) : 2 + (idx % 2));
      const followups = callingStatus === "Not started" ? 0 : (isRamped ? 22 + ((idx * 3) % 9) : 15 + ((idx * 2) % 8));
      const wk = callingStatus === "Not started" ? 0 : (isRamped ? 86 + (idx % 9) : 68 + (idx % 10));
      const trend = callingStatus === "Not started" ? [0, 0, 0, 0] : [wk - 8, wk - 3, wk + 1, wk];
      const clkIn = status === "in" ? CLOCK_TIMES[(idx + 2) % CLOCK_TIMES.length] : "";
      const clkOut = status === "out" ? "Not clocked in" : "";

      insCand.run(
        id, `ABX-Q${201 + idx}`, name, email, role, (idx + 6) % 18,
        status, clkIn, clkOut, "9:30 AM – 6:30 PM", 8.0, 4.0,
        `ppl_Q${201 + idx}`, INITIAL_WORK_DATE + " " + (clkIn || "09:30"),
        wk, Math.max(0, wk - 2), JSON.stringify(trend)
      );
      insDep.run(
        `dep-q-${idx + 1}`, id, "Qapita", teamIdByName.get("Qapita|Qapita Calling Team"),
        "", "", "", cohort, callingStatus
      );
      insAtt.run(id, INITIAL_WORK_DATE, "9:30 AM – 6:30 PM", status, clkIn, clkOut, status === "in" ? 240 + idx * 11 : 0, "AntBox People HRMS", `ppl_att_Q${201 + idx}`);
      insMetric.run(id, calls, demos, followups);
      insCal.run(`${id}-cal1`, id, "09:30", "09:45", "Qapita Calling Pod Morning Blitz", "Qapita Manager", 0);
      insCal.run(`${id}-cal2`, id, "13:00", "13:30", "Cap-Table Discovery Call Review", "Qapita Manager", 1);
      insCal.run(`${id}-cal3`, id, "16:30", "17:00", "Daily Calling Metrics Sheet Sync", "Qapita Manager", 0);
    });

    // Seed initial Qapita dump log entry
    db.prepare(
      "INSERT INTO qapita_metric_dumps (candidate_id, dump_date, calls, demos, followups, computed_score, synced_to_sheet, sync_note, dumped_by) VALUES (?, ?, 42, 4, 22, 80, 1, 'Initial morning sheet sync', 'Qapita Manager')"
    ).run("cand-q-1", INITIAL_WORK_DATE);

    // 5. Candidate Leaves
    const insLeave = db.prepare(
      "INSERT OR REPLACE INTO leaves (id, candidate_id, dates, day_indices_json, reason, status, manager_checked, decided_by, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );
    insLeave.run("lv1", "cand-l-5", "22–23 Dec", "[0,1]", "University Semester Exams", "Approved", 1, "Ishita Pattnaik", "HRMS");
    insLeave.run("lv2", "cand-l-10", "26 Dec", "[4]", "Family travel", "Pending", 0, "", "IMS");
    insLeave.run("lv3", "cand-l-18", "23 Dec", "[1]", "Medical appointment", "Approved", 1, "Ishita Pattnaik", "HRMS");
    insLeave.run("lv4", "cand-q-4", "22–23 Dec", "[0,1]", "Family function", "Approved", 1, "Qapita Manager", "IMS");
    insLeave.run("lv5", "cand-q-1", "25 Dec", "[3]", "Personal leave", "Pending", 0, "", "IMS");
    insLeave.run("lv6", "cand-l-12", "24 Dec", "[2]", "College viva", "Approved", 1, "Ishita Pattnaik", "IMS");

    // 5b. Manager Leaves (Visible to Managers & Rohit ONLY — NEVER interns)
    const insMgrLeave = db.prepare(
      "INSERT OR REPLACE INTO manager_leaves (id, manager_name, manager_role, client_id, dates, day_indices_json, reason, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    );
    insMgrLeave.run("mlv1", "Kristine", "Light Manager (CSM & L&D)", "Light", "25 Dec", "[3]", "Christmas Holiday", "Approved");
    insMgrLeave.run("mlv2", "Rasmus", "Light Manager (Implementation)", "Light", "26 Dec", "[4]", "Annual Leave", "Approved");
    insMgrLeave.run("mlv3", "Ishita Pattnaik", "AntBox Account Manager (Light)", "Light", "24 Dec", "[2]", "Half-day personal", "Approved");

    // 6. Tickets (Intern -> Managers, and Managers <-> Managers; NO Intern <-> Intern)
    const insTk = db.prepare(
      "INSERT OR REPLACE INTO tickets (id, type, subject, created_by, created_by_role, assigned_to, cc_to, client_id, target_candidate_id, status, priority, is_replacement, created_label) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );
    const insMsg = db.prepare(
      "INSERT INTO ticket_messages (ticket_id, author, message, time_label) VALUES (?, ?, ?, ?)"
    );
    insTk.run("TK-501", "Tool access", "Light Staging Sandbox + Linear access for Philips P", "Piyush Pandey", "candidate", "Rasmus", "Ishita Pattnaik", "Light", "cand-l-10", "Open", "High", 0, "Today, 09:40");
    insMsg.run("TK-501", "Piyush Pandey", "Hi Rasmus, requesting staging sandbox & Linear credentials for Habib Koubaa's ERP implementation account.", "09:40");

    insTk.run("TK-502", "Tool access", "HubSpot Enterprise seat for Sydney (Shinjini Majumdar)", "Kristine", "manager", "Ishita Pattnaik", "", "Light", "cand-l-1", "Open", "High", 0, "Today, 09:20");
    insMsg.run("TK-502", "Kristine", "Sydney needs a HubSpot seat to log CSM QBR notes. Requesting AntBox AM provisioning.", "09:20");

    insTk.run("TK-503", "New candidate", "Start dialer onboarding for Cohort 3 (Soumya & Monjita)", "Qapita Manager", "manager", "Neha Kapoor", "Rohit", "Qapita", null, "Open", "High", 0, "Today, 09:05");
    insMsg.run("TK-503", "Qapita Manager", "Soumya Rautray & Monjita Sarkar are marked 'Not started' — please activate calling IDs.", "09:05");

    insTk.run("TK-504", "General", "Confirm Kutlerri first cohort deployment from AntBox bench", "Rohit", "antbox", "Rahul Sharma", "", "Kutlerri", "cand-natasha", "Forwarded", "Normal", 0, "Yesterday");
    insMsg.run("TK-504", "Rohit", "Kutlerri table is ready in DB. Confirm whether Natasha deploys here.", "Yesterday");

    // 7. Two-Way HRMS Sync Events (people.theantbox.com <-> IMS)
    const insSync = db.prepare(
      "INSERT OR REPLACE INTO hrms_sync_events (event_code, candidate_id, direction, message, time_label) VALUES (?, ?, ?, ?, ?)"
    );
    insSync.run("EVT-9908", "cand-l-1", "people.theantbox.com → IMS", "Shinjini Majumdar (Sydney · ABX-L101) started day on AntBox People · synced to IMS", "08:54");
    insSync.run("EVT-9910", "cand-l-10", "IMS → people.theantbox.com", "Piyush Pandey (Philips P · ABX-L110) started day in IMS · pushed to AntBox People", "09:05");
    insSync.run("EVT-9912", "cand-q-1", "people.theantbox.com → IMS", "Arunima Mukhopadhyay (ABX-Q201) started day on AntBox People · synced to IMS", "09:18");
    insSync.run("EVT-9914", "cand-l-31", "IMS → people.theantbox.com", "Dhruv Mishra (Drew · ABX-L131) started day in IMS · pushed to AntBox People", "09:31");

    db.exec("COMMIT");
    return { seeded: true, candidates: db.prepare("SELECT COUNT(*) AS cnt FROM candidates").get().cnt };
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const reset = process.argv.includes("--reset");
  const res = seedDatabase(DEFAULT_DB_PATH, { reset });
  console.log(`AntBox IMS DB ready at ${DEFAULT_DB_PATH} (seeded=${res.seeded}, candidates=${res.candidates})`);
}
