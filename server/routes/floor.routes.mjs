import {
  PERSONAS, resolveUserByEmail, setSessionCookie, setPersonaCookie, clearAuthCookies,
  canSeeClient, canSeeCandidateFull, canApproveLeave, canDirectRemoveCandidate,
  projectCandidateForPersona, getTicketRecipients
} from "../auth.mjs";
import {
  getAppState, fetchQapitaStandards, fetchQapitaDumps,
  fetchAllCandidatesJoined, fetchClientsWithTeams, fetchAntBoxUsers
} from "../queries.mjs";
import { getHrmsConfigPublic } from "../hrms-connector.mjs";
import { HttpError } from "../router.mjs";

export function registerFloorRoutes(router) {
  // Public directory for login autocomplete & quick demo pills (work emails + role labels only)
  router.get("/api/auth/directory", ({ db }) => {
    const abx = db.prepare("SELECT name, email, role, title, avatar_seed AS av FROM antbox_users ORDER BY id").all();
    const mgrs = db.prepare("SELECT DISTINCT manager_name AS name, manager_email AS email, client_id AS client FROM client_teams WHERE manager_email != '' ORDER BY client_id, sort_order").all();
    const cands = db.prepare(`
      SELECT c.name, c.email, d.client_email AS clientEmail, d.alias, d.client_id AS client, t.name AS team, c.avatar_seed AS av
      FROM candidates c
      LEFT JOIN client_deployments d ON d.candidate_id = c.id
      LEFT JOIN client_teams t ON t.id = d.team_id
      ORDER BY CASE WHEN d.client_id IS NULL THEN 3 WHEN d.client_id = 'Light' THEN 1 ELSE 2 END, c.name
    `).all();

    return {
      ok: true,
      counts: { antbox: abx.length, managers: mgrs.length + 1, candidates: cands.length },
      accounts: [
        ...abx.map(u => ({ name: u.name, email: u.email, group: "AntBox", badge: u.role === "admin" ? "Admin" : "AM", sub: u.title, av: u.av })),
        { name: "Ron", email: "ron@light.inc", group: "Managers", badge: "Light Head", sub: "All 8 Light Teams", av: 15 },
        ...mgrs.map(m => ({ name: m.name, email: m.email, group: "Managers", badge: `${m.client} Mgr`, sub: `${m.client} Manager`, av: 16 })),
        ...cands.map(c => ({
          name: c.name,
          email: c.email,
          altEmail: c.clientEmail || "",
          group: c.client ? `${c.client} Interns` : "AntBox Bench",
          badge: c.alias || (c.client || "Bench"),
          sub: c.client ? `${c.client} · ${c.team}` : "AntBox Candidate Pool",
          av: c.av
        }))
      ]
    };
  });

  // Work-email sign in -> opens exact corresponding account (Admin, AM, Client Manager, or any of the 45 Candidates!)
  router.post("/api/auth/login", ({ db, res, body }) => {
    const email = String(body.email || "").trim().toLowerCase();
    if (!email) throw new HttpError(400, "Please enter your work email address.");
    const user = resolveUserByEmail(db, email);
    if (!user) {
      throw new HttpError(
        401,
        `No AntBox IMS account found for "${email}". Use your @theantbox.com, @light.inc, @light.in, @qapita.com, or @kutlerri.com work email.`
      );
    }
    setSessionCookie(res, user.email);
    return { ok: true, authenticated: true, user };
  });

  // Sign out
  router.post("/api/auth/logout", ({ res }) => {
    clearAuthCookies(res);
    return { ok: true, authenticated: false };
  });

  // Check current session
  router.get("/api/auth/me", ({ persona }) => {
    if (!persona) return { authenticated: false, user: null };
    return { authenticated: true, user: persona, realUser: persona.realUser || persona };
  });

  // Admin preview persona switcher (Rohit Admin can preview any dashboard; also supported in demo/tests)
  router.post("/api/auth/persona", ({ res, persona, body }) => {
    const id = body.personaId;
    if (!id || !PERSONAS[id]) throw new HttpError(400, "Unknown personaId");
    if (persona && persona.realUser && persona.realUser.id !== "admin" && persona.authSource === "session") {
      throw new HttpError(403, "Only Rohit (Admin) can switch preview personas. Sign out to switch work email accounts.");
    }
    setPersonaCookie(res, id);
    return { persona: PERSONAS[id] };
  });

  // Full RBAC-scoped workspace bootstrap payload (requires sign-in!)
  router.get("/api/bootstrap", ({ db, persona }) => {
    if (!persona) {
      throw new HttpError(401, "Sign in with your work email to access AntBox IMS.");
    }

    const state = getAppState(db);
    const allClients = fetchClientsWithTeams(db);
    const visibleClients = allClients.filter(cl => canSeeClient(persona, cl.id));

    const allCandidates = fetchAllCandidatesJoined(db);
    const scopedCandidates = allCandidates
      .filter(c => {
        if (!c.client) return persona.dashboard === "AntBox" || (persona.dashboard === "Candidate" && persona.candidateId === c.id);
        return canSeeClient(persona, c.client);
      })
      .map(c => projectCandidateForPersona(persona, c));

    const candById = new Map(allCandidates.map(c => [c.id, c]));

    const allLeaves = db.prepare("SELECT * FROM leaves ORDER BY created_at DESC, id DESC").all();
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
      const allMgrLeaves = db.prepare("SELECT * FROM manager_leaves ORDER BY created_at DESC, id DESC").all();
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
    for (const m of db.prepare("SELECT * FROM ticket_messages ORDER BY id ASC").all()) {
      if (!msgsByTk.has(m.ticket_id)) msgsByTk.set(m.ticket_id, []);
      msgsByTk.get(m.ticket_id).push({ at: m.time_label, by: m.author, msg: m.message });
    }
    const allTks = db.prepare("SELECT * FROM tickets ORDER BY created_at DESC, id DESC").all();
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

    const hrmsLog = db.prepare("SELECT event_code AS id, time_label AS time, direction AS dir, message AS msg FROM hrms_sync_events ORDER BY id DESC LIMIT 16").all();
    const hrmsOutbox = persona.dashboard === "AntBox"
      ? db.prepare("SELECT id, candidate_id AS candidateId, event_type AS eventType, target_url AS targetUrl, status, attempts, last_error AS lastError, created_at AS createdAt FROM hrms_outbox ORDER BY id DESC LIMIT 12").all()
      : [];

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
      hrmsConfig: getHrmsConfigPublic(db),
      hrmsOutbox,
      antboxUsers: fetchAntBoxUsers(db),
      clients: visibleClients,
      candidates: scopedCandidates,
      leaves,
      teamUpcomingLeaves,
      managerLeaves,
      tickets,
      ticketRecipients: getTicketRecipients(db, persona),
      qapitaStandards: fetchQapitaStandards(db),
      qapitaDumps: persona.dashboard === "Candidate" ? [] : fetchQapitaDumps(db, 15),
      hrmsLog,
      counts: {
        totalCandidates: allCandidates.length,
        deployedTotal: allCandidates.filter(c => c.client).length,
        benchTotal: allCandidates.filter(c => !c.client).length
      }
    };
  });

  router.patch("/api/clients/:id/am", ({ db, persona, params, body }) => {
    if (!persona || persona.id !== "admin") throw new HttpError(403, "Only Rohit (AntBox Admin) can reassign account owners.");
    const user = db.prepare("SELECT id, name FROM antbox_users WHERE name = ? OR id = ?").get(body.amName || body.amUserId, body.amUserId || body.amName);
    if (!user) throw new HttpError(404, "Account manager not found in antbox_users.");
    const info = db.prepare("UPDATE clients SET am_user_id = ? WHERE id = ?").run(user.id, params.id);
    if (info.changes === 0) throw new HttpError(404, "Client not found.");
    return { ok: true, clientId: params.id, am: user.name };
  });
}
