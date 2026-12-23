import { canSeeCandidateFull, canApproveLeave } from "../auth.mjs";
import { fetchCandidateById } from "../queries.mjs";
import { HttpError } from "../router.mjs";

export function registerLeaveRoutes(router) {
  // Candidate applies for leave (Light -> AntBox AM approves, Light Client Mgr sees read-only; Qapita -> Qapita Mgr approves)
  router.post("/api/leaves", ({ db, persona, body }) => {
    if (persona.dashboard !== "Candidate") throw new HttpError(403, "Only candidates submit leave applications here.");
    const cand = fetchCandidateById(db, persona.candidateId);
    if (!cand || !cand.client) throw new HttpError(400, "Candidate is not deployed to a client.");
    if (cand.client === "Kutlerri") {
      throw new HttpError(400, "Kutlerri interns apply for leave on people.theantbox.com after manager email approval.");
    }

    const rawDate = String(body.date || "").trim();
    const reason = String(body.reason || "").trim();
    if (!rawDate || !reason) throw new HttpError(400, "Date and reason are required.");

    const parsed = new Date(rawDate + "T00:00:00");
    const niceDate = Number.isNaN(parsed.getTime())
      ? rawDate
      : parsed.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });

    const id = `lv-${Date.now()}`;
    db.prepare(
      "INSERT INTO leaves (id, candidate_id, dates, day_indices_json, reason, status, manager_checked, source) VALUES (?, ?, ?, '[4]', ?, 'Pending', 0, 'IMS')"
    ).run(id, cand.id, niceDate, reason);

    return { ok: true, id, dates: niceDate, routedTo: cand.clientModel === "Task-based" ? cand.amName : cand.manager };
  });

  // Mark "Client manager checked" (optional note for Light AM; Client Mgr still cannot approve/reject)
  router.patch("/api/leaves/:id/manager-check", ({ db, persona, params }) => {
    if (persona.dashboard === "Candidate") throw new HttpError(403, "Candidates cannot mark manager confirmation.");
    const lv = db.prepare("SELECT * FROM leaves WHERE id = ?").get(params.id);
    if (!lv) throw new HttpError(404, "Leave request not found.");
    const cand = fetchCandidateById(db, lv.candidate_id);
    if (!canSeeCandidateFull(persona, cand)) throw new HttpError(403, "Not authorized for this leave request.");

    db.prepare("UPDATE leaves SET manager_checked = 1 WHERE id = ?").run(params.id);
    return { ok: true, id: params.id, managerChecked: true };
  });

  // Approve or Reject leave (Light: AntBox AM / Rohit ONLY; Qapita: Qapita Manager / Rohit ONLY)
  router.patch("/api/leaves/:id/decision", ({ db, persona, params, body }) => {
    const decision = body.status;
    if (!["Approved", "Rejected"].includes(decision)) {
      throw new HttpError(400, "status must be 'Approved' or 'Rejected'.");
    }
    const lv = db.prepare("SELECT * FROM leaves WHERE id = ?").get(params.id);
    if (!lv) throw new HttpError(404, "Leave request not found.");
    const cand = fetchCandidateById(db, lv.candidate_id);
    if (!canApproveLeave(persona, lv, cand)) {
      throw new HttpError(403, "You do not have approval authority for this client's leave policy.");
    }

    db.prepare("UPDATE leaves SET status = ?, decided_by = ? WHERE id = ?").run(decision, persona.name, params.id);
    return { ok: true, id: params.id, status: decision, decidedBy: persona.name };
  });
}
