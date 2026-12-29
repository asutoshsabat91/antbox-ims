import { getTicketRecipients, canDirectRemoveCandidate } from "../auth.mjs";
import { fetchCandidateById, getAppState } from "../queries.mjs";
import { HttpError } from "../router.mjs";

export function registerTicketRoutes(router) {
  function nowHHMM() {
    return new Date().toTimeString().slice(0, 5);
  }

  router.post("/api/tickets", async ({ db, persona, body }) => {
    const type = String(body.type || "General").trim();
    const subject = String(body.subject || "").trim();
    const to = String(body.to || "").trim();
    const note = String(body.note || "Submitted via AntBox IMS.").trim();
    const clientId = body.clientId || persona.client || "Light";

    if (!subject || !to) throw new HttpError(400, "Subject and recipient are required.");

    const allowedRecipients = await getTicketRecipients(db, persona);
    if (!allowedRecipients.includes(to)) {
      throw new HttpError(
        403,
        persona.dashboard === "Candidate"
          ? "Interns can send requests only to their Client Manager or AntBox Manager."
          : "Requests can only be sent to managers or the AntBox team."
      );
    }

    const validTypes = persona.dashboard === "Candidate"
      ? ["Tool access", "General"]
      : ["New candidate", "Removal", "Replacement", "Tool access", "General"];
    if (!validTypes.includes(type)) throw new HttpError(400, `Invalid request type.`);

    const cntRow = await db.get("SELECT COUNT(*) AS cnt FROM tickets");
    const count = Number(cntRow?.cnt || 0);
    const id = `TK-${505 + count}`;
    const byRole = persona.dashboard === "Candidate" ? "candidate" : persona.dashboard === "AntBox" ? "antbox" : "manager";

    await db.transaction(async tx => {
      await tx.run(`
        INSERT INTO tickets (id, type, subject, created_by, created_by_role, assigned_to, cc_to, client_id, status, priority, is_replacement, created_label)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Open', ?, ?, 'Just now')
      `,
        id, type, subject, persona.name, byRole, to,
        (type === "Removal" || type === "Replacement") ? "Rohit" : "",
        clientId,
        (type === "Replacement" || type === "Removal") ? "High" : "Normal",
        type === "Replacement" ? 1 : 0
      );

      await tx.run(
        "INSERT INTO ticket_messages (ticket_id, author, message, time_label) VALUES (?, ?, ?, ?)",
        id, persona.name, note, nowHHMM()
      );
    });

    return { ok: true, id, to, type };
  });

  router.post("/api/candidates/:id/remove-replace", async ({ db, persona, params, body }) => {
    if (persona.dashboard === "Candidate") {
      throw new HttpError(403, "Interns cannot submit removal or replacement requests.");
    }
    const cand = await fetchCandidateById(db, params.id);
    if (!cand || !cand.client) throw new HttpError(404, "Team member not found.");
    const type = body.type === "Removal" ? "Removal" : "Replacement";
    const reason = String(body.reason || "Requested from member profile").trim();
    const cntRow = await db.get("SELECT COUNT(*) AS cnt FROM tickets");
    const count = Number(cntRow?.cnt || 0);
    const id = `TK-${505 + count}`;
    const subject = `${type} Request: ${cand.name}${cand.alias ? ` (${cand.alias})` : ""} · ${cand.team}`;

    await db.transaction(async tx => {
      await tx.run(`
        INSERT INTO tickets (id, type, subject, created_by, created_by_role, assigned_to, cc_to, client_id, target_candidate_id, status, priority, is_replacement, created_label)
        VALUES (?, ?, ?, ?, ?, ?, 'Rohit', ?, ?, 'Open', 'High', ?, 'Just now')
      `,
        id, type, subject, persona.name,
        persona.dashboard === "AntBox" ? "antbox" : "manager",
        cand.amName, cand.client, cand.id, type === "Replacement" ? 1 : 0
      );

      await tx.run(
        "INSERT INTO ticket_messages (ticket_id, author, message, time_label) VALUES (?, ?, ?, ?)",
        id, persona.name,
        `Sent to ${cand.amName} (Account Manager) & Rohit (Admin). ${cand.name} remains active until AntBox confirms the change. Reason: ${reason}`,
        nowHHMM()
      );
    });

    return { ok: true, id, assignedTo: cand.amName, ccTo: "Rohit", candidateStillDeployed: true, type };
  });

  router.post("/api/candidates/:id/execute-remove", async ({ db, persona, params, body }) => {
    const cand = await fetchCandidateById(db, params.id);
    if (!cand || !cand.client) throw new HttpError(404, "Team member not found.");

    if (!canDirectRemoveCandidate(persona, cand)) {
      throw new HttpError(
        403,
        "Only Rohit (Admin) or the AntBox Account Manager for this client can confirm a removal or replacement."
      );
    }

    const replacementId = body.replacementCandidateId || null;
    const reason = String(body.reason || "Confirmed by AntBox").trim();
    const origClientId = cand.client;
    const origTeamId = cand.teamId;
    const origClientModel = cand.clientModel;
    const origTeamName = cand.team;
    const state = await getAppState(db);

    return db.transaction(async tx => {
      await tx.run("DELETE FROM client_deployments WHERE candidate_id = ?", cand.id);
      await tx.run("UPDATE candidates SET role = 'Available Candidate' WHERE id = ?", cand.id);

      let replacedBy = null;
      if (replacementId) {
        const rep = await tx.get("SELECT * FROM candidates WHERE id = ?", replacementId);
        const repDep = await tx.get("SELECT id FROM client_deployments WHERE candidate_id = ?", replacementId);
        if (!rep) throw new HttpError(404, "Replacement candidate not found.");
        if (repDep) throw new HttpError(409, "Selected candidate is already assigned to a client.");

        await tx.run(`
          INSERT INTO client_deployments (id, candidate_id, client_id, team_id, alias, iim_manager, cohort, calling_status)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `,
          `dep-${Date.now()}`, rep.id, origClientId, origTeamId,
          origClientId === "Light" ? rep.name.split(" ")[0] : "",
          cand.iimManager || "",
          origClientId === "Qapita" ? "Cohort 3 — New" : "",
          origClientId === "Qapita" ? "Ramping" : ""
        );
        await tx.run("UPDATE candidates SET role = 'Intern' WHERE id = ?", rep.id);
        if (origClientModel === "Task-based") {
          await tx.run(
            "INSERT INTO action_items (id, candidate_id, work_date, rolled_over_from, title, tag, status, manager_reviewed) VALUES (?, ?, ?, '', ?, 'Onboarding', 'in_progress', 0) ON CONFLICT(id) DO UPDATE SET status = excluded.status",
            `${rep.id}-rep1`, rep.id, state.currentWorkDate, `Handover & Day-1 onboarding for ${origTeamName}`
          );
        } else if (origClientModel === "Target-based") {
          await tx.run(
            "INSERT INTO qapita_metrics (candidate_id, calls, demos, followups) VALUES (?, 20, 2, 10) ON CONFLICT(candidate_id) DO UPDATE SET calls = 20, demos = 2, followups = 10",
            rep.id
          );
        }
        replacedBy = rep.name;
      }

      const openTks = await tx.all(
        "SELECT id FROM tickets WHERE target_candidate_id = ? AND type IN ('Removal', 'Replacement') AND status != 'Resolved'",
        cand.id
      );
      for (const tk of openTks) {
        await tx.run("UPDATE tickets SET status = 'Resolved' WHERE id = ?", tk.id);
        await tx.run(
          "INSERT INTO ticket_messages (ticket_id, author, message, time_label) VALUES (?, ?, ?, ?)",
          tk.id, persona.name,
          replacedBy
            ? `Completed replacement: ${cand.name} returned to Available Pool and replaced by ${replacedBy} in ${origClientId} · ${origTeamName}. (${reason})`
            : `Completed removal: ${cand.name} moved from ${origClientId} · ${origTeamName} back to Available Pool. (${reason})`,
          nowHHMM()
        );
      }

      return { ok: true, removedCandidateId: cand.id, removedFrom: origClientId, replacedBy, resolvedTickets: openTks.map(t => t.id) };
    });
  });

  router.post("/api/tickets/:id/reply", async ({ db, persona, params, body }) => {
    const tk = await db.get("SELECT * FROM tickets WHERE id = ?", params.id);
    if (!tk) throw new HttpError(404, "Request not found.");
    if (persona.dashboard === "Candidate" && tk.created_by !== persona.name) {
      throw new HttpError(403, "You can only reply to your own requests.");
    }
    const msg = String(body.message || "").trim();
    if (!msg) throw new HttpError(400, "Please write a message.");
    await db.run(
      "INSERT INTO ticket_messages (ticket_id, author, message, time_label) VALUES (?, ?, ?, ?)",
      params.id, persona.name, msg, nowHHMM()
    );
    return { ok: true, id: params.id };
  });

  router.patch("/api/tickets/:id/forward", async ({ db, persona, params, body }) => {
    if (persona.dashboard === "Candidate") throw new HttpError(403, "Only managers can forward requests.");
    const tk = await db.get("SELECT * FROM tickets WHERE id = ?", params.id);
    if (!tk) throw new HttpError(404, "Request not found.");
    const to = String(body.to || "").trim();
    const allowed = await getTicketRecipients(db);
    if (!allowed.includes(to)) {
      throw new HttpError(400, "Requests can only be forwarded to managers or the AntBox team.");
    }
    const note = String(body.note || `Forwarded to ${to}`).trim();
    await db.run("UPDATE tickets SET assigned_to = ?, status = 'Forwarded' WHERE id = ?", to, params.id);
    await db.run(
      "INSERT INTO ticket_messages (ticket_id, author, message, time_label) VALUES (?, ?, ?, ?)",
      params.id, persona.name, note, nowHHMM()
    );
    return { ok: true, id: params.id, assignedTo: to };
  });

  router.patch("/api/tickets/:id/resolve", async ({ db, persona, params }) => {
    if (persona.dashboard === "Candidate") throw new HttpError(403, "Only managers can resolve requests.");
    const tk = await db.get("SELECT * FROM tickets WHERE id = ?", params.id);
    if (!tk) throw new HttpError(404, "Request not found.");
    await db.run("UPDATE tickets SET status = 'Resolved' WHERE id = ?", params.id);
    await db.run(
      "INSERT INTO ticket_messages (ticket_id, author, message, time_label) VALUES (?, ?, 'Marked as resolved.', ?)",
      params.id, persona.name, nowHHMM()
    );
    return { ok: true, id: params.id, status: "Resolved" };
  });
}
