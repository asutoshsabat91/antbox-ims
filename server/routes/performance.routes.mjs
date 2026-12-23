import { canSeeCandidateFull } from "../auth.mjs";
import {
  getAppState, fetchCandidateById, fetchAllCandidatesJoined,
  fetchQapitaStandards, rolloverIncompleteTasks
} from "../queries.mjs";
import { HttpError } from "../router.mjs";

export function registerPerformanceRoutes(router) {
  // Add a daily action item (Light / Task-based — starts as 'not_started')
  router.post("/api/action-items", ({ db, persona, body }) => {
    const candidateId = body.candidateId || persona.candidateId;
    const title = String(body.title || "").trim();
    if (!candidateId || !title) throw new HttpError(400, "candidateId and title are required.");

    const cand = fetchCandidateById(db, candidateId);
    if (!cand) throw new HttpError(404, "Candidate not found.");
    if (persona.dashboard === "Candidate" && persona.candidateId !== candidateId) {
      throw new HttpError(403, "Candidates can only log their own action items.");
    }
    if (cand.clientModel !== "Task-based") {
      throw new HttpError(400, "Daily action items are only used for Light (Task-based).");
    }

    const state = getAppState(db);
    const id = `task-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const tag = String(body.tag || cand.team.split(" ")[0] || "Daily").trim();
    db.prepare(
      "INSERT INTO action_items (id, candidate_id, work_date, rolled_over_from, title, tag, status, manager_reviewed) VALUES (?, ?, ?, '', ?, ?, 'not_started', 0)"
    ).run(id, candidateId, state.currentWorkDate, title, tag);

    const updated = fetchCandidateById(db, candidateId);
    return { ok: true, id, status: "not_started", workDate: state.currentWorkDate, dailyScore: updated.dailyScore };
  });

  // Update 3-state status ('not_started' | 'in_progress' | 'completed') OR manager review sign-off
  router.patch("/api/action-items/:id", ({ db, persona, params, body }) => {
    const item = db.prepare("SELECT * FROM action_items WHERE id = ?").get(params.id);
    if (!item) throw new HttpError(404, "Action item not found.");

    const cand = fetchCandidateById(db, item.candidate_id);
    if (!canSeeCandidateFull(persona, cand)) throw new HttpError(403, "Not authorized for this candidate.");

    let nextStatus = body.status;
    if (!nextStatus && typeof body.done === "boolean") {
      nextStatus = body.done ? "completed" : "in_progress";
    }

    if (nextStatus) {
      if (!["not_started", "in_progress", "completed"].includes(nextStatus)) {
        throw new HttpError(400, "status must be 'not_started', 'in_progress', or 'completed'.");
      }
      if (persona.dashboard === "Candidate" && persona.candidateId !== item.candidate_id) {
        throw new HttpError(403, "Candidates can only update their own action items.");
      }
      db.prepare("UPDATE action_items SET status = ? WHERE id = ?").run(nextStatus, params.id);
    }

    if (typeof body.reviewed === "boolean") {
      if (persona.dashboard === "Candidate") {
        throw new HttpError(403, "Only managers or AntBox team can sign off on action items.");
      }
      db.prepare("UPDATE action_items SET manager_reviewed = ? WHERE id = ?").run(body.reviewed ? 1 : 0, params.id);
    }

    const updated = fetchCandidateById(db, item.candidate_id);
    return { ok: true, status: nextStatus || item.status, dailyScore: updated.dailyScore, taskBreakdown: updated.taskBreakdown };
  });

  // End-of-day automatic rollover: moves all unfinished (not_started / in_progress) tasks to next day
  router.post("/api/action-items/rollover", ({ db, persona, body }) => {
    if (persona.dashboard === "Candidate" && !body.allowSelfDemo) {
      // Allow any user in demo/dashboard or restrict to managers/admin
    }
    const res = rolloverIncompleteTasks(db, body.targetDate || null);
    return { ok: true, ...res };
  });

  // Update Qapita Standard Metrics (shared sheet benchmark targets & weights)
  router.patch("/api/qapita/standards", ({ db, persona, body }) => {
    if (persona.dashboard === "Candidate") throw new HttpError(403, "Candidates cannot edit Qapita standard metrics.");
    if (persona.dashboard === "Client" && persona.client !== "Qapita") throw new HttpError(403, "Not authorized for Qapita standards.");

    const updates = Array.isArray(body.standards) ? body.standards : [body];
    db.exec("BEGIN");
    try {
      for (const u of updates) {
        if (!u.key) continue;
        const stdVal = Math.max(1, Number(u.standard) || 1);
        const weight = u.weight != null ? Math.max(0.05, Number(u.weight)) : null;
        if (weight != null) {
          db.prepare("UPDATE qapita_standard_metrics SET standard_value = ?, weight = ? WHERE metric_key = ?").run(stdVal, weight, u.key);
        } else {
          db.prepare("UPDATE qapita_standard_metrics SET standard_value = ? WHERE metric_key = ?").run(stdVal, u.key);
        }
        if (u.key === "calls") db.prepare("UPDATE qapita_metrics SET calls_target = ?").run(stdVal);
        if (u.key === "demos") db.prepare("UPDATE qapita_metrics SET demos_target = ?").run(stdVal);
        if (u.key === "followups") db.prepare("UPDATE qapita_metrics SET followups_target = ?").run(stdVal);
      }
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    return { ok: true, standards: fetchQapitaStandards(db) };
  });

  // Qapita Manager Data Dump -> saves candidate actuals, recalculates Standard vs Actual donut score, logs sync to shared sheet
  router.post("/api/qapita/dump", ({ db, persona, body }) => {
    if (persona.dashboard === "Candidate") throw new HttpError(403, "Candidates cannot dump Qapita metrics.");
    if (persona.dashboard === "Client" && persona.client !== "Qapita") {
      throw new HttpError(403, "Only Qapita Manager, AntBox AM, or Rohit (Admin) can dump Qapita metrics.");
    }

    const records = Array.isArray(body.records) && body.records.length ? body.records : [body];
    const state = getAppState(db);
    const standards = fetchQapitaStandards(db);
    const stdMap = Object.fromEntries(standards.map(s => [s.key, s.standard]));
    const results = [];

    db.exec("BEGIN");
    try {
      for (const rec of records) {
        const candId = rec.candidateId;
        const cand = fetchCandidateById(db, candId);
        if (!cand || cand.client !== "Qapita") throw new HttpError(404, `Qapita candidate not found: ${candId}`);

        const calls = Math.max(0, Number(rec.calls) || 0);
        const demos = Math.max(0, Number(rec.demos) || 0);
        const followups = Math.max(0, Number(rec.followups) || 0);

        db.prepare(`
          INSERT INTO qapita_metrics (candidate_id, calls, calls_target, demos, demos_target, followups, followups_target, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
          ON CONFLICT(candidate_id) DO UPDATE SET
            calls = excluded.calls, calls_target = excluded.calls_target,
            demos = excluded.demos, demos_target = excluded.demos_target,
            followups = excluded.followups, followups_target = excluded.followups_target,
            updated_at = datetime('now')
        `).run(candId, calls, stdMap.calls || 50, demos, stdMap.demos || 5, followups, stdMap.followups || 30);

        if (cand.callingStatus === "Not started" && (calls > 0 || demos > 0 || followups > 0)) {
          db.prepare("UPDATE client_deployments SET calling_status = 'Ramping' WHERE candidate_id = ?").run(candId);
        }

        const updated = fetchCandidateById(db, candId);
        const dumpDate = rec.dumpDate || state.currentWorkDate;
        const syncNote = `Queued & formatted for Shared Qapita Sheet (${state.qapitaSheetId.slice(0, 10)}…)`;

        db.prepare(`
          INSERT INTO qapita_metric_dumps (candidate_id, dump_date, calls, demos, followups, computed_score, synced_to_sheet, sync_note, dumped_by)
          VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
        `).run(candId, dumpDate, calls, demos, followups, updated.dailyScore ?? 0, syncNote, persona.name);

        results.push({
          candidateId: candId,
          candidateName: cand.name,
          calls, demos, followups,
          dailyScore: updated.dailyScore
        });
      }

      const stamp = `Synced ${new Date().toTimeString().slice(0, 5)} by ${persona.name}`;
      db.prepare("UPDATE clients SET sheet_last_sync = ? WHERE id = 'Qapita'").run(stamp);
      db.exec("COMMIT");

      return { ok: true, dumpedCount: results.length, sheetId: state.qapitaSheetId, sheetLastSync: stamp, results };
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  });

  // Inline cell update for Qapita Target Metrics Sheet row
  router.patch("/api/metrics/:candidateId", ({ db, persona, params, body }) => {
    if (persona.dashboard === "Candidate") throw new HttpError(403, "Candidates cannot edit the client metrics sheet.");
    const cand = fetchCandidateById(db, params.candidateId);
    if (!cand || cand.client !== "Qapita") throw new HttpError(404, "Qapita candidate not found.");
    if (!canSeeCandidateFull(persona, cand)) throw new HttpError(403, "Not authorized for Qapita metrics.");

    const cur = db.prepare("SELECT * FROM qapita_metrics WHERE candidate_id = ?").get(params.candidateId) || { calls: 0, demos: 0, followups: 0 };
    const calls = body.calls != null ? Math.max(0, Number(body.calls) || 0) : cur.calls;
    const demos = body.demos != null ? Math.max(0, Number(body.demos) || 0) : cur.demos;
    const followups = body.followups != null ? Math.max(0, Number(body.followups) || 0) : cur.followups;

    db.prepare(`
      INSERT INTO qapita_metrics (candidate_id, calls, demos, followups, updated_at)
      VALUES (?, ?, ?, ?, datetime('now'))
      ON CONFLICT(candidate_id) DO UPDATE SET calls = excluded.calls, demos = excluded.demos, followups = excluded.followups, updated_at = datetime('now')
    `).run(params.candidateId, calls, demos, followups);

    if (cand.callingStatus === "Not started" && (calls > 0 || demos > 0 || followups > 0)) {
      db.prepare("UPDATE client_deployments SET calling_status = 'Ramping' WHERE candidate_id = ?").run(params.candidateId);
    }

    const updated = fetchCandidateById(db, params.candidateId);
    return { ok: true, candidateId: params.candidateId, metrics: updated.metrics, dailyScore: updated.dailyScore };
  });

  // Export Qapita Shared Spreadsheet CSV (with Standard Benchmark Row + Google Sheets Formula Column!)
  router.get("/api/qapita/export.csv", ({ db, persona, res }) => {
    if (persona.dashboard === "Candidate") throw new HttpError(403, "Forbidden");
    const standards = fetchQapitaStandards(db);
    const std = Object.fromEntries(standards.map(s => [s.key, s]));
    const qapita = fetchAllCandidatesJoined(db).filter(c => c.client === "Qapita");
    const csvCell = v => `"${String(v ?? "").replace(/"/g, '""')}"`;

    const lines = [
      ["Candidate", "Cohort", "Outbound Calls", "Demos Booked", "Follow-ups", "Performance % (Formula)", "Calling Status"].map(csvCell).join(","),
      ["STANDARD BENCHMARK", "Target (100%)", std.calls?.standard ?? 50, std.demos?.standard ?? 5, std.followups?.standard ?? 30, "100%", "Weights: 40% / 35% / 25%"].map(csvCell).join(",")
    ];
    qapita.forEach((c, idx) => {
      const rowNum = idx + 3;
      const formula = `=ROUND((MIN(1,C${rowNum}/$C$2)*${std.calls?.weight ?? 0.4}+MIN(1,D${rowNum}/$D$2)*${std.demos?.weight ?? 0.35}+MIN(1,E${rowNum}/$E$2)*${std.followups?.weight ?? 0.25})*100,0)`;
      lines.push([c.name, c.cohort, c.metrics?.calls ?? 0, c.metrics?.demos ?? 0, c.metrics?.followups ?? 0, formula, c.callingStatus].map(csvCell).join(","));
    });

    res.writeHead(200, {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="qapita-standard-vs-actual-metrics.csv"'
    });
    res.end(lines.join("\n"));
  });
}
