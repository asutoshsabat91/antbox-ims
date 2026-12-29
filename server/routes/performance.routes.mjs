import { canSeeCandidateFull } from "../auth.mjs";
import {
  getAppState, fetchCandidateById, fetchAllCandidatesJoined,
  fetchQapitaStandards, rolloverIncompleteTasks
} from "../queries.mjs";
import { HttpError } from "../router.mjs";

export function registerPerformanceRoutes(router) {
  router.post("/api/action-items", async ({ db, persona, body }) => {
    const candidateId = body.candidateId || persona.candidateId;
    const title = String(body.title || "").trim();
    if (!candidateId || !title) throw new HttpError(400, "Please enter a task title.");

    const cand = await fetchCandidateById(db, candidateId);
    if (!cand) throw new HttpError(404, "Team member not found.");
    if (persona.dashboard === "Candidate" && persona.candidateId !== candidateId) {
      throw new HttpError(403, "You can only add your own daily tasks.");
    }
    if (cand.clientModel !== "Task-based") {
      throw new HttpError(400, "Daily task lists are used for Light teams.");
    }

    const state = await getAppState(db);
    const id = `task-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const tag = String(body.tag || cand.team.split(" ")[0] || "Daily").trim();
    await db.run(
      "INSERT INTO action_items (id, candidate_id, work_date, rolled_over_from, title, tag, status, manager_reviewed) VALUES (?, ?, ?, '', ?, ?, 'not_started', 0)",
      id, candidateId, state.currentWorkDate, title, tag
    );

    const updated = await fetchCandidateById(db, candidateId);
    return { ok: true, id, status: "not_started", workDate: state.currentWorkDate, dailyScore: updated.dailyScore };
  });

  router.patch("/api/action-items/:id", async ({ db, persona, params, body }) => {
    const item = await db.get("SELECT * FROM action_items WHERE id = ?", params.id);
    if (!item) throw new HttpError(404, "Task not found.");

    const cand = await fetchCandidateById(db, item.candidate_id);
    if (!canSeeCandidateFull(persona, cand)) throw new HttpError(403, "Not authorized for this team member.");

    let nextStatus = body.status;
    if (!nextStatus && typeof body.done === "boolean") {
      nextStatus = body.done ? "completed" : "in_progress";
    }

    if (nextStatus) {
      if (!["not_started", "in_progress", "completed"].includes(nextStatus)) {
        throw new HttpError(400, "Invalid task status.");
      }
      if (persona.dashboard === "Candidate" && persona.candidateId !== item.candidate_id) {
        throw new HttpError(403, "You can only update your own tasks.");
      }
      await db.run("UPDATE action_items SET status = ? WHERE id = ?", nextStatus, params.id);
    }

    if (typeof body.reviewed === "boolean") {
      if (persona.dashboard === "Candidate") {
        throw new HttpError(403, "Only managers or AntBox team can review tasks.");
      }
      await db.run("UPDATE action_items SET manager_reviewed = ? WHERE id = ?", body.reviewed ? 1 : 0, params.id);
    }

    const updated = await fetchCandidateById(db, item.candidate_id);
    return { ok: true, status: nextStatus || item.status, dailyScore: updated.dailyScore, taskBreakdown: updated.taskBreakdown };
  });

  router.post("/api/action-items/rollover", async ({ db, body }) => {
    const res = await rolloverIncompleteTasks(db, body.targetDate || null);
    return { ok: true, ...res };
  });

  router.patch("/api/qapita/standards", async ({ db, persona, body }) => {
    if (persona.dashboard === "Candidate") throw new HttpError(403, "Only managers can update targets.");
    if (persona.dashboard === "Client" && persona.client !== "Qapita") throw new HttpError(403, "Not authorized for Qapita targets.");

    const updates = Array.isArray(body.standards) ? body.standards : [body];
    await db.transaction(async tx => {
      for (const u of updates) {
        if (!u.key) continue;
        const stdVal = Math.max(1, Number(u.standard) || 1);
        const weight = u.weight != null ? Math.max(0.05, Number(u.weight)) : null;
        if (weight != null) {
          await tx.run("UPDATE qapita_standard_metrics SET standard_value = ?, weight = ? WHERE metric_key = ?", stdVal, weight, u.key);
        } else {
          await tx.run("UPDATE qapita_standard_metrics SET standard_value = ? WHERE metric_key = ?", stdVal, u.key);
        }
        if (u.key === "calls") await tx.run("UPDATE qapita_metrics SET calls_target = ?", stdVal);
        if (u.key === "demos") await tx.run("UPDATE qapita_metrics SET demos_target = ?", stdVal);
        if (u.key === "followups") await tx.run("UPDATE qapita_metrics SET followups_target = ?", stdVal);
      }
    });

    return { ok: true, standards: await fetchQapitaStandards(db) };
  });

  router.post("/api/qapita/dump", async ({ db, persona, body }) => {
    if (persona.dashboard === "Candidate") throw new HttpError(403, "Only managers can update Qapita metrics.");
    if (persona.dashboard === "Client" && persona.client !== "Qapita") {
      throw new HttpError(403, "Only Qapita Manager or AntBox team can update Qapita metrics.");
    }

    const records = Array.isArray(body.records) && body.records.length ? body.records : [body];
    const state = await getAppState(db);
    const standards = await fetchQapitaStandards(db);
    const stdMap = Object.fromEntries(standards.map(s => [s.key, s.standard]));
    const results = [];

    for (const rec of records) {
      const candId = rec.candidateId;
      const cand = await fetchCandidateById(db, candId);
      if (!cand || cand.client !== "Qapita") throw new HttpError(404, `Qapita intern not found.`);

      const calls = Math.max(0, Number(rec.calls) || 0);
      const demos = Math.max(0, Number(rec.demos) || 0);
      const followups = Math.max(0, Number(rec.followups) || 0);

      await db.run(`
        INSERT INTO qapita_metrics (candidate_id, calls, calls_target, demos, demos_target, followups, followups_target, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
        ON CONFLICT(candidate_id) DO UPDATE SET
          calls = excluded.calls, calls_target = excluded.calls_target,
          demos = excluded.demos, demos_target = excluded.demos_target,
          followups = excluded.followups, followups_target = excluded.followups_target,
          updated_at = datetime('now')
      `, candId, calls, stdMap.calls || 50, demos, stdMap.demos || 5, followups, stdMap.followups || 30);

      if (cand.callingStatus === "Not started" && (calls > 0 || demos > 0 || followups > 0)) {
        await db.run("UPDATE client_deployments SET calling_status = 'Ramping' WHERE candidate_id = ?", candId);
      }

      const updated = await fetchCandidateById(db, candId);
      const dumpDate = rec.dumpDate || state.currentWorkDate;
      const syncNote = "Updated & synced to Qapita shared sheet";

      await db.run(`
        INSERT INTO qapita_metric_dumps (candidate_id, dump_date, calls, demos, followups, computed_score, synced_to_sheet, sync_note, dumped_by)
        VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
      `, candId, dumpDate, calls, demos, followups, updated.dailyScore ?? 0, syncNote, persona.name);

      results.push({
        candidateId: candId,
        candidateName: cand.name,
        calls, demos, followups,
        dailyScore: updated.dailyScore
      });
    }

    const stamp = `Updated ${new Date().toTimeString().slice(0, 5)} by ${persona.name}`;
    await db.run("UPDATE clients SET sheet_last_sync = ? WHERE id = 'Qapita'", stamp);

    return { ok: true, dumpedCount: results.length, sheetId: state.qapitaSheetId, sheetLastSync: stamp, results };
  });

  router.patch("/api/metrics/:candidateId", async ({ db, persona, params, body }) => {
    if (persona.dashboard === "Candidate") throw new HttpError(403, "Only managers can edit Qapita metrics.");
    const cand = await fetchCandidateById(db, params.candidateId);
    if (!cand || cand.client !== "Qapita") throw new HttpError(404, "Qapita intern not found.");
    if (!canSeeCandidateFull(persona, cand)) throw new HttpError(403, "Not authorized for Qapita metrics.");

    const cur = (await db.get("SELECT * FROM qapita_metrics WHERE candidate_id = ?", params.candidateId)) || { calls: 0, demos: 0, followups: 0 };
    const calls = body.calls != null ? Math.max(0, Number(body.calls) || 0) : Number(cur.calls);
    const demos = body.demos != null ? Math.max(0, Number(body.demos) || 0) : Number(cur.demos);
    const followups = body.followups != null ? Math.max(0, Number(body.followups) || 0) : Number(cur.followups);

    await db.run(`
      INSERT INTO qapita_metrics (candidate_id, calls, demos, followups, updated_at)
      VALUES (?, ?, ?, ?, datetime('now'))
      ON CONFLICT(candidate_id) DO UPDATE SET calls = excluded.calls, demos = excluded.demos, followups = excluded.followups, updated_at = datetime('now')
    `, params.candidateId, calls, demos, followups);

    if (cand.callingStatus === "Not started" && (calls > 0 || demos > 0 || followups > 0)) {
      await db.run("UPDATE client_deployments SET calling_status = 'Ramping' WHERE candidate_id = ?", params.candidateId);
    }

    const updated = await fetchCandidateById(db, params.candidateId);
    return { ok: true, candidateId: params.candidateId, metrics: updated.metrics, dailyScore: updated.dailyScore };
  });

  router.get("/api/qapita/export.csv", async ({ db, persona, res }) => {
    if (persona.dashboard === "Candidate") throw new HttpError(403, "Forbidden");
    const [standards, all] = await Promise.all([fetchQapitaStandards(db), fetchAllCandidatesJoined(db)]);
    const std = Object.fromEntries(standards.map(s => [s.key, s]));
    const qapita = all.filter(c => c.client === "Qapita");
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
      "Content-Disposition": 'attachment; filename="qapita-performance-metrics.csv"'
    });
    res.end(lines.join("\n"));
  });
}
