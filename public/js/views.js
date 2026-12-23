import {
  esc, avatarSvg, plantSvg, ringSvg, taskDonutSvg, sparklineSvg,
  scoreClass, scoreByPeriod, taskStatusLabel, taskStatusBadge
} from "./components.js";

const deployed = data => data.candidates.filter(c => c.client !== null);
const bench = data => data.candidates.filter(c => c.client === null);
const fullDeployed = data => deployed(data).filter(c => c.fullAccess);
const clientById = (data, id) => data.clients.find(cl => cl.id === id);

/* ======================== 1. AUTHENTIC ROAM (ro.am) CLOUD HQ LIVE FLOOR ======================== */
export function renderFloorView(data, ui) {
  const r = data.persona;
  const visibleClients = data.clients;
  const q = ui.searchQuery.trim().toLowerCase();
  const isLightTheme = ui.floorTheme === "light";

  const wingTabs = [
    { id: "all", label: `All Floors (${deployed(data).length})` },
    ...visibleClients.map(cl => ({ id: cl.id, label: `${cl.id} (${deployed(data).filter(c => c.client === cl.id).length})` })),
    ...(r.dashboard === "AntBox" ? [{ id: "lobby", label: `AntBox HQ (${bench(data).length} bench)` }] : [])
  ];
  if (!wingTabs.some(w => w.id === ui.floorFilter)) ui.floorFilter = "all";

  const TEAM_APPS = {
    "CSM": "HubSpot",
    "L&D / Knowledge Base": "Notion KB",
    "Implementation": "Light ERP",
    "ACE (Agentic Customer Engineer)": "Agents",
    "PEA (Partner Enablement Associate)": "Partners",
    "Integration": "Webhooks",
    "Simulation": "Sandbox",
    "OA (Operations Associate)": "Ops SLA"
  };

  const renderPerson = c => {
    const sc = c.fullAccess ? c.dailyScore : null;
    const hay = `${c.name} ${c.alias} ${c.team} ${c.manager} ${c.iimManager} ${c.cohort} ${c.callingStatus}`.toLowerCase();
    const dimmed = !(ui.statusFilter === "all" || c.status === ui.statusFilter) || !(!q || hay.includes(q));
    const highlighted = q && !dimmed;
    const pillCls = sc == null ? "" : sc >= 85 ? "good" : sc >= 65 ? "mid" : "low";
    const parts = c.name.split(" ");
    const shortName = parts[0] + (parts[1] ? ` ${parts[1][0]}.` : "");
    return `<button class="roam-person ${dimmed ? "dimmed" : ""} ${highlighted ? "match" : ""}" data-open-candidate="${c.id}" data-hover-candidate="${c.id}">
      <div class="roam-av ${c.fullAccess ? c.status : "out"}">
        ${avatarSvg(c.av)}
        ${c.fullAccess && sc != null ? `<span class="roam-score-dot ${pillCls}">${sc}%</span>` : ""}
      </div>
      ${c.alias ? `<span class="roam-palias">${esc(c.alias)}</span>` : ""}
      <span class="roam-pname">${esc(shortName)}</span>
    </button>`;
  };

  const renderMyPresenceInRoom = roomKey => {
    if (ui.activeRoom !== roomKey) return "";
    return `<div class="roam-person match" style="cursor:default">
      <div class="roam-av in">${avatarSvg(r.av)}<span class="roam-score-dot good">${ui.micOn ? "🎙" : "🔇"}</span></div>
      <span class="roam-palias">LIVE</span>
      <span class="roam-pname">${esc(r.name.split(" ")[0])}</span>
    </div>`;
  };

  const renderRoomDropBtn = (roomKey, allowed = true) => {
    if (!allowed) return `<span class="roam-app-chip">Summary</span>`;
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
        <h3><span>● Light Wing</span><span class="roam-app-chip">Task-based · ${inCount}/${members.length} Online</span><span class="roam-app-chip">Head: ${esc(cl.head)} · AM: ${esc(cl.am)}</span></h3>
        ${r.dashboard !== "Candidate" ? `<button class="roam-drop-btn" data-action="jump-perf" data-client="Light">Daily Donuts →</button>` : ""}
      </div>
      <div class="roam-room-grid">
        ${cl.teams.map(team => {
          const tm = members.filter(c => c.team === team.name);
          const hasFull = tm.some(c => c.fullAccess);
          const iimCount = tm.filter(c => c.iimManager).length;
          const roomKey = `Light · ${team.name}`;
          const isHuddle = ui.activeRoom === roomKey;
          return `<div class="roam-room ${isHuddle ? "active-huddle" : ""} ${!hasFull ? "restricted-room" : ""}">
            <div class="roam-room-head">
              <div>
                <div class="roam-room-title">${esc(team.name)}</div>
                <div class="roam-room-sub">${esc(team.manager)}${iimCount ? ` · ${iimCount} IIM Mgrs` : ""} · ${tm.length}</div>
              </div>
              <div style="display:flex;align-items:center;gap:5px">
                <span class="roam-app-chip">${TEAM_APPS[team.name] || "Room"}</span>
                ${renderRoomDropBtn(roomKey, hasFull)}
              </div>
            </div>
            <div class="roam-avatars">
              ${renderMyPresenceInRoom(roomKey)}
              ${tm.map(renderPerson).join("")}
              ${r.dashboard !== "Candidate" && hasFull ? `<button class="roam-person" data-action="request-seat" data-client="Light" data-team="${esc(team.name)}" title="Request new intern seat"><div class="roam-av" style="border:1.5px dashed rgba(148,163,184,.4);display:grid;place-items:center;color:#94A3B8;font-size:18px;box-shadow:none">+</div><span class="roam-pname" style="color:#8590A6">Seat</span></button>` : ""}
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
        <h3><span>● Qapita Wing</span><span class="roam-app-chip">Target-based · ${inCount}/${members.length} Online</span><span class="roam-app-chip">Single Team · Qapita Manager</span></h3>
        ${r.dashboard !== "Candidate" ? `<button class="roam-drop-btn" data-action="jump-perf" data-client="Qapita">Metrics Dump →</button>` : ""}
      </div>
      <div class="roam-room-grid" style="grid-template-columns:repeat(auto-fit,minmax(310px,1fr))">
        <div class="roam-room ${ui.activeRoom === "Qapita · Cohort 2" ? "active-huddle" : ""}">
          <div class="roam-room-head">
            <div><div class="roam-room-title">Qapita · Cohort 2 (Ramped)</div><div class="roam-room-sub">Qapita Manager · ${c2.length} active callers</div></div>
            <div style="display:flex;gap:5px;align-items:center"><span class="roam-app-chip">Dialer</span>${renderRoomDropBtn("Qapita · Cohort 2")}</div>
          </div>
          <div class="roam-avatars">${renderMyPresenceInRoom("Qapita · Cohort 2")}${c2.map(renderPerson).join("")}</div>
        </div>
        <div class="roam-room ${ui.activeRoom === "Qapita · Cohort 3" ? "active-huddle" : ""}">
          <div class="roam-room-head">
            <div><div class="roam-room-title">Qapita · Cohort 3 (New)</div><div class="roam-room-sub">3 Ramping · 2 Not started (Soumya, Monjita)</div></div>
            <div style="display:flex;gap:5px;align-items:center"><span class="roam-app-chip">Onboarding</span>${renderRoomDropBtn("Qapita · Cohort 3")}</div>
          </div>
          <div class="roam-avatars">
            ${renderMyPresenceInRoom("Qapita · Cohort 3")}
            ${c3.map(renderPerson).join("")}
            ${r.dashboard !== "Candidate" ? `<button class="roam-person" data-action="request-seat" data-client="Qapita" data-team="Qapita Calling Team"><div class="roam-av" style="border:1.5px dashed rgba(148,163,184,.4);display:grid;place-items:center;color:#94A3B8;font-size:18px;box-shadow:none">+</div><span class="roam-pname" style="color:#8590A6">Seat</span></button>` : ""}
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
        <h3><span>● Theater, Kutlerri &amp; AntBox HQ</span><span class="roam-app-chip">All-Hands · Bench Pool (${b.length})</span></h3>
        ${r.dashboard === "AntBox" ? `<div style="display:flex;gap:6px"><button class="roam-drop-btn" data-action="open-add-candidate">+ Add Bench</button><button class="roam-drop-btn" data-tab="Sheet DB">SQLite DB →</button></div>` : ""}
      </div>
      <div class="roam-room-grid">
        <div class="roam-room theater-room ${ui.activeRoom === "AntBox Theater" ? "active-huddle" : ""}">
          <div class="roam-room-head">
            <div><div class="roam-room-title">🎭 AntBox Theater</div><div class="roam-room-sub">All-Hands, Townhalls &amp; Friday Demo Day</div></div>
            <div style="display:flex;gap:5px;align-items:center"><span class="roam-app-chip">Stage</span>${renderRoomDropBtn("AntBox Theater")}</div>
          </div>
          <div class="roam-avatars">
            ${renderMyPresenceInRoom("AntBox Theater")}
            ${data.antboxUsers.map(p => `<button class="roam-person" data-open-staff="${esc(p.name)}"><div class="roam-av ${p.status}">${avatarSvg(p.av)}</div><span class="roam-palias">${p.role === "admin" ? "Admin" : "AM"}</span><span class="roam-pname">${esc(p.name.split(" ")[0])}</span></button>`).join("")}
          </div>
        </div>
        ${kutCl ? `<div class="roam-room ${ui.activeRoom === "Kutlerri Pod" ? "active-huddle" : ""}">
          <div class="roam-room-head">
            <div><div class="roam-room-title">Kutlerri Launch Pod</div><div class="roam-room-sub">AM: ${esc(kutCl.am)} · Internal Review</div></div>
            <div style="display:flex;gap:5px;align-items:center"><span class="roam-app-chip">${kutMembers.length} in</span>${renderRoomDropBtn("Kutlerri Pod")}</div>
          </div>
          <div class="roam-avatars">
            ${renderMyPresenceInRoom("Kutlerri Pod")}
            ${kutMembers.map(renderPerson).join("")}
            ${r.dashboard === "AntBox" ? `<button class="roam-person" data-action="open-deploy-bench" data-client="Kutlerri"><div class="roam-av" style="border:1.5px dashed rgba(167,139,250,.55);display:grid;place-items:center;color:#C4B5FD;font-size:18px;box-shadow:none">+</div><span class="roam-pname" style="color:#C4B5FD">Deploy</span></button>` : ""}
          </div>
        </div>` : ""}
        ${r.dashboard === "AntBox" ? `<div class="roam-room ${ui.activeRoom === "AntBox Bench Lounge" ? "active-huddle" : ""}">
          <div class="roam-room-head">
            <div><div class="roam-room-title">AntBox Bench Pool</div><div class="roam-room-sub">In <span class="mono">candidates</span> only · Ready to deploy</div></div>
            <span class="roam-app-chip">${b.length} ready</span>
          </div>
          <div class="roam-avatars">
            ${b.map(c => `<button class="roam-person" data-open-candidate="${c.id}"><div class="roam-av in">${avatarSvg(c.av)}</div><span class="roam-palias">Bench</span><span class="roam-pname">${esc(c.name)}</span></button>`).join("") || `<span style="font-size:11.5px;color:#8590A6;padding:8px 2px">All candidates deployed</span>`}
          </div>
        </div>` : ""}
      </div>
    </div>`;
  };

  // Roam Right-Hand Overworld Directory Panel (just like Roam's R&D minimap!)
  const renderOverworld = () => {
    const groups = [
      ...visibleClients.map(cl => ({
        id: cl.id,
        title: cl.name,
        list: deployed(data).filter(c => c.client === cl.id)
      })),
      ...(r.dashboard === "AntBox" ? [{ id: "lobby", title: "Bench Pool", list: bench(data) }] : [])
    ];
    return `<aside class="roam-overworld">
      <div style="display:flex;align-items:center;justify-content:space-between;padding:0 2px">
        <span style="font:700 11px/1 var(--font-mono);letter-spacing:.08em;color:#8D97AB;text-transform:uppercase">Overworld Directory</span>
        <span class="mono" style="font-size:11px;color:#34D399">● ${deployed(data).filter(c => c.status === "in").length} in</span>
      </div>
      ${groups.map(g => `<div class="overworld-card">
        <div class="overworld-head" data-floor-filter="${g.id}"><span>${esc(g.title)}</span><span>${g.list.filter(x => x.status === "in").length}/${g.list.length}</span></div>
        <div class="overworld-dots">
          ${g.list.map(c => `<button class="ow-mini ${c.fullAccess ? c.status : "out"}" data-open-candidate="${c.id}" data-hover-candidate="${c.id}" title="${esc(c.name)}${c.alias ? " (" + esc(c.alias) + ")" : ""} · ${esc(c.team)}">${avatarSvg(c.av)}</button>`).join("") || `<span style="grid-column:1/-1;font-size:11px;color:#6E788C">Empty pod</span>`}
        </div>
      </div>`).join("")}
      <div class="overworld-card" style="margin-top:auto">
        <div class="overworld-head" data-tab="Attendance"><span>AntBox People</span><span style="color:#34D399">HRMS ↔</span></div>
        <div style="font-size:11px;color:#8D97AB;line-height:1.45">
          ${esc(data.hrmsConfig?.lastProbeStatus === "connected_live" ? "Live API Connected" : "Synced · people.theantbox.com")}<br>
          <span class="mono" style="color:#C4B5FD">${data.hrmsConfig?.outbox?.pending || 0} queued · ${data.hrmsConfig?.outbox?.synced || 0} pushed</span>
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
          <button class="seg-btn ${ui.statusFilter === "in" ? "active" : ""}" data-status-filter="in"><span class="seg-dot" style="background:var(--ok)"></span>Active</button>
          <button class="seg-btn ${ui.statusFilter === "leave" ? "active" : ""}" data-status-filter="leave"><span class="seg-dot" style="background:var(--warn)"></span>Leave</button>
          <button class="seg-btn ${ui.statusFilter === "out" ? "active" : ""}" data-status-filter="out"><span class="seg-dot" style="background:#94A3B8"></span>Out</button>
        </div>
        <button class="seg-btn" style="background:${isLightTheme ? "rgba(255,255,255,.92)" : "rgba(22,26,36,.88)"};border:1px solid ${isLightTheme ? "var(--line)" : "rgba(255,255,255,.12)"};color:${isLightTheme ? "var(--ink)" : "#E5E9F2"}" data-action="toggle-floor-theme">${isLightTheme ? "🌙 Roam Dark" : "☀ Light HQ"}</button>
        <input id="floorSearch" class="input" style="width:200px;border-radius:99px;padding:7px 14px" placeholder="Find person, alias..." value="${esc(ui.searchQuery)}">
      </div>
    </div>

    <div class="hq-stage" style="transform:scale(${ui.zoom})">
      <div class="roam-hq-window ${isLightTheme ? "light-theme" : ""}">
        <div class="roam-window-bar">
          <div class="roam-traffic"><i></i><i></i><i></i></div>
          <div class="roam-center-mark">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M12 2 3 7v10l9 5 9-5V7l-9-5Z" stroke="#A78BFA" stroke-width="2" fill="rgba(124,58,237,.22)"/><path d="M12 22V12m0 0 9-5m-9 5L3 7" stroke="#A78BFA" stroke-width="1.6"/></svg>
            <span>AntBox · Cloud HQ</span>
            <span class="roam-app-chip" style="color:#34D399">● ${deployed(data).filter(c => c.status === "in").length} Live</span>
          </div>
          <div style="display:flex;align-items:center;gap:8px;font-size:11px;color:#8D97AB">
            <span>Click <b>Drop In</b> to join audio · Click avatar for Profile</span>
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

/* ======================== 2. RELATIONAL SHEET DB EXPLORER ======================== */
export function renderSheetDbView(data, ui) {
  const q = ui.dbSearch.trim().toLowerCase();
  const dep = deployed(data);
  const lightRows = dep.filter(c => c.client === "Light");
  const qapitaRows = dep.filter(c => c.client === "Qapita");
  const kutRows = dep.filter(c => c.client === "Kutlerri");

  const tabs = [
    { id: "all_teams", label: `All teams (${dep.length})` },
    { id: "candidates_table", label: `candidates (${data.candidates.length})` },
    { id: "Light", label: `Light (${lightRows.length})` },
    { id: "Qapita", label: `Qapita (${qapitaRows.length})` },
    { id: "Kutlerri", label: `Kutlerri (${kutRows.length})` },
    { id: "antbox_table", label: `antbox_users (${data.antboxUsers.length})` }
  ];

  let head = [], body = [];
  if (ui.dbTable === "candidates_table") {
    head = ["Candidate ID", "EMP ID", "Name", "Email", "Deployment Status", "Client Table Mapping", "Action"];
    body = data.candidates.filter(c => !q || `${c.name} ${c.email} ${c.client || "bench"} ${c.alias}`.toLowerCase().includes(q)).map(c => [
      `<span class="mono" style="font-size:11.5px;color:var(--muted)">${c.id}</span>`,
      `<span class="mono">${c.empId}</span>`,
      `<b>${esc(c.name)}</b>${c.alias ? ` <span class="badge badge-brand" style="font-size:10px;padding:1px 6px">${esc(c.alias)}</span>` : ""}`,
      `<span class="mono" style="font-size:11.5px;color:var(--muted)">${esc(c.email)}</span>`,
      c.client ? `<span class="badge badge-ok">Deployed → ${c.client}</span>` : `<span class="badge badge-warn">AntBox Candidate Only</span>`,
      c.client ? `${esc(c.team)} (Mgr: ${esc(c.manager)})` : `<span style="color:var(--muted)">Not in any client table</span>`,
      c.client ? `<button class="btn btn-sm" data-open-candidate="${c.id}">Inspect</button>` : `<button class="btn btn-sm btn-primary" data-action="open-deploy-bench" data-cid="${c.id}">Deploy to Client</button>`
    ]);
  } else if (ui.dbTable === "Light") {
    head = ["Alias", "Real Name", "AntBox Email", "Light Email", "Team", "Manager", "IIM Manager", "Score"];
    body = lightRows.filter(c => !q || `${c.alias} ${c.name} ${c.email} ${c.clientEmail} ${c.team} ${c.manager} ${c.iimManager}`.toLowerCase().includes(q)).map(c => [
      `<span class="badge badge-brand">${esc(c.alias)}</span>`,
      `<b style="cursor:pointer" data-open-candidate="${c.id}">${esc(c.name)}</b>`,
      `<span class="mono" style="font-size:11.5px;color:var(--muted)">${esc(c.email)}</span>`,
      c.clientEmail ? `<span class="mono" style="font-size:11.5px;color:var(--brand-deep)">${esc(c.clientEmail)}</span>` : `<span style="color:var(--subtle)">—</span>`,
      esc(c.team), `<b>${esc(c.manager)}</b>`,
      c.iimManager ? `<span class="badge badge-blue">${esc(c.iimManager)}</span>` : `<span style="color:var(--subtle)">—</span>`,
      `<span class="mono"><b>${c.dailyScore ?? "—"}%</b></span>`
    ]);
  } else if (ui.dbTable === "Qapita") {
    head = ["Name", "Email", "Role", "Cohort", "Calling Status", "Team", "Manager"];
    body = qapitaRows.filter(c => !q || `${c.name} ${c.email} ${c.cohort} ${c.callingStatus}`.toLowerCase().includes(q)).map(c => [
      `<b style="cursor:pointer" data-open-candidate="${c.id}">${esc(c.name)}</b>`,
      `<span class="mono" style="font-size:11.5px;color:var(--muted)">${esc(c.email)}</span>`,
      esc(c.role),
      `<span class="badge ${c.cohort.includes("Cohort 2") ? "badge-ok" : "badge-brand"}">${esc(c.cohort)}</span>`,
      `<span class="badge ${c.callingStatus === "Active" ? "badge-ok" : c.callingStatus === "Ramping" ? "badge-blue" : "badge-warn"}">${esc(c.callingStatus)}</span>`,
      esc(c.team), `<b>${esc(c.manager)}</b>`
    ]);
  } else if (ui.dbTable === "Kutlerri") {
    head = ["Name", "Team", "Manager", "IIM Manager", "Head"];
    body = kutRows.map(c => [`<b style="cursor:pointer" data-open-candidate="${c.id}">${esc(c.name)}</b>`, esc(c.team), esc(c.manager), esc(c.iimManager || "—"), esc(c.head || "—")]);
  } else if (ui.dbTable === "antbox_table") {
    head = ["ID", "Name", "Role", "Managed Clients", "Email"];
    body = data.antboxUsers.map(a => [
      `<span class="mono">${a.id}</span>`, `<b>${esc(a.name)}</b>`, esc(a.title),
      a.clientsManaged.map(cl => `<span class="badge badge-brand" style="margin-right:4px">${cl}</span>`).join(""),
      `<span class="mono" style="font-size:12px">${esc(a.email)}</span>`
    ]);
  } else {
    head = ["Client", "Name", "Light Alias", "Team", "Manager", "IIM Manager", "Head", "Calling / Status"];
    body = dep.filter(c => !q || `${c.client} ${c.name} ${c.alias} ${c.team} ${c.manager} ${c.iimManager}`.toLowerCase().includes(q)).map(c => [
      `<span class="badge ${c.client === "Light" ? "badge-brand" : c.client === "Qapita" ? "badge-blue" : "badge-neutral"}">${c.client}</span>`,
      `<b style="cursor:pointer" data-open-candidate="${c.id}">${esc(c.name)}</b>`,
      c.alias ? `<span class="mono" style="color:var(--brand-deep);font-weight:600">${esc(c.alias)}</span>` : "—",
      esc(c.team), esc(c.manager), c.iimManager ? esc(c.iimManager) : "—", esc(c.head || "—"),
      c.callingStatus ? `<span class="badge ${c.callingStatus === "Active" ? "badge-ok" : c.callingStatus === "Ramping" ? "badge-blue" : "badge-warn"}">${esc(c.callingStatus)}</span>`
        : `<span class="badge ${c.status === "in" ? "badge-ok" : c.status === "leave" ? "badge-warn" : "badge-neutral"}">${c.status === "in" ? "Clocked in" : c.status === "leave" ? "On leave" : "Out"}</span>`
    ]);
  }

  return `<div class="container">
    <div class="card">
      <div class="card-head">
        <div>
          <div class="card-title">Relational SQLite DB Explorer (<span class="mono">db/antbox_ims.sqlite</span>)</div>
          <div class="card-sub">Linked to Master Google Sheet (<a href="https://docs.google.com/spreadsheets/d/${esc(data.sheetIds.masterSheetId)}/edit" target="_blank" rel="noopener noreferrer" style="color:var(--brand-deep);font-weight:600">AntBox client teams master sheet ↗</a>). Normalized foreign keys: <span class="mono">candidates</span> → <span class="mono">client_deployments</span>.</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-sm" data-action="open-add-candidate">+ Add Bench Candidate</button>
          <button class="btn btn-sm btn-primary" data-action="open-deploy-bench">+ Deploy Candidate</button>
          <a class="btn btn-sm" href="/api/db/${encodeURIComponent(ui.dbTable)}/export.csv" download>↓ Export CSV</a>
        </div>
      </div>
      <div class="schema-flow">
        <div class="schema-box"><b>candidates</b><div style="color:var(--muted);font-size:11px">${data.counts.totalCandidates} total (${data.counts.benchTotal} bench)</div></div>
        <span style="color:var(--brand);font-weight:700">1 ──▶ 0..1</span>
        <div class="schema-box"><b>Light view</b><div style="color:var(--muted);font-size:11px">${lightRows.length} · 8 teams · Alias + IIM Mgr</div></div>
        <div class="schema-box"><b>Qapita view</b><div style="color:var(--muted);font-size:11px">${qapitaRows.length} · 1 team · 1 manager</div></div>
        <div class="schema-box"><b>Kutlerri view</b><div style="color:var(--muted);font-size:11px">${kutRows.length} · Internal Review</div></div>
        <span style="color:var(--subtle)">|</span>
        <div class="schema-box" style="background:var(--brand-soft)"><b>antbox_users</b><div style="color:var(--brand-deep);font-size:11px">${data.antboxUsers.length} · Rohit &amp; AMs</div></div>
      </div>
    </div>

    <div class="card">
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:14px">
        <div class="seg-group" style="flex-wrap:wrap">${tabs.map(t => `<button class="seg-btn ${ui.dbTable === t.id ? "active" : ""}" data-db-table="${t.id}">${esc(t.label)}</button>`).join("")}</div>
        <input id="dbSearch" class="input" style="width:230px;border-radius:99px;padding:7px 14px" placeholder="Filter rows..." value="${esc(ui.dbSearch)}">
      </div>
      <div class="table-wrap">
        ${body.length ? `<table><thead><tr>${head.map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody>${body.map(r => `<tr>${r.map(cell => `<td>${cell}</td>`).join("")}</tr>`).join("")}</tbody></table>`
          : `<div style="padding:28px;text-align:center;color:var(--muted);border:1px dashed var(--line);border-radius:14px">No rows in <b>${esc(ui.dbTable)}</b> yet. Click <b>+ Deploy Candidate</b> to map Natasha into ${esc(ui.dbTable)} and persist to SQLite.</div>`}
      </div>
    </div>
  </div>`;
}

/* ======================== 3. CLIENT HEALTH & POCs ======================== */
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
      <div class="stat-card"><div class="stat-label">Total AntBox Candidates <span class="badge badge-brand">3 Clients</span></div><div class="stat-val tnum">${data.counts.totalCandidates}</div><div class="stat-sub">${data.counts.deployedTotal} deployed · ${data.counts.benchTotal} in AntBox pool</div></div>
      <div class="stat-card"><div class="stat-label">Clocked In Today <span class="badge badge-ok">HRMS ↔ IMS</span></div><div class="stat-val tnum">${activeCount}<span style="font-size:18px;color:var(--muted)">/${fc.length}</span></div><div class="stat-sub">${Math.round((activeCount / Math.max(1, fc.length)) * 100)}% presence across scope</div></div>
      <div class="stat-card"><div class="stat-label">Active Avg Score <span class="badge badge-neutral">0–100%</span></div><div class="stat-val tnum">${avgScore}%</div><div class="stat-sub">Light (Daily Donut) + Qapita (Std vs Actual)</div></div>
      <div class="stat-card"><div class="stat-label">Open Tickets &amp; Removals</div><div class="stat-val tnum">${openTks}</div><div class="stat-sub">${replTks} removal/replacement request${replTks === 1 ? "" : "s"}</div></div>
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
          return `<div class="card" style="background:var(--paper);border-style:dashed"><div class="card-head"><div><div class="card-title">${esc(cl.name)}</div><div class="card-sub">${esc(cl.industry)}</div></div><span class="badge badge-neutral">Summary Only</span></div><p style="font-size:13px;color:var(--muted)">Handled by <b>${esc(cl.am)}</b>. ${members.length} interns currently deployed.</p></div>`;
        }
        return `<div class="card">
          <div class="card-head"><div><div class="card-title">${esc(cl.name)}</div><div class="card-sub">${esc(cl.industry)}</div></div><span class="badge ${cl.model === "Task-based" ? "badge-brand" : cl.model === "Target-based" ? "badge-blue" : "badge-neutral"}">${cl.model}</span></div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;margin-bottom:14px">
            <div>
              <div style="font:800 32px/1 var(--font-display)" class="tnum">${inCount}/${members.length}</div>
              <div style="font-size:12.5px;color:var(--muted);margin-top:4px">${members.length ? "Clocked in today" : "Onboarding · 0 deployed"}</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">
                <span class="badge badge-neutral">${clOpen} open tickets</span>
                <span class="badge ${clRepl ? "badge-danger" : "badge-ok"}">${clRepl} removals</span>
                ${clAvg != null ? `<span class="badge badge-brand">Avg ${clAvg}%</span>` : `<span class="badge badge-neutral">No IMS Score</span>`}
              </div>
            </div>
            ${ringSvg(pct, 74, pct >= 75 ? "var(--ok)" : "var(--warn)")}
          </div>
          <div style="border-top:1px solid var(--line);padding-top:11px;display:flex;flex-direction:column;gap:7px;font-size:12.5px">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span style="color:var(--muted)">AntBox AM (POC)</span>
              ${r.id === "admin" ? `<select class="select" style="width:auto;padding:3px 10px;font-size:12px;border-radius:99px" data-reassign-am="${cl.id}">${data.antboxUsers.filter(u => u.role === "account_manager").map(am => `<option value="${esc(am.name)}" ${cl.am === am.name ? "selected" : ""}>${esc(am.name)}</option>`).join("")}</select>` : `<b>${esc(cl.am)}</b>`}
            </div>
            <div style="display:flex;justify-content:space-between"><span style="color:var(--muted)">Client Head</span><b>${esc(cl.head)}</b></div>
            <div style="display:flex;justify-content:space-between"><span style="color:var(--muted)">Teams Mapped</span><b>${cl.teams.length} team${cl.teams.length === 1 ? "" : "s"}</b></div>
          </div>
        </div>`;
      }).join("")}
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-head"><div><div class="card-title">Weekly Attendance Trend</div><div class="card-sub">Two-way synced with people.theantbox.com</div></div><span class="badge badge-ok">Live Today</span></div>
        <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:14px;align-items:end;height:155px;padding-top:12px">
          ${weekDays.map(([d, v], idx) => `<div style="display:flex;flex-direction:column;align-items:center;gap:8px;height:100%;justify-content:flex-end"><span class="mono" style="font-size:11.5px;font-weight:600;color:${idx === 4 ? "var(--brand-deep)" : "var(--muted)"}">${v}%</span><div style="width:100%;max-width:44px;height:${Math.max(16, v * 1.02)}px;border-radius:10px 10px 4px 4px;background:${idx === 4 ? "linear-gradient(180deg,var(--brand),#A855F7)" : "linear-gradient(180deg,#D9D2FF,#EDE9FE)"};border:1px solid var(--brand-ring)"></div><span style="font-size:12px;font-weight:600">${d}</span></div>`).join("")}
        </div>
      </div>
      <div class="card">
        <div class="card-head"><div><div class="card-title">Client Teams &amp; POC Matrix</div><div class="card-sub">Live SQL query across clients &amp; client_teams</div></div><span class="badge badge-brand">${data.clients.reduce((a, c) => a + c.teams.length, 0)} Teams</span></div>
        <div class="table-wrap" style="max-height:220px;overflow-y:auto">
          <table><thead><tr><th>Client</th><th>Team</th><th>Manager</th><th>Head</th><th>Interns</th></tr></thead><tbody>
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

/* ======================== 4. PERFORMANCE (LIGHT 3-STATE DONUTS + QAPITA DATA DUMP & DONUTS) ======================== */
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
    <div class="card" style="background:linear-gradient(135deg,#FFFFFF 0%,#F8F5FF 100%);border-color:var(--brand-ring)">
      <div class="card-head" style="margin-bottom:8px">
        <div>
          <div class="card-title">Performance &amp; Daily Proof-of-Work Donuts (0–100%)</div>
          <div class="card-sub">
            <b>Light (Daily):</b> 3-state tasks (<span style="color:var(--ok-ink)">Completed</span> / <span style="color:var(--brand-deep)">In progress</span> / Not started) · Unfinished tasks auto-rollover next day · Visible to Manager, AM &amp; Rohit.<br>
            <b>Qapita:</b> Standard vs Actual metrics dumped to shared spreadsheet · Donut out of 100% · Visible to Qapita Manager &amp; Rohit.
          </div>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <span class="badge badge-brand mono">Date: ${esc(data.currentWorkDate)}</span>
          <div class="seg-group">${["daily", "weekly", "monthly"].map(p => `<button class="seg-btn ${ui.perfPeriod === p ? "active" : ""}" data-perf-period="${p}">${p[0].toUpperCase() + p.slice(1)}</button>`).join("")}</div>
        </div>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:10px">
        ${clientOpts.length > 1 ? `<select class="select" style="width:auto;min-width:170px" id="perfClientFilter"><option value="all">All Clients (${clientOpts.length})</option>${clientOpts.map(cid => `<option value="${cid}" ${ui.perfClient === cid ? "selected" : ""}>${cid} (${clientById(data, cid)?.model || ""})</option>`).join("")}</select>` : ""}
        ${teamOpts.length > 1 ? `<select class="select" style="width:auto;min-width:210px" id="perfTeamFilter"><option value="all">All Teams (${teamOpts.length})</option>${teamOpts.map(t => `<option value="${esc(t)}" ${ui.perfTeam === t ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>` : ""}
        ${showLightSection ? `<button class="btn btn-sm" data-action="rollover-tasks" style="margin-left:auto">⏭ End Day &amp; Auto-Rollover Unfinished Tasks</button>` : ""}
      </div>
    </div>

    ${showLightSection ? `
      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">Light — Daily Action-Item Donut Charts (${esc(data.currentWorkDate)})</div>
            <div class="card-sub">Live 3-state progress (<b style="color:var(--ok-ink)">Completed</b>, <b style="color:var(--brand-deep)">In progress</b>, Not started) visible to Light Manager, AntBox AM &amp; Rohit. Unfinished items roll over to next day automatically.</div>
          </div>
          <span class="badge badge-brand">${lightRows.length} Light Interns</span>
        </div>
        <div class="grid-3">
          ${lightRows.slice(0, 9).map(c => {
            const tb = c.taskBreakdown || { completed: 0, inProgress: 0, notStarted: 0, total: 0 };
            return `<div style="background:var(--paper);border:1px solid var(--line);border-radius:16px;padding:13px;display:flex;flex-direction:column;gap:9px">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
                <div style="cursor:pointer" data-open-candidate="${c.id}">
                  <b style="font-size:13.5px">${esc(c.name)}</b> <span class="badge badge-brand" style="font-size:10px;padding:1px 6px">${esc(c.alias)}</span>
                  <div style="font-size:11.5px;color:var(--muted)">${esc(c.team)} · Mgr: ${esc(c.manager)}</div>
                  <div style="font-size:11px;margin-top:4px;display:flex;gap:6px;flex-wrap:wrap">
                    <span style="color:var(--ok-ink);font-weight:600">${tb.completed} Done</span>
                    <span style="color:var(--brand-deep);font-weight:600">${tb.inProgress} WIP</span>
                    <span style="color:var(--muted)">${tb.notStarted} Not started</span>
                  </div>
                </div>
                ${taskDonutSvg(tb, c.dailyScore, 64)}
              </div>
              <div style="display:flex;flex-direction:column;gap:5px">
                ${c.actionItems.map(i => `<div style="background:var(--surface);border:1px solid var(--line);border-radius:9px;padding:6px 8px;display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:11.5px">
                  <div style="min-width:0;overflow:hidden;text-overflow:ellipsis">
                    <span>${esc(i.text)}</span>
                    ${i.rolledOverFrom ? `<span class="badge badge-warn" style="font-size:9px;padding:1px 4px;margin-left:4px">Rolled ${esc(i.rolledOverFrom)}</span>` : ""}
                  </div>
                  <div style="display:flex;align-items:center;gap:4px;flex:none">
                    <span class="badge ${taskStatusBadge(i.status)}" style="font-size:9.5px;padding:1px 6px">${taskStatusLabel(i.status)}</span>
                    <button class="btn btn-sm ${i.reviewed ? "btn-ok" : ""}" style="padding:1px 6px;font-size:10px" data-action="verify-task" data-tid="${i.id}" data-reviewed="${i.reviewed ? "0" : "1"}">${i.reviewed ? "✓" : "Sign"}</button>
                  </div>
                </div>`).join("") || `<div style="font-size:11.5px;color:var(--muted);padding:6px">All tasks completed for prior day.</div>`}
              </div>
            </div>`;
          }).join("")}
        </div>
      </div>` : ""}

    ${showQapitaSection && qapitaCl ? `
      <div class="grid-2">
        <div class="card" style="border-color:var(--blue);background:linear-gradient(135deg,#FFFFFF 0%,#F0F7FF 100%)">
          <div class="card-head">
            <div>
              <div class="card-title">Qapita Manager Data Dump → Shared Sheet</div>
              <div class="card-sub">Dump individual candidate actuals here — automatically updates SQLite, calculates Standard vs Actual Donut %, and syncs to the shared spreadsheet.</div>
            </div>
            <a class="btn btn-sm" href="/api/qapita/export.csv" download>↓ Sheet CSV (Formulas)</a>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <div class="field" style="grid-column:1/-1">
              <label for="dumpCand">Select Qapita Candidate</label>
              <select id="dumpCand" class="select">${qapitaRows.map(c => `<option value="${c.id}">${esc(c.name)} (${esc(c.cohort.split(" ")[0] + " " + c.cohort.split(" ")[1])} · Current ${c.dailyScore ?? 0}%)</option>`).join("")}</select>
            </div>
            <div class="field"><label for="dumpCalls">Actual Outbound Calls (Std: ${data.qapitaStandards.find(s => s.key === "calls")?.standard ?? 50})</label><input id="dumpCalls" type="number" min="0" class="input mono" value="46"></div>
            <div class="field"><label for="dumpDemos">Actual Demos Booked (Std: ${data.qapitaStandards.find(s => s.key === "demos")?.standard ?? 5})</label><input id="dumpDemos" type="number" min="0" class="input mono" value="5"></div>
            <div class="field"><label for="dumpFollowups">Actual Follow-ups (Std: ${data.qapitaStandards.find(s => s.key === "followups")?.standard ?? 30})</label><input id="dumpFollowups" type="number" min="0" class="input mono" value="27"></div>
            <div style="display:flex;align-items:flex-end">
              <button class="btn btn-primary" style="width:100%" data-action="submit-qapita-dump">Dump &amp; Sync to Shared Sheet</button>
            </div>
          </div>
          <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--line);display:flex;justify-content:space-between;align-items:center;font-size:11.5px;color:var(--muted);flex-wrap:wrap;gap:6px">
            <span>Last sync: <b>${esc(qapitaCl.sheetLastSync || "Today")}</b></span>
            <a href="https://docs.google.com/spreadsheets/d/${esc(data.sheetIds.qapitaSheetId)}/edit" target="_blank" rel="noopener noreferrer" style="color:var(--blue-ink);font-weight:600">Open Shared Qapita Sheet ↗</a>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">Qapita Standard Metrics &amp; Recent Dumps</div>
              <div class="card-sub">Standard benchmark values shared with Qapita Manager &amp; Rohit (Admin).</div>
            </div>
            <button class="btn btn-sm btn-primary" data-action="save-qapita-standards">Save Standards</button>
          </div>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:14px">
            ${data.qapitaStandards.map(s => `<div style="background:var(--paper);border:1px solid var(--line);border-radius:12px;padding:10px">
              <div style="font-size:11px;font-weight:700;color:var(--muted)">${esc(s.label)} (${Math.round(s.weight * 100)}%)</div>
              <input id="std-${s.key}" type="number" min="1" class="input mono" style="margin-top:6px;padding:5px 8px;font-weight:700" value="${s.standard}">
            </div>`).join("")}
          </div>
          <div style="font:700 12px/1 var(--font-display);color:var(--muted);margin-bottom:6px">RECENT DATA DUMPS TO SHARED SHEET</div>
          <div style="display:flex;flex-direction:column;gap:6px;max-height:135px;overflow-y:auto">
            ${data.qapitaDumps.slice(0, 5).map(d => `<div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;padding:6px 9px;background:var(--paper);border:1px solid var(--line);border-radius:9px">
              <div><b>${esc(d.candidateName)}</b> <span class="mono" style="color:var(--muted)">C:${d.calls} D:${d.demos} F:${d.followups}</span></div>
              <span class="badge badge-blue mono">${d.computedScore}% · ${esc(d.dumpedBy)}</span>
            </div>`).join("") || `<div style="font-size:12px;color:var(--muted)">No dumps logged yet.</div>`}
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">Qapita — Standard vs Actual Performance Donuts (Cohort 2 &amp; Cohort 3)</div>
            <div class="card-sub">Visible to Qapita Manager &amp; Rohit (Admin). Donut ring shows weighted performance out of 100% against Standard Values.</div>
          </div>
          <span class="badge badge-blue">${qapitaRows.length} Qapita Interns</span>
        </div>
        <div class="grid-3">
          ${qapitaRows.map(c => `<div style="background:var(--paper);border:1px solid var(--line);border-radius:16px;padding:13px;display:flex;flex-direction:column;gap:9px;cursor:pointer" data-open-candidate="${c.id}">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
              <div>
                <b style="font-size:13.5px">${esc(c.name)}</b>
                <div style="display:flex;gap:4px;margin-top:4px">
                  <span class="badge ${c.cohort.includes("Cohort 2") ? "badge-ok" : "badge-brand"}" style="font-size:10px;padding:1px 6px">${esc(c.cohort.split(" ")[0] + " " + c.cohort.split(" ")[1])}</span>
                  <span class="badge ${c.callingStatus === "Active" ? "badge-ok" : c.callingStatus === "Ramping" ? "badge-blue" : "badge-warn"}" style="font-size:10px;padding:1px 6px">${esc(c.callingStatus)}</span>
                </div>
              </div>
              ${ringSvg(c.dailyScore ?? 0, 64, (c.dailyScore ?? 0) >= 85 ? "var(--ok)" : "var(--blue)")}
            </div>
            <div style="display:flex;flex-direction:column;gap:5px">
              ${(c.metricBreakdown || []).map(m => `<div style="font-size:11px">
                <div style="display:flex;justify-content:space-between;margin-bottom:2px"><span style="color:var(--muted)">${esc(m.label)}</span><span class="mono"><b>${m.actual}</b> / ${m.standard} (${m.pct}%)</span></div>
                <div class="bar" style="height:5px"><i class="${m.pct >= 100 ? "ok" : ""}" style="width:${m.pct}%"></i></div>
              </div>`).join("")}
            </div>
          </div>`).join("")}
        </div>
      </div>` : ""}

    <div class="card">
      <div class="card-head"><div><div class="card-title">Complete Candidate Scoreboard (${rows.length})</div><div class="card-sub">Click any row to open full Profile Drawer</div></div></div>
      <div class="table-wrap"><table><thead><tr><th>Candidate</th><th>Client &amp; Team</th><th>Manager / IIM</th><th>${ui.perfPeriod[0].toUpperCase() + ui.perfPeriod.slice(1)} Score</th><th>4-Week Trend</th><th>Proof of Work Basis</th></tr></thead><tbody>
        ${rows.map(c => {
          const sc = scoreByPeriod(c, ui.perfPeriod);
          const tb = c.taskBreakdown;
          const basis = c.clientModel === "Task-based" ? `${tb?.completed || 0} Done · ${tb?.inProgress || 0} WIP · ${tb?.notStarted || 0} Not started`
            : c.clientModel === "Target-based" ? (c.callingStatus === "Not started" ? "Calling not started yet" : `Calls ${c.metrics?.calls || 0}/${c.metrics?.calls_target || 50} · Demos ${c.metrics?.demos || 0}/${c.metrics?.demos_target || 5} · FU ${c.metrics?.followups || 0}/${c.metrics?.followups_target || 30}`)
            : "Reviewed internally (no IMS score)";
          return `<tr style="cursor:pointer" data-open-candidate="${c.id}">
            <td><div class="person-cell"><div class="av-sm">${avatarSvg(c.av)}</div><div><b>${esc(c.name)}</b>${c.alias ? ` <span class="badge badge-brand" style="font-size:10px;padding:1px 6px">${esc(c.alias)}</span>` : ""}<div style="font-size:11.5px;color:var(--muted)">${c.cohort ? esc(c.cohort) : esc(c.empId)}</div></div></div></td>
            <td><b>${c.client}</b><div style="font-size:11.5px;color:var(--muted)">${esc(c.team)}</div></td>
            <td><b>${esc(c.manager)}</b>${c.iimManager ? `<div style="font-size:11.5px;color:var(--blue-ink)">IIM: ${esc(c.iimManager)}</div>` : ""}</td>
            <td>${sc == null ? `<span class="badge badge-neutral">Internal Review</span>` : c.callingStatus === "Not started" ? `<span class="badge badge-warn">Not started</span>` : `<div class="bar-wrap"><div class="bar"><i class="${scoreClass(sc)}" style="width:${sc}%"></i></div><b class="mono" style="min-width:34px">${sc}%</b></div>`}</td>
            <td>${sparklineSvg(c.trend)}</td>
            <td style="font-size:12px;color:var(--ink-2)">${esc(basis)}</td>
          </tr>`;
        }).join("")}
      </tbody></table></div>
    </div>
  </div>`;
}

/* ======================== 5. FULL-FLEDGED ANTBOX PEOPLE HRMS (people.theantbox.com) & ATTENDANCE ======================== */
export function renderAttendanceView(data) {
  const r = data.persona;
  const fc = fullDeployed(data);
  const summaryOthers = deployed(data).filter(c => !c.fullAccess);
  const myCand = r.candidateId ? data.candidates.find(c => c.id === r.candidateId) : null;
  const myStaff = data.antboxUsers.find(u => u.name === r.name);
  const selfStatus = myCand ? myCand.status : myStaff ? myStaff.status : "in";
  const selfClockIn = myCand ? myCand.clockIn : myStaff ? myStaff.clockIn : "09:00";
  const cfg = data.hrmsConfig || {};
  const probeBadge = cfg.lastProbeStatus === "connected_live" ? "badge-ok" : cfg.lastProbeStatus === "offline_or_blocked" ? "badge-danger" : "badge-warn";
  const offToday = fc.filter(c => c.status === "leave");

  return `<div class="container">
    <!-- AntBox People (people.theantbox.com) Mirror Shift & Balance Strip -->
    <div class="grid-2">
      <div class="card" style="background:linear-gradient(135deg,#FFFFFF 0%,#F5F2FF 100%);border-color:var(--brand-ring);display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap">
        <div>
          <div style="font-size:12px;color:var(--muted)">Today · shift <b>${esc(myCand?.shiftLabel || "2:00 – 10:00 PM")}</b> · <span class="mono">${esc(data.currentWorkDate)}</span></div>
          <div style="font:800 28px/1.15 var(--font-display);margin-top:6px;display:flex;align-items:center;gap:9px" class="tnum">
            <span class="seg-dot" style="width:9px;height:9px;background:${selfStatus === "in" ? "var(--ok)" : "#94A3B8"}"></span>
            <span>${selfStatus === "in" ? "Day active · " + (selfClockIn || "09:00") : "Day ended"}</span>
          </div>
          <div style="font-size:12.5px;color:var(--ink-2);margin-top:4px">Two-way synced with <a href="${esc(data.hrmsBaseUrl)}" target="_blank" rel="noopener noreferrer" style="color:var(--brand-deep);font-weight:700">AntBox People (people.theantbox.com) ↗</a></div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          ${myCand || myStaff ? `<button class="btn ${selfStatus === "in" ? "btn-dark" : "btn-ok"}" data-action="clock-self">${selfStatus === "in" ? "End my day" : "Start my day"}</button>` : ""}
          ${myCand ? `<button class="btn" data-action="simulate-hrms-webhook" data-cid="${myCand.id}">↻ Pull HRMS Event</button>` : ""}
        </div>
      </div>

      <div class="stats-grid" style="grid-template-columns:repeat(3,1fr)">
        <div class="stat-card"><div class="stat-label">Paid leave</div><div class="stat-val tnum">${myCand ? myCand.paidLeaveBalance : "8.5"}</div><div class="stat-sub">AntBox People bal.</div></div>
        <div class="stat-card"><div class="stat-label">Sick leave</div><div class="stat-val tnum">${myCand ? myCand.sickLeaveBalance : "4"}</div><div class="stat-sub">AntBox People bal.</div></div>
        <div class="stat-card">
          <div class="stat-label">Off today</div>
          <div class="stat-val tnum">${offToday.length}</div>
          <div style="display:flex;margin-top:4px">${offToday.slice(0, 4).map((c, i) => `<div style="width:24px;height:24px;margin-left:${i ? "-6px" : "0"};border-radius:50%;border:2px solid #fff">${avatarSvg(c.av)}</div>`).join("") || `<span class="stat-sub">All active</span>`}</div>
        </div>
      </div>
    </div>

    ${r.dashboard === "AntBox" ? `
      <!-- Full-Fledged AntBox People HRMS & DB Connector Console -->
      <div class="grid-2">
        <div class="card" style="border-color:var(--brand-ring)">
          <div class="card-head">
            <div>
              <div class="card-title">AntBox People HRMS Live Connector (<span class="mono">people.theantbox.com</span>)</div>
              <div class="card-sub">Next.js + Auth.js HRMS bridge · Configure credentials or bridge endpoints to pull live employees/attendance and flush IMS clock events.</div>
            </div>
            <span class="badge ${probeBadge}">${esc(cfg.lastProbeStatus || "ready")}</span>
          </div>
          <div style="background:var(--paper);border:1px solid var(--line);border-radius:12px;padding:10px 12px;font-size:12px;color:var(--ink-2);margin-bottom:12px">
            <b>Live Probe Diagnostics:</b> ${esc(cfg.lastProbeDetail || "Click Test Live Connection")}<br>
            <span class="mono" style="font-size:11px;color:var(--muted)">Outbox: ${cfg.outbox?.synced || 0} synced · ${cfg.outbox?.pending || 0} queued · ${cfg.outbox?.failed || 0} failed</span>
          </div>
          <div style="display:flex;gap:7px;flex-wrap:wrap;margin-bottom:14px">
            <button class="btn btn-sm btn-primary" data-action="probe-hrms">⚡ Test Live Connection</button>
            <button class="btn btn-sm" data-action="pull-hrms">↓ Pull Live from people.theantbox.com</button>
            <button class="btn btn-sm" data-action="flush-hrms-outbox">↑ Flush Outbox (${cfg.outbox?.pending || 0})</button>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:9px">
            <div class="field"><label for="hrmsBaseUrl">HRMS Base URL</label><input id="hrmsBaseUrl" class="input mono" value="${esc(cfg.baseUrl || "https://people.theantbox.com")}"></div>
            <div class="field"><label for="hrmsAuthMode">Auth Mode</label><select id="hrmsAuthMode" class="select">
              <option value="api_key" ${cfg.authMode === "api_key" ? "selected" : ""}>API Key (X-API-Key / Bearer)</option>
              <option value="bearer" ${cfg.authMode === "bearer" ? "selected" : ""}>Bearer Token</option>
              <option value="session_cookie" ${cfg.authMode === "session_cookie" ? "selected" : ""}>Auth.js Session Cookie</option>
              <option value="webhook_only" ${cfg.authMode === "webhook_only" ? "selected" : ""}>Signed Webhooks Only</option>
            </select></div>
            <div class="field"><label for="hrmsApiKey">HRMS API Key / Bearer Token</label><input id="hrmsApiKey" type="password" class="input mono" placeholder="${cfg.hasApiKey ? "•••••••• (configured)" : "Paste IMS_BRIDGE_API_KEY"}"></div>
            <div class="field"><label for="hrmsSessionCookie">Auth.js Session Cookie (optional)</label><input id="hrmsSessionCookie" type="password" class="input mono" placeholder="${cfg.hasSessionCookie ? "•••••••• (configured)" : "__Secure-authjs.session-token=..."}"></div>
            <div class="field"><label for="hrmsAttPath">Attendance Pull Path</label><input id="hrmsAttPath" class="input mono" value="${esc(cfg.attendancePath || "/api/ims-sync/attendance")}"></div>
            <div class="field"><label for="hrmsClockPath">Clock Push Path</label><input id="hrmsClockPath" class="input mono" value="${esc(cfg.clockPath || "/api/ims-sync/clock")}"></div>
            <div class="field"><label for="hrmsWebhookSecret">Webhook HMAC Secret</label><input id="hrmsWebhookSecret" class="input mono" placeholder="${esc(cfg.webhookSecretPreview || "antbox-hrms-webhook-secret")}"></div>
            <div class="field"><label for="hrmsDbUrl">Shared HRMS DB URL (optional)</label><input id="hrmsDbUrl" type="password" class="input mono" placeholder="${cfg.hasExternalDbUrl ? "•••••••• (configured)" : "postgres://... (AntBox People DB)"}"></div>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-top:12px;gap:8px;flex-wrap:wrap">
            <label style="display:inline-flex;align-items:center;gap:7px;font-size:12.5px;cursor:pointer"><input id="hrmsAutoSync" type="checkbox" ${cfg.autoSyncEnabled ? "checked" : ""}> Auto-poll people.theantbox.com every ${cfg.pollIntervalSec || 60}s</label>
            <button class="btn btn-sm btn-dark" data-action="save-hrms-config">Save HRMS Connector Config</button>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">Bulk Sync / Import from AntBox People &amp; Outbox Queue</div>
              <div class="card-sub">Paste CSV or JSON exported from <span class="mono">people.theantbox.com</span> to reconcile attendance, shifts &amp; leave balances into SQLite immediately.</div>
            </div>
          </div>
          <div class="field">
            <label for="hrmsImportText">CSV or JSON Payload (matches by email or emp_id)</label>
            <textarea id="hrmsImportText" class="textarea mono" rows="4" style="font-size:11.5px" placeholder='email,status,clock_in,shift,paid_leave_balance,sick_leave_balance
piyush.pandey@theantbox.com,in,13:58,2:00 – 10:00 PM,8.5,4.0'></textarea>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:9px;margin-bottom:14px">
            <span style="font-size:11.5px;color:var(--muted)">Next.js bridge guide: <span class="mono">docs/ANTBOX_PEOPLE_NEXTJS_BRIDGE.md</span></span>
            <button class="btn btn-sm btn-primary" data-action="import-hrms-bulk">Import &amp; Sync to SQLite</button>
          </div>
          <div style="font:700 11.5px/1 var(--font-mono);color:var(--muted);text-transform:uppercase;margin-bottom:7px">Outbound IMS → AntBox People Queue (${(data.hrmsOutbox || []).length})</div>
          <div style="display:flex;flex-direction:column;gap:6px;max-height:165px;overflow-y:auto">
            ${(data.hrmsOutbox || []).map(o => `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 9px;background:var(--paper);border:1px solid var(--line);border-radius:9px;font-size:11.5px">
              <div style="min-width:0;overflow:hidden;text-overflow:ellipsis"><b>${esc(o.eventType)}</b> · <span class="mono" style="color:var(--muted)">${esc(o.candidateId || "staff")}</span><div style="font-size:10.5px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(o.lastError || o.targetUrl)}</div></div>
              <span class="badge ${o.status === "synced" ? "badge-ok" : o.status === "failed" ? "badge-danger" : "badge-warn"}">${esc(o.status)}</span>
            </div>`).join("") || `<div style="font-size:12px;color:var(--muted);padding:8px;border:1px dashed var(--line);border-radius:10px">No outbound clock events queued yet. Click <b>Start/End my day</b> to test outbound sync!</div>`}
          </div>
        </div>
      </div>` : ""}

    <div class="card"><div class="card-head"><div><div class="card-title">Team Attendance &amp; AntBox People Balances (${fc.length} Interns in View)</div><div class="card-sub">Two-way synced with people.theantbox.com · Shift, Clock In/Out, Paid/Sick Leave balances &amp; Sync Status</div></div></div>
      <div class="table-wrap"><table><thead><tr><th>Candidate</th><th>Client &amp; Team</th><th>Shift</th><th>Status</th><th>Clock In / Out</th><th>Leave Bal. (P/S)</th><th>Sync</th>${r.dashboard === "AntBox" ? "<th>Test</th>" : ""}</tr></thead><tbody>
        ${fc.map(c => `<tr>
          <td style="cursor:pointer" data-open-candidate="${c.id}"><div class="person-cell"><div class="av-sm">${avatarSvg(c.av)}</div><div><b>${esc(c.name)}</b>${c.alias ? ` <span class="badge badge-brand" style="font-size:10px;padding:1px 6px">${esc(c.alias)}</span>` : ""}<div class="mono" style="font-size:11px;color:var(--muted)">${c.empId}</div></div></div></td>
          <td><b>${c.client}</b> · ${esc(c.team)}</td>
          <td class="mono" style="font-size:11.5px;color:var(--muted)">${esc(c.shiftLabel || "2:00 – 10:00 PM")}</td>
          <td><span class="badge ${c.status === "in" ? "badge-ok" : c.status === "leave" ? "badge-warn" : "badge-neutral"}">${c.status === "in" ? "Active" : c.status === "leave" ? "On Leave" : "Ended"}</span></td>
          <td class="mono" style="font-size:12px">${c.clockIn || "—"} / ${c.clockOut || (c.status === "in" ? "Live" : "—")}</td>
          <td class="mono" style="font-size:12px"><b>${c.paidLeaveBalance ?? 8.5}</b> / ${c.sickLeaveBalance ?? 4}</td>
          <td><span class="badge ${c.attendanceSyncStatus === "synced" ? "badge-ok" : "badge-warn"}" style="font-size:10px">${c.attendanceSyncStatus === "synced" ? "Synced" : "Queued"}</span></td>
          ${r.dashboard === "AntBox" ? `<td><button class="btn btn-sm" data-action="simulate-hrms-webhook" data-cid="${c.id}">Toggle HRMS</button></td>` : ""}
        </tr>`).join("")}
      </tbody></table></div>
    </div>

    <div class="card">
      <div class="card-head"><div><div class="card-title">Live Two-Way Sync Event Feed (people.theantbox.com ↔ IMS)</div><div class="card-sub">Every Start/End Day event from IMS or AntBox People is audited in SQLite</div></div></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:8px">
        ${data.hrmsLog.slice(0, 6).map(e => `<div style="padding:9px 11px;border:1px solid var(--line);border-radius:11px;background:var(--paper);font-size:12px">
          <div style="display:flex;justify-content:space-between;margin-bottom:3px"><span class="mono" style="color:var(--brand-deep);font-weight:700">${esc(e.id)} · ${esc(e.time)}</span><span class="badge ${e.dir.startsWith("IMS") ? "badge-brand" : "badge-ok"}" style="font-size:10px;padding:1px 6px">${esc(e.dir)}</span></div>
          <div>${esc(e.msg)}</div>
        </div>`).join("")}
      </div>
    </div>

    ${summaryOthers.length ? `<div class="card" style="background:var(--paper);border-style:dashed"><div class="card-head" style="margin-bottom:10px"><div><div class="card-title">Other Teams at ${esc(data.persona.client)} — Summary List Only (${summaryOthers.length})</div><div class="card-sub">Names, aliases and teams only. Timings are stripped server-side.</div></div><span class="badge badge-neutral">Server-Scoped</span></div><div style="display:flex;flex-wrap:wrap;gap:8px">${summaryOthers.map(c => `<div style="background:var(--surface);border:1px solid var(--line);border-radius:11px;padding:7px 11px;font-size:12px"><b>${esc(c.name)}</b>${c.alias ? ` (${esc(c.alias)})` : ""} · <span style="color:var(--muted)">${esc(c.team)}</span></div>`).join("")}</div></div>` : ""}
  </div>`;
}

/* ======================== 6. LEAVE (WITH "OFF IN COMING WEEK" FOR EVERYONE + MANAGER LEAVES HIDDEN FROM INTERNS) ======================== */
export function renderLeaveView(data) {
  const r = data.persona;
  const isCand = r.dashboard === "Candidate";
  const myCand = isCand ? data.candidates.find(c => c.id === r.candidateId) : null;
  const candById = new Map(data.candidates.map(c => [c.id, c]));
  const days = [{ label: "Mon", date: "22 Dec", today: true }, { label: "Tue", date: "23 Dec" }, { label: "Wed", date: "24 Dec" }, { label: "Thu", date: "25 Dec" }, { label: "Fri", date: "26 Dec" }];

  return `<div class="container">
    <!-- OFF IN COMING WEEK CONTAINER (Visible to EVERYONE; interns see ONLY fellow interns on their team, NEVER manager leaves) -->
    <div class="card">
      <div class="card-head">
        <div>
          <div class="card-title">Off in Coming Week ${isCand ? "(My Team)" : "(Interns & Managers in Scope)"}</div>
          <div class="card-sub">${isCand
            ? `Shows fellow interns in <b>${esc(myCand?.team || "your team")}</b> who are off this week. Manager leaves are private and hidden from intern view.`
            : "Approved and pending absences across teams in your view, including manager leaves visible to Managers & Rohit."}</div>
        </div>
        <span class="badge badge-brand">Week of 22 Dec 2026</span>
      </div>
      <div class="week-strip">
        ${days.map((d, idx) => {
          const offCands = (data.teamUpcomingLeaves || []).filter(l => l.dayIdx.includes(idx) && l.status !== "Rejected");
          const offMgrs = !isCand ? (data.managerLeaves || []).filter(m => m.dayIdx.includes(idx) && m.status !== "Rejected") : [];
          return `<div class="day-col ${d.today ? "today" : ""}">
            <div class="day-head"><span>${d.label}</span><span>${d.date}</span></div>
            ${offCands.map(l => `<div style="font-size:12px;padding:5px 8px;border-radius:8px;background:var(--surface);border:1px solid var(--line);display:flex;justify-content:space-between;align-items:center">
              <b>${esc(l.candidateAlias || l.candidateName.split(" ")[0])}</b>
              <span class="seg-dot" style="background:${l.status === "Approved" ? "var(--ok)" : "var(--warn)"}"></span>
            </div>`).join("")}
            ${offMgrs.map(m => `<div style="font-size:11.5px;padding:5px 8px;border-radius:8px;background:var(--brand-soft);border:1px solid var(--brand-ring);display:flex;justify-content:space-between;align-items:center">
              <span><b>${esc(m.managerName)}</b> <span style="font-size:10px;color:var(--brand-deep)">Mgr</span></span>
              <span class="seg-dot" style="background:var(--brand)"></span>
            </div>`).join("")}
            ${!offCands.length && !offMgrs.length ? `<span style="font-size:11.5px;color:var(--subtle);margin-top:auto">Full team in</span>` : ""}
          </div>`;
        }).join("")}
      </div>
    </div>

    ${!isCand && data.managerLeaves.length ? `
      <div class="card" style="background:var(--brand-soft);border-color:var(--brand-ring)">
        <div class="card-head" style="margin-bottom:10px">
          <div>
            <div class="card-title">Manager Leaves (Visible to Managers &amp; Rohit Only)</div>
            <div class="card-sub">Strictly stripped from Candidate/Intern API responses and views.</div>
          </div>
          <span class="badge badge-brand">${data.managerLeaves.length} Scheduled</span>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px">
          ${data.managerLeaves.map(m => `<div style="background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:10px 12px;display:flex;justify-content:space-between;align-items:center;gap:8px">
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
              <div class="card-title">Apply for Leave</div>
              <div class="card-sub">${myCand.clientModel === "Task-based"
                ? `Light: request goes to AntBox AM (<b>${esc(myCand.amName)}</b>) for approval; Client Manager (<b>${esc(myCand.manager)}</b>) sees it read-only.`
                : `Qapita: request goes directly to <b>Qapita Manager</b> for approval or rejection.`}</div>
            </div>
            <span class="badge ${myCand.clientModel === "Task-based" ? "badge-brand" : "badge-blue"}">${myCand.clientModel}</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:12px">
            <div class="field"><label for="lvDate">Date</label><input id="lvDate" type="date" class="input" value="2026-12-29"></div>
            <div class="field"><label for="lvReason">Reason</label><input id="lvReason" class="input" placeholder="e.g., University exam, medical..."></div>
            <button class="btn btn-primary" data-action="apply-leave">Submit Leave Request</button>
          </div>
        </div>` : ""}

      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">${isCand ? "My Leave History" : "Candidate Leave Requests & Approval Queue"}</div>
            <div class="card-sub">Light → AntBox AM approves/rejects (Client Manager sees read-only) · Qapita → Qapita Manager approves/rejects directly · Rohit sees all.</div>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:10px">
          ${data.leaves.map(lv => {
            const c = candById.get(lv.candidateId);
            if (!c) return "";
            const isLightClientViewOnly = r.dashboard === "Client" && c.clientModel === "Task-based";
            return `<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;padding:13px;border:1px solid var(--line);border-radius:16px;background:var(--paper)">
              <div style="display:flex;align-items:center;gap:11px">
                <div style="width:36px;height:36px">${avatarSvg(c.av)}</div>
                <div>
                  <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap">
                    <b>${esc(c.name)}</b>
                    ${c.alias ? `<span class="badge badge-brand">${esc(c.alias)}</span>` : ""}
                    <span class="badge ${c.clientModel === "Task-based" ? "badge-neutral" : "badge-blue"}">${c.client} · ${esc(c.team)}</span>
                  </div>
                  <div style="font-size:12.5px;color:var(--muted);margin-top:2px"><b>${esc(lv.dates)}</b> · ${esc(lv.reason)}${lv.decidedBy ? ` · Decided by ${esc(lv.decidedBy)}` : ""}</div>
                </div>
              </div>
              <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap">
                <span class="badge ${lv.status === "Approved" ? "badge-ok" : lv.status === "Rejected" ? "badge-danger" : "badge-warn"}">${lv.status}</span>
                ${lv.canApprove ? `
                  <button class="btn btn-sm btn-ok" data-action="approve-leave" data-lvid="${lv.id}">Approve</button>
                  <button class="btn btn-sm btn-danger" data-action="reject-leave" data-lvid="${lv.id}">Reject</button>
                ` : isLightClientViewOnly && lv.status === "Pending" ? `
                  <span class="badge badge-neutral" style="font-size:11px">View-only · AntBox AM (${esc(c.amName)}) approves</span>
                ` : ""}
              </div>
            </div>`;
          }).join("") || `<p style="color:var(--muted);font-size:13px">No leave records in your scope.</p>`}
        </div>
      </div>
    </div>
  </div>`;
}

/* ======================== 7. TICKETS (INTERN -> MANAGERS, MANAGERS <-> MANAGERS, DIRECT REMOVAL AUTHORITY) ======================== */
export function renderTicketsView(data) {
  const r = data.persona;
  const isCand = r.dashboard === "Candidate";
  return `<div class="container">
    <div class="card" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px">
      <div>
        <div class="card-title">${isCand ? "My Tickets (Intern → Managers Only)" : "Tickets & Candidate Removal Authority"}</div>
        <div class="card-sub">${isCand
          ? "You can raise tickets to Client Managers or AntBox Managers (Rohit & AM). Intern-to-intern tickets are disabled."
          : "Interns → Managers, and Managers ↔ Managers. Removal/Replacement requests from Client Managers route to AntBox AM + CC Rohit; only AntBox AM or Rohit can execute removal."}</div>
      </div>
      <button class="btn btn-primary" data-action="open-new-ticket">+ Raise New Ticket</button>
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
              <span class="mono" style="font-size:11px;color:var(--muted)">${esc(t.id)} · ${esc(t.client || "HQ")}</span>
            </div>
            <div style="font-weight:700;font-size:14px;line-height:1.35">${esc(t.subject)}</div>
            <div style="font-size:12px;color:var(--muted)">
              From <b>${esc(t.by)}</b>${t.byRole === "candidate" ? ` <span class="badge badge-neutral" style="font-size:9.5px;padding:1px 5px">Intern</span>` : ""} → To <b>${esc(t.to)}</b>
              ${t.cc ? ` · <span class="badge badge-warn" style="font-size:10px;padding:1px 6px">CC: ${esc(t.cc)}</span>` : ""}
            </div>
            <div class="ticket-log">${t.log.map(l => `<div><b>${esc(l.by)}</b> <span class="mono" style="font-size:10.5px;color:var(--subtle)">${esc(l.at)}</span><div style="color:var(--ink-2)">${esc(l.msg)}</div></div>`).join("")}</div>
            ${t.canExecuteRemoval ? `
              <div style="background:var(--danger-bg);border:1px solid #FECACA;border-radius:10px;padding:8px 10px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                <span style="font-size:11.5px;color:var(--danger-ink);font-weight:600">AntBox Authority: Execute removal now?</span>
                <button class="btn btn-sm btn-danger" data-action="execute-direct-remove" data-cid="${t.targetCandidateId}">Execute Removal</button>
              </div>` : ""}
            ${t.status !== "Resolved" ? `<div style="display:flex;flex-direction:column;gap:8px;padding-top:4px;border-top:1px solid var(--line)">
              <div style="display:flex;gap:6px"><input class="input" style="padding:6px 10px;font-size:12.5px" id="rep-${t.id}" placeholder="Write a reply..."><button class="btn btn-sm" data-action="reply-ticket" data-tkid="${t.id}">Reply</button></div>
              ${!isCand ? `<div style="display:flex;gap:6px;align-items:center"><select class="select" style="padding:5px 8px;font-size:12px" id="fwd-${t.id}">${data.ticketRecipients.filter(n => n !== t.to).map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join("")}</select><button class="btn btn-sm" data-action="forward-ticket" data-tkid="${t.id}">Forward</button><button class="btn btn-sm btn-ok" data-action="resolve-ticket" data-tkid="${t.id}">Resolve</button></div>` : ""}
            </div>` : `<div style="font-size:12px;color:var(--ok-ink);font-weight:600">✓ Closed &amp; archived</div>`}
          </div>`).join("") || `<div style="padding:18px;text-align:center;font-size:12.5px;color:var(--subtle);border:1px dashed var(--line);border-radius:14px">No ${col.toLowerCase()} tickets</div>`}
        </div>`;
      }).join("")}
    </div>
  </div>`;
}

/* ======================== 8. CANDIDATE MY DAY ======================== */
export function renderMyDayView(data) {
  const r = data.persona;
  const me = data.candidates.find(c => c.id === r.candidateId);
  if (!me) return `<div class="container"><div class="card">Candidate record not found.</div></div>`;
  const peers = deployed(data).filter(c => c.client === me.client && c.team === me.team);
  const tb = me.taskBreakdown || { completed: 0, inProgress: 0, notStarted: 0, total: 0 };
  const teamOff = (data.teamUpcomingLeaves || []).filter(l => l.status !== "Rejected");

  return `<div class="container">
    <div class="grid-2">
      <!-- Two-Way Attendance Container -->
      <div class="card" style="background:linear-gradient(135deg,#FFFFFF 0%,#F5F2FF 100%);border-color:var(--brand-ring);display:flex;flex-direction:column;justify-content:space-between;gap:14px">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <span class="badge ${me.status === "in" ? "badge-ok" : "badge-neutral"}">${me.status === "in" ? "● Clocked In (HRMS ↔ IMS)" : "○ Clocked Out"}</span>
              ${me.alias ? `<span class="badge badge-brand">Light Alias: ${esc(me.alias)}</span>` : ""}
              ${me.cohort ? `<span class="badge badge-blue">${esc(me.cohort)}</span>` : ""}
            </div>
            <div style="font:800 32px/1.15 var(--font-display);margin-top:10px" class="tnum">${me.status === "in" ? (me.clockIn || "Active") : "Clocked out"}</div>
            <div style="font-size:12.5px;color:var(--muted);margin-top:4px">${esc(me.client)} · ${esc(me.team)} · <span class="mono">${me.empId}</span> · Two-way synced with people.theantbox.com</div>
          </div>
          <div style="width:54px;height:54px">${avatarSvg(me.av)}</div>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding-top:10px;border-top:1px solid var(--brand-ring)">
          <div style="display:flex;gap:7px;flex-wrap:wrap">
            <button class="btn btn-sm ${me.status === "in" ? "btn-dark" : "btn-ok"}" data-action="clock-self" data-cid="${me.id}">${me.status === "in" ? "Clock Out (Sync → HRMS)" : "Clock In (Sync → HRMS)"}</button>
            <button class="btn btn-sm" data-action="simulate-hrms-webhook" data-cid="${me.id}">↻ Sync from HRMS</button>
          </div>
          <a href="${esc(data.hrmsBaseUrl)}" target="_blank" rel="noopener noreferrer" style="font-size:12px;color:var(--brand-deep);font-weight:600;text-decoration:none">people.theantbox.com ↗</a>
        </div>
      </div>

      <!-- Daily Donut Chart Card -->
      <div class="card" style="display:flex;align-items:center;justify-content:space-between;gap:18px;flex-wrap:wrap">
        <div style="flex:1;min-width:200px">
          <span class="badge ${me.clientModel === "Task-based" ? "badge-brand" : "badge-blue"}">${me.clientModel} · ${esc(data.currentWorkDate)}</span>
          <div style="font:800 22px/1.2 var(--font-display);margin-top:8px">Daily Performance Donut</div>
          <div style="font-size:12.5px;color:var(--muted);margin-top:4px">
            ${me.clientModel === "Task-based"
              ? `<b style="color:var(--ok-ink)">${tb.completed} Completed</b> · <b style="color:var(--brand-deep)">${tb.inProgress} In progress</b> · ${tb.notStarted} Not started. Unfinished tasks roll over automatically at day end.`
              : `Weighted Standard vs Actual performance synced from Qapita's shared spreadsheet.`}
          </div>
          <div style="display:flex;gap:14px;margin-top:12px;font-size:12px"><span>Weekly: <b class="mono">${me.weeklyScore ?? "—"}%</b></span><span>Monthly: <b class="mono">${me.monthlyScore ?? "—"}%</b></span></div>
        </div>
        <div style="display:flex;flex-direction:column;align-items:center;gap:6px">
          ${me.clientModel === "Task-based" ? taskDonutSvg(tb, me.dailyScore, 92) : ringSvg(me.dailyScore, 92, "var(--blue)")}
          ${sparklineSvg(me.trend, 96, 24)}
        </div>
      </div>
    </div>

    <div class="grid-2">
      ${me.clientModel === "Task-based" ? `
        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">Today's Action Items (${esc(data.currentWorkDate)})</div>
              <div class="card-sub">Add tasks (default: Not started) → click <b>In progress</b> when starting → <b>Completed</b> when done. Unfinished tasks roll over to tomorrow!</div>
            </div>
            <button class="btn btn-sm" data-action="rollover-tasks" title="Simulate midnight rollover">⏭ Rollover Day</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px">
            ${me.actionItems.map(item => `<div class="task-item ${item.status === "completed" ? "done" : ""}" style="flex-wrap:wrap">
              <div style="flex:1;min-width:180px">
                <div class="task-text" style="font-size:13px;font-weight:600">${esc(item.text)}</div>
                <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:4px">
                  <span class="badge ${taskStatusBadge(item.status)}" style="font-size:10px;padding:1px 7px">${taskStatusLabel(item.status)}</span>
                  ${item.rolledOverFrom ? `<span class="badge badge-warn" style="font-size:10px;padding:1px 7px">Rolled over from ${esc(item.rolledOverFrom)}</span>` : ""}
                  ${item.reviewed ? `<span class="badge badge-brand" style="font-size:10px;padding:1px 7px">✓ Mgr reviewed</span>` : ""}
                </div>
              </div>
              <div class="seg-group" style="padding:2px;gap:2px">
                <button class="seg-btn ${item.status === "not_started" ? "active" : ""}" style="padding:3px 8px;font-size:11px" data-action="set-task-status" data-tid="${item.id}" data-status="not_started">Not started</button>
                <button class="seg-btn ${item.status === "in_progress" ? "active" : ""}" style="padding:3px 8px;font-size:11px" data-action="set-task-status" data-tid="${item.id}" data-status="in_progress">In progress</button>
                <button class="seg-btn ${item.status === "completed" ? "active" : ""}" style="padding:3px 8px;font-size:11px" data-action="set-task-status" data-tid="${item.id}" data-status="completed">Completed</button>
              </div>
            </div>`).join("") || `<div style="padding:16px;text-align:center;color:var(--muted);font-size:12.5px">No action items yet for ${esc(data.currentWorkDate)}. Add your first task below!</div>`}
          </div>
          <div style="display:flex;gap:8px"><input id="newTaskInput" class="input" placeholder="Add a daily action item..."><button class="btn btn-primary" data-action="add-task" data-cid="${me.id}">Add Task</button></div>
        </div>`
      : `<div class="card">
          <div class="card-head"><div><div class="card-title">My Standard vs Actual KPIs (Qapita Sheet)</div><div class="card-sub">Calling Status: <b>${esc(me.callingStatus)}</b></div></div><span class="badge badge-blue">Target-based</span></div>
          <div style="display:flex;flex-direction:column;gap:14px">
            ${(me.metricBreakdown || []).map(m => `<div>
              <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:6px"><b>${esc(m.label)} (${m.weightPct}%)</b><span class="mono">Actual <b>${m.actual}</b> / Standard ${m.standard} (${m.pct}%)</span></div>
              <div class="bar" style="height:10px"><i class="${m.pct >= 100 ? "ok" : ""}" style="width:${m.pct}%"></i></div>
            </div>`).join("")}
          </div>
        </div>`}

      <div style="display:flex;flex-direction:column;gap:16px">
        <div class="card">
          <div class="card-head"><div><div class="card-title">Off in Coming Week (${esc(me.team)})</div><div class="card-sub">Fellow teammates on leave · Manager leaves stay private</div></div><button class="btn btn-sm" data-tab="Leave">Apply Leave →</button></div>
          <div style="display:flex;flex-direction:column;gap:7px">
            ${teamOff.map(l => `<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;background:var(--paper);border:1px solid var(--line);border-radius:10px;font-size:12.5px">
              <div><b>${esc(l.candidateName)}</b>${l.candidateAlias ? ` <span class="badge badge-brand" style="font-size:10px;padding:1px 5px">${esc(l.candidateAlias)}</span>` : ""} · <span style="color:var(--muted)">${esc(l.dates)}</span></div>
              <span class="badge ${l.status === "Approved" ? "badge-ok" : "badge-warn"}">${esc(l.status)}</span>
            </div>`).join("") || `<div style="font-size:12.5px;color:var(--muted)">No teammates scheduled off this week.</div>`}
          </div>
        </div>

        <div class="card">
          <div class="card-head"><div><div class="card-title">Today's Meetings (Google Calendar)</div><div class="card-sub">Read-only sync from your Google account</div></div><span class="badge badge-ok">Calendar API</span></div>
          <div style="display:flex;flex-direction:column;gap:9px">${me.calendar.map(ev => `<div class="cal-item ${ev.now ? "now" : ""}"><div class="cal-time">${ev.time}<div style="font-size:10.5px;color:var(--muted)">${ev.end}</div></div><div style="flex:1"><div style="font-weight:600;font-size:13px">${esc(ev.title)} ${ev.now ? `<span class="badge badge-brand" style="font-size:10px;padding:1px 6px">Up Next</span>` : ""}</div><div style="font-size:12px;color:var(--muted)">Host: ${esc(ev.host)} · Google Meet</div></div><button class="btn btn-sm" data-action="toast-msg" data-msg="Opened Google Meet for ${esc(ev.title)}">Join</button></div>`).join("")}</div>
        </div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-head"><div><div class="card-title">My Exact Reporting Org Chart</div><div class="card-sub">Fetched live from SQLite <span class="mono">client_deployments</span></div></div><span class="badge badge-neutral">AM: ${esc(me.amName)}</span></div>
        <div class="org-tree">
          ${me.head && me.head !== me.manager ? `<div class="org-node head"><div style="width:28px;height:28px">${avatarSvg(15)}</div><div><b style="font-size:12.5px">${esc(me.head)}</b><div style="font-size:11px;opacity:.75">${esc(me.client)} Head</div></div></div><div class="org-stem"></div>` : ""}
          <div class="org-node mgr"><div style="width:28px;height:28px">${avatarSvg(17)}</div><div><b style="font-size:12.5px">${esc(me.manager)}</b><div style="font-size:11px;color:var(--brand-deep)">Team Manager · ${esc(me.team)}</div></div></div>
          ${me.iimManager ? `<div class="org-stem"></div><div class="org-node iim"><div style="width:28px;height:28px">${avatarSvg(14)}</div><div><b style="font-size:12.5px">${esc(me.iimManager)}</b><div style="font-size:11px;color:var(--blue-ink)">IIM Manager (Direct Pod Lead)</div></div></div>` : ""}
          <div class="org-stem"></div>
          <div class="org-branch">
            ${peers.slice(0, 6).map(p => `<div class="org-node ${p.id === me.id ? "me" : ""}" style="min-width:130px;cursor:pointer" data-open-candidate="${p.id}"><div style="width:26px;height:26px">${avatarSvg(p.av)}</div><div><b style="font-size:12px">${esc(p.alias || p.name.split(" ")[0])}${p.id === me.id ? " (You)" : ""}</b><div style="font-size:10.5px;color:var(--muted)">${esc(p.name.split(" ")[0])}</div></div></div>`).join("")}
          </div>
        </div>
      </div>
      <div class="card">
        <div class="card-head"><div><div class="card-title">My Team &amp; Managers</div><div class="card-sub">${esc(me.team)} · ${peers.length} interns · Raise tickets to Managers anytime</div></div><button class="btn btn-sm btn-primary" data-action="open-new-ticket">+ Ticket to Mgr</button></div>
        <div style="display:flex;flex-direction:column;gap:8px;max-height:265px;overflow-y:auto">
          ${[
            ...(me.iimManager ? [{ name: me.iimManager, role: "IIM Manager (Light Implementation)", av: 14, isMgr: true }] : []),
            { name: me.manager, role: `${me.client} Team Manager`, av: 17, isMgr: true },
            { name: me.amName, role: "AntBox Account Manager", av: 13, isMgr: true },
            { name: "Rohit", role: "AntBox Admin", av: 12, isMgr: true },
            ...peers.filter(p => p.id !== me.id).map(p => ({ name: p.name, role: p.alias ? `Alias: ${p.alias}` : p.cohort, av: p.av, isMgr: false }))
          ].map(p => `<div style="display:flex;align-items:center;justify-content:space-between;padding:8px 11px;border:1px solid var(--line);border-radius:12px;background:var(--paper)">
            <div style="display:flex;align-items:center;gap:9px"><div style="width:30px;height:30px">${avatarSvg(p.av)}</div><div><b style="font-size:12.5px">${esc(p.name)}</b><div style="font-size:11px;color:var(--muted)">${esc(p.role)}</div></div></div>
            ${p.isMgr ? `<button class="btn btn-sm" style="padding:3px 9px;font-size:11px" data-action="quick-ticket-to" data-to="${esc(p.name)}" data-client="${esc(me.client)}">Ticket</button>` : `<span class="badge badge-neutral" style="font-size:10.5px">Peer</span>`}
          </div>`).join("")}
        </div>
      </div>
    </div>
  </div>`;
}
