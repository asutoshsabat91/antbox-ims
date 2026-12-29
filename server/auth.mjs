import crypto from "node:crypto";

function publicAv(raw, kind, id) {
  const s = String(raw || "").trim();
  if (!s) return "";
  return s.startsWith("data:image/") ? `/api/avatar/${kind}/${encodeURIComponent(id)}` : s;
}

const SECRET = process.env.SESSION_SECRET || "antbox-ims-dev-session-secret";
const SESSION_COOKIE = "antbox_session";
const PERSONA_COOKIE = "antbox_persona";

export const PERSONAS = {
  admin: {
    id: "admin", name: "Rohit", email: "rohit@theantbox.com", label: "Rohit · AntBox Admin (All Clients)",
    dashboard: "AntBox", av: 12,
    scope: "All 3 clients (Light, Qapita, Kutlerri) · People Directory & Full Access",
    tabs: ["Live Floor", "Health", "Directory", "Performance", "Attendance", "Leave", "Tickets"]
  },
  am: {
    id: "am", name: "Ishita Pattnaik", email: "ishita.pattnaik@theantbox.com", label: "AntBox AM · Light (Ishita Pattnaik)",
    dashboard: "AntBox", av: 13, amUserId: "abx-2",
    scope: "Light Account Manager · Full Light Access",
    tabs: ["Live Floor", "Health", "Directory", "Performance", "Attendance", "Leave", "Tickets"]
  },
  am_qapita: {
    id: "am_qapita", name: "Sukhman", email: "sukhman@theantbox.com", label: "AntBox AM · Qapita (Sukhman)",
    dashboard: "AntBox", av: 15, amUserId: "abx-3",
    scope: "Qapita Account Manager · Full Qapita Access",
    tabs: ["Live Floor", "Health", "Directory", "Performance", "Attendance", "Leave", "Tickets"]
  },
  light_head: {
    id: "light_head", name: "Ron", email: "ron@light.inc", label: "Light Head · All 8 Teams",
    dashboard: "Client", av: 15, client: "Light", teams: "ALL",
    scope: "All 34 Light team members across 8 teams",
    tabs: ["Live Floor", "Performance", "Attendance", "Leave", "Tickets"]
  },
  light_csm: {
    id: "light_csm", name: "Kristine", email: "kristine@light.inc", label: "Light Manager · CSM & L&D",
    dashboard: "Client", av: 16, client: "Light", teams: ["CSM", "L&D / Knowledge Base"],
    scope: "CSM & L&D teams",
    tabs: ["Live Floor", "Performance", "Attendance", "Leave", "Tickets"]
  },
  light_impl: {
    id: "light_impl", name: "Rasmus", email: "rasmus@light.inc", label: "Light Manager · Implementation",
    dashboard: "Client", av: 17, client: "Light", teams: ["Implementation"],
    scope: "Implementation team",
    tabs: ["Live Floor", "Performance", "Attendance", "Leave", "Tickets"]
  },
  qapita_mgr: {
    id: "qapita_mgr", name: "Qapita Manager", email: "manager@qapita.com", label: "Qapita Manager · Calling Team",
    dashboard: "Client", av: 18, client: "Qapita", teams: "ALL",
    scope: "All 10 Qapita interns · Performance & Time Off",
    tabs: ["Live Floor", "Performance", "Attendance", "Leave", "Tickets"]
  },
  intern_light: {
    id: "intern_light", name: "Piyush Pandey", email: "piyush.pandey@theantbox.com", label: "Intern · Light Implementation (Philips P)",
    dashboard: "Candidate", av: 9, candidateId: "cand-l-10", client: "Light", teams: ["Implementation"],
    scope: "My Day, Daily Goals, Live Floor, Attendance & Time Off",
    tabs: ["My day", "Live Floor", "Attendance", "Leave", "Tickets"]
  },
  intern_qapita: {
    id: "intern_qapita", name: "Arunima Mukhopadhyay", email: "arunima.mukhopadhyay@theantbox.com", label: "Intern · Qapita Cohort 2",
    dashboard: "Candidate", av: 6, candidateId: "cand-q-1", client: "Qapita", teams: "ALL",
    scope: "My Day, Goals, Live Floor, Attendance & Time Off",
    tabs: ["My day", "Live Floor", "Attendance", "Leave", "Tickets"]
  }
};

function sign(val) {
  const sig = crypto.createHmac("sha256", SECRET).update(val).digest("base64url");
  return `${val}.${sig}`;
}

function verify(token) {
  if (!token || !token.includes(".")) return null;
  const idx = token.lastIndexOf(".");
  const val = token.slice(0, idx);
  const sig = token.slice(idx + 1);
  const expected = crypto.createHmac("sha256", SECRET).update(val).digest("base64url");
  if (sig.length !== expected.length) return null;
  return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected)) ? val : null;
}

export function parseCookies(header = "") {
  const out = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx > -1) out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

function appendCookie(res, cookieStr) {
  const prev = res.getHeader("Set-Cookie");
  if (!prev) res.setHeader("Set-Cookie", [cookieStr]);
  else if (Array.isArray(prev)) res.setHeader("Set-Cookie", [...prev, cookieStr]);
  else res.setHeader("Set-Cookie", [prev, cookieStr]);
}

export function setSessionCookie(res, email) {
  const signed = sign(email.toLowerCase());
  const secure = process.env.VERCEL ? "; Secure" : "";
  appendCookie(res, `${SESSION_COOKIE}=${encodeURIComponent(signed)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800${secure}`);
  appendCookie(res, `${PERSONA_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`);
}

export function setPersonaCookie(res, personaId) {
  const signed = sign(personaId);
  const secure = process.env.VERCEL ? "; Secure" : "";
  appendCookie(res, `${PERSONA_COOKIE}=${encodeURIComponent(signed)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800${secure}`);
}

export function clearAuthCookies(res) {
  const secure = process.env.VERCEL ? "; Secure" : "";
  appendCookie(res, `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`);
  appendCookie(res, `${PERSONA_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`);
}

export async function resolveUserByEmail(db, rawEmail) {
  const email = String(rawEmail || "").trim().toLowerCase();
  if (!email || !email.includes("@")) return null;

  // 1. AntBox Core Team (Rohit Admin + Account Managers)
  const abx = await db.get("SELECT * FROM antbox_users WHERE LOWER(email) = ?", email);
  if (abx) {
    if (abx.role === "admin") {
      return {
        ...PERSONAS.admin,
        name: abx.name,
        email: abx.email,
        av: abx.avatar_seed,
        avatarUrl: publicAv(abx.avatar_url, "staff", abx.id),
        isAdmin: true
      };
    }
    const managedRows = await db.all("SELECT name FROM clients WHERE am_user_id = ?", abx.id);
    const managed = managedRows.map(r => r.name);
    const amId = abx.id === "abx-2" ? "am" : abx.id === "abx-3" ? "am_qapita" : `am_${abx.id}`;
    return {
      id: amId,
      name: abx.name,
      email: abx.email,
      label: `AntBox AM · ${managed.join(" & ") || "Clients"} (${abx.name})`,
      dashboard: "AntBox",
      av: abx.avatar_seed,
      avatarUrl: publicAv(abx.avatar_url, "staff", abx.id),
      amUserId: abx.id,
      scope: `${managed.join(" & ") || "Assigned clients"} Account Manager`,
      tabs: ["Live Floor", "Health", "Directory", "Performance", "Attendance", "Leave", "Tickets"]
    };
  }

  // 2. Client Heads
  if (email === "ron@light.inc") return { ...PERSONAS.light_head, email: "ron@light.inc" };
  if (email === "head@kutlerri.com") {
    return {
      id: "kutlerri_head", name: "Kutlerri Head", email: "head@kutlerri.com",
      label: "Kutlerri Head · Launch Pod", dashboard: "Client", av: 15,
      client: "Kutlerri", teams: "ALL",
      scope: "Kutlerri Launch Pod",
      tabs: ["Live Floor", "Performance", "Attendance", "Leave", "Tickets"]
    };
  }

  // 3. Client Team Managers
  const mgrTeams = await db.all("SELECT * FROM client_teams WHERE LOWER(manager_email) = ? ORDER BY sort_order", email);
  if (mgrTeams.length) {
    const clientId = mgrTeams[0].client_id;
    const mgrName = mgrTeams[0].manager_name;
    const teamNames = mgrTeams.map(t => t.name);
    if (clientId === "Qapita") return { ...PERSONAS.qapita_mgr, email };
    const knownId = mgrName === "Kristine" ? "light_csm" : mgrName === "Rasmus" ? "light_impl" : `mgr_${mgrName.toLowerCase().replace(/[^a-z0-9]/g, "")}`;
    return {
      id: knownId,
      name: mgrName,
      email,
      label: `${clientId} Manager · ${teamNames.join(" & ")}`,
      dashboard: "Client",
      av: mgrName === "Kristine" ? 16 : mgrName === "Rasmus" ? 17 : 15,
      avatarUrl: publicAv(mgrTeams[0].manager_avatar_url, "team", mgrTeams[0].id),
      client: clientId,
      teams: clientId === "Kutlerri" ? "ALL" : teamNames,
      scope: `${teamNames.join(" & ")} Manager`,
      tabs: ["Live Floor", "Performance", "Attendance", "Leave", "Tickets"]
    };
  }

  // 4. All Candidates / Interns (matches AntBox Email OR Light Email)
  const cand = await db.get(`
    SELECT c.*, d.client_id, d.alias, d.client_email, d.cohort, t.name AS team_name
    FROM candidates c
    LEFT JOIN client_deployments d ON d.candidate_id = c.id
    LEFT JOIN client_teams t ON t.id = d.team_id
    WHERE LOWER(c.email) = ? OR (d.client_email != '' AND LOWER(d.client_email) = ?)
  `, email, email);

  if (cand) {
    const isBench = !cand.client_id;
    return {
      id: cand.id === "cand-l-10" ? "intern_light" : cand.id === "cand-q-1" ? "intern_qapita" : `cand_${cand.id}`,
      name: cand.name,
      email: cand.email,
      clientEmail: cand.client_email || "",
      alias: cand.alias || "",
      label: isBench
        ? "Available Candidate · AntBox"
        : `Intern · ${cand.client_id} ${cand.team_name}${cand.alias ? ` (${cand.alias})` : ""}`,
      dashboard: "Candidate",
      av: cand.avatar_seed,
      avatarUrl: publicAv(cand.avatar_url, "candidate", cand.id),
      candidateId: cand.id,
      client: cand.client_id || null,
      teams: cand.client_id === "Qapita" ? "ALL" : (cand.team_name ? [cand.team_name] : []),
      scope: isBench
        ? "My Profile, Attendance & Support"
        : `${cand.client_id} · ${cand.team_name}`,
      tabs: isBench
        ? ["My day", "Attendance", "Tickets"]
        : ["My day", "Live Floor", "Attendance", "Leave", "Tickets"]
    };
  }

  return null;
}

export async function resolveSession(req, db = null) {
  const hdr = req.headers["x-antbox-persona"];
  if (hdr && PERSONAS[hdr]) {
    return { ...PERSONAS[hdr], authSource: "header", realUser: PERSONAS[hdr] };
  }
  const hdrEmail = req.headers["x-antbox-email"];
  if (hdrEmail && db) {
    const resolved = await resolveUserByEmail(db, hdrEmail);
    if (resolved) return { ...resolved, authSource: "header_email", realUser: resolved };
  }

  const cookies = parseCookies(req.headers.cookie || "");
  const verifiedEmail = verify(cookies[SESSION_COOKIE]);
  if (verifiedEmail && db) {
    const realUser = await resolveUserByEmail(db, verifiedEmail);
    if (realUser) {
      const overrideId = verify(cookies[PERSONA_COOKIE]);
      if (realUser.id === "admin" && overrideId && PERSONAS[overrideId]) {
        return { ...PERSONAS[overrideId], authSource: "session_preview", realUser };
      }
      return { ...realUser, authSource: "session", realUser };
    }
  }

  const verifiedPersona = verify(cookies[PERSONA_COOKIE]);
  if (verifiedPersona && PERSONAS[verifiedPersona]) {
    return { ...PERSONAS[verifiedPersona], authSource: "persona_cookie", realUser: PERSONAS[verifiedPersona] };
  }

  return null;
}

/* ======================== ACCESS RULES ======================== */
export function canSeeClient(persona, clientId) {
  if (persona.dashboard === "AntBox") return true;
  return persona.client === clientId;
}

const isAccountManager = p => Boolean(p && p.dashboard === "AntBox" && p.id !== "admin");

export function canSeeCandidateFull(persona, cand) {
  if (!cand.client) {
    if (persona.dashboard === "AntBox") return true;
    return persona.dashboard === "Candidate" && persona.candidateId === cand.id;
  }
  if (persona.id === "admin") return true;
  if (isAccountManager(persona)) return cand.amName === persona.name;
  if (persona.client !== cand.client) return false;
  if (persona.teams === "ALL") return true;
  return Array.isArray(persona.teams) && persona.teams.includes(cand.team);
}

export function canApproveLeave(persona, leave, cand) {
  if (leave.status !== "Pending") return false;
  if (!cand.client) return false;
  if (persona.id === "admin") return true;
  if (isAccountManager(persona) && cand.clientModel === "Task-based" && cand.amName === persona.name) return true;
  if (persona.id === "qapita_mgr" && cand.clientModel === "Target-based") return true;
  return false;
}

export function canDirectRemoveCandidate(persona, cand) {
  if (!cand || !cand.client) return false;
  if (persona.id === "admin") return true;
  if (isAccountManager(persona) && cand.amName === persona.name) return true;
  return false;
}

export async function getTicketRecipients(db, persona = null) {
  const antbox = (await db.all("SELECT name FROM antbox_users ORDER BY id")).map(r => r.name);
  if (persona && persona.dashboard === "Candidate") {
    if (!persona.client) return [...new Set([...antbox, "Rohit"])];
    const client = await db.get(`
      SELECT cl.head_name, u.name AS am_name
      FROM clients cl JOIN antbox_users u ON u.id = cl.am_user_id
      WHERE cl.id = ?
    `, persona.client);
    const teams = (await db.all("SELECT DISTINCT manager_name FROM client_teams WHERE client_id = ?", persona.client)).map(r => r.manager_name);
    const iims = (await db.all("SELECT DISTINCT iim_manager FROM client_deployments WHERE client_id = ? AND iim_manager != ''", persona.client)).map(r => r.iim_manager);
    return [...new Set([
      ...(client ? [client.am_name, client.head_name] : []),
      ...teams,
      ...iims,
      "Rohit"
    ])].filter(Boolean);
  }
  const clientMgrs = (await db.all("SELECT DISTINCT manager_name FROM client_teams")).map(r => r.manager_name);
  const clientHeads = (await db.all("SELECT DISTINCT head_name FROM clients")).map(r => r.head_name);
  const iims = (await db.all("SELECT DISTINCT iim_manager FROM client_deployments WHERE iim_manager != ''")).map(r => r.iim_manager);
  return [...new Set([...antbox, ...clientHeads, ...clientMgrs, ...iims])].filter(Boolean);
}

export function projectCandidateForPersona(persona, cand) {
  const full = canSeeCandidateFull(persona, cand);
  if (full) {
    return {
      ...cand,
      fullAccess: true,
      canDirectRemove: canDirectRemoveCandidate(persona, cand)
    };
  }
  return {
    id: cand.id,
    empId: cand.empId,
    name: cand.name,
    role: cand.role,
    av: cand.av,
    avatarUrl: cand.avatarUrl || "",
    client: cand.client,
    clientModel: cand.clientModel,
    alias: cand.alias,
    clientEmail: cand.clientEmail,
    team: cand.team,
    manager: cand.manager,
    iimManager: cand.iimManager,
    head: cand.head,
    amName: cand.amName,
    cohort: cand.cohort,
    fullAccess: false,
    canDirectRemove: false,
    status: "out",
    clockIn: "",
    clockOut: "",
    dailyScore: null,
    weeklyScore: null,
    monthlyScore: null,
    taskBreakdown: null,
    metricBreakdown: null,
    trend: null,
    actionItems: [],
    metrics: null,
    calendar: []
  };
}
