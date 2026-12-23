import { getTicketRecipients, canDirectRemoveCandidate } from "../auth.mjs";
import { fetchCandidateById, getAppState } from "../queries.mjs";
import { HttpError } from "../router.mjs";

export function registerTicketRoutes(router) {
  function nowHHMM() {
    return new Date().toTimeString().slice(0, 5);
  }

  // Create a ticket:
  // - Interns CAN raise tickets ONLY to Managers (Client Managers, AntBox AMs, Rohit). NEVER to another intern!
  // - Managers (Client & AntBox) CAN raise tickets to each other.
  router.post("/api/tickets", ({ db, persona, body }) => {
    const type = String(body.type || "General").trim();
    const subject = String(body.subject || "").trim();
    const to = String(body.to || "").trim();
    const note = String(body.note || "Raised via AntBox IMS.").trim();
    const clientId = body.clientId || persona.client || "Light";

    if (!subject || !to) throw new HttpError(400, "subject and to are required.");

    const allowedRecipients = getTicketRecipients(db, persona);
    if (!allowedRecipients.includes(to)) {
      throw new HttpError(
        403,
        persona.dashboard === "Candidate"
          ? "Interns cannot raise tickets to other interns; only to Client or AntBox managers."
          : "Tickets can only be sent to AntBox team or client managers (not interns)."
      );
    }

    const validTypes = persona.dashboard === "Candidate"
      ? ["Tool access", "General"]
      : ["New candidate", "Removal", "Replacement", "Tool access", "General"];
    if (!validTypes.includes(type)) throw new HttpError(400, `Invalid ticket type for ${persona.dashboard}.`);

    const count = db.prepare("SELECT COUNT(*) AS cnt FROM tickets").get().cnt;
    const id = `TK-${505 + count}`;
    const byRole = persona.dashboard === "Candidate" ? "candidate" : persona.dashboard === "AntBox" ? "antbox" : "manager";

    db.exec("BEGIN");
    try {
      db.prepare(`
        INSERT INTO tickets (id, type, subject, created_by, created_by_role, assigned_to, cc_to, client_id, status, priority, is_replacement, created_label)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Open', ?, ?, 'Just now')
      `).run(
        id, type, subject, persona.name, byRole, to,
        (type === "Removal" || type === "Replacement") ? "Rohit" : "",
        clientId,
        (type === "Replacement" || type === "Removal") ? "High" : "Normal",
        type === "Replacement" ? 1 : 0
      );

      db.prepare("INSERT INTO ticket_messages (ticket_id, author, message, time_label) VALUES (?, ?, ?, ?)")
        .run(id, persona.name, note, nowHHMM());
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    return { ok: true, id, to, type };
  });

  // Client Manager clicks Remove / Replace:
  // Does NOT remove the candidate! Automatically creates a ticket to Client's AntBox AM AND CC'd to Rohit (Admin).
  router.post("/api/candidates/:id/remove-replace", ({ db, persona, params, body }) => {
    if (persona.dashboard === "Candidate") {
      throw new HttpError(403, "Interns cannot request candidate removal or replacement.");
    }
    const cand = fetchCandidateById(db, params.id);
    if (!cand || !cand.client) throw new HttpError(404, "Deployed candidate not found.");
    const type = body.type === "Removal" ? "Removal" : "Replacement";
    const reason = String(body.reason || "Requested via candidate profile").trim();
    const count = db.prepare("SELECT COUNT(*) AS cnt FROM tickets").get().cnt;
    const id = `TK-${505 + count}`;
    const subject = `${type} Request: ${cand.name}${cand.alias ? ` (${cand.alias})` : ""} · ${cand.team}`;

    db.exec("BEGIN");
    try {
      db.prepare(`
        INSERT INTO tickets (id, type, subject, created_by, created_by_role, assigned_to, cc_to, client_id, target_candidate_id, status, priority, is_replacement, created_label)
        VALUES (?, ?, ?, ?, ?, ?, 'Rohit', ?, ?, 'Open', 'High', ?, 'Just now')
      `).run(
        id, type, subject, persona.name,
        persona.dashboard === "AntBox" ? "antbox" : "manager",
        cand.amName, cand.client, cand.id, type === "Replacement" ? 1 : 0
      );

      db.prepare("INSERT INTO ticket_messages (ticket_id, author, message, time_label) VALUES (?, ?, ?, ?)")
        .run(
          id, persona.name,
          `Removal/Replacement request routed to ${cand.amName} (AntBox AM) & Rohit (Admin). Candidate stays active until AntBox AM or Rohit executes removal. Reason: ${reason}`,
          nowHHMM()
        );
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    return { ok: true, id, assignedTo: cand.amName, ccTo: "Rohit", candidateStillDeployed: true, type };
  });

  // Direct Remove / Replace Execution — STRICTLY ONLY AntBox AM handling that client OR Rohit (Admin)!
  router.post("/api/candidates/:id/execute-remove", ({ db, persona, params, body }) => {
    const cand = fetchCandidateById(db, params.id);
    if (!cand || !cand.client) throw new HttpError(404, "Deployed candidate not found.");

    if (!canDirectRemoveCandidate(persona, cand)) {
      throw new HttpError(
        403,
        "Only Rohit (Admin) or the AntBox Account Manager handling this client has authority to remove or replace a candidate."
      );
    }

    const replacementId = body.replacementCandidateId || null;
    const reason = String(body.reason || "Executed by AntBox authority").trim();
    const origClientId = cand.client;
    const origTeamId = cand.teamId;
    const origClientModel = cand.clientModel;
    const origTeamName = cand.team;
    const state = getAppState(db);

    db.exec("BEGIN");
    try {
      // Remove candidate from client_deployments -> returns to AntBox bench pool (candidates table preserved)
      db.prepare("DELETE FROM client_deployments WHERE candidate_id = ?").run(cand.id);
      db.prepare("UPDATE candidates SET role = 'Candidate (AntBox Pool)' WHERE id = ?").run(cand.id);

      let replacedBy = null;
      if (replacementId) {
        const rep = db.prepare("SELECT * FROM candidates WHERE id = ?").get(replacementId);
        const repDep = db.prepare("SELECT id FROM client_deployments WHERE candidate_id = ?").get(replacementId);
        if (!rep) throw new HttpError(404, "Replacement candidate not found.");
        if (repDep) throw new HttpError(409, "Replacement candidate is already deployed.");

        db.prepare(`
          INSERT INTO client_deployments (id, candidate_id, client_id, team_id, alias, iim_manager, cohort, calling_status)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          `dep-${Date.now()}`, rep.id, origClientId, origTeamId,
          origClientId === "Light" ? rep.name.split(" ")[0] : "",
          cand.iimManager || "",
          origClientId === "Qapita" ? "Cohort 3 — New" : "",
          origClientId === "Qapita" ? "Ramping" : ""
        );
        db.prepare("UPDATE candidates SET role = 'Intern' WHERE id = ?").run(rep.id);
        if (origClientModel === "Task-based") {
          db.prepare("INSERT OR REPLACE INTO action_items (id, candidate_id, work_date, rolled_over_from, title, tag, status, manager_reviewed) VALUES (?, ?, ?, '', ?, 'Onboarding', 'in_progress', 0)")
            .run(`${rep.id}-rep1`, rep.id, state.currentWorkDate, `Handover & Day-1 onboarding for ${origTeamName}`);
        } else if (origClientModel === "Target-based") {
          db.prepare("INSERT OR REPLACE INTO qapita_metrics (candidate_id, calls, demos, followups) VALUES (?, 20, 2, 10)").run(rep.id);
        }
        replacedBy = rep.name;
      }

      // Auto-resolve any open Removal/Replacement tickets referencing this candidate
      const openTks = db.prepare(
        "SELECT id FROM tickets WHERE target_candidate_id = ? AND type IN ('Removal', 'Replacement') AND status != 'Resolved'"
      ).all(cand.id);
      for (const tk of openTks) {
        db.prepare("UPDATE tickets SET status = 'Resolved' WHERE id = ?").run(tk.id);
        db.prepare("INSERT INTO ticket_messages (ticket_id, author, message, time_label) VALUES (?, ?, ?, ?)")
          .run(
            tk.id, persona.name,
            replacedBy
              ? `Executed replacement: ${cand.name} moved to AntBox pool and replaced by ${replacedBy} in ${origClientId} · ${origTeamName}. (${reason})`
              : `Executed removal: ${cand.name} removed from ${origClientId} · ${origTeamName} and returned to AntBox bench pool. (${reason})`,
            nowHHMM()
          );
      }

      db.exec("COMMIT");
      return { ok: true, removedCandidateId: cand.id, removedFrom: origClientId, replacedBy, resolvedTickets: openTks.map(t => t.id) };
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  });

  // Reply to a ticket (interns can reply to their own tickets; managers can reply to any scoped ticket)
  router.post("/api/tickets/:id/reply", ({ db, persona, params, body }) => {
    const tk = db.prepare("SELECT * FROM tickets WHERE id = ?").get(params.id);
    if (!tk) throw new HttpError(404, "Ticket not found.");
    if (persona.dashboard === "Candidate" && tk.created_by !== persona.name) {
      throw new HttpError(403, "Interns can only reply to tickets they raised.");
    }
    const msg = String(body.message || "").trim();
    if (!msg) throw new HttpError(400, "Message is required.");
    db.prepare("INSERT INTO ticket_messages (ticket_id, author, message, time_label) VALUES (?, ?, ?, ?)")
      .run(params.id, persona.name, msg, nowHHMM());
    return { ok: true, id: params.id };
  });

  // Forward a ticket (Managers & AntBox ONLY; recipient must be AntBox or Client Manager)
  router.patch("/api/tickets/:id/forward", ({ db, persona, params, body }) => {
    if (persona.dashboard === "Candidate") throw new HttpError(403, "Only managers can forward tickets.");
    const tk = db.prepare("SELECT * FROM tickets WHERE id = ?").get(params.id);
    if (!tk) throw new HttpError(404, "Ticket not found.");
    const to = String(body.to || "").trim();
    if (!getTicketRecipients(db).includes(to)) {
      throw new HttpError(400, "Tickets can only be forwarded to AntBox team or client managers.");
    }
    const note = String(body.note || `Forwarded to ${to}`).trim();
    db.prepare("UPDATE tickets SET assigned_to = ?, status = 'Forwarded' WHERE id = ?").run(to, params.id);
    db.prepare("INSERT INTO ticket_messages (ticket_id, author, message, time_label) VALUES (?, ?, ?, ?)")
      .run(params.id, persona.name, note, nowHHMM());
    return { ok: true, id: params.id, assignedTo: to };
  });

  // Resolve a ticket (Managers & AntBox ONLY)
  router.patch("/api/tickets/:id/resolve", ({ db, persona, params }) => {
    if (persona.dashboard === "Candidate") throw new HttpError(403, "Only managers can resolve tickets.");
    const tk = db.prepare("SELECT * FROM tickets WHERE id = ?").get(params.id);
    if (!tk) throw new HttpError(404, "Ticket not found.");
    db.prepare("UPDATE tickets SET status = 'Resolved' WHERE id = ?").run(params.id);
    db.prepare("INSERT INTO ticket_messages (ticket_id, author, message, time_label) VALUES (?, ?, 'Marked as resolved.', ?)")
      .run(params.id, persona.name, nowHHMM());
    return { ok: true, id: params.id, status: "Resolved" };
  });
}
