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
  ["Sudhanshu Mahapatra","sudhanshu.mohapatra@theantbox.com","Intern","Ramping","Cohort 3 — New"],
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

export async function seedDatabase(dbPath = DEFAULT_DB_PATH, { reset = false } = {}) {
  let db = getDb(dbPath);

  if (reset) {
    if (db.engine === "postgres") {
      // ONLY drops the isolated `ims` schema — NEVER touches AntBox People HRMS tables in `public`!
      await db.exec("DROP SCHEMA IF EXISTS ims CASCADE; CREATE SCHEMA ims;");
    } else {
      await closeDb();
      for (const suffix of ["", "-wal", "-shm"]) {
        const f = dbPath + suffix;
        if (fs.existsSync(f)) fs.unlinkSync(f);
      }
      db = getDb(dbPath);
    }
  }

  await initSchema(db);

  const existingRow = await db.get("SELECT COUNT(*) AS cnt FROM candidates");
  const existing = Number(existingRow?.cnt || 0);
  if (existing > 0 && !reset) {
    await db.run(
      `INSERT INTO hrms_connection_config (id, base_url, api_key, session_cookie, webhook_secret, external_db_url)
       VALUES (1, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO NOTHING`,
      (process.env.HRMS_BASE_URL || "https://people.theantbox.com").replace(/\/+$/, ""),
      process.env.HRMS_API_TOKEN || process.env.HRMS_API_KEY || "",
      process.env.HRMS_SESSION_COOKIE || "",
      process.env.HRMS_WEBHOOK_SECRET || "antbox-hrms-webhook-secret",
      process.env.HRMS_DATABASE_URL || ""
    );
    return { seeded: false, candidates: existing, engine: db.engine };
  }

  await db.transaction(async tx => {
    // 0. App State & AntBox People Connection Config
    const upsertState = (k, v) => tx.run(
      "INSERT INTO app_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      k, v
    );
    await upsertState("current_work_date", INITIAL_WORK_DATE);
    await upsertState("master_sheet_id", process.env.MASTER_TEAMS_SHEET_ID || "1CELkILlj04aYJEK9NxNsSTEdzh1-JJCSIVFDIQ1W948");
    await upsertState("qapita_sheet_id", process.env.QAPITA_METRICS_SHEET_ID || "1cMWWSf7JjirQUxXWPwe0pZMDd7-ZZ31aMabWeymWIa4");

    await tx.run(
      `INSERT INTO hrms_connection_config
       (id, base_url, auth_mode, api_key, session_cookie, webhook_secret, external_db_url, employees_path, attendance_path, clock_path, leaves_path, auto_sync_enabled, poll_interval_sec, last_probe_status, last_probe_detail, last_sync_summary)
       VALUES (1, ?, 'bearer', ?, ?, ?, ?, '/api/gas/employees', '/api/ims-sync/attendance', '/api/ims-sync/clock', '/api/ims-sync/leaves', 0, 60, 'ready', 'Ready to sync with AntBox People (people.theantbox.com)', '45 team members mapped by work email')
       ON CONFLICT(id) DO UPDATE SET base_url = excluded.base_url`,
      (process.env.HRMS_BASE_URL || "https://people.theantbox.com").replace(/\/+$/, ""),
      process.env.HRMS_API_TOKEN || process.env.HRMS_API_KEY || "",
      process.env.HRMS_SESSION_COOKIE || "",
      process.env.HRMS_WEBHOOK_SECRET || "antbox-hrms-webhook-secret",
      process.env.HRMS_DATABASE_URL || ""
    );

    // 1. AntBox Users (Rohit Admin + Separate Account Managers)
    const users = [
      ["abx-1", "Rohit", "rohit@theantbox.com", "admin", "Admin (AntBox Owner)", 12, "in", "08:50", ""],
      ["abx-2", "Ishita Pattnaik", "ishita.pattnaik@theantbox.com", "account_manager", "Account Manager (Light)", 13, "in", "09:00", ""],
      ["abx-3", "Sukhman", "sukhman@theantbox.com", "account_manager", "Account Manager (Qapita)", 15, "in", "09:05", ""],
      ["abx-4", "Rahul Sharma", "rahul@theantbox.com", "account_manager", "Account Manager (Kutlerri)", 14, "in", "09:10", ""]
    ];
    for (const u of users) {
      await tx.run(
        `INSERT INTO antbox_users (id, name, email, role, title, avatar_seed, status, clock_in, clock_out)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET name = excluded.name, email = excluded.email, title = excluded.title`,
        ...u
      );
    }

    // 2. Clients
    const clients = [
      [
        "Light", "Light", "Task-based", "abx-2", "Ron", "AI Finance & ERP", null,
        "Ishita Pattnaik (AntBox AM) approves or declines leave requests. Light managers can view status.",
        "Team members raise requests to managers; managers coordinate with AntBox."
      ],
      [
        "Qapita", "Qapita", "Target-based", "abx-3", "Qapita Manager",
        "Equity & Cap-Table SaaS · Single Team", "Today, 09:00 AM",
        "Qapita Manager approves or declines leave requests directly.",
        "Team members raise requests to managers; managers coordinate with AntBox."
      ],
      [
        "Kutlerri", "Kutlerri", "Internal Review", "abx-4", "Kutlerri Head",
        "Internal Review · Leave via AntBox People", null,
        "Intern emails manager, applies on AntBox People, and approved time off appears here.",
        "Managed directly by Kutlerri."
      ]
    ];
    for (const cl of clients) {
      await tx.run(
        `INSERT INTO clients (id, name, model, am_user_id, head_name, industry, sheet_last_sync, leave_policy, tool_access_policy)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET am_user_id = excluded.am_user_id, head_name = excluded.head_name`,
        ...cl
      );
    }

    // 3. Client Teams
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
      await tx.run(
        `INSERT INTO client_teams (id, client_id, name, manager_name, manager_email, seats, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET manager_name = excluded.manager_name, manager_email = excluded.manager_email`,
        ...row
      );
      teamIdByName.set(`${row[1]}|${row[2]}`, row[0]);
    }

    // 3b. Qapita Standard Benchmarks
    const stds = [
      ["calls", "Outbound Calls", 50, 0.40, "Col C", 1],
      ["demos", "Demos Booked", 5, 0.35, "Col D", 2],
      ["followups", "Follow-ups", 30, 0.25, "Col E", 3]
    ];
    for (const s of stds) {
      await tx.run(
        `INSERT INTO qapita_standard_metrics (metric_key, label, standard_value, weight, sheet_column, sort_order)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(metric_key) DO UPDATE SET standard_value = excluded.standard_value, weight = excluded.weight`,
        ...s
      );
    }

    // 4. Unassigned AntBox Bench Candidate: Natasha
    await tx.run(
      `INSERT INTO candidates
       (id, emp_id, name, email, role, avatar_seed, hrms_status, clock_in, clock_out, shift_label, paid_leave_balance, sick_leave_balance, hrms_user_id, hrms_last_synced_at, weekly_score, monthly_score, trend_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO NOTHING`,
      "cand-natasha", "ABX-0001", "Natasha", "natasha@theantbox.com",
      "Available Candidate", 11, "in", "09:00", "", "10:00 AM – 6:30 PM", 9.0, 4.0, "ppl_0001", INITIAL_WORK_DATE + " 09:00", null, null, null
    );
    await tx.run(
      `INSERT INTO hrms_attendance_records
       (candidate_id, work_date, shift_label, status, clock_in, clock_out, elapsed_minutes, source, sync_status, external_ref)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'synced', ?)
       ON CONFLICT(candidate_id, work_date) DO NOTHING`,
      "cand-natasha", INITIAL_WORK_DATE, "10:00 AM – 6:30 PM", "in", "09:00", "", 222, "AntBox People", "ppl_att_0001"
    );

    // Light (34 interns)
    for (let idx = 0; idx < LIGHT_RAW.length; idx++) {
      const [alias, name, team, manager, iimManager, _head, antboxEmail, lightEmail] = LIGHT_RAW[idx];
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

      await tx.run(
        `INSERT INTO candidates
         (id, emp_id, name, email, role, avatar_seed, hrms_status, clock_in, clock_out, shift_label, paid_leave_balance, sick_leave_balance, hrms_user_id, hrms_last_synced_at, weekly_score, monthly_score, trend_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO NOTHING`,
        id, `ABX-L${101 + idx}`, name, antboxEmail || slugEmail(name), "Intern", idx % 18,
        status, clkIn, clkOut, "2:00 – 10:00 PM", paidBal, sickBal,
        `ppl_L${101 + idx}`, INITIAL_WORK_DATE + " " + (clkIn || "09:00"),
        Math.min(98, daily + 8), Math.min(96, daily + 4), JSON.stringify(trend)
      );
      await tx.run(
        `INSERT INTO client_deployments (id, candidate_id, client_id, team_id, alias, client_email, iim_manager, cohort, calling_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO NOTHING`,
        `dep-l-${idx + 1}`, id, "Light", teamIdByName.get(`Light|${team}`),
        alias, lightEmail || "", iimManager, "", ""
      );
      await tx.run(
        `INSERT INTO hrms_attendance_records
         (candidate_id, work_date, shift_label, status, clock_in, clock_out, elapsed_minutes, source, sync_status, external_ref)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'synced', ?)
         ON CONFLICT(candidate_id, work_date) DO NOTHING`,
        id, INITIAL_WORK_DATE, "2:00 – 10:00 PM", status, clkIn, clkOut, status === "in" ? 210 + (idx * 7) % 90 : 0, "AntBox People", `ppl_att_L${101 + idx}`
      );
      for (let ti = 0; ti < baseTasks.length; ti++) {
        let taskStatus = "not_started";
        if (ti < doneCount) taskStatus = "completed";
        else if (ti === doneCount) taskStatus = "in_progress";
        const rolledFrom = ti === 0 && idx % 3 === 0 ? "2026-12-22" : "";
        await tx.run(
          `INSERT INTO action_items (id, candidate_id, work_date, rolled_over_from, title, tag, status, manager_reviewed)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO NOTHING`,
          `${id}-t${ti}`, id, INITIAL_WORK_DATE, rolledFrom, baseTasks[ti], team.split(" ")[0], taskStatus, ti === 0 ? 1 : 0
        );
      }
      await tx.run("INSERT INTO calendar_events (id, candidate_id, start_time, end_time, title, host, is_next) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING", `${id}-cal1`, id, "14:00", "14:20", `Light ${team.split(" ")[0]} Daily Stand-up`, manager, 0);
      await tx.run("INSERT INTO calendar_events (id, candidate_id, start_time, end_time, title, host, is_next) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING", `${id}-cal2`, id, "16:30", "17:15", iimManager ? `Implementation Sync w/ ${iimManager}` : `${team.split(" ")[0]} Sprint Review`, iimManager || manager, 1);
      await tx.run("INSERT INTO calendar_events (id, candidate_id, start_time, end_time, title, host, is_next) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING", `${id}-cal3`, id, "19:00", "19:30", "AntBox Daily Check-in", "Ishita Pattnaik", 0);
    }

    // Qapita (10 interns)
    for (let idx = 0; idx < QAPITA_RAW.length; idx++) {
      const [name, email, role, callingStatus, cohort] = QAPITA_RAW[idx];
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

      await tx.run(
        `INSERT INTO candidates
         (id, emp_id, name, email, role, avatar_seed, hrms_status, clock_in, clock_out, shift_label, paid_leave_balance, sick_leave_balance, hrms_user_id, hrms_last_synced_at, weekly_score, monthly_score, trend_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO NOTHING`,
        id, `ABX-Q${201 + idx}`, name, email, role, (idx + 6) % 18,
        status, clkIn, clkOut, "9:30 AM – 6:30 PM", 8.0, 4.0,
        `ppl_Q${201 + idx}`, INITIAL_WORK_DATE + " " + (clkIn || "09:30"),
        wk, Math.max(0, wk - 2), JSON.stringify(trend)
      );
      await tx.run(
        `INSERT INTO client_deployments (id, candidate_id, client_id, team_id, alias, client_email, iim_manager, cohort, calling_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO NOTHING`,
        `dep-q-${idx + 1}`, id, "Qapita", teamIdByName.get("Qapita|Qapita Calling Team"),
        "", "", "", cohort, callingStatus
      );
      await tx.run(
        `INSERT INTO hrms_attendance_records
         (candidate_id, work_date, shift_label, status, clock_in, clock_out, elapsed_minutes, source, sync_status, external_ref)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'synced', ?)
         ON CONFLICT(candidate_id, work_date) DO NOTHING`,
        id, INITIAL_WORK_DATE, "9:30 AM – 6:30 PM", status, clkIn, clkOut, status === "in" ? 240 + idx * 11 : 0, "AntBox People", `ppl_att_Q${201 + idx}`
      );
      await tx.run(
        `INSERT INTO qapita_metrics (candidate_id, calls, calls_target, demos, demos_target, followups, followups_target)
         VALUES (?, ?, 50, ?, 5, ?, 30)
         ON CONFLICT(candidate_id) DO NOTHING`,
        id, calls, demos, followups
      );
      await tx.run("INSERT INTO calendar_events (id, candidate_id, start_time, end_time, title, host, is_next) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING", `${id}-cal1`, id, "09:30", "09:45", "Qapita Calling Pod Morning Blitz", "Qapita Manager", 0);
      await tx.run("INSERT INTO calendar_events (id, candidate_id, start_time, end_time, title, host, is_next) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING", `${id}-cal2`, id, "13:00", "13:30", "Cap-Table Discovery Call Review", "Qapita Manager", 1);
      await tx.run("INSERT INTO calendar_events (id, candidate_id, start_time, end_time, title, host, is_next) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING", `${id}-cal3`, id, "16:30", "17:00", "Daily Performance Sync", "Qapita Manager", 0);
    }

    await tx.run(
      "INSERT INTO qapita_metric_dumps (candidate_id, dump_date, calls, demos, followups, computed_score, synced_to_sheet, sync_note, dumped_by) VALUES (?, ?, 42, 4, 22, 80, 1, 'Initial morning update', 'Qapita Manager')",
      "cand-q-1", INITIAL_WORK_DATE
    );

    // 5. Candidate Leaves
    const leaves = [
      ["lv1", "cand-l-5", "22–23 Dec", "[0,1]", "University Semester Exams", "Approved", 1, "Ishita Pattnaik", "HRMS"],
      ["lv2", "cand-l-10", "26 Dec", "[4]", "Family travel", "Pending", 0, "", "IMS"],
      ["lv3", "cand-l-18", "23 Dec", "[1]", "Medical appointment", "Approved", 1, "Ishita Pattnaik", "HRMS"],
      ["lv4", "cand-q-4", "22–23 Dec", "[0,1]", "Family function", "Approved", 1, "Qapita Manager", "IMS"],
      ["lv5", "cand-q-1", "25 Dec", "[3]", "Personal leave", "Pending", 0, "", "IMS"],
      ["lv6", "cand-l-12", "24 Dec", "[2]", "College viva", "Approved", 1, "Ishita Pattnaik", "IMS"]
    ];
    for (const lv of leaves) {
      await tx.run(
        "INSERT INTO leaves (id, candidate_id, dates, day_indices_json, reason, status, manager_checked, decided_by, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING",
        ...lv
      );
    }

    // 5b. Manager Leaves
    const mgrLeaves = [
      ["mlv1", "Kristine", "Light Manager (CSM & L&D)", "Light", "25 Dec", "[3]", "Christmas Holiday", "Approved"],
      ["mlv2", "Rasmus", "Light Manager (Implementation)", "Light", "26 Dec", "[4]", "Annual Leave", "Approved"],
      ["mlv3", "Ishita Pattnaik", "AntBox Account Manager (Light)", "Light", "24 Dec", "[2]", "Half-day personal", "Approved"]
    ];
    for (const ml of mgrLeaves) {
      await tx.run(
        "INSERT INTO manager_leaves (id, manager_name, manager_role, client_id, dates, day_indices_json, reason, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING",
        ...ml
      );
    }

    // 6. Tickets
    const tks = [
      ["TK-501", "Tool access", "Light Staging Sandbox + Linear access for Philips P", "Piyush Pandey", "candidate", "Rasmus", "Ishita Pattnaik", "Light", "cand-l-10", "Open", "High", 0, "Today, 09:40"],
      ["TK-502", "Tool access", "HubSpot Enterprise seat for Sydney (Shinjini Majumdar)", "Kristine", "manager", "Ishita Pattnaik", "", "Light", "cand-l-1", "Open", "High", 0, "Today, 09:20"],
      ["TK-503", "New candidate", "Start dialer onboarding for Cohort 3 (Soumya & Monjita)", "Qapita Manager", "manager", "Sukhman", "Rohit", "Qapita", null, "Open", "High", 0, "Today, 09:05"],
      ["TK-504", "General", "Confirm Kutlerri first cohort assignment from Available Pool", "Rohit", "antbox", "Rahul Sharma", "", "Kutlerri", "cand-natasha", "Forwarded", "Normal", 0, "Yesterday"]
    ];
    for (const tk of tks) {
      await tx.run(
        "INSERT INTO tickets (id, type, subject, created_by, created_by_role, assigned_to, cc_to, client_id, target_candidate_id, status, priority, is_replacement, created_label) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING",
        ...tk
      );
    }
    const msgs = [
      ["TK-501", "Piyush Pandey", "Hi Rasmus, requesting staging sandbox & Linear access for Habib Koubaa's ERP implementation account.", "09:40"],
      ["TK-502", "Kristine", "Sydney needs a HubSpot seat to log CSM QBR notes. Requesting AntBox AM provisioning.", "09:20"],
      ["TK-503", "Qapita Manager", "Soumya Rautray & Monjita Sarkar are marked 'Not started' — please activate calling IDs.", "09:05"],
      ["TK-504", "Rohit", "Kutlerri workspace is ready. Confirm whether Natasha should be assigned here.", "Yesterday"]
    ];
    for (const m of msgs) {
      await tx.run("INSERT INTO ticket_messages (ticket_id, author, message, time_label) VALUES (?, ?, ?, ?)", ...m);
    }

    // 7. Attendance Sync Activity Log
    const events = [
      ["EVT-9908", "cand-l-1", "AntBox People → IMS", "Shinjini Majumdar (Sydney) started her day on AntBox People", "08:54"],
      ["EVT-9910", "cand-l-10", "IMS → AntBox People", "Piyush Pandey (Philips P) started his day in AntBox IMS", "09:05"],
      ["EVT-9912", "cand-q-1", "AntBox People → IMS", "Arunima Mukhopadhyay started her day on AntBox People", "09:18"],
      ["EVT-9914", "cand-l-31", "IMS → AntBox People", "Dhruv Mishra (Drew) started his day in AntBox IMS", "09:31"]
    ];
    for (const ev of events) {
      await tx.run(
        "INSERT INTO hrms_sync_events (event_code, candidate_id, direction, message, time_label) VALUES (?, ?, ?, ?, ?) ON CONFLICT(event_code) DO NOTHING",
        ...ev
      );
    }
  });

  const finalCnt = Number((await db.get("SELECT COUNT(*) AS cnt FROM candidates"))?.cnt || 0);
  return { seeded: true, candidates: finalCnt, engine: db.engine };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const reset = process.argv.includes("--reset");
  const res = await seedDatabase(DEFAULT_DB_PATH, { reset });
  console.log(`AntBox IMS ready (engine=${res.engine}, seeded=${res.seeded}, candidates=${res.candidates})`);
  await closeDb();
}
