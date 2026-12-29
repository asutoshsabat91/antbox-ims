import {
  esc, avatarSvg, uiIcon, ringSvg, taskDonutSvg, sparklineSvg,
  scoreClass, scoreByPeriod, taskStatusLabel, taskStatusBadge
} from "./components.js";

const deployed = data => data.candidates.filter(c => c.client !== null);
const bench = data => data.candidates.filter(c => c.client === null);
const fullDeployed = data => deployed(data).filter(c => c.fullAccess);
const clientById = (data, id) => data.clients.find(cl => cl.id === id);

/* ======================== 1. AUTHENTIC ROAM-STYLE VIRTUAL OFFICE ======================== */
export function renderFloorView(data, ui) {
  const r = data.persona;
  const visibleClients = data.clients;
  const q = ui.searchQuery.trim().toLowerCase();
  const isLightTheme = ui.floorTheme === "light";

  const wingTabs = [
    { id: "all", label: `All Floors (${deployed(data).length})` },
    ...visibleClients.map(cl => ({ id: cl.id, label: `${cl.id} (${deployed(data).filter(c => c.client === cl.id).length})` })),
    ...(r.dashboard === "AntBox" ? [{ id: "lobby", label: `AntBox HQ (${bench(data).length})` }] : [])
  ];
  if (!wingTabs.some(w => w.id === ui.floorFilter)) ui.floorFilter = "all";

  const TEAM_APPS = {
    "CSM": "HubSpot",
    "L&D / Knowledge Base": "Docs",
    "Implementation": "ERP",
    "ACE (Agentic Customer Engineer)": "Agents",
    "PEA (Partner Enablement Associate)": "Partners",
    "Integration": "Sync",
    "Simulation": "Demos",
    "OA (Operations Associate)": "Ops"
  };

  // Authentic Roam seat: clean monogram portrait, quiet status dot, zero floating neon score bubbles
  const renderPerson = c => {
    const hay = `${c.name} ${c.alias} ${c.team} ${c.manager} ${c.iimManager} ${c.cohort} ${c.callingStatus}`.toLowerCase();
    const dimmed = !(ui.statusFilter === "all" || c.status === ui.statusFilter) || !(!q || hay.includes(q));
    const highlighted = q && !dimmed;
    const parts = c.name.split(" ");
    const shortName = parts[0] + (parts[1] ? ` ${parts[1][0]}.` : "");
    return `<button class="roam-person ${dimmed ? "dimmed" : ""} ${highlighted ? "match" : ""}" data-open-candidate="${c.id}" data-hover-candidate="${c.id}">
      <div class="roam-av ${c.fullAccess ? c.status : "out"}">
        ${avatarSvg(c.av, c.name, c.avatarUrl)}
      </div>
      <span class="roam-pname">${esc(c.alias || shortName)}</span>
      ${c.alias ? `<span class="roam-palias">${esc(shortName)}</span>` : ""}
    </button>`;
  };

  const renderMyPresenceInRoom = roomKey => {
    if (ui.activeRoom !== roomKey) return "";
    return `<div class="roam-person match" style="cursor:default">
      <div class="roam-av in">${avatarSvg(r.av, r.name, r.avatarUrl)}</div>
      <span class="roam-pname">${esc(r.name.split(" ")[0])}</span>
      <span class="roam-palias" style="color:#7DE0B3">Live</span>
    </div>`;
  };

  const renderRoomDropBtn = (roomKey, allowed = true) => {
    if (!allowed) return `<span class="roam-app-chip">Private</span>`;
    const active = ui.activeRoom === roomKey;
    return active
      ? `<button class="roam-drop-btn live" data-action="leave-room"><span class="eq-bars"><i></i><i></i><i></i></span>Live</button>`
      : `<button class="roam-drop-btn" data-action="join-room" data-room="${esc(roomKey)}">Drop In</button>`;
  };

  const renderLightRooms = () => {
    const cl = clientById(data, "Light");
    if (!cl) return "";
    const members = deployed(data).filter(c => c.client === "Light");
    const inCount = members.filter(c => c.status === "in").length;
    return `<div class="roam-wing-section">
      <div class="roam-wing-label">
        <h3><span>Light Wing</span><span class="roam-app-chip">${inCount}/${members.length} Online</span><span class="roam-app-chip">Lead: ${esc(cl.head)} · AM: ${esc(cl.am)}</span></h3>
        ${r.dashboard !== "Candidate" ? `<button class="roam-drop-btn" data-action="jump-perf" data-client="Light">Performance ${uiIcon("arrowRight", 11)}</button>` : ""}
      </div>
      <div class="roam-room-grid">
        ${cl.teams.map((team, idx) => {
          const tm = members.filter(c => c.team === team.name);
          const hasFull = tm.some(c => c.fullAccess);
          const iimCount = tm.filter(c => c.iimManager).length;
          const roomKey = `Light · ${team.name}`;
          const isHuddle = ui.activeRoom === roomKey;
          return `<div class="roam-room ${isHuddle ? "active-huddle" : ""} ${!hasFull ? "restricted-room" : ""}">
            <div class="roam-room-head">
              <div>
                <div class="roam-room-title"><span class="mono" style="font-size:10px;opacity:.45">0${idx + 1}</span>${esc(team.name)}</div>
                <div class="roam-room-sub">${esc(team.manager)}${iimCount ? ` · ${iimCount} IIM Leads` : ""} · ${tm.length}</div>
              </div>
              <div style="display:flex;align-items:center;gap:5px">
                <span class="roam-app-chip">${TEAM_APPS[team.name] || "Room"}</span>
                ${renderRoomDropBtn(roomKey, hasFull)}
              </div>
            </div>
            <div class="roam-avatars">
              ${renderMyPresenceInRoom(roomKey)}
              ${tm.map(renderPerson).join("")}
              ${r.dashboard !== "Candidate" && hasFull ? `<button class="roam-person" data-action="request-seat" data-client="Light" data-team="${esc(team.name)}" title="Request an additional intern"><div class="roam-av" style="border:1px dashed rgba(255,255,255,.22);display:grid;place-items:center;color:#7D8593;background:transparent">${uiIcon("plus", 14)}</div><span class="roam-pname" style="color:#6E7582">Add</span></button>` : ""}
            </div>
          </div>`;
        }).join("")}
      </div>
    </div>`;
  };

  const renderQapitaRooms = () => {
    const cl = clientById(data, "Qapita");
    if (!cl) return "";
    const members = deployed(data).filter(c => c.client === "Qapita");
    const inCount = members.filter(c => c.status === "in").length;
    const c2 = members.filter(c => c.cohort.includes("Cohort 2"));
    const c3 = members.filter(c => !c.cohort.includes("Cohort 2"));
    return `<div class="roam-wing-section">
      <div class="roam-wing-label">
        <h3><span>Qapita Wing</span><span class="roam-app-chip">${inCount}/${members.length} Online</span><span class="roam-app-chip">AM: ${esc(cl.am)} · Qapita Manager</span></h3>
        ${r.dashboard !== "Candidate" ? `<button class="roam-drop-btn" data-action="jump-perf" data-client="Qapita">Metrics ${uiIcon("arrowRight", 11)}</button>` : ""}
      </div>
      <div class="roam-room-grid" style="grid-template-columns:repeat(auto-fit,minmax(310px,1fr))">
        <div class="roam-room ${ui.activeRoom === "Qapita · Cohort 2" ? "active-huddle" : ""}">
          <div class="roam-room-head">
            <div><div class="roam-room-title">Qapita · Cohort 2</div><div class="roam-room-sub">Qapita Manager · ${c2.length} ramped</div></div>
            <div style="display:flex;gap:5px;align-items:center"><span class="roam-app-chip">Calling</span>${renderRoomDropBtn("Qapita · Cohort 2")}</div>
          </div>
          <div class="roam-avatars">${renderMyPresenceInRoom("Qapita · Cohort 2")}${c2.map(renderPerson).join("")}</div>
        </div>
        <div class="roam-room ${ui.activeRoom === "Qapita · Cohort 3" ? "active-huddle" : ""}">
          <div class="roam-room-head">
            <div><div class="roam-room-title">Qapita · Cohort 3</div><div class="roam-room-sub">3 Ramping · 2 Onboarding</div></div>
            <div style="display:flex;gap:5px;align-items:center"><span class="roam-app-chip">Onboarding</span>${renderRoomDropBtn("Qapita · Cohort 3")}</div>
          </div>
          <div class="roam-avatars">
            ${renderMyPresenceInRoom("Qapita · Cohort 3")}
            ${c3.map(renderPerson).join("")}
            ${r.dashboard !== "Candidate" ? `<button class="roam-person" data-action="request-seat" data-client="Qapita" data-team="Qapita Calling Team"><div class="roam-av" style="border:1px dashed rgba(255,255,255,.22);display:grid;place-items:center;color:#7D8593;background:transparent">${uiIcon("plus", 14)}</div><span class="roam-pname" style="color:#6E7582">Add</span></button>` : ""}
          </div>
        </div>
      </div>
    </div>`;
  };

  const renderCommonsAndKutlerri = () => {
    const kutCl = clientById(data, "Kutlerri");
    const kutMembers = deployed(data).filter(c => c.client === "Kutlerri");
    const b = bench(data);
    return `<div class="roam-wing-section">
      <div class="roam-wing-label">
        <h3><span>Theater, Kutlerri &amp; AntBox HQ</span><span class="roam-app-chip">${b.length} Available</span></h3>
        ${r.dashboard === "AntBox" ? `<div style="display:flex;gap:6px"><button class="roam-drop-btn" data-action="open-add-candidate">Add Candidate</button><button class="roam-drop-btn" data-tab="Directory">Directory ${uiIcon("arrowRight", 11)}</button></div>` : ""}
      </div>
      <div class="roam-room-grid">
        <div class="roam-room theater-room ${ui.activeRoom === "AntBox Theater" ? "active-huddle" : ""}">
          <div class="roam-room-head">
            <div><div class="roam-room-title">${uiIcon("stage", 14)} Theater</div><div class="roam-room-sub">All-Hands &amp; Friday Demo Day</div></div>
            <div style="display:flex;gap:5px;align-items:center"><span class="roam-app-chip">Stage</span>${renderRoomDropBtn("AntBox Theater")}</div>
          </div>
          <div class="roam-avatars">
            ${renderMyPresenceInRoom("AntBox Theater")}
            ${data.antboxUsers.map(p => `<button class="roam-person" data-open-staff="${esc(p.name)}"><div class="roam-av ${p.status}">${avatarSvg(p.av, p.name, p.avatarUrl)}</div><span class="roam-pname">${esc(p.name.split(" ")[0])}</span><span class="roam-palias">${p.role === "admin" ? "Admin" : "AM"}</span></button>`).join("")}
          </div>
        </div>
        ${kutCl ? `<div class="roam-room ${ui.activeRoom === "Kutlerri Pod" ? "active-huddle" : ""}">
          <div class="roam-room-head">
            <div><div class="roam-room-title">Kutlerri Launch Pod</div><div class="roam-room-sub">AM: ${esc(kutCl.am)} · Onboarding</div></div>
            <div style="display:flex;gap:5px;align-items:center"><span class="roam-app-chip">${kutMembers.length} in</span>${renderRoomDropBtn("Kutlerri Pod")}</div>
          </div>
          <div class="roam-avatars">
            ${renderMyPresenceInRoom("Kutlerri Pod")}
            ${kutMembers.map(renderPerson).join("")}
            ${r.dashboard === "AntBox" ? `<button class="roam-person" data-action="open-deploy-bench" data-client="Kutlerri"><div class="roam-av" style="border:1px dashed rgba(255,255,255,.28);display:grid;place-items:center;color:#C5CAD4;background:transparent">${uiIcon("plus", 14)}</div><span class="roam-pname" style="color:#C5CAD4">Assign</span></button>` : ""}
          </div>
        </div>` : ""}
        ${r.dashboard === "AntBox" ? `<div class="roam-room">
          <div class="roam-room-head">
            <div><div class="roam-room-title">Available Pool</div><div class="roam-room-sub">Ready to join a client team</div></div>
            <span class="roam-app-chip">${b.length} ready</span>
          </div>
          <div class="roam-avatars">
            ${b.map(c => `<button class="roam-person" data-open-candidate="${c.id}"><div class="roam-av in">${avatarSvg(c.av, c.name, c.avatarUrl)}</div><span class="roam-pname">${esc(c.name)}</span><span class="roam-palias">Ready</span></button>`).join("") || `<span style="font-size:11.5px;color:#787E8B;padding:8px 2px">Everyone is assigned</span>`}
          </div>
        </div>` : ""}
      </div>
    </div>`;
  };

  const renderOverworld = () => {
    const groups = [
      ...visibleClients.map(cl => ({
        id: cl.id,
        title: cl.name,
        list: deployed(data).filter(c => c.client === cl.id)
      })),
      ...(r.dashboard === "AntBox" ? [{ id: "lobby", title: "Available Pool", list: bench(data) }] : [])
    ];
    const isLive = data.hrmsConfig?.liveDbConnected || data.hrmsConfig?.lastProbeStatus === "connected_live";
    return `<aside class="roam-overworld">
      <div style="display:flex;align-items:center;justify-content:space-between;padding:0 2px">
        <span style="font:500 10.5px/1 var(--font-mono);letter-spacing:.08em;color:#7D8390;text-transform:uppercase">Office Map</span>
        <span class="mono" style="font-size:10.5px;color:#7DE0B3">${deployed(data).filter(c => c.status === "in").length} online</span>
      </div>
      ${groups.map(g => `<div class="overworld-card">
        <div class="overworld-head" data-floor-filter="${g.id}"><span>${esc(g.title)}</span><span>${g.list.filter(x => x.status === "in").length}/${g.list.length}</span></div>
        <div class="overworld-dots">
          ${g.list.map(c => `<button class="ow-mini ${c.fullAccess ? c.status : "out"}" data-open-candidate="${c.id}" data-hover-candidate="${c.id}" title="${esc(c.name)}${c.alias ? " (" + esc(c.alias) + ")" : ""} · ${esc(c.team)}">${avatarSvg(c.av, c.name, c.avatarUrl)}</button>`).join("") || `<span style="grid-column:1/-1;font-size:11px;color:#6E7582">Open team</span>`}
        </div>
      </div>`).join("")}
      <div class="overworld-card" style="margin-top:auto">
        <div class="overworld-head" data-tab="Attendance"><span>AntBox People</span><span style="color:#7DE0B3">${isLive ? "Live" : "Synced"}</span></div>
        <div style="font-size:11px;color:#7D8390;line-height:1.45">
          Attendance &amp; time off synced with people.theantbox.com
        </div>
      </div>
    </aside>`;
  };

  const shown = ui.floorFilter === "all" ? visibleClients.map(c => c.id) : (ui.floorFilter === "lobby" ? [] : [ui.floorFilter]);
  return `
    <div class="floor-controls">
      <div class="seg-group">${wingTabs.map(w => `<button class="seg-btn ${ui.floorFilter === w.id ? "active" : ""}" data-floor-filter="${w.id}">${esc(w.label)}</button>`).join("")}</div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <div class="seg-group">
          <button class="seg-btn ${ui.statusFilter === "all" ? "active" : ""}" data-status-filter="all">All</button>
          <button class="seg-btn ${ui.statusFilter === "in" ? "active" : ""}" data-status-filter="in"><span class="seg-dot" style="background:#34B37A"></span>Online</button>
          <button class="seg-btn ${ui.statusFilter === "leave" ? "active" : ""}" data-status-filter="leave"><span class="seg-dot" style="background:#D49A3A"></span>Leave</button>
          <button class="seg-btn ${ui.statusFilter === "out" ? "active" : ""}" data-status-filter="out"><span class="seg-dot" style="background:#7D8390"></span>Offline</button>
        </div>
        <button class="seg-btn" style="background:${isLightTheme ? "#FFFFFF" : "#001E40"};border:1px solid ${isLightTheme ? "var(--line)" : "rgba(230,233,237,.14)"};color:${isLightTheme ? "var(--navy)" : "#E6E9ED"}" data-action="toggle-floor-theme">${uiIcon(isLightTheme ? "moon" : "sun", 13)} ${isLightTheme ? "Dark" : "Light"}</button>
        <input id="floorSearch" class="input" style="width:196px;padding:6px 11px" placeholder="Find person or team..." value="${esc(ui.searchQuery)}">
      </div>
    </div>

    <div class="hq-stage" style="transform:scale(${ui.zoom})">
      <div class="roam-hq-window ${isLightTheme ? "light-theme" : ""}">
        <div class="roam-window-bar">
          <div class="roam-traffic"><i></i><i></i><i></i></div>
          <div class="roam-center-mark">
            <img src="${isLightTheme ? "/assets/antbox-wordmark-dark.png" : "/assets/antbox-wordmark-light.png"}" alt="antbox">
            <span class="roam-center-bar" aria-hidden="true"></span>
          </div>
          <div style="font-size:11px;color:#7D8390">
            Click <b style="color:${isLightTheme ? "var(--ink)" : "#D5D9E1"}">Drop In</b> to join audio · Click any portrait for details
          </div>
        </div>
        <div class="roam-hq-body">
          <div class="roam-main-map">
            ${shown.includes("Light") ? renderLightRooms() : ""}
            ${shown.includes("Qapita") ? renderQapitaRooms() : ""}
            ${(ui.floorFilter === "all" || ui.floorFilter === "lobby" || ui.floorFilter === "Kutlerri") ? renderCommonsAndKutlerri() : ""}
          </div>
          ${renderOverworld()}
        </div>
      </div>
    </div>`;
}

/* ======================== 2. PEOPLE DIRECTORY ======================== */
export function renderSheetDbView(data, ui) {
  const q = ui.dbSearch.trim().toLowerCase();
  const dep = deployed(data);
  const lightRows = dep.filter(c => c.client === "Light");
  const qapitaRows = dep.filter(c => c.client === "Qapita");
  const kutRows = dep.filter(c => c.client === "Kutlerri");

  const tabs = [
    { id: "all_teams", label: `All Teams (${dep.length})` },
    { id: "candidates_table", label: `Everyone (${data.candidates.length})` },
    { id: "Light", label: `Light (${lightRows.length})` },
    { id: "Qapita", label: `Qapita (${qapitaRows.length})` },
    { id: "Kutlerri", label: `Kutlerri (${kutRows.length})` },
    { id: "antbox_table", label: `AntBox Team (${data.antboxUsers.length})` }
  ];

  let head = [], body = [];
  if (ui.dbTable === "candidates_table") {
    head = ["ID", "Name", "AntBox Email", "Placement", "Team & Manager", "Action"];
    body = data.candidates.filter(c => !q || `${c.name} ${c.email} ${c.client || "available"} ${c.alias}`.toLowerCase().includes(q)).map(c => [
      `<span class="mono" style="font-size:11.5px;color:var(--muted)">${esc(c.empId)}</span>`,
      `<div class="person-cell"><div class="av-sm">${avatarSvg(c.av, c.name, c.avatarUrl)}</div><div><b>${esc(c.name)}</b>${c.alias ? ` <span class="badge badge-neutral" style="font-size:10px;padding:1px 5px">${esc(c.alias)}</span>` : ""}</div></div>`,
      `<span style="font-size:12px;color:var(--muted)">${esc(c.email)}</span>`,
      c.client ? `<span class="badge badge-ok">${esc(c.client)}</span>` : `<span class="badge badge-warn">Available Pool</span>`,
      c.client ? `${esc(c.team)} · ${esc(c.manager)}` : `<span style="color:var(--muted)">Ready to assign</span>`,
      c.client ? `<button class="btn btn-sm" data-open-candidate="${c.id}">View Profile</button>` : `<button class="btn btn-sm btn-primary" data-action="open-deploy-bench" data-cid="${c.id}">Assign</button>`
    ]);
  } else if (ui.dbTable === "Light") {
    head = ["Alias", "Name", "AntBox Email", "Light Email", "Team", "Manager", "IIM Manager", "Score"];
    body = lightRows.filter(c => !q || `${c.alias} ${c.name} ${c.email} ${c.clientEmail} ${c.team} ${c.manager} ${c.iimManager}`.toLowerCase().includes(q)).map(c => [
      `<span class="badge badge-brand">${esc(c.alias)}</span>`,
      `<div class="person-cell" style="cursor:pointer" data-open-candidate="${c.id}"><div class="av-sm">${avatarSvg(c.av, c.name, c.avatarUrl)}</div><b>${esc(c.name)}</b></div>`,
      `<span style="font-size:12px;color:var(--muted)">${esc(c.email)}</span>`,
      c.clientEmail ? `<span style="font-size:12px;font-weight:500">${esc(c.clientEmail)}</span>` : `<span style="color:var(--subtle)">—</span>`,
      esc(c.team), `<b>${esc(c.manager)}</b>`,
      c.iimManager ? `<span class="badge badge-blue">${esc(c.iimManager)}</span>` : `<span style="color:var(--subtle)">—</span>`,
      `<b class="mono">${c.dailyScore ?? "—"}%</b>`
    ]);
  } else if (ui.dbTable === "Qapita") {
    head = ["Name", "Email", "Role", "Cohort", "Status", "Team", "Manager"];
    body = qapitaRows.filter(c => !q || `${c.name} ${c.email} ${c.cohort} ${c.callingStatus}`.toLowerCase().includes(q)).map(c => [
      `<div class="person-cell" style="cursor:pointer" data-open-candidate="${c.id}"><div class="av-sm">${avatarSvg(c.av, c.name, c.avatarUrl)}</div><b>${esc(c.name)}</b></div>`,
      `<span style="font-size:12px;color:var(--muted)">${esc(c.email)}</span>`,
      esc(c.role),
      `<span class="badge ${c.cohort.includes("Cohort 2") ? "badge-ok" : "badge-neutral"}">${esc(c.cohort)}</span>`,
      `<span class="badge ${c.callingStatus === "Active" ? "badge-ok" : c.callingStatus === "Ramping" ? "badge-blue" : "badge-warn"}">${esc(c.callingStatus)}</span>`,
      esc(c.team), `<b>${esc(c.manager)}</b>`
    ]);
  } else if (ui.dbTable === "Kutlerri") {
    head = ["Name", "Team", "Manager", "Head"];
    body = kutRows.map(c => [`<b style="cursor:pointer" data-open-candidate="${c.id}">${esc(c.name)}</b>`, esc(c.team), esc(c.manager), esc(c.head || "—")]);
  } else if (ui.dbTable === "antbox_table") {
    head = ["Name", "Role", "Clients Managed", "Email"];
    body = data.antboxUsers.map(a => [
      `<div class="person-cell"><div class="av-sm">${avatarSvg(a.av, a.name, a.avatarUrl)}</div><b>${esc(a.name)}</b></div>`,
      esc(a.title),
      a.clientsManaged.map(cl => `<span class="badge badge-neutral" style="margin-right:4px">${cl}</span>`).join(""),
      `<span style="font-size:12.5px;color:var(--muted)">${esc(a.email)}</span>`
    ]);
  } else {
    head = ["Client", "Name", "Alias", "Team", "Manager", "IIM Manager", "Head", "Status"];
    body = dep.filter(c => !q || `${c.client} ${c.name} ${c.alias} ${c.team} ${c.manager} ${c.iimManager}`.toLowerCase().includes(q)).map(c => [
      `<span class="badge ${c.client === "Light" ? "badge-brand" : c.client === "Qapita" ? "badge-blue" : "badge-neutral"}">${c.client}</span>`,
      `<div class="person-cell" style="cursor:pointer" data-open-candidate="${c.id}"><div class="av-sm">${avatarSvg(c.av, c.name, c.avatarUrl)}</div><b>${esc(c.name)}</b></div>`,
      c.alias ? `<span style="font-weight:500;color:var(--ink-2)">${esc(c.alias)}</span>` : "—",
      esc(c.team), esc(c.manager), c.iimManager ? esc(c.iimManager) : "—", esc(c.head || "—"),
      c.callingStatus ? `<span class="badge ${c.callingStatus === "Active" ? "badge-ok" : c.callingStatus === "Ramping" ? "badge-blue" : "badge-warn"}">${esc(c.callingStatus)}</span>`
        : `<span class="badge ${c.status === "in" ? "badge-ok" : c.status === "leave" ? "badge-warn" : "badge-neutral"}">${c.status === "in" ? "Online" : c.status === "leave" ? "On leave" : "Offline"}</span>`
    ]);
  }

  return `<div class="container">
    <div class="stats-grid">
      <div class="stat-card"><div class="stat-label">Total Roster</div><div class="stat-val tnum">${data.counts.totalCandidates}</div><div class="stat-sub">${data.counts.deployedTotal} assigned · ${data.counts.benchTotal} available</div></div>
      <div class="stat-card"><div class="stat-label">Light</div><div class="stat-val tnum">${lightRows.length}</div><div class="stat-sub">8 teams · AM: Ishita Pattnaik</div></div>
      <div class="stat-card"><div class="stat-label">Qapita</div><div class="stat-val tnum">${qapitaRows.length}</div><div class="stat-sub">Cohort 2 &amp; 3 · AM: Sukhman</div></div>
      <div class="stat-card"><div class="stat-label">AntBox Leadership</div><div class="stat-val tnum">${data.antboxUsers.length}</div><div class="stat-sub">Rohit &amp; 3 Account Managers</div></div>
    </div>

    <div class="card">
      <div class="card-head">
        <div>
          <div class="card-title">People &amp; Client Directory</div>
          <div class="card-sub">All placements across Light, Qapita, Kutlerri, and the Available Pool · <a href="https://docs.google.com/spreadsheets/d/${esc(data.sheetIds.masterSheetId)}/edit" target="_blank" rel="noopener noreferrer" style="color:var(--ink);font-weight:500;text-decoration:underline;text-underline-offset:3px">Open Master Roster Sheet</a></div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-sm" data-action="sync-work-photos">${uiIcon("refresh", 13)} Sync Work Photos</button>
          <button class="btn btn-sm" data-action="open-add-candidate">Add Candidate</button>
          <button class="btn btn-sm btn-primary" data-action="open-deploy-bench">Assign to Client</button>
          <a class="btn btn-sm" href="/api/db/${encodeURIComponent(ui.dbTable)}/export.csv" download>${uiIcon("download", 13)} Export CSV</a>
        </div>
      </div>

      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:14px">
        <div class="seg-group" style="flex-wrap:wrap">${tabs.map(t => `<button class="seg-btn ${ui.dbTable === t.id ? "active" : ""}" data-db-table="${t.id}">${esc(t.label)}</button>`).join("")}</div>
        <input id="dbSearch" class="input" style="width:225px;padding:6.5px 11px" placeholder="Search directory..." value="${esc(ui.dbSearch)}">
      </div>
      <div class="table-wrap">
        ${body.length ? `<table><thead><tr>${head.map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody>${body.map(r => `<tr>${r.map(cell => `<td>${cell}</td>`).join("")}</tr>`).join("")}</tbody></table>`
          : `<div style="padding:28px;text-align:center;color:var(--muted);border:1px dashed var(--line);border-radius:10px">No one is assigned to <b>${esc(ui.dbTable)}</b> yet. Click <b>Assign to Client</b> to place an available candidate here.</div>`}
      </div>
    </div>
  </div>`;
}

/* ======================== 3. CLIENTS OVERVIEW ======================== */
export function renderHealthView(data) {
  const r = data.persona;
  const fc = fullDeployed(data);
  const scores = fc.map(c => c.dailyScore).filter(x => x != null && x > 0);
  const avgScore = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
  const activeCount = fc.filter(c => c.status === "in").length;
  const openTks = data.tickets.filter(t => t.status !== "Resolved").length;
  const replTks = data.tickets.filter(t => (t.type === "Replacement" || t.type === "Removal") && t.status !== "Resolved").length;
  const weekDays = [["Mon", 93], ["Tue", 97], ["Wed", 90], ["Thu", 95], ["Fri", Math.round((activeCount / Math.max(1, fc.length)) * 100)]];

  return `<div class="container">
    <div class="stats-grid">
      <div class="stat-card"><div class="stat-label">Total Talent <span class="badge badge-neutral">3 Clients</span></div><div class="stat-val tnum">${data.counts.totalCandidates}</div><div class="stat-sub">${data.counts.deployedTotal} placed · ${data.counts.benchTotal} available</div></div>
      <div class="stat-card"><div class="stat-label">Working Today <span class="badge badge-ok">Live</span></div><div class="stat-val tnum">${activeCount}<span style="font-size:18px;color:var(--muted)">/${fc.length}</span></div><div class="stat-sub">${Math.round((activeCount / Math.max(1, fc.length)) * 100)}% attendance today</div></div>
      <div class="stat-card"><div class="stat-label">Average Score</div><div class="stat-val tnum">${avgScore}%</div><div class="stat-sub">Across Light &amp; Qapita</div></div>
      <div class="stat-card"><div class="stat-label">Open Requests</div><div class="stat-val tnum">${openTks}</div><div class="stat-sub">${replTks} replacement request${replTks === 1 ? "" : "s"}</div></div>
    </div>

    <div class="grid-3">
      ${data.clients.map(cl => {
        const members = deployed(data).filter(c => c.client === cl.id);
        const isRestricted = r.dashboard === "AntBox" && r.id !== "admin" && cl.am !== r.name;
        const inCount = members.filter(c => c.status === "in").length;
        const pct = members.length ? Math.round((inCount / members.length) * 100) : null;
        const clOpen = data.tickets.filter(t => t.client === cl.id && t.status !== "Resolved").length;
        const clRepl = data.tickets.filter(t => t.client === cl.id && (t.type === "Replacement" || t.type === "Removal") && t.status !== "Resolved").length;
        const clScores = members.map(c => c.dailyScore).filter(x => x != null && x > 0);
        const clAvg = clScores.length ? Math.round(clScores.reduce((a, b) => a + b, 0) / clScores.length) : null;

        if (isRestricted) {
          return `<div class="card" style="background:var(--paper);border-style:dashed"><div class="card-head"><div><div class="card-title">${esc(cl.name)}</div><div class="card-sub">${esc(cl.industry)}</div></div><span class="badge badge-neutral">Managed by ${esc(cl.am)}</span></div><p style="font-size:13px;color:var(--muted)">${members.length} team member${members.length === 1 ? "" : "s"} currently placed.</p></div>`;
        }
        return `<div class="card">
          <div class="card-head"><div><div class="card-title">${esc(cl.name)}</div><div class="card-sub">${esc(cl.industry)}</div></div><span class="badge ${cl.model === "Task-based" ? "badge-brand" : cl.model === "Target-based" ? "badge-blue" : "badge-neutral"}">${cl.model === "Task-based" ? "Daily Tasks" : cl.model === "Target-based" ? "Target Goals" : "Internal"}</span></div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;margin-bottom:14px">
            <div>
              <div style="font:700 30px/1 var(--font-display)" class="tnum">${inCount}/${members.length}</div>
              <div style="font-size:12px;color:var(--muted);margin-top:4px">${members.length ? "Online today" : "Getting started"}</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">
                <span class="badge badge-neutral">${clOpen} open</span>
                <span class="badge ${clRepl ? "badge-danger" : "badge-ok"}">${clRepl} removals</span>
                ${clAvg != null ? `<span class="badge badge-neutral">Avg ${clAvg}%</span>` : ""}
              </div>
            </div>
            ${ringSvg(pct, 72, pct >= 75 ? "var(--ok)" : "var(--warn)")}
          </div>
          <div style="border-top:1px solid var(--line);padding-top:11px;display:flex;flex-direction:column;gap:7px;font-size:12.5px">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span style="color:var(--muted)">Account Manager</span>
              ${r.id === "admin" ? `<select class="select" style="width:auto;padding:3px 8px;font-size:12px" data-reassign-am="${cl.id}">${data.antboxUsers.filter(u => u.role === "account_manager").map(am => `<option value="${esc(am.name)}" ${cl.am === am.name ? "selected" : ""}>${esc(am.name)}</option>`).join("")}</select>` : `<b>${esc(cl.am)}</b>`}
            </div>
            <div style="display:flex;justify-content:space-between"><span style="color:var(--muted)">Client Lead</span><b>${esc(cl.head)}</b></div>
            <div style="display:flex;justify-content:space-between"><span style="color:var(--muted)">Teams</span><b>${cl.teams.length} team${cl.teams.length === 1 ? "" : "s"}</b></div>
          </div>
        </div>`;
      }).join("")}
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-head"><div><div class="card-title">Weekly Attendance</div><div class="card-sub">Synced with AntBox People</div></div><span class="badge badge-neutral">This Week</span></div>
        <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:14px;align-items:end;height:150px;padding-top:12px">
          ${weekDays.map(([d, v], idx) => `<div style="display:flex;flex-direction:column;align-items:center;gap:8px;height:100%;justify-content:flex-end"><span class="mono" style="font-size:11.5px;font-weight:500;color:${idx === 4 ? "var(--ink)" : "var(--muted)"}">${v}%</span><div style="width:100%;max-width:40px;height:${Math.max(16, v * 0.98)}px;border-radius:5px 5px 2px 2px;background:${idx === 4 ? "var(--ink)" : "#DDDAD2"}"></div><span style="font-size:12px;font-weight:500;color:var(--muted)">${d}</span></div>`).join("")}
        </div>
      </div>
      <div class="card">
        <div class="card-head"><div><div class="card-title">Teams &amp; Points of Contact</div><div class="card-sub">Managers and leads across every client</div></div><span class="badge badge-neutral">${data.clients.reduce((a, c) => a + c.teams.length, 0)} Teams</span></div>
        <div class="table-wrap" style="max-height:220px;overflow-y:auto">
          <table><thead><tr><th>Client</th><th>Team</th><th>Manager</th><th>Lead</th><th>Members</th></tr></thead><tbody>
            ${data.clients.flatMap(cl => cl.teams.map(t => {
              const cnt = deployed(data).filter(c => c.client === cl.id && c.team === t.name).length;
              return `<tr><td><b>${cl.name}</b></td><td>${esc(t.name)}</td><td>${esc(t.manager)}</td><td>${esc(cl.head)}</td><td class="mono"><b>${cnt}</b></td></tr>`;
            })).join("")}
          </tbody></table>
        </div>
      </div>
    </div>
  </div>`;
}

/* ======================== 4. PERFORMANCE ======================== */
export function renderPerformanceView(data, ui) {
  const r = data.persona;
  const fc = fullDeployed(data);
  const clientOpts = [...new Set(fc.map(c => c.client))];
  if (ui.perfClient !== "all" && !clientOpts.includes(ui.perfClient)) ui.perfClient = "all";
  const byClient = fc.filter(c => ui.perfClient === "all" || c.client === ui.perfClient);
  const teamOpts = [...new Set(byClient.map(c => c.team))];
  if (ui.perfTeam !== "all" && !teamOpts.includes(ui.perfTeam)) ui.perfTeam = "all";
  const rows = byClient.filter(c => ui.perfTeam === "all" || c.team === ui.perfTeam);

  const lightRows = rows.filter(c => c.client === "Light");
  const qapitaRows = deployed(data).filter(c => c.client === "Qapita" && c.fullAccess);
  const showLightSection = lightRows.length > 0 && (ui.perfClient === "all" || ui.perfClient === "Light");
  const showQapitaSection = (r.id === "qapita_mgr" || r.dashboard === "AntBox") && qapitaRows.length > 0 && (ui.perfClient === "all" || ui.perfClient === "Qapita");
  const qapitaCl = clientById(data, "Qapita");

  return `<div class="container">
    <div class="card">
      <div class="card-head" style="margin-bottom:8px">
        <div>
          <div class="card-title">Daily Performance &amp; Goals</div>
          <div class="card-sub">
            <b>Light:</b> Tracked daily by completed tasks — unfinished items automatically carry over to tomorrow.<br>
            <b>Qapita:</b> Measured against daily call, demo, and follow-up benchmarks synced with the shared sheet.
          </div>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <span class="badge badge-neutral mono">${esc(data.currentWorkDate)}</span>
          <div class="seg-group">${["daily", "weekly", "monthly"].map(p => `<button class="seg-btn ${ui.perfPeriod === p ? "active" : ""}" data-perf-period="${p}">${p[0].toUpperCase() + p.slice(1)}</button>`).join("")}</div>
        </div>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:10px">
        ${clientOpts.length > 1 ? `<select class="select" style="width:auto;min-width:160px" id="perfClientFilter"><option value="all">All Clients (${clientOpts.length})</option>${clientOpts.map(cid => `<option value="${cid}" ${ui.perfClient === cid ? "selected" : ""}>${cid}</option>`).join("")}</select>` : ""}
        ${teamOpts.length > 1 ? `<select class="select" style="width:auto;min-width:200px" id="perfTeamFilter"><option value="all">All Teams (${teamOpts.length})</option>${teamOpts.map(t => `<option value="${esc(t)}" ${ui.perfTeam === t ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>` : ""}
        ${showLightSection ? `<button class="btn btn-sm" data-action="rollover-tasks" style="margin-left:auto">Move Unfinished to Tomorrow</button>` : ""}
      </div>
    </div>

    ${showLightSection ? `
      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">Light — Daily Task Progress (${esc(data.currentWorkDate)})</div>
            <div class="card-sub">Completed, In Progress, and Not Started items.</div>
          </div>
          <span class="badge badge-neutral">${lightRows.length} Light Interns</span>
        </div>
        <div class="grid-3">
          ${lightRows.slice(0, 9).map(c => {
            const tb = c.taskBreakdown || { completed: 0, inProgress: 0, notStarted: 0, total: 0 };
            return `<div style="background:var(--paper);border:1px solid var(--line);border-radius:10px;padding:13px;display:flex;flex-direction:column;gap:9px">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
                <div style="cursor:pointer" data-open-candidate="${c.id}">
                  <b style="font-size:13px">${esc(c.name)}</b> <span class="badge badge-neutral" style="font-size:10px;padding:1px 5px">${esc(c.alias)}</span>
                  <div style="font-size:11.5px;color:var(--muted)">${esc(c.team)} · ${esc(c.manager)}</div>
                  <div style="font-size:11px;margin-top:4px;display:flex;gap:7px;flex-wrap:wrap">
                    <span style="color:var(--ok-ink);font-weight:500">${tb.completed} Done</span>
                    <span style="color:var(--brand-deep);font-weight:500">${tb.inProgress} Active</span>
                    <span style="color:var(--muted)">${tb.notStarted} Pending</span>
                  </div>
                </div>
                ${taskDonutSvg(tb, c.dailyScore, 62)}
              </div>
              <div style="display:flex;flex-direction:column;gap:5px">
                ${c.actionItems.map(i => `<div style="background:var(--surface);border:1px solid var(--line);border-radius:7px;padding:6px 8px;display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:11.5px">
                  <div style="min-width:0;overflow:hidden;text-overflow:ellipsis">
                    <span>${esc(i.text)}</span>
                    ${i.rolledOverFrom ? `<span class="badge badge-warn" style="font-size:9px;padding:1px 4px;margin-left:4px">Carried</span>` : ""}
                  </div>
                  <div style="display:flex;align-items:center;gap:4px;flex:none">
                    <span class="badge ${taskStatusBadge(i.status)}" style="font-size:9.5px;padding:1px 5px">${taskStatusLabel(i.status)}</span>
                    <button class="btn btn-sm ${i.reviewed ? "btn-ok" : ""}" style="padding:1px 6px;font-size:10px" data-action="verify-task" data-tid="${i.id}" data-reviewed="${i.reviewed ? "0" : "1"}">${i.reviewed ? "Reviewed" : "Sign"}</button>
                  </div>
                </div>`).join("") || `<div style="font-size:11.5px;color:var(--muted);padding:6px">All tasks completed.</div>`}
              </div>
            </div>`;
          }).join("")}
        </div>
      </div>` : ""}

    ${showQapitaSection && qapitaCl ? `
      <div class="grid-2">
        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">Update Qapita Performance</div>
              <div class="card-sub">Enter today's numbers to update scores and the shared spreadsheet.</div>
            </div>
            <a class="btn btn-sm" href="/api/qapita/export.csv" download>${uiIcon("download", 13)} Export Sheet</a>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <div class="field" style="grid-column:1/-1">
              <label for="dumpCand">Select Intern</label>
              <select id="dumpCand" class="select">${qapitaRows.map(c => `<option value="${c.id}">${esc(c.name)} (${esc(c.cohort.split(" ")[0] + " " + c.cohort.split(" ")[1])} · ${c.dailyScore ?? 0}%)</option>`).join("")}</select>
            </div>
            <div class="field"><label for="dumpCalls">Outbound Calls (Goal: ${data.qapitaStandards.find(s => s.key === "calls")?.standard ?? 50})</label><input id="dumpCalls" type="number" min="0" class="input mono" value="46"></div>
            <div class="field"><label for="dumpDemos">Demos Booked (Goal: ${data.qapitaStandards.find(s => s.key === "demos")?.standard ?? 5})</label><input id="dumpDemos" type="number" min="0" class="input mono" value="5"></div>
            <div class="field"><label for="dumpFollowups">Follow-ups (Goal: ${data.qapitaStandards.find(s => s.key === "followups")?.standard ?? 30})</label><input id="dumpFollowups" type="number" min="0" class="input mono" value="27"></div>
            <div style="display:flex;align-items:flex-end">
              <button class="btn btn-primary" style="width:100%" data-action="submit-qapita-dump">Save &amp; Update Score</button>
            </div>
          </div>
          <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--line);display:flex;justify-content:space-between;align-items:center;font-size:11.5px;color:var(--muted);flex-wrap:wrap;gap:6px">
            <span>Last updated: <b>${esc(qapitaCl.sheetLastSync || "Today")}</b></span>
            <a href="https://docs.google.com/spreadsheets/d/${esc(data.sheetIds.qapitaSheetId)}/edit" target="_blank" rel="noopener noreferrer" style="color:var(--ink);font-weight:500;text-decoration:underline;text-underline-offset:3px">Open Qapita Sheet</a>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">Daily Targets &amp; Recent Updates</div>
              <div class="card-sub">Adjust Qapita's daily goals anytime.</div>
            </div>
            <button class="btn btn-sm btn-primary" data-action="save-qapita-standards">Save Targets</button>
          </div>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:14px">
            ${data.qapitaStandards.map(s => `<div style="background:var(--paper);border:1px solid var(--line);border-radius:8px;padding:10px">
              <div style="font-size:11px;font-weight:600;color:var(--muted)">${esc(s.label)} (${Math.round(s.weight * 100)}%)</div>
              <input id="std-${s.key}" type="number" min="1" class="input mono" style="margin-top:6px;padding:5px 8px;font-weight:600" value="${s.standard}">
            </div>`).join("")}
          </div>
          <div style="font:500 10.5px/1 var(--font-mono);color:var(--muted);letter-spacing:.06em;margin-bottom:6px">RECENT UPDATES</div>
          <div style="display:flex;flex-direction:column;gap:6px;max-height:135px;overflow-y:auto">
            ${data.qapitaDumps.slice(0, 5).map(d => `<div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;padding:6px 9px;background:var(--paper);border:1px solid var(--line);border-radius:7px">
              <div><b>${esc(d.candidateName)}</b> <span style="color:var(--muted)">Calls ${d.calls} · Demos ${d.demos} · FU ${d.followups}</span></div>
              <span class="badge badge-neutral mono">${d.computedScore}%</span>
            </div>`).join("") || `<div style="font-size:12px;color:var(--muted)">No updates logged yet.</div>`}
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">Qapita — Goal Progress (Cohort 2 &amp; Cohort 3)</div>
            <div class="card-sub">Individual performance compared against Qapita's daily targets.</div>
          </div>
          <span class="badge badge-neutral">${qapitaRows.length} Qapita Interns</span>
        </div>
        <div class="grid-3">
          ${qapitaRows.map(c => `<div style="background:var(--paper);border:1px solid var(--line);border-radius:10px;padding:13px;display:flex;flex-direction:column;gap:9px;cursor:pointer" data-open-candidate="${c.id}">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
              <div>
                <b style="font-size:13px">${esc(c.name)}</b>
                <div style="display:flex;gap:4px;margin-top:4px">
                  <span class="badge ${c.cohort.includes("Cohort 2") ? "badge-ok" : "badge-neutral"}" style="font-size:10px;padding:1px 6px">${esc(c.cohort.split(" ")[0] + " " + c.cohort.split(" ")[1])}</span>
                  <span class="badge ${c.callingStatus === "Active" ? "badge-ok" : c.callingStatus === "Ramping" ? "badge-blue" : "badge-warn"}" style="font-size:10px;padding:1px 6px">${esc(c.callingStatus)}</span>
                </div>
              </div>
              ${ringSvg(c.dailyScore ?? 0, 62, (c.dailyScore ?? 0) >= 85 ? "var(--ok)" : "var(--ink)")}
            </div>
            <div style="display:flex;flex-direction:column;gap:5px">
              ${(c.metricBreakdown || []).map(m => `<div style="font-size:11px">
                <div style="display:flex;justify-content:space-between;margin-bottom:2px"><span style="color:var(--muted)">${esc(m.label)}</span><span class="mono"><b>${m.actual}</b> / ${m.standard}</span></div>
                <div class="bar" style="height:4px"><i class="${m.pct >= 100 ? "ok" : ""}" style="width:${m.pct}%"></i></div>
              </div>`).join("")}
            </div>
          </div>`).join("")}
        </div>
      </div>` : ""}

    <div class="card">
      <div class="card-head"><div><div class="card-title">All Team Scores (${rows.length})</div><div class="card-sub">Click anyone to view their full profile</div></div></div>
      <div class="table-wrap"><table><thead><tr><th>Name</th><th>Client &amp; Team</th><th>Manager</th><th>${ui.perfPeriod[0].toUpperCase() + ui.perfPeriod.slice(1)} Score</th><th>4-Week Trend</th><th>Summary</th></tr></thead><tbody>
        ${rows.map(c => {
          const sc = scoreByPeriod(c, ui.perfPeriod);
          const tb = c.taskBreakdown;
          const basis = c.clientModel === "Task-based" ? `${tb?.completed || 0} Done · ${tb?.inProgress || 0} Active · ${tb?.notStarted || 0} Pending`
            : c.clientModel === "Target-based" ? (c.callingStatus === "Not started" ? "Onboarding" : `Calls ${c.metrics?.calls || 0}/${c.metrics?.calls_target || 50} · Demos ${c.metrics?.demos || 0}/${c.metrics?.demos_target || 5}`)
            : "Internal review";
          return `<tr style="cursor:pointer" data-open-candidate="${c.id}">
            <td><div class="person-cell"><div class="av-sm">${avatarSvg(c.av, c.name, c.avatarUrl)}</div><div><b>${esc(c.name)}</b>${c.alias ? ` <span class="badge badge-neutral" style="font-size:10px;padding:1px 5px">${esc(c.alias)}</span>` : ""}<div style="font-size:11px;color:var(--muted)">${c.cohort ? esc(c.cohort) : esc(c.empId)}</div></div></div></td>
            <td><b>${c.client}</b><div style="font-size:11.5px;color:var(--muted)">${esc(c.team)}</div></td>
            <td><b>${esc(c.manager)}</b>${c.iimManager ? `<div style="font-size:11px;color:var(--blue-ink)">IIM: ${esc(c.iimManager)}</div>` : ""}</td>
            <td>${sc == null ? `<span class="badge badge-neutral">Internal</span>` : c.callingStatus === "Not started" ? `<span class="badge badge-warn">Onboarding</span>` : `<div class="bar-wrap"><div class="bar"><i class="${scoreClass(sc)}" style="width:${sc}%"></i></div><b class="mono" style="min-width:34px">${sc}%</b></div>`}</td>
            <td>${sparklineSvg(c.trend)}</td>
            <td style="font-size:12px;color:var(--ink-2)">${esc(basis)}</td>
          </tr>`;
        }).join("")}
      </tbody></table></div>
    </div>
  </div>`;
}

/* ======================== 5. ATTENDANCE & ANTBOX PEOPLE ======================== */
export function renderAttendanceView(data) {
  const r = data.persona;
  const fc = fullDeployed(data);
  const summaryOthers = deployed(data).filter(c => !c.fullAccess);
  const myCand = r.candidateId ? data.candidates.find(c => c.id === r.candidateId) : null;
  const myStaff = data.antboxUsers.find(u => u.name === r.name);
  const selfStatus = myCand ? myCand.status : myStaff ? myStaff.status : "in";
  const selfClockIn = myCand ? myCand.clockIn : myStaff ? myStaff.clockIn : "09:00";
  const cfg = data.hrmsConfig || {};
  const isLive = cfg.liveDbConnected || cfg.lastProbeStatus === "connected_live";
  const offToday = fc.filter(c => c.status === "leave");

  return `<div class="container">
    <div class="grid-2">
      <div class="card" style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap">
        <div>
          <div style="font-size:12px;color:var(--muted)">Today · Shift <b>${esc(myCand?.shiftLabel || "2:00 – 10:00 PM")}</b></div>
          <div style="font:700 26px/1.15 var(--font-display);margin-top:6px;display:flex;align-items:center;gap:9px" class="tnum">
            <span class="seg-dot" style="width:8px;height:8px;background:${selfStatus === "in" ? "var(--ok)" : "var(--subtle)"}"></span>
            <span>${selfStatus === "in" ? "Clocked in · " + (selfClockIn || "09:00") : "Clocked out"}</span>
          </div>
          <div style="font-size:12.5px;color:var(--muted);margin-top:5px">Synced with <a href="${esc(data.hrmsBaseUrl)}" target="_blank" rel="noopener noreferrer" style="color:var(--ink);font-weight:500;text-decoration:underline;text-underline-offset:3px">AntBox People</a></div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          ${myCand || myStaff ? `<button class="btn ${selfStatus === "in" ? "btn-dark" : "btn-ok"}" data-action="clock-self">${selfStatus === "in" ? "End My Day" : "Start My Day"}</button>` : ""}
          ${r.dashboard !== "Candidate" ? `<button class="btn" data-action="pull-hrms">${uiIcon("refresh", 13)} Sync Now</button>` : ""}
        </div>
      </div>

      <div class="stats-grid" style="grid-template-columns:repeat(3,1fr)">
        <div class="stat-card"><div class="stat-label">Paid Leave</div><div class="stat-val tnum">${myCand ? myCand.paidLeaveBalance : "8.5"}</div><div class="stat-sub">Days available</div></div>
        <div class="stat-card"><div class="stat-label">Sick Leave</div><div class="stat-val tnum">${myCand ? myCand.sickLeaveBalance : "4"}</div><div class="stat-sub">Days available</div></div>
        <div class="stat-card">
          <div class="stat-label">Off Today</div>
          <div class="stat-val tnum">${offToday.length}</div>
          <div style="display:flex;margin-top:4px">${offToday.slice(0, 4).map((c, i) => `<div style="width:24px;height:24px;margin-left:${i ? "-6px" : "0"};border-radius:50%;border:2px solid #fff">${avatarSvg(c.av, c.name, c.avatarUrl)}</div>`).join("") || `<span class="stat-sub">Full attendance</span>`}</div>
        </div>
      </div>
    </div>

    ${r.dashboard === "AntBox" ? `
      <div class="card">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px">
          <div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <div class="card-title">AntBox People Connection</div>
              <span class="badge ${isLive ? "badge-ok" : "badge-neutral"}">${isLive ? "Live Two-Way Sync" : "Connected"}</span>
            </div>
            <div class="card-sub" style="margin-top:4px">${esc(cfg.lastProbeDetail || "Attendance, shifts, and leave balances stay in sync with people.theantbox.com.")}</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn btn-sm btn-primary" data-action="pull-hrms">${uiIcon("refresh", 13)} Sync with AntBox People</button>
            <a class="btn btn-sm" href="${esc(data.hrmsBaseUrl)}" target="_blank" rel="noopener noreferrer">Open AntBox People ${uiIcon("external", 12)}</a>
          </div>
        </div>

        ${r.id === "admin" ? `
          <details style="margin-top:14px;border-top:1px solid var(--line);padding-top:12px">
            <summary style="cursor:pointer;font-size:12px;font-weight:500;color:var(--muted)">Admin: Manage AntBox People Link &amp; CSV Import</summary>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:12px">
              <div style="display:flex;flex-direction:column;gap:9px">
                <div class="field"><label for="hrmsBaseUrl">AntBox People Portal URL</label><input id="hrmsBaseUrl" class="input" value="${esc(cfg.baseUrl || "https://people.theantbox.com")}"></div>
                <div class="field"><label for="hrmsDbUrl">AntBox People Database Link (optional)</label><input id="hrmsDbUrl" type="password" class="input" placeholder="${cfg.hasExternalDbUrl ? "•••••••• (connected)" : "Paste shared database link"}"></div>
                <div class="field"><label for="hrmsApiKey">AntBox People Access Token (optional)</label><input id="hrmsApiKey" type="password" class="input" placeholder="${cfg.hasApiKey ? "•••••••• (connected)" : "Optional portal token"}"></div>
                <div><button class="btn btn-sm btn-dark" data-action="save-hrms-config">Save Connection</button></div>
              </div>
              <div style="display:flex;flex-direction:column;gap:9px">
                <div class="field">
                  <label for="hrmsImportText">Quick Import Attendance Sheet (CSV)</label>
                  <textarea id="hrmsImportText" class="textarea" rows="4" style="font-size:12px" placeholder="email,status,clock_in,shift,paid_leave_balance,sick_leave_balance
piyush.pandey@theantbox.com,in,13:58,2:00 – 10:00 PM,8.5,4.0"></textarea>
                </div>
                <div><button class="btn btn-sm btn-primary" data-action="import-hrms-bulk">Import Attendance</button></div>
              </div>
            </div>
          </details>` : ""}
      </div>` : ""}

    <div class="card">
      <div class="card-head"><div><div class="card-title">Team Attendance (${fc.length} Members)</div><div class="card-sub">Daily clock-in times, shift hours, and leave balances</div></div></div>
      <div class="table-wrap"><table><thead><tr><th>Name</th><th>Client &amp; Team</th><th>Shift</th><th>Status</th><th>In / Out</th><th>Leave Balance</th><th>Sync</th></tr></thead><tbody>
        ${fc.map(c => `<tr>
          <td style="cursor:pointer" data-open-candidate="${c.id}"><div class="person-cell"><div class="av-sm">${avatarSvg(c.av, c.name, c.avatarUrl)}</div><div><b>${esc(c.name)}</b>${c.alias ? ` <span class="badge badge-neutral" style="font-size:10px;padding:1px 5px">${esc(c.alias)}</span>` : ""}<div class="mono" style="font-size:11px;color:var(--muted)">${esc(c.empId)}</div></div></div></td>
          <td><b>${c.client}</b> · ${esc(c.team)}</td>
          <td style="font-size:12px;color:var(--muted)">${esc(c.shiftLabel || "2:00 – 10:00 PM")}</td>
          <td><span class="badge ${c.status === "in" ? "badge-ok" : c.status === "leave" ? "badge-warn" : "badge-neutral"}">${c.status === "in" ? "Active" : c.status === "leave" ? "On Leave" : "Ended"}</span></td>
          <td class="mono" style="font-size:12px">${c.clockIn || "—"} / ${c.clockOut || (c.status === "in" ? "Active" : "—")}</td>
          <td style="font-size:12px"><b>${c.paidLeaveBalance ?? 8.5}d</b> paid · ${c.sickLeaveBalance ?? 4}d sick</td>
          <td><span class="badge ${c.attendanceSyncStatus === "synced" ? "badge-ok" : "badge-neutral"}" style="font-size:10.5px">${c.attendanceSyncStatus === "synced" ? "Synced" : "Saved"}</span></td>
        </tr>`).join("")}
      </tbody></table></div>
    </div>

    <div class="card">
      <div class="card-head"><div><div class="card-title">Recent Attendance Activity</div><div class="card-sub">Latest check-ins across AntBox People and IMS</div></div></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:8px">
        ${data.hrmsLog.slice(0, 6).map(e => `<div style="padding:9px 11px;border:1px solid var(--line);border-radius:8px;background:var(--paper);font-size:12px">
          <div style="display:flex;justify-content:space-between;margin-bottom:3px"><span class="mono" style="color:var(--muted);font-weight:500">${esc(e.time)}</span><span class="badge badge-neutral" style="font-size:10px;padding:1px 6px">${esc(e.dir)}</span></div>
          <div>${esc(e.msg)}</div>
        </div>`).join("")}
      </div>
    </div>

    ${summaryOthers.length ? `<div class="card" style="background:var(--paper);border-style:dashed"><div class="card-head" style="margin-bottom:10px"><div><div class="card-title">Other Teams at ${esc(data.persona.client)} (${summaryOthers.length})</div><div class="card-sub">Only names and teams are visible for other teams.</div></div><span class="badge badge-neutral">Team Privacy</span></div><div style="display:flex;flex-wrap:wrap;gap:8px">${summaryOthers.map(c => `<div style="background:var(--surface);border:1px solid var(--line);border-radius:8px;padding:6px 10px;font-size:12px"><b>${esc(c.name)}</b>${c.alias ? ` (${esc(c.alias)})` : ""} · <span style="color:var(--muted)">${esc(c.team)}</span></div>`).join("")}</div></div>` : ""}
  </div>`;
}

/* ======================== 6. TIME OFF (LEAVE) ======================== */
export function renderLeaveView(data) {
  const r = data.persona;
  const isCand = r.dashboard === "Candidate";
  const myCand = isCand ? data.candidates.find(c => c.id === r.candidateId) : null;
  const candById = new Map(data.candidates.map(c => [c.id, c]));
  const days = [{ label: "Mon", date: "22 Dec", today: true }, { label: "Tue", date: "23 Dec" }, { label: "Wed", date: "24 Dec" }, { label: "Thu", date: "25 Dec" }, { label: "Fri", date: "26 Dec" }];

  return `<div class="container">
    <div class="card">
      <div class="card-head">
        <div>
          <div class="card-title">Off in Coming Week ${isCand ? "(My Team)" : ""}</div>
          <div class="card-sub">${isCand
            ? `Teammates in <b>${esc(myCand?.team || "your team")}</b> scheduled off this week.`
            : "Scheduled and pending time off across your teams."}</div>
        </div>
        <span class="badge badge-neutral">Week of 22 Dec</span>
      </div>
      <div class="week-strip">
        ${days.map((d, idx) => {
          const offCands = (data.teamUpcomingLeaves || []).filter(l => l.dayIdx.includes(idx) && l.status !== "Rejected");
          const offMgrs = !isCand ? (data.managerLeaves || []).filter(m => m.dayIdx.includes(idx) && m.status !== "Rejected") : [];
          return `<div class="day-col ${d.today ? "today" : ""}">
            <div class="day-head"><span>${d.label}</span><span>${d.date}</span></div>
            ${offCands.map(l => `<div style="font-size:12px;padding:5px 8px;border-radius:6px;background:var(--surface);border:1px solid var(--line);display:flex;justify-content:space-between;align-items:center">
              <b>${esc(l.candidateAlias || l.candidateName.split(" ")[0])}</b>
              <span class="seg-dot" style="background:${l.status === "Approved" ? "var(--ok)" : "var(--warn)"}"></span>
            </div>`).join("")}
            ${offMgrs.map(m => `<div style="font-size:11.5px;padding:5px 8px;border-radius:6px;background:var(--brand-soft);border:1px solid var(--brand-ring);display:flex;justify-content:space-between;align-items:center">
              <span><b>${esc(m.managerName)}</b> <span style="font-size:10px;color:var(--brand-deep)">Mgr</span></span>
              <span class="seg-dot" style="background:var(--brand)"></span>
            </div>`).join("")}
            ${!offCands.length && !offMgrs.length ? `<span style="font-size:11.5px;color:var(--subtle);margin-top:auto">Full team in</span>` : ""}
          </div>`;
        }).join("")}
      </div>
    </div>

    ${!isCand && data.managerLeaves.length ? `
      <div class="card" style="background:var(--paper)">
        <div class="card-head" style="margin-bottom:10px">
          <div>
            <div class="card-title">Manager Time Off</div>
            <div class="card-sub">Visible to managers and AntBox leadership only.</div>
          </div>
          <span class="badge badge-neutral">${data.managerLeaves.length} Upcoming</span>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px">
          ${data.managerLeaves.map(m => `<div style="background:var(--surface);border:1px solid var(--line);border-radius:9px;padding:10px 12px;display:flex;justify-content:space-between;align-items:center;gap:8px">
            <div><b style="font-size:13px">${esc(m.managerName)}</b><div style="font-size:11.5px;color:var(--muted)">${esc(m.managerRole)} · ${esc(m.dates)}</div><div style="font-size:11.5px;color:var(--ink-2)">${esc(m.reason)}</div></div>
            <span class="badge badge-ok">${esc(m.status)}</span>
          </div>`).join("")}
        </div>
      </div>` : ""}

    <div class="${isCand ? "grid-2" : ""}">
      ${isCand && myCand ? `
        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">Request Time Off</div>
              <div class="card-sub">${myCand.clientModel === "Task-based"
                ? `Reviewed by <b>${esc(myCand.amName)}</b> (Account Manager); <b>${esc(myCand.manager)}</b> stays notified.`
                : `Sent directly to <b>Qapita Manager</b> for approval.`}</div>
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:12px">
            <div class="field"><label for="lvDate">Date</label><input id="lvDate" type="date" class="input" value="2026-12-29"></div>
            <div class="field"><label for="lvReason">Reason</label><input id="lvReason" class="input" placeholder="e.g., University exam, medical appointment..."></div>
            <button class="btn btn-primary" data-action="apply-leave">Submit Request</button>
          </div>
        </div>` : ""}

      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">${isCand ? "My Time Off" : "Time-Off Requests"}</div>
            <div class="card-sub">Light requests are approved by Ishita Pattnaik · Qapita requests are approved by Qapita Manager.</div>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:9px">
          ${data.leaves.map(lv => {
            const c = candById.get(lv.candidateId);
            if (!c) return "";
            const isLightClientViewOnly = r.dashboard === "Client" && c.clientModel === "Task-based";
            return `<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;padding:12px;border:1px solid var(--line);border-radius:10px;background:var(--paper)">
              <div style="display:flex;align-items:center;gap:11px">
                <div style="width:34px;height:34px">${avatarSvg(c.av, c.name, c.avatarUrl)}</div>
                <div>
                  <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap">
                    <b>${esc(c.name)}</b>
                    ${c.alias ? `<span class="badge badge-neutral">${esc(c.alias)}</span>` : ""}
                    <span class="badge ${c.clientModel === "Task-based" ? "badge-brand" : "badge-blue"}">${c.client} · ${esc(c.team)}</span>
                  </div>
                  <div style="font-size:12px;color:var(--muted);margin-top:2px"><b>${esc(lv.dates)}</b> · ${esc(lv.reason)}${lv.decidedBy ? ` · ${esc(lv.decidedBy)}` : ""}</div>
                </div>
              </div>
              <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap">
                <span class="badge ${lv.status === "Approved" ? "badge-ok" : lv.status === "Rejected" ? "badge-danger" : "badge-warn"}">${lv.status}</span>
                ${lv.canApprove ? `
                  <button class="btn btn-sm btn-ok" data-action="approve-leave" data-lvid="${lv.id}">Approve</button>
                  <button class="btn btn-sm btn-danger" data-action="reject-leave" data-lvid="${lv.id}">Decline</button>
                ` : isLightClientViewOnly && lv.status === "Pending" ? `
                  <span class="badge badge-neutral" style="font-size:11px">Pending with ${esc(c.amName)}</span>
                ` : ""}
              </div>
            </div>`;
          }).join("") || `<p style="color:var(--muted);font-size:13px">No time-off requests right now.</p>`}
        </div>
      </div>
    </div>
  </div>`;
}

/* ======================== 7. REQUESTS (TICKETS) ======================== */
export function renderTicketsView(data) {
  const r = data.persona;
  const isCand = r.dashboard === "Candidate";
  return `<div class="container">
    <div class="card" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px">
      <div>
        <div class="card-title">${isCand ? "My Requests" : "Requests & Team Support"}</div>
        <div class="card-sub">${isCand
          ? "Ask your Client Manager or AntBox Manager for tool access or help anytime."
          : "Track tool access, new hires, and replacement requests across teams."}</div>
      </div>
      <button class="btn btn-primary" data-action="open-new-ticket">New Request</button>
    </div>
    <div class="kanban">
      ${["Open", "Forwarded", "Resolved"].map(col => {
        const items = data.tickets.filter(t => t.status === col);
        return `<div class="kanban-col">
          <div class="kanban-col-head">
            <div style="display:flex;align-items:center;gap:8px"><span class="seg-dot" style="background:${col === "Open" ? "var(--warn)" : col === "Forwarded" ? "var(--brand)" : "var(--ok)"}"></span><b style="font-family:var(--font-display)">${col}</b></div>
            <span class="badge badge-neutral mono">${items.length}</span>
          </div>
          ${items.map(t => `<div class="ticket-card">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap">
              <span class="badge ${t.type === "Replacement" || t.type === "Removal" ? "badge-danger" : t.type === "Tool access" ? "badge-brand" : t.type === "New candidate" ? "badge-blue" : "badge-neutral"}">${esc(t.type)}</span>
              <span class="mono" style="font-size:11px;color:var(--muted)">${esc(t.id)} · ${esc(t.client || "AntBox")}</span>
            </div>
            <div style="font-weight:600;font-size:13.5px;line-height:1.35">${esc(t.subject)}</div>
            <div style="font-size:12px;color:var(--muted)">
              From <b>${esc(t.by)}</b> → To <b>${esc(t.to)}</b>
              ${t.cc ? ` · <span class="badge badge-warn" style="font-size:10px;padding:1px 6px">CC: ${esc(t.cc)}</span>` : ""}
            </div>
            <div class="ticket-log">${t.log.map(l => `<div><b>${esc(l.by)}</b> <span class="mono" style="font-size:10.5px;color:var(--subtle)">${esc(l.at)}</span><div style="color:var(--ink-2)">${esc(l.msg)}</div></div>`).join("")}</div>
            ${t.canExecuteRemoval ? `
              <div style="background:var(--danger-soft);border:1px solid #ECC5BE;border-radius:8px;padding:8px 10px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                <span style="font-size:11.5px;color:var(--danger-ink);font-weight:500">Ready to confirm this change?</span>
                <button class="btn btn-sm btn-danger" data-action="execute-direct-remove" data-cid="${t.targetCandidateId}">Confirm Removal</button>
              </div>` : ""}
            ${t.status !== "Resolved" ? `<div style="display:flex;flex-direction:column;gap:8px;padding-top:6px;border-top:1px solid var(--line)">
              <div style="display:flex;gap:6px"><input class="input" style="padding:6px 10px;font-size:12px" id="rep-${t.id}" placeholder="Write a reply..."><button class="btn btn-sm" data-action="reply-ticket" data-tkid="${t.id}">Reply</button></div>
              ${!isCand ? `<div style="display:flex;gap:6px;align-items:center"><select class="select" style="padding:5px 8px;font-size:12px" id="fwd-${t.id}">${data.ticketRecipients.filter(n => n !== t.to).map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join("")}</select><button class="btn btn-sm" data-action="forward-ticket" data-tkid="${t.id}">Forward</button><button class="btn btn-sm btn-ok" data-action="resolve-ticket" data-tkid="${t.id}">Resolve</button></div>` : ""}
            </div>` : `<div style="font-size:12px;color:var(--ok-ink);font-weight:500;display:inline-flex;align-items:center;gap:5px">${uiIcon("check", 13)} Resolved</div>`}
          </div>`).join("") || `<div style="padding:18px;text-align:center;font-size:12.5px;color:var(--subtle);border:1px dashed var(--line);border-radius:10px">No ${col.toLowerCase()} requests</div>`}
        </div>`;
      }).join("")}
    </div>
  </div>`;
}

/* ======================== 8. MY DAY ======================== */
export function renderMyDayView(data) {
  const r = data.persona;
  const me = data.candidates.find(c => c.id === r.candidateId);
  if (!me) return `<div class="container"><div class="card">Profile not found.</div></div>`;
  const peers = deployed(data).filter(c => c.client === me.client && c.team === me.team);
  const tb = me.taskBreakdown || { completed: 0, inProgress: 0, notStarted: 0, total: 0 };
  const teamOff = (data.teamUpcomingLeaves || []).filter(l => l.status !== "Rejected");

  return `<div class="container">
    <div class="grid-2">
      <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;gap:14px">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <span class="badge ${me.status === "in" ? "badge-ok" : "badge-neutral"}">${me.status === "in" ? "Clocked In" : "Clocked Out"}</span>
              ${me.alias ? `<span class="badge badge-neutral">${esc(me.alias)}</span>` : ""}
              ${me.cohort ? `<span class="badge badge-blue">${esc(me.cohort)}</span>` : ""}
            </div>
            <div style="font:700 30px/1.15 var(--font-display);margin-top:10px" class="tnum">${me.status === "in" ? (me.clockIn || "Active") : "Off duty"}</div>
            <div style="font-size:12.5px;color:var(--muted);margin-top:4px">${esc(me.client || "AntBox")} · ${esc(me.team)} · Synced with AntBox People</div>
          </div>
          <div style="width:52px;height:52px">${avatarSvg(me.av, me.name, me.avatarUrl)}</div>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding-top:10px;border-top:1px solid var(--line)">
          <div style="display:flex;gap:7px;flex-wrap:wrap">
            <button class="btn btn-sm ${me.status === "in" ? "btn-dark" : "btn-ok"}" data-action="clock-self" data-cid="${me.id}">${me.status === "in" ? "End My Day" : "Start My Day"}</button>
            <a class="btn btn-sm" href="${esc(data.hrmsBaseUrl)}" target="_blank" rel="noopener noreferrer">Open AntBox People ${uiIcon("external", 12)}</a>
          </div>
        </div>
      </div>

      <div class="card" style="display:flex;align-items:center;justify-content:space-between;gap:18px;flex-wrap:wrap">
        <div style="flex:1;min-width:200px">
          <span class="badge badge-neutral mono">${esc(data.currentWorkDate)}</span>
          <div style="font:700 20px/1.2 var(--font-display);margin-top:8px">Today's Progress</div>
          <div style="font-size:12.5px;color:var(--muted);margin-top:4px">
            ${me.clientModel === "Task-based"
              ? `<b style="color:var(--ok-ink)">${tb.completed} Completed</b> · <b style="color:var(--brand-deep)">${tb.inProgress} In progress</b> · ${tb.notStarted} Not started.`
              : `Your daily goals compared against Qapita targets.`}
          </div>
          <div style="display:flex;gap:14px;margin-top:12px;font-size:12px"><span>Weekly: <b class="mono">${me.weeklyScore ?? "—"}%</b></span><span>Monthly: <b class="mono">${me.monthlyScore ?? "—"}%</b></span></div>
        </div>
        <div style="display:flex;flex-direction:column;align-items:center;gap:6px">
          ${me.clientModel === "Task-based" ? taskDonutSvg(tb, me.dailyScore, 88) : ringSvg(me.dailyScore, 88, "var(--ink)")}
          ${sparklineSvg(me.trend, 96, 22)}
        </div>
      </div>
    </div>

    <div class="grid-2">
      ${me.clientModel === "Task-based" ? `
        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">Today's Tasks</div>
              <div class="card-sub">Mark items <b>In progress</b> as you work and <b>Completed</b> when finished. Unfinished tasks carry over tomorrow.</div>
            </div>
            <button class="btn btn-sm" data-action="rollover-tasks">Move Unfinished to Tomorrow</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px">
            ${me.actionItems.map(item => `<div class="task-item ${item.status === "completed" ? "done" : ""}" style="flex-wrap:wrap">
              <div style="flex:1;min-width:180px">
                <div class="task-text" style="font-size:13px;font-weight:500">${esc(item.text)}</div>
                <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:4px">
                  <span class="badge ${taskStatusBadge(item.status)}" style="font-size:10px;padding:1px 6px">${taskStatusLabel(item.status)}</span>
                  ${item.rolledOverFrom ? `<span class="badge badge-warn" style="font-size:10px;padding:1px 6px">Carried from ${esc(item.rolledOverFrom)}</span>` : ""}
                  ${item.reviewed ? `<span class="badge badge-ok" style="font-size:10px;padding:1px 6px">Reviewed</span>` : ""}
                </div>
              </div>
              <div class="seg-group" style="padding:2px;gap:2px">
                <button class="seg-btn ${item.status === "not_started" ? "active" : ""}" style="padding:3px 8px;font-size:11px" data-action="set-task-status" data-tid="${item.id}" data-status="not_started">Not started</button>
                <button class="seg-btn ${item.status === "in_progress" ? "active" : ""}" style="padding:3px 8px;font-size:11px" data-action="set-task-status" data-tid="${item.id}" data-status="in_progress">In progress</button>
                <button class="seg-btn ${item.status === "completed" ? "active" : ""}" style="padding:3px 8px;font-size:11px" data-action="set-task-status" data-tid="${item.id}" data-status="completed">Completed</button>
              </div>
            </div>`).join("") || `<div style="padding:16px;text-align:center;color:var(--muted);font-size:12.5px">No tasks added yet for today. Add your first goal below.</div>`}
          </div>
          <div style="display:flex;gap:8px"><input id="newTaskInput" class="input" placeholder="Add a task for today..."><button class="btn btn-primary" data-action="add-task" data-cid="${me.id}">Add Task</button></div>
        </div>`
      : `<div class="card">
          <div class="card-head"><div><div class="card-title">My Daily Goals</div><div class="card-sub">Status: <b>${esc(me.callingStatus || "Active")}</b></div></div><span class="badge badge-blue">Qapita Targets</span></div>
          <div style="display:flex;flex-direction:column;gap:14px">
            ${(me.metricBreakdown || []).map(m => `<div>
              <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:6px"><b>${esc(m.label)} (${m.weightPct}%)</b><span class="mono"><b>${m.actual}</b> / ${m.standard} (${m.pct}%)</span></div>
              <div class="bar" style="height:8px"><i class="${m.pct >= 100 ? "ok" : ""}" style="width:${m.pct}%"></i></div>
            </div>`).join("")}
          </div>
        </div>`}

      <div style="display:flex;flex-direction:column;gap:16px">
        <div class="card">
          <div class="card-head"><div><div class="card-title">Off in Coming Week (${esc(me.team)})</div><div class="card-sub">Teammates taking time off this week</div></div><button class="btn btn-sm" data-tab="Leave">Request Time Off ${uiIcon("arrowRight", 12)}</button></div>
          <div style="display:flex;flex-direction:column;gap:7px">
            ${teamOff.map(l => `<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;background:var(--paper);border:1px solid var(--line);border-radius:8px;font-size:12.5px">
              <div><b>${esc(l.candidateName)}</b>${l.candidateAlias ? ` <span class="badge badge-neutral" style="font-size:10px;padding:1px 5px">${esc(l.candidateAlias)}</span>` : ""} · <span style="color:var(--muted)">${esc(l.dates)}</span></div>
              <span class="badge ${l.status === "Approved" ? "badge-ok" : "badge-warn"}">${esc(l.status)}</span>
            </div>`).join("") || `<div style="font-size:12.5px;color:var(--muted)">Everyone on your team is in this week.</div>`}
          </div>
        </div>

        <div class="card">
          <div class="card-head"><div><div class="card-title">Today's Meetings</div><div class="card-sub">From your Google Calendar</div></div><span class="badge badge-neutral">Google Calendar</span></div>
          <div style="display:flex;flex-direction:column;gap:9px">${me.calendar.map(ev => `<div class="cal-item ${ev.now ? "now" : ""}"><div class="cal-time">${ev.time}<div style="font-size:10.5px;color:var(--muted)">${ev.end}</div></div><div style="flex:1"><div style="font-weight:500;font-size:13px">${esc(ev.title)} ${ev.now ? `<span class="badge badge-brand" style="font-size:10px;padding:1px 6px">Up Next</span>` : ""}</div><div style="font-size:12px;color:var(--muted)">Host: ${esc(ev.host)} · Google Meet</div></div><button class="btn btn-sm" data-action="toast-msg" data-msg="Opening Google Meet for ${esc(ev.title)}">Join</button></div>`).join("")}</div>
        </div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-head"><div><div class="card-title">My Reporting Structure</div><div class="card-sub">Your managers and teammates</div></div><span class="badge badge-neutral">AM: ${esc(me.amName)}</span></div>
        <div class="org-tree">
          ${me.head && me.head !== me.manager ? `<div class="org-node head"><div style="width:28px;height:28px">${avatarSvg(15, me.head)}</div><div><b style="font-size:12.5px">${esc(me.head)}</b><div style="font-size:11px;opacity:.75">${esc(me.client)} Lead</div></div></div><div class="org-stem"></div>` : ""}
          <div class="org-node mgr"><div style="width:28px;height:28px">${avatarSvg(17, me.manager)}</div><div><b style="font-size:12.5px">${esc(me.manager)}</b><div style="font-size:11px;color:var(--muted)">Team Manager · ${esc(me.team)}</div></div></div>
          ${me.iimManager ? `<div class="org-stem"></div><div class="org-node iim"><div style="width:28px;height:28px">${avatarSvg(14, me.iimManager)}</div><div><b style="font-size:12.5px">${esc(me.iimManager)}</b><div style="font-size:11px;color:var(--blue-ink)">IIM Manager</div></div></div>` : ""}
          <div class="org-stem"></div>
          <div class="org-branch">
            ${peers.slice(0, 6).map(p => `<div class="org-node ${p.id === me.id ? "me" : ""}" style="min-width:130px;cursor:pointer" data-open-candidate="${p.id}"><div style="width:26px;height:26px">${avatarSvg(p.av, p.name, p.avatarUrl)}</div><div><b style="font-size:12px">${esc(p.alias || p.name.split(" ")[0])}${p.id === me.id ? " (You)" : ""}</b><div style="font-size:10.5px;color:var(--muted)">${esc(p.name.split(" ")[0])}</div></div></div>`).join("")}
          </div>
        </div>
      </div>
      <div class="card">
        <div class="card-head"><div><div class="card-title">My Team &amp; Managers</div><div class="card-sub">${esc(me.team)} · ${peers.length} members</div></div><button class="btn btn-sm btn-primary" data-action="open-new-ticket">Message Manager</button></div>
        <div style="display:flex;flex-direction:column;gap:8px;max-height:265px;overflow-y:auto">
          ${[
            ...(me.iimManager ? [{ name: me.iimManager, role: "IIM Manager", av: 14, isMgr: true }] : []),
            { name: me.manager, role: `${me.client} Manager`, av: 17, isMgr: true },
            { name: me.amName, role: "AntBox Account Manager", av: 13, isMgr: true },
            { name: "Rohit", role: "AntBox Admin", av: 12, isMgr: true },
            ...peers.filter(p => p.id !== me.id).map(p => ({ name: p.name, role: p.alias ? `Alias: ${p.alias}` : p.cohort, av: p.av, isMgr: false }))
          ].map(p => `<div style="display:flex;align-items:center;justify-content:space-between;padding:8px 11px;border:1px solid var(--line);border-radius:9px;background:var(--paper)">
            <div style="display:flex;align-items:center;gap:9px"><div style="width:28px;height:28px">${avatarSvg(p.av, p.name, p.avatarUrl)}</div><div><b style="font-size:12.5px">${esc(p.name)}</b><div style="font-size:11px;color:var(--muted)">${esc(p.role)}</div></div></div>
            ${p.isMgr ? `<button class="btn btn-sm" style="padding:3px 9px;font-size:11px" data-action="quick-ticket-to" data-to="${esc(p.name)}" data-client="${esc(me.client)}">Request</button>` : `<span class="badge badge-neutral" style="font-size:10.5px">Teammate</span>`}
          </div>`).join("")}
        </div>
      </div>
    </div>
  </div>`;
}
