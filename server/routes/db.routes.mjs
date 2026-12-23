import { fetchAllCandidatesJoined, fetchAntBoxUsers, getAppState } from "../queries.mjs";
import { HttpError } from "../router.mjs";

export function registerDbRoutes(router) {
  function requireAntBox(persona) {
    if (persona.dashboard !== "AntBox") {
      throw new HttpError(403, "Sheet DB Explorer is accessible only to Rohit (Admin) and AntBox Account Managers.");
    }
  }

  // Create a brand-new candidate in the master candidates table (unassigned bench pool)
  router.post("/api/db/candidates", ({ db, persona, body }) => {
    requireAntBox(persona);
    const name = String(body.name || "").trim();
    if (!name) throw new HttpError(400, "Candidate name is required.");
    const email = String(body.email || "").trim() ||
      (name.toLowerCase().replace(/[^a-z\s]/g, "").trim().replace(/\s+/g, ".") + "@theantbox.com");
    const role = String(body.role || "Candidate (AntBox Pool)").trim();
    const id = "cand-" + Date.now();
    const count = db.prepare("SELECT COUNT(*) AS cnt FROM candidates").get().cnt;
    const empId = String(body.empId || `ABX-${String(1001 + count)}`).trim();

    try {
      db.prepare(
        "INSERT INTO candidates (id, emp_id, name, email, role, avatar_seed, hrms_status, clock_in) VALUES (?, ?, ?, ?, ?, ?, 'in', '09:00')"
      ).run(id, empId, name, email, role, count % 18);
    } catch {
      throw new HttpError(409, "Candidate with that email or employee ID already exists.");
    }
    return { ok: true, id, empId, name, email };
  });

  // Deploy an unassigned bench candidate from candidates -> client_deployments
  router.post("/api/db/deploy", ({ db, persona, body }) => {
    requireAntBox(persona);
    const { candidateId, clientId, teamName, managerName, alias = "", iimManager = "" } = body;
    if (!candidateId || !clientId || !teamName) {
      throw new HttpError(400, "candidateId, clientId, and teamName are required.");
    }
    const cand = db.prepare("SELECT * FROM candidates WHERE id = ?").get(candidateId);
    if (!cand) throw new HttpError(404, "Candidate not found in candidates table.");
    const client = db.prepare("SELECT * FROM clients WHERE id = ?").get(clientId);
    if (!client) throw new HttpError(404, "Client not found.");

    const existingDep = db.prepare("SELECT id FROM client_deployments WHERE candidate_id = ?").get(candidateId);
    if (existingDep) throw new HttpError(409, "Candidate is already deployed to a client.");

    const state = getAppState(db);
    db.exec("BEGIN");
    try {
      let team = db.prepare("SELECT * FROM client_teams WHERE client_id = ? AND name = ?").get(clientId, teamName.trim());
      if (!team) {
        const teamId = `team-${clientId.toLowerCase()}-${Date.now()}`;
        const sortOrder = db.prepare("SELECT COUNT(*) AS cnt FROM client_teams WHERE client_id = ?").get(clientId).cnt + 1;
        db.prepare(
          "INSERT INTO client_teams (id, client_id, name, manager_name, seats, sort_order) VALUES (?, ?, ?, ?, 4, ?)"
        ).run(teamId, clientId, teamName.trim(), (managerName || "Manager").trim(), sortOrder);
        team = { id: teamId, name: teamName.trim(), manager_name: (managerName || "Manager").trim() };
      }

      const depId = `dep-${Date.now()}`;
      const cohort = clientId === "Qapita" ? "Cohort 3 — New" : "";
      const callingStatus = clientId === "Qapita" ? "Ramping" : "";
      db.prepare(
        "INSERT INTO client_deployments (id, candidate_id, client_id, team_id, alias, iim_manager, cohort, calling_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
      ).run(depId, candidateId, clientId, team.id, alias.trim(), iimManager.trim(), cohort, callingStatus);

      db.prepare("UPDATE candidates SET role = 'Intern' WHERE id = ?").run(candidateId);

      if (client.model === "Task-based") {
        db.prepare("UPDATE candidates SET weekly_score = 75, monthly_score = 75, trend_json = '[70,72,75,50]' WHERE id = ?").run(candidateId);
        db.prepare("INSERT OR REPLACE INTO action_items (id, candidate_id, work_date, rolled_over_from, title, tag, status, manager_reviewed) VALUES (?, ?, ?, '', ?, 'Onboarding', 'completed', 0)")
          .run(`${candidateId}-onb1`, candidateId, state.currentWorkDate, `Complete Day-1 ${client.name} onboarding brief`);
        db.prepare("INSERT OR REPLACE INTO action_items (id, candidate_id, work_date, rolled_over_from, title, tag, status, manager_reviewed) VALUES (?, ?, ?, '', ?, 'Ramp', 'in_progress', 0)")
          .run(`${candidateId}-onb2`, candidateId, state.currentWorkDate, `Shadow workflow with ${team.manager_name}`);
      } else if (client.model === "Target-based") {
        db.prepare("UPDATE candidates SET weekly_score = 60, monthly_score = 60, trend_json = '[55,58,60,60]' WHERE id = ?").run(candidateId);
        db.prepare("INSERT OR REPLACE INTO qapita_metrics (candidate_id, calls, demos, followups) VALUES (?, 25, 2, 14)").run(candidateId);
      }

      db.exec("COMMIT");
      return { ok: true, deploymentId: depId, candidateId, clientId, team: team.name };
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  });

  // Export any relational table as CSV
  router.get("/api/db/:table/export.csv", ({ db, persona, params, res }) => {
    requireAntBox(persona);
    const table = params.table;
    const all = fetchAllCandidatesJoined(db);
    const csvCell = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
    let lines = [];

    if (table === "Light") {
      lines = ["Alias,Real name,AntBox Email,Light Email,Team,Manager,IIM Manager,Head",
        ...all.filter(c => c.client === "Light").map(c => [c.alias, c.name, c.email, c.clientEmail, c.team, c.manager, c.iimManager, c.head].map(csvCell).join(","))];
    } else if (table === "Qapita") {
      lines = ["Name,Email,Role,Cohort,Calling status,Team,Manager",
        ...all.filter(c => c.client === "Qapita").map(c => [c.name, c.email, c.role, c.cohort, c.callingStatus, c.team, c.manager].map(csvCell).join(","))];
    } else if (table === "Kutlerri") {
      lines = ["Name,Team,Manager,IIM Manager,Head",
        ...all.filter(c => c.client === "Kutlerri").map(c => [c.name, c.team, c.manager, c.iimManager, c.head].map(csvCell).join(","))];
    } else if (table === "antbox_table") {
      const users = fetchAntBoxUsers(db);
      lines = ["ID,Name,Role,Managed Clients,Email",
        ...users.map(u => [u.id, u.name, u.title, u.clientsManaged.join("; "), u.email].map(csvCell).join(","))];
    } else {
      lines = ["Client,Emp ID,Name,Light Alias,AntBox Email,Light Email,Team,Manager,IIM Manager,Head,Status",
        ...all.map(c => [c.client || "AntBox Pool", c.empId, c.name, c.alias, c.email, c.clientEmail, c.team, c.manager, c.iimManager, c.head, c.status].map(csvCell).join(","))];
    }

    res.writeHead(200, {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="antbox-${table}.csv"`
    });
    res.end(lines.join("\n"));
  });
}
