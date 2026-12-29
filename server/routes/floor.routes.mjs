import {
  PERSONAS, resolveUserByEmail, setSessionCookie, setPersonaCookie, clearAuthCookies,
  canSeeClient, canSeeCandidateFull, canApproveLeave, canDirectRemoveCandidate,
  projectCandidateForPersona, getTicketRecipients
} from "../auth.mjs";
import {
  getAppState, fetchQapitaStandards, fetchQapitaDumps,
  fetchAllCandidatesJoined, fetchClientsWithTeams, fetchAntBoxUsers, toPublicAvatarUrl
} from "../queries.mjs";
import { getHrmsConfigPublic } from "../hrms-connector.mjs";
import { syncFromAntBoxPeopleDb } from "../hrms-db-bridge.mjs";
import { HttpError } from "../router.mjs";

export function registerFloorRoutes(router) {
  router.get("/api/auth/directory", async ({ db }) => {
    const [abx, mgrs, cands] = await Promise.all([
      db.all("SELECT id, name, email, role, title, avatar_seed AS av, avatar_url FROM antbox_users ORDER BY id"),
      db.all("SELECT MIN(id) AS id, manager_name AS name, manager_email AS email, MAX(manager_avatar_url) AS avatar_url, client_id AS client FROM client_teams WHERE manager_email != '' GROUP BY client_id, manager_name, manager_email ORDER BY client_id, manager_name"),
      db.all(`
        SELECT c.id, c.name, c.email, d.client_email AS client_email, d.alias, d.client_id AS client, t.name AS team, c.avatar_seed AS av, c.avatar_url
        FROM candidates c
        LEFT JOIN client_deployments d ON d.candidate_id = c.id
        LEFT JOIN client_teams t ON t.id = d.team_id
        ORDER BY CASE WHEN d.client_id IS NULL THEN 3 WHEN d.client_id = 'Light' THEN 1 ELSE 2 END, c.name
      `)
    ]);

    return {
      ok: true,
      counts: { antbox: abx.length, managers: mgrs.length + 1, candidates: cands.length },
      accounts: [
        ...abx.map(u => ({ name: u.name, email: u.email, group: "AntBox", badge: u.role === "admin" ? "Admin" : "AM", sub: u.title, av: Number(u.av), avatarUrl: toPublicAvatarUrl(u.avatar_url, "staff", u.id) })),
        { name: "Ron", email: "ron@light.inc", group: "Managers", badge: "Light Head", sub: "All 8 Light Teams", av: 15, avatarUrl: "" },
        ...mgrs.map(m => ({ name: m.name, email: m.email, group: "Managers", badge: `${m.client} Mgr`, sub: `${m.client} Manager`, av: 16, avatarUrl: toPublicAvatarUrl(m.avatar_url, "team", m.id) })),
        ...cands.map(c => ({
          name: c.name,
          email: c.email,
          altEmail: c.client_email || "",
          group: c.client ? `${c.client} Interns` : "AntBox Pool",
          badge: c.alias || (c.client || "Pool"),
          sub: c.client ? `${c.client} · ${c.team}` : "Available Pool",
          av: Number(c.av),
          avatarUrl: toPublicAvatarUrl(c.avatar_url, "candidate", c.id)
        }))
      ]
    };
  });

  router.post("/api/auth/login", async ({ db, res, body }) => {
    const email = String(body.email || "").trim().toLowerCase();
    if (!email) throw new HttpError(400, "Please enter your work email address.");
    const user = await resolveUserByEmail(db, email);
    if (!user) {
      throw new HttpError(
        401,
        `We couldn't find an account for "${email}". Please use your @theantbox.com, @light.inc, @light.in, @qapita.com, or @kutlerri.com work email.`
      );
    }
    setSessionCookie(res, user.email);
    return { ok: true, authenticated: true, user };
  });

  router.post("/api/auth/logout", ({ res }) => {
    clearAuthCookies(res);
    return { ok: true, authenticated: false };
  });

  router.get("/api/auth/me", ({ persona }) => {
    if (!persona) return { authenticated: false, user: null };
    return { authenticated: true, user: persona, realUser: persona.realUser || persona };
  });

  router.post("/api/auth/persona", ({ res, persona, body }) => {
    const id = body.personaId;
    if (!id || !PERSONAS[id]) throw new HttpError(400, "Unknown account view.");
    if (persona && persona.realUser && persona.realUser.id !== "admin" && persona.authSource === "session") {
      throw new HttpError(403, "Only Rohit (Admin) can preview other views. Sign out to switch accounts.");
    }
    setPersonaCookie(res, id);
    return { persona: PERSONAS[id] };
  });

  router.get("/api/bootstrap", async ({ db, persona }) => {
    if (!persona) {
      throw new HttpError(401, "Sign in with your work email to access AntBox IMS.");
    }

    // Automatically sync live attendance & leaves from AntBox People PostgreSQL if connected (throttled every 15s)
    await syncFromAntBoxPeopleDb(db, { force: false }).catch(() => {});

    const [
      state, allClients, allCandidates, allLeaves,
      allMgrLeaves, allMsgs, allTks, hrmsLog,
      hrmsConfig, antboxUsers, ticketRecipients, qapitaStandards, qapitaDumps, hrmsOutbox
    ] = await Promise.all([
      getAppState(db),
      fetchClientsWithTeams(db),
      fetchAllCandidatesJoined(db),
      db.all("SELECT * FROM leaves ORDER BY created_at DESC, id DESC"),
      persona.dashboard !== "Candidate"
        ? db.all("SELECT * FROM manager_leaves ORDER BY created_at DESC, id DESC")
        : Promise.resolve([]),
      db.all("SELECT * FROM ticket_messages ORDER BY id ASC"),
      db.all("SELECT * FROM tickets ORDER BY created_at DESC, id DESC"),
      db.all("SELECT event_code AS id, time_label AS time, direction AS dir, message AS msg FROM hrms_sync_events ORDER BY id DESC LIMIT 16"),
      getHrmsConfigPublic(db),
      fetchAntBoxUsers(db),
      getTicketRecipients(db, persona),
      fetchQapitaStandards(db),
      persona.dashboard === "Candidate" ? Promise.resolve([]) : fetchQapitaDumps(db, 15),
      persona.dashboard === "AntBox"
        ? db.all("SELECT id, candidate_id AS candidate_id, event_type AS event_type, target_url AS target_url, status, attempts, last_error AS last_error, created_at AS created_at FROM hrms_outbox ORDER BY id DESC LIMIT 12")
        : Promise.resolve([])
    ]);

    const visibleClients = allClients.filter(cl => canSeeClient(persona, cl.id));
    const scopedCandidates = allCandidates
      .filter(c => {
        if (!c.client) return persona.dashboard === "AntBox" || (persona.dashboard === "Candidate" && persona.candidateId === c.id);
        return canSeeClient(persona, c.client);
      })
      .map(c => projectCandidateForPersona(persona, c));

    const candById = new Map(allCandidates.map(c => [c.id, c]));

    const mapLeave = lv => {
      const c = candById.get(lv.candidate_id);
      return {
        id: lv.id,
        candidateId: lv.candidate_id,
        candidateName: c?.name || "",
        candidateAlias: c?.alias || "",
        client: c?.client || "",
        team: c?.team || "",
        dates: lv.dates,
        dayIdx: JSON.parse(lv.day_indices_json || "[]"),
        reason: lv.reason,
        status: lv.status,
        managerChecked: Boolean(lv.manager_checked),
        decidedBy: lv.decided_by || "",
        source: lv.source,
        canApprove: c ? canApproveLeave(persona, lv, c) : false
      };
    };

    const leaves = allLeaves
      .filter(lv => {
        const c = candById.get(lv.candidate_id);
        if (!c) return false;
        if (persona.dashboard === "Candidate") return c.id === persona.candidateId;
        return canSeeCandidateFull(persona, c);
      })
      .map(mapLeave);

    const teamUpcomingLeaves = allLeaves
      .filter(lv => {
        if (lv.status === "Rejected") return false;
        const c = candById.get(lv.candidate_id);
        if (!c) return false;
        if (persona.dashboard === "Candidate") {
          const me = candById.get(persona.candidateId);
          return me && me.client && c.client === me.client && c.team === me.team;
        }
        return canSeeCandidateFull(persona, c);
      })
      .map(mapLeave);

    let managerLeaves = [];
    if (persona.dashboard !== "Candidate") {
      const managedClientIds = new Set(visibleClients.filter(cl => persona.id === "admin" || persona.dashboard === "Client" || cl.am === persona.name).map(cl => cl.id));
      managerLeaves = allMgrLeaves
        .filter(ml => persona.id === "admin" || !ml.client_id || managedClientIds.has(ml.client_id))
        .map(ml => ({
          id: ml.id,
          managerName: ml.manager_name,
          managerRole: ml.manager_role,
          client: ml.client_id || "AntBox HQ",
          dates: ml.dates,
          dayIdx: JSON.parse(ml.day_indices_json || "[]"),
          reason: ml.reason,
          status: ml.status
        }));
    }

    const msgsByTk = new Map();
    for (const m of allMsgs) {
      if (!msgsByTk.has(m.ticket_id)) msgsByTk.set(m.ticket_id, []);
      msgsByTk.get(m.ticket_id).push({ at: m.time_label, by: m.author, msg: m.message });
    }
    const clientAm = new Map(allClients.map(cl => [cl.id, cl.am]));
    const tickets = allTks
      .filter(t => {
        if (persona.id === "admin") return true;
        if (persona.dashboard === "Candidate") return t.created_by === persona.name;
        if (persona.dashboard === "AntBox" && persona.id !== "admin") {
          return t.created_by === persona.name || t.assigned_to === persona.name || t.cc_to === persona.name || (t.client_id && clientAm.get(t.client_id) === persona.name);
        }
        if (persona.id === "light_head") return t.client_id === "Light";
        const log = msgsByTk.get(t.id) || [];
        return t.created_by === persona.name || t.assigned_to === persona.name || t.cc_to === persona.name || log.some(l => l.by === persona.name);
      })
      .map(t => {
        const targetCand = t.target_candidate_id ? candById.get(t.target_candidate_id) : null;
        return {
          id: t.id,
          type: t.type,
          subject: t.subject,
          by: t.created_by,
          byRole: t.created_by_role,
          to: t.assigned_to,
          cc: t.cc_to || "",
          client: t.client_id,
          targetCandidateId: t.target_candidate_id || null,
          targetCandidateDeployed: Boolean(targetCand && targetCand.client),
          canExecuteRemoval: Boolean(
            (t.type === "Removal" || t.type === "Replacement") &&
            t.status !== "Resolved" &&
            targetCand &&
            targetCand.client &&
            canDirectRemoveCandidate(persona, targetCand)
          ),
          status: t.status,
          priority: t.priority,
          isReplacement: Boolean(t.is_replacement),
          created: t.created_label,
          log: msgsByTk.get(t.id) || []
        };
      });

    const canSwitchPersona = Boolean(
      (persona.realUser && persona.realUser.id === "admin") ||
      persona.authSource === "header" ||
      persona.authSource === "persona_cookie"
    );

    return {
      authenticated: true,
      canSwitchPersona,
      realUser: persona.realUser || persona,
      persona,
      personas: Object.values(PERSONAS),
      currentWorkDate: state.currentWorkDate,
      sheetIds: {
        masterSheetId: state.masterSheetId,
        qapitaSheetId: state.qapitaSheetId
      },
      hrmsBaseUrl: process.env.HRMS_BASE_URL || "https://people.theantbox.com/",
      hrmsConfig,
      hrmsOutbox: hrmsOutbox.map(o => ({
        id: o.id,
        candidateId: o.candidate_id,
        eventType: o.event_type,
        targetUrl: o.target_url,
        status: o.status,
        attempts: o.attempts,
        lastError: o.last_error,
        createdAt: o.created_at
      })),
      antboxUsers,
      clients: visibleClients,
      candidates: scopedCandidates,
      leaves,
      teamUpcomingLeaves,
      managerLeaves,
      tickets,
      ticketRecipients,
      qapitaStandards,
      qapitaDumps,
      hrmsLog,
      counts: {
        totalCandidates: allCandidates.length,
        deployedTotal: allCandidates.filter(c => c.client).length,
        benchTotal: allCandidates.filter(c => !c.client).length
      }
    };
  });

  router.patch("/api/clients/:id/am", async ({ db, persona, params, body }) => {
    if (!persona || persona.id !== "admin") throw new HttpError(403, "Only Rohit (Admin) can reassign account managers.");
    const user = await db.get("SELECT id, name FROM antbox_users WHERE name = ? OR id = ?", body.amName || body.amUserId, body.amUserId || body.amName);
    if (!user) throw new HttpError(404, "Account manager not found.");
    const info = await db.run("UPDATE clients SET am_user_id = ? WHERE id = ?", user.id, params.id);
    if (info.changes === 0) throw new HttpError(404, "Client not found.");
    return { ok: true, clientId: params.id, am: user.name };
  });
}
