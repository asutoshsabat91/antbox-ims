import { fetchAllCandidatesJoined, fetchAntBoxUsers, getAppState } from "../queries.mjs";
import { HttpError } from "../router.mjs";

export function registerDbRoutes(router) {
  function requireAntBox(persona) {
    if (persona.dashboard !== "AntBox") {
      throw new HttpError(403, "People Directory is available only to AntBox team members.");
    }
  }

  router.post("/api/db/candidates", async ({ db, persona, body }) => {
    requireAntBox(persona);
    const name = String(body.name || "").trim();
    if (!name) throw new HttpError(400, "Candidate name is required.");
    const email = String(body.email || "").trim() ||
      (name.toLowerCase().replace(/[^a-z\s]/g, "").trim().replace(/\s+/g, ".") + "@theantbox.com");
    const role = String(body.role || "Available Candidate").trim();
    const id = "cand-" + Date.now();
    const countRow = await db.get("SELECT COUNT(*) AS cnt FROM candidates");
    const count = Number(countRow?.cnt || 0);
    const empId = String(body.empId || `ABX-${String(1001 + count)}`).trim();

    try {
      await db.run(
        "INSERT INTO candidates (id, emp_id, name, email, role, avatar_seed, hrms_status, clock_in) VALUES (?, ?, ?, ?, ?, ?, 'in', '09:00')",
        id, empId, name, email, role, count % 18
      );
    } catch {
      throw new HttpError(409, "A team member with that email or ID already exists.");
    }
    return { ok: true, id, empId, name, email };
  });

  router.post("/api/db/deploy", async ({ db, persona, body }) => {
    requireAntBox(persona);
    const { candidateId, clientId, teamName, managerName, alias = "", iimManager = "" } = body;
    if (!candidateId || !clientId || !teamName) {
      throw new HttpError(400, "Candidate, client, and team name are required.");
    }
    const cand = await db.get("SELECT * FROM candidates WHERE id = ?", candidateId);
    if (!cand) throw new HttpError(404, "Candidate not found.");
    const client = await db.get("SELECT * FROM clients WHERE id = ?", clientId);
    if (!client) throw new HttpError(404, "Client not found.");

    const existingDep = await db.get("SELECT id FROM client_deployments WHERE candidate_id = ?", candidateId);
    if (existingDep) throw new HttpError(409, "This person is already assigned to a client.");

    const state = await getAppState(db);
    return db.transaction(async tx => {
      let team = await tx.get("SELECT * FROM client_teams WHERE client_id = ? AND name = ?", clientId, teamName.trim());
      if (!team) {
        const teamId = `team-${clientId.toLowerCase()}-${Date.now()}`;
        const cntRow = await tx.get("SELECT COUNT(*) AS cnt FROM client_teams WHERE client_id = ?", clientId);
        const sortOrder = Number(cntRow?.cnt || 0) + 1;
        await tx.run(
          "INSERT INTO client_teams (id, client_id, name, manager_name, seats, sort_order) VALUES (?, ?, ?, ?, 4, ?)",
          teamId, clientId, teamName.trim(), (managerName || "Manager").trim(), sortOrder
        );
        team = { id: teamId, name: teamName.trim(), manager_name: (managerName || "Manager").trim() };
      }

      const depId = `dep-${Date.now()}`;
      const cohort = clientId === "Qapita" ? "Cohort 3 — New" : "";
      const callingStatus = clientId === "Qapita" ? "Ramping" : "";
      await tx.run(
        "INSERT INTO client_deployments (id, candidate_id, client_id, team_id, alias, iim_manager, cohort, calling_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        depId, candidateId, clientId, team.id, alias.trim(), iimManager.trim(), cohort, callingStatus
      );

      await tx.run("UPDATE candidates SET role = 'Intern' WHERE id = ?", candidateId);

      if (client.model === "Task-based") {
        await tx.run("UPDATE candidates SET weekly_score = 75, monthly_score = 75, trend_json = '[70,72,75,50]' WHERE id = ?", candidateId);
        await tx.run(
          "INSERT INTO action_items (id, candidate_id, work_date, rolled_over_from, title, tag, status, manager_reviewed) VALUES (?, ?, ?, '', ?, 'Onboarding', 'completed', 0) ON CONFLICT(id) DO UPDATE SET status = excluded.status",
          `${candidateId}-onb1`, candidateId, state.currentWorkDate, `Complete Day-1 ${client.name} onboarding brief`
        );
        await tx.run(
          "INSERT INTO action_items (id, candidate_id, work_date, rolled_over_from, title, tag, status, manager_reviewed) VALUES (?, ?, ?, '', ?, 'Ramp', 'in_progress', 0) ON CONFLICT(id) DO UPDATE SET status = excluded.status",
          `${candidateId}-onb2`, candidateId, state.currentWorkDate, `Shadow workflow with ${team.manager_name}`
        );
      } else if (client.model === "Target-based") {
        await tx.run("UPDATE candidates SET weekly_score = 60, monthly_score = 60, trend_json = '[55,58,60,60]' WHERE id = ?", candidateId);
        await tx.run(
          "INSERT INTO qapita_metrics (candidate_id, calls, demos, followups) VALUES (?, 25, 2, 14) ON CONFLICT(candidate_id) DO UPDATE SET calls = 25, demos = 2, followups = 14",
          candidateId
        );
      }

      return { ok: true, deploymentId: depId, candidateId, clientId, team: team.name };
    });
  });

  router.get("/api/db/:table/export.csv", async ({ db, persona, params, res }) => {
    requireAntBox(persona);
    const table = params.table;
    const all = await fetchAllCandidatesJoined(db);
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
      const users = await fetchAntBoxUsers(db);
      lines = ["ID,Name,Role,Managed Clients,Email",
        ...users.map(u => [u.id, u.name, u.title, u.clientsManaged.join("; "), u.email].map(csvCell).join(","))];
    } else {
      lines = ["Client,Emp ID,Name,Light Alias,AntBox Email,Light Email,Team,Manager,IIM Manager,Head,Status",
        ...all.map(c => [c.client || "Available Pool", c.empId, c.name, c.alias, c.email, c.clientEmail, c.team, c.manager, c.iimManager, c.head, c.status].map(csvCell).join(","))];
    }

    res.writeHead(200, {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="antbox-${table}.csv"`
    });
    res.end(lines.join("\n"));
  });
}
