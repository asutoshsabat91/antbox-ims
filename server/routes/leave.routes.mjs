import { canSeeCandidateFull, canApproveLeave } from "../auth.mjs";
import { fetchCandidateById } from "../queries.mjs";
import { pushLeaveToAntBoxPeopleDb, updateLeaveInAntBoxPeopleDb } from "../hrms-db-bridge.mjs";
import { HttpError } from "../router.mjs";

export function registerLeaveRoutes(router) {
  router.post("/api/leaves", async ({ db, persona, body }) => {
    if (persona.dashboard !== "Candidate") throw new HttpError(403, "Only team members can submit leave applications here.");
    const cand = await fetchCandidateById(db, persona.candidateId);
    if (!cand || !cand.client) throw new HttpError(400, "Candidate is not assigned to a client yet.");
    if (cand.client === "Kutlerri") {
      throw new HttpError(400, "Kutlerri interns apply for time off on AntBox People after manager approval.");
    }

    const rawDate = String(body.date || "").trim();
    const reason = String(body.reason || "").trim();
    if (!rawDate || !reason) throw new HttpError(400, "Please choose a date and enter a reason.");

    const parsed = new Date(rawDate + "T00:00:00");
    const niceDate = Number.isNaN(parsed.getTime())
      ? rawDate
      : parsed.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });

    // Also push live to AntBox People PostgreSQL if connected
    const hrmsPush = await pushLeaveToAntBoxPeopleDb(db, {
      email: cand.email,
      startDate: rawDate,
      endDate: rawDate,
      reason
    }).catch(() => ({ pushed: false }));

    const id = hrmsPush?.hrmsLeaveId ? `hrms-${hrmsPush.hrmsLeaveId}` : `lv-${Date.now()}`;
    await db.run(
      "INSERT INTO leaves (id, candidate_id, dates, day_indices_json, reason, status, manager_checked, source) VALUES (?, ?, ?, '[4]', ?, 'Pending', 0, ?) ON CONFLICT(id) DO NOTHING",
      id, cand.id, niceDate, reason, hrmsPush?.pushed ? "HRMS" : "IMS"
    );

    return {
      ok: true,
      id,
      dates: niceDate,
      syncedToHrms: Boolean(hrmsPush?.pushed),
      routedTo: cand.clientModel === "Task-based" ? cand.amName : cand.manager
    };
  });

  router.patch("/api/leaves/:id/manager-check", async ({ db, persona, params }) => {
    if (persona.dashboard === "Candidate") throw new HttpError(403, "Only managers can mark confirmation.");
    const lv = await db.get("SELECT * FROM leaves WHERE id = ?", params.id);
    if (!lv) throw new HttpError(404, "Leave request not found.");
    const cand = await fetchCandidateById(db, lv.candidate_id);
    if (!canSeeCandidateFull(persona, cand)) throw new HttpError(403, "Not authorized for this leave request.");

    await db.run("UPDATE leaves SET manager_checked = 1 WHERE id = ?", params.id);
    return { ok: true, id: params.id, managerChecked: true };
  });

  router.patch("/api/leaves/:id/decision", async ({ db, persona, params, body }) => {
    const decision = body.status;
    if (!["Approved", "Rejected"].includes(decision)) {
      throw new HttpError(400, "Decision must be Approved or Rejected.");
    }
    const lv = await db.get("SELECT * FROM leaves WHERE id = ?", params.id);
    if (!lv) throw new HttpError(404, "Leave request not found.");
    const cand = await fetchCandidateById(db, lv.candidate_id);
    if (!canApproveLeave(persona, lv, cand)) {
      throw new HttpError(403, "You do not have approval authority for this client's time-off policy.");
    }

    await db.run("UPDATE leaves SET status = ?, decided_by = ? WHERE id = ?", decision, persona.name, params.id);
    await updateLeaveInAntBoxPeopleDb(db, {
      leaveId: params.id,
      decision,
      approverEmail: persona.email
    }).catch(() => {});

    return { ok: true, id: params.id, status: decision, decidedBy: persona.name };
  });
}
