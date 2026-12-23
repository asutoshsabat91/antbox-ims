import { api } from "./api.js";
import { esc, ICONS, iconSvg, avatarSvg, taskStatusLabel } from "./components.js";
import {
  renderLoginScreen, setLoginDirectory, setLoginGroup,
  findDirectoryMatch, renderMatchHint
} from "./login.js";
import {
  renderFloorView, renderSheetDbView, renderHealthView, renderPerformanceView,
  renderAttendanceView, renderLeaveView, renderTicketsView, renderMyDayView
} from "./views.js";
import {
  openDrawer, closeDrawer, openCandidateDrawer, openAddCandidateDrawer,
  openDeployBenchDrawer, openNewTicketDrawer, openIntegrationsDrawer,
  openMyProfileDrawer, renderCmdResults
} from "./drawers.js";

const $ = s => document.querySelector(s);

let DATA = null;
const UI = {
  tab: "Live Floor",
  floorTheme: "dark",
  floorFilter: "all",
  statusFilter: "all",
  searchQuery: "",
  zoom: 1,
  activeRoom: null,
  micOn: true,
  camOn: false,
  screenOn: false,
  myPresence: "Available",
  perfClient: "all",
  perfTeam: "all",
  perfPeriod: "daily",
  dbTable: "all_teams",
  dbSearch: ""
};

function toast(msg, isError = false) {
  const el = document.createElement("div");
  el.className = "toast";
  if (isError) el.style.borderLeftColor = "var(--danger)";
  el.textContent = msg;
  $("#toastStack").append(el);
  setTimeout(() => el.remove(), 3500);
}

async function showLoginPage(errorMsg = "", emailValue = "") {
  DATA = null;
  $("#appShell").style.display = "none";
  $("#roamDock").style.display = "none";
  const screen = $("#loginScreen");
  screen.style.display = "block";
  try {
    const dir = await api.authDirectory();
    setLoginDirectory(dir.accounts || []);
  } catch { /* ignore */ }
  renderLoginScreen(screen, { errorMsg, emailValue });
  const inp = $("#loginEmail");
  if (inp) inp.focus();
}

function showAppShell() {
  $("#loginScreen").style.display = "none";
  $("#appShell").style.display = "grid";
}

function showPresencePop(cid, rect) {
  if (!DATA) return;
  const c = DATA.candidates.find(x => x.id === cid);
  if (!c) return;
  const pop = $("#presencePop");
  const activeTask = c.actionItems?.find(i => i.status === "in_progress");
  pop.innerHTML = `
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px">
      <div style="width:40px;height:40px">${avatarSvg(c.av)}</div>
      <div style="min-width:0">
        <div style="font-weight:700;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(c.name)}</div>
        <div style="font-size:11.5px;color:var(--muted)">${c.alias ? `Alias: <b>${esc(c.alias)}</b> · ` : ""}${esc(c.team)}</div>
      </div>
    </div>
    <div style="font-size:11.5px;color:var(--ink-2);margin-bottom:6px">Mgr: <b>${esc(c.manager)}</b>${c.iimManager ? ` · IIM: <b style="color:var(--blue-ink)">${esc(c.iimManager)}</b>` : ""}</div>
    ${c.fullAccess ? `
      <div style="display:flex;justify-content:space-between;font-size:12px;padding:6px 9px;background:var(--paper);border-radius:10px">
        <span>${c.callingStatus ? c.callingStatus : c.status === "in" ? "● Started " + c.clockIn : c.status === "leave" ? "● On leave" : "● Ended day"}</span>
        <b class="mono">${c.dailyScore == null ? "Internal" : c.dailyScore + "%"}</b>
      </div>
      <div style="font-size:11px;color:var(--muted);margin-top:5px">Shift: <b>${esc(c.shiftLabel || "2:00 – 10:00 PM")}</b> · Paid ${c.paidLeaveBalance ?? 8.5}d</div>
      ${activeTask ? `<div style="font-size:11px;color:var(--brand-deep);margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">⚡ Working on: ${esc(activeTask.text)}</div>` : ""}
    ` : `<div style="font-size:11.5px;color:var(--muted)">Summary view only · Team private</div>`}`;
  pop.style.left = Math.min(window.innerWidth - 300, Math.max(16, rect.left + rect.width / 2 - 142)) + "px";
  pop.style.top = (rect.top > 195 ? rect.top - 170 : rect.bottom + 10) + "px";
  pop.classList.add("show");
}
const hidePresencePop = () => $("#presencePop").classList.remove("show");

function render() {
  if (!DATA) return;
  showAppShell();
  const r = DATA.persona;
  if (!r.tabs.includes(UI.tab)) UI.tab = r.tabs[0];

  // Show persona preview switcher ONLY for Rohit (Admin) / preview mode; regular users stay scoped to their signed-in work email
  const roleWrap = $("#adminRoleWrap");
  if (DATA.canSwitchPersona) {
    roleWrap.style.display = "flex";
    const sel = $("#roleSelect");
    if (!sel.options.length) {
      sel.innerHTML = DATA.personas.map(p => `<option value="${p.id}">${esc(p.label)}</option>`).join("");
    }
    if (DATA.personas.some(p => p.id === r.id)) sel.value = r.id;
  } else {
    roleWrap.style.display = "none";
  }

  const deployed = DATA.candidates.filter(c => c.client !== null);
  const active = deployed.filter(c => c.status === "in");
  const openTkCount = DATA.tickets.filter(t => t.status !== "Resolved").length;
  const pendingLvCount = DATA.leaves.filter(l => l.canApprove).length;
  const myCand = r.candidateId ? DATA.candidates.find(c => c.id === r.candidateId) : null;
  const myStaff = DATA.antboxUsers.find(u => u.name === r.name);
  const myStatus = myCand ? myCand.status : myStaff ? myStaff.status : "in";
  const myClockIn = myCand ? myCand.clockIn : myStaff ? myStaff.clockIn : "09:00";

  $("#navList").innerHTML = r.tabs.map(t => {
    let badge = "";
    if (t === "Tickets" && openTkCount) badge = `<span class="nav-pill alert">${openTkCount}</span>`;
    if (t === "Leave" && pendingLvCount) badge = `<span class="nav-pill">${pendingLvCount}</span>`;
    if (t === "Live Floor") badge = `<span class="nav-pill" style="background:var(--ok-soft);color:var(--ok-ink)">● ${active.length}</span>`;
    if (t === "Sheet DB") badge = `<span class="nav-pill">${DATA.counts.totalCandidates}</span>`;
    return `<button class="nav-btn ${UI.tab === t ? "active" : ""}" data-tab="${t}">${iconSvg(ICONS[t] || ICONS["Live Floor"])}<span>${t}</span>${badge}</button>`;
  }).join("");

  $("#sidebarPulse").innerHTML = `
    <div class="pulse-head">
      <span>AntBox People ↔ IMS</span>
      <span class="live-dot"><i></i>${active.length}/${deployed.length}</span>
    </div>
    ${myCand || myStaff ? `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:9px;padding:7px 9px;background:var(--surface);border:1px solid var(--line);border-radius:10px">
        <div style="font-size:11.5px;line-height:1.25">
          <b style="color:${myStatus === "in" ? "var(--ok-ink)" : "var(--muted)"}">${myStatus === "in" ? "● Day active" : "○ Day ended"}</b>
          <div class="mono" style="font-size:10.5px;color:var(--muted)">${myStatus === "in" ? (myClockIn || "Active") : "Synced"}</div>
        </div>
        <button class="btn btn-sm ${myStatus === "in" ? "" : "btn-ok"}" style="padding:4px 9px;font-size:11px" data-action="clock-self">${myStatus === "in" ? "End day" : "Start day"}</button>
      </div>` : ""}
    <div class="pulse-avatars">
      ${deployed.slice(0, 10).map(c => `<button class="mini-av ${c.status}" data-open-candidate="${c.id}" title="${esc(c.name)}${c.alias ? " (" + esc(c.alias) + ")" : ""}">${avatarSvg(c.av)}</button>`).join("")}
      ${deployed.length > 10 ? `<span class="mono" style="font-size:11px;color:var(--muted);padding-left:4px">+${deployed.length - 10}</span>` : ""}
    </div>`;

  $("#meCard").innerHTML = `<div class="mini-av ${myStatus}" style="width:34px;height:34px;flex:none">${avatarSvg(r.av)}</div><div class="me-meta"><div class="me-name">${esc(r.name)}</div><div class="me-role">${esc(r.email || r.dashboard + " Dashboard")}</div></div><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" stroke-width="2"><path d="m9 18 6-6-6-6"/></svg>`;

  const titles = {
    "Live Floor": "Live Floor · AntBox Cloud HQ",
    Health: "Client Health & POCs",
    "Sheet DB": "Relational SQLite DB Explorer",
    Performance: "Performance & Metrics",
    Attendance: "AntBox People HRMS & Attendance",
    Leave: "Leave Management & Weekly Off",
    Tickets: "Tickets & Removal Authority",
    "My day": `Good evening, ${r.name.split(" ")[0]}`
  };
  $("#pageTitle").textContent = titles[UI.tab] || UI.tab;
  $("#scopeChip").innerHTML = `<b>${r.dashboard}</b> · ${esc(r.email || r.scope)}`;
  $("#topTicketBtn").style.display = "inline-flex";

  const vp = $("#viewport");
  const isRoamDark = UI.tab === "Live Floor" && UI.floorTheme === "dark";
  vp.className = "viewport " + (UI.tab === "Live Floor" ? (isRoamDark ? "roam-dark-floor" : "floor-mode") : "page-mode");
  const views = {
    "Live Floor": () => renderFloorView(DATA, UI),
    Health: () => renderHealthView(DATA),
    "Sheet DB": () => renderSheetDbView(DATA, UI),
    Performance: () => renderPerformanceView(DATA, UI),
    Attendance: () => renderAttendanceView(DATA),
    Leave: () => renderLeaveView(DATA),
    Tickets: () => renderTicketsView(DATA),
    "My day": () => renderMyDayView(DATA)
  };
  vp.innerHTML = views[UI.tab]();

  const dock = $("#roamDock");
  if (UI.tab === "Live Floor") {
    dock.style.display = "flex";
    dock.className = "roam-dock" + (isRoamDark ? " roam-dark-dock" : "");
    dock.innerHTML = `
      <button class="btn btn-sm" data-action="open-my-profile" style="padding:4px 10px 4px 4px">
        <span class="mini-av ${myStatus}" style="width:26px;height:26px">${avatarSvg(r.av)}</span>
        <span>${esc(r.name.split(" ")[0])}</span>
      </button>
      <button class="btn btn-sm" data-action="cycle-presence" title="Change Roam availability">${UI.myPresence === "Available" ? "🟢" : UI.myPresence === "Focus" ? "🟣" : "🟠"} ${UI.myPresence}</button>
      <div class="dock-divider"></div>
      <button class="dock-media-btn ${UI.micOn ? "on" : "muted"}" data-action="toggle-mic" title="${UI.micOn ? "Mute Mic" : "Unmute Mic"}">${UI.micOn ? "🎙" : "🔇"}</button>
      <button class="dock-media-btn ${UI.camOn ? "on" : ""}" data-action="toggle-cam" title="${UI.camOn ? "Stop Video" : "Start Video"}">📹</button>
      <button class="dock-media-btn ${UI.screenOn ? "on" : ""}" data-action="toggle-screen" title="Share Screen">🖥</button>
      <div class="dock-divider"></div>
      ${UI.activeRoom
        ? `<span class="badge badge-brand" style="display:inline-flex;align-items:center"><span class="eq-bars"><i></i><i></i><i></i></span>${esc(UI.activeRoom)}</span><button class="btn btn-sm btn-danger" data-action="leave-room">Leave</button>`
        : `<span class="badge badge-ok tnum">● ${active.length} Online</span>`}
      <div class="dock-divider"></div>
      ${myCand || myStaff ? `<button class="btn btn-sm ${myStatus === "in" ? "" : "btn-ok"}" data-action="clock-self">${myStatus === "in" ? "End day (HRMS)" : "Start day (HRMS)"}</button>` : ""}
      <div class="zoom-pill"><button data-action="zoom-out">−</button><span>${Math.round(UI.zoom * 100)}%</span><button data-action="zoom-in">+</button></div>
      <button class="btn btn-sm btn-primary" data-action="open-new-ticket">+ Ticket</button>`;
  } else {
    dock.style.display = "none";
  }
}

async function refresh() {
  try {
    DATA = await api.bootstrap();
    render();
  } catch (err) {
    if (err.status === 401) {
      await showLoginPage();
    } else {
      throw err;
    }
  }
}

async function performEmailLogin(email) {
  const clean = String(email || "").trim();
  if (!clean) return;
  try {
    const res = await api.login(clean);
    UI.tab = res.user.tabs[0] || "Live Floor";
    UI.floorFilter = "all";
    await refresh();
    toast(`Signed in as ${res.user.name} (${res.user.email})`);
  } catch (err) {
    renderLoginScreen($("#loginScreen"), { errorMsg: err.message, emailValue: clean });
  }
}

function openCmd() {
  $("#cmdBackdrop").classList.add("open");
  const inp = $("#cmdInput");
  inp.value = "";
  renderCmdResults(DATA, "");
  setTimeout(() => inp.focus(), 20);
}
const closeCmd = () => $("#cmdBackdrop").classList.remove("open");

async function runAction(fn) {
  try {
    await fn();
  } catch (err) {
    if (err.status === 401) return showLoginPage("Session expired. Please sign in again.");
    toast(err.message || "Action failed", true);
  }
}

/* ======================== LOGIN & APP EVENT DELEGATION ======================== */
document.addEventListener("submit", e => {
  if (e.target.id === "loginForm") {
    e.preventDefault();
    performEmailLogin($("#loginEmail").value);
  }
});

document.addEventListener("click", e => {
  const grpBtn = e.target.closest("[data-login-group]");
  if (grpBtn) {
    setLoginGroup(grpBtn.dataset.loginGroup);
    return renderLoginScreen($("#loginScreen"), { emailValue: $("#loginEmail")?.value || "" });
  }
  const quickBtn = e.target.closest("[data-quick-login]");
  if (quickBtn) {
    return performEmailLogin(quickBtn.dataset.quickLogin);
  }

  if (!DATA) return;
  const tabBtn = e.target.closest("[data-tab]"); if (tabBtn) { UI.tab = tabBtn.dataset.tab; hidePresencePop(); if (tabBtn.dataset.action === "close-drawer") closeDrawer(); return render(); }
  const floorBtn = e.target.closest("[data-floor-filter]"); if (floorBtn) { UI.floorFilter = floorBtn.dataset.floorFilter; return render(); }
  const stBtn = e.target.closest("[data-status-filter]"); if (stBtn) { UI.statusFilter = stBtn.dataset.statusFilter; return render(); }
  const perfP = e.target.closest("[data-perf-period]"); if (perfP) { UI.perfPeriod = perfP.dataset.perfPeriod; return render(); }
  const dbT = e.target.closest("[data-db-table]"); if (dbT) { UI.dbTable = dbT.dataset.dbTable; return render(); }
  const openCand = e.target.closest("[data-open-candidate]"); if (openCand) { hidePresencePop(); return openCandidateDrawer(DATA, openCand.dataset.openCandidate); }
  const openStaff = e.target.closest("[data-open-staff]"); if (openStaff) {
    const p = DATA.antboxUsers.find(a => a.name === openStaff.dataset.openStaff);
    return openDrawer("AntBox Core Team", `<div style="display:flex;align-items:center;gap:14px"><div class="desk-avatar-wrap ${p.status}" style="width:58px;height:58px">${avatarSvg(p.av)}</div><div><div style="font:800 18px/1.2 var(--font-display)">${esc(p.name)}</div><div style="font-size:13px;color:var(--muted)">${esc(p.title)}</div><div class="mono" style="font-size:11.5px;color:var(--subtle)">${esc(p.email)}</div></div></div><div style="font-size:13px"><b>Manages:</b> ${p.clientsManaged.join(", ")}</div><button class="btn btn-primary" data-action="quick-ticket-to" data-to="${esc(p.name)}">Send Ticket</button>`);
  }
  const cmdCand = e.target.closest("[data-cmd-candidate]"); if (cmdCand) { closeCmd(); return openCandidateDrawer(DATA, cmdCand.dataset.cmdCandidate); }
  const cmdRole = e.target.closest("[data-cmd-role]"); if (cmdRole) {
    closeCmd();
    return runAction(async () => {
      await api.switchPersona(cmdRole.dataset.cmdRole);
      UI.floorFilter = "all";
      await refresh();
      toast(`Switched preview to ${DATA.persona.name}`);
    });
  }
  if (e.target === $("#drawerBackdrop")) return closeDrawer();
  if (e.target === $("#cmdBackdrop")) return closeCmd();

  const actEl = e.target.closest("[data-action]");
  if (!actEl) return;
  const act = actEl.dataset.action;

  if (act === "logout") {
    return runAction(async () => {
      await api.logout();
      closeDrawer();
      await showLoginPage();
      toast("Signed out cleanly");
    });
  }
  if (act === "close-drawer") return closeDrawer();
  if (act === "open-cmd") return openCmd();
  if (act === "open-integrations") return openIntegrationsDrawer(DATA);
  if (act === "open-my-profile") return openMyProfileDrawer(DATA);
  if (act === "open-new-ticket") return openNewTicketDrawer(DATA);
  if (act === "open-add-candidate") return openAddCandidateDrawer();
  if (act === "open-deploy-bench") return openDeployBenchDrawer(DATA, actEl.dataset.client || "Kutlerri", actEl.dataset.cid || "");
  if (act === "toast-msg") return toast(actEl.dataset.msg);
  if (act === "toggle-floor-theme") { UI.floorTheme = UI.floorTheme === "dark" ? "light" : "dark"; return render(); }
  if (act === "toggle-mic") { UI.micOn = !UI.micOn; render(); return toast(UI.micOn ? "Microphone unmuted in Cloud HQ" : "Microphone muted"); }
  if (act === "toggle-cam") { UI.camOn = !UI.camOn; render(); return toast(UI.camOn ? "Camera enabled for room huddle" : "Camera off"); }
  if (act === "toggle-screen") { UI.screenOn = !UI.screenOn; render(); return toast(UI.screenOn ? "Screen sharing live in room" : "Stopped screen share"); }
  if (act === "cycle-presence") {
    const order = ["Available", "Focus", "Busy"];
    UI.myPresence = order[(order.indexOf(UI.myPresence) + 1) % order.length];
    render();
    return toast(`Roam status set to ${UI.myPresence}`);
  }
  if (act === "zoom-in") { UI.zoom = Math.min(1.16, +(UI.zoom + 0.08).toFixed(2)); return render(); }
  if (act === "zoom-out") { UI.zoom = Math.max(0.76, +(UI.zoom - 0.08).toFixed(2)); return render(); }
  if (act === "join-room") { UI.activeRoom = actEl.dataset.room; render(); return toast(`Dropped into ${UI.activeRoom} (Audio Live)`); }
  if (act === "leave-room") { const prev = UI.activeRoom; UI.activeRoom = null; render(); return toast(`Left ${prev}`); }
  if (act === "jump-perf") { UI.perfClient = actEl.dataset.client; UI.tab = "Performance"; return render(); }
  if (act === "knock-desk") return toast(`Knocked on ${actEl.dataset.name}'s desk — Roam wave sent`);
  if (act === "quick-ticket-to") return openNewTicketDrawer(DATA, { to: actEl.dataset.to, client: actEl.dataset.client, type: actEl.dataset.subject ? "Tool access" : "General", subject: actEl.dataset.subject || "" });
  if (act === "request-seat") {
    const cid = actEl.dataset.client;
    const cl = DATA.clients.find(x => x.id === cid);
    return openNewTicketDrawer(DATA, { type: "New candidate", to: cl?.am || "Ishita Pattnaik", client: cid, subject: `New intern request for ${actEl.dataset.team} (${cid})`, note: `Clicked open seat on Roam Live Floor in ${cid} · ${actEl.dataset.team}.` });
  }

  if (act === "probe-hrms") {
    return runAction(async () => {
      toast("Pinging https://people.theantbox.com/...");
      const res = await api.probeHrms();
      await refresh();
      if ($("#drawer").classList.contains("open")) openIntegrationsDrawer(DATA);
      toast(`Probe: ${res.status} (${res.latencyMs}ms)`);
    });
  }
  if (act === "pull-hrms") {
    return runAction(async () => {
      const res = await api.pullHrms();
      await refresh();
      if ($("#drawer").classList.contains("open")) openIntegrationsDrawer(DATA);
      toast(res.ok ? `Pulled ${res.updated} live records from people.theantbox.com` : res.message, !res.ok);
    });
  }
  if (act === "flush-hrms-outbox") {
    return runAction(async () => {
      const res = await api.flushHrmsOutbox();
      await refresh();
      if ($("#drawer").classList.contains("open")) openIntegrationsDrawer(DATA);
      toast(`Outbox: ${res.flushed} pushed, ${res.remaining} pending`);
    });
  }
  if (act === "save-hrms-config") {
    return runAction(async () => {
      await api.saveHrmsConfig({
        baseUrl: $("#hrmsBaseUrl").value.trim(),
        authMode: $("#hrmsAuthMode").value,
        apiKey: $("#hrmsApiKey").value.trim(),
        sessionCookie: $("#hrmsSessionCookie").value.trim(),
        externalDbUrl: $("#hrmsDbUrl").value.trim(),
        webhookSecret: $("#hrmsWebhookSecret").value.trim(),
        attendancePath: $("#hrmsAttPath").value.trim(),
        clockPath: $("#hrmsClockPath").value.trim(),
        autoSyncEnabled: $("#hrmsAutoSync").checked
      });
      await refresh();
      toast("Saved AntBox People HRMS connector settings in SQLite");
    });
  }
  if (act === "import-hrms-bulk") {
    return runAction(async () => {
      const raw = $("#hrmsImportText").value.trim();
      if (!raw) return toast("Paste CSV or JSON export from people.theantbox.com first.", true);
      const payload = raw.startsWith("[") || raw.startsWith("{") ? { json: raw } : { csv: raw };
      const res = await api.importHrmsBulk(payload);
      await refresh();
      toast(res.summary);
    });
  }
  if (act === "clock-self") {
    return runAction(async () => {
      const res = await api.clockAttendance({ candidateId: actEl.dataset.cid || undefined });
      await refresh();
      toast(`${res.status === "in" ? "Started day" : "Ended day"} · ${res.syncStatus === "synced" ? "Synced live to people.theantbox.com" : "Saved & queued for people.theantbox.com"}`);
    });
  }
  if (act === "confirm-add-candidate") {
    return runAction(async () => {
      const name = $("#newCandName").value.trim();
      if (!name) return toast("Enter a candidate name.", true);
      const res = await api.addCandidate({ name, email: $("#newCandEmail").value.trim(), empId: $("#newCandEmpId").value.trim() });
      closeDrawer();
      await refresh();
      toast(`Added ${res.name} (${res.empId}) to SQLite candidates table`);
    });
  }
  if (act === "confirm-deploy-bench") {
    return runAction(async () => {
      const res = await api.deployCandidate({
        candidateId: $("#depCand").value,
        clientId: $("#depClient").value,
        teamName: $("#depTeam").value.trim(),
        managerName: $("#depMgr").value.trim(),
        alias: $("#depAlias").value.trim()
      });
      closeDrawer();
      await refresh();
      toast(`Deployed into ${res.clientId} (${res.team}) — saved in SQLite`);
    });
  }
  if (act === "create-ticket") {
    return runAction(async () => {
      const subject = $("#tkSubject").value.trim();
      if (!subject) return toast("Enter a ticket subject.", true);
      const res = await api.createTicket({
        type: $("#tkType").value,
        to: $("#tkTo").value,
        subject,
        note: $("#tkNote").value.trim(),
        clientId: actEl.dataset.client
      });
      closeDrawer();
      UI.tab = "Tickets";
      await refresh();
      toast(`Ticket ${res.id} sent to ${res.to}`);
    });
  }
  if (act === "submit-remove-replace") {
    return runAction(async () => {
      const res = await api.removeReplace(actEl.dataset.cid, { type: $("#rrType").value, reason: $("#rrReason").value.trim() });
      closeDrawer();
      UI.tab = "Tickets";
      await refresh();
      toast(`${res.type} ticket ${res.id} sent to ${res.assignedTo} & CC Rohit`);
    });
  }
  if (act === "execute-direct-remove") {
    return runAction(async () => {
      const repEl = $("#execRepCand");
      const reasonEl = $("#execReason");
      const res = await api.executeRemove(actEl.dataset.cid, {
        replacementCandidateId: repEl ? repEl.value || null : null,
        reason: reasonEl ? reasonEl.value.trim() : "Executed from removal ticket"
      });
      closeDrawer();
      await refresh();
      toast(res.replacedBy ? `Replaced with ${res.replacedBy} in ${res.removedFrom}` : `Candidate removed from ${res.removedFrom} → moved to AntBox pool`);
    });
  }
  if (act === "reply-ticket") {
    return runAction(async () => {
      const id = actEl.dataset.tkid;
      const msg = $(`#rep-${id}`).value.trim();
      if (!msg) return;
      await api.replyTicket(id, msg);
      await refresh();
      toast(`Reply saved to ${id}`);
    });
  }
  if (act === "forward-ticket") {
    return runAction(async () => {
      const id = actEl.dataset.tkid;
      const to = $(`#fwd-${id}`).value;
      await api.forwardTicket(id, to);
      await refresh();
      toast(`Forwarded ${id} to ${to}`);
    });
  }
  if (act === "resolve-ticket") {
    return runAction(async () => {
      await api.resolveTicket(actEl.dataset.tkid);
      await refresh();
      toast(`Ticket ${actEl.dataset.tkid} resolved`);
    });
  }
  if (act === "set-task-status") {
    return runAction(async () => {
      const st = actEl.dataset.status;
      const res = await api.updateActionItem(actEl.dataset.tid, { status: st });
      await refresh();
      toast(`Task marked "${taskStatusLabel(st)}" · Daily Donut Score: ${res.dailyScore}%`);
    });
  }
  if (act === "verify-task") {
    return runAction(async () => {
      const rev = actEl.dataset.reviewed === "1";
      await api.updateActionItem(actEl.dataset.tid, { reviewed: rev });
      await refresh();
      toast(rev ? "Action item verified in SQLite" : "Verification removed");
    });
  }
  if (act === "add-task") {
    return runAction(async () => {
      const title = $("#newTaskInput").value.trim();
      if (!title) return toast("Enter an action item first.", true);
      const res = await api.addActionItem({ candidateId: actEl.dataset.cid, title });
      await refresh();
      toast(`Added as "Not started" · Daily Score: ${res.dailyScore}%`);
    });
  }
  if (act === "rollover-tasks") {
    return runAction(async () => {
      const res = await api.rolloverTasks();
      await refresh();
      toast(`Day rolled to ${res.nextDate} · ${res.rolledCount} unfinished tasks moved automatically`);
    });
  }
  if (act === "save-qapita-standards") {
    return runAction(async () => {
      const standards = ["calls", "demos", "followups"].map(k => ({
        key: k,
        standard: Math.max(1, Number($(`#std-${k}`).value) || 1)
      }));
      await api.updateQapitaStandards(standards);
      await refresh();
      toast("Updated Qapita Standard Benchmark values & recalculated Donut Charts");
    });
  }
  if (act === "submit-qapita-dump") {
    return runAction(async () => {
      const candidateId = $("#dumpCand").value;
      const calls = Number($("#dumpCalls").value) || 0;
      const demos = Number($("#dumpDemos").value) || 0;
      const followups = Number($("#dumpFollowups").value) || 0;
      const res = await api.dumpQapitaMetrics({ candidateId, calls, demos, followups });
      await refresh();
      const r0 = res.results[0];
      toast(`Dumped ${r0.candidateName} (${r0.dailyScore}%) → Synced to Shared Qapita Sheet`);
    });
  }
  if (act === "apply-leave") {
    return runAction(async () => {
      const date = $("#lvDate").value;
      const reason = $("#lvReason").value.trim();
      if (!date || !reason) return toast("Enter both date and reason.", true);
      const res = await api.applyLeave({ date, reason });
      await refresh();
      toast(`Leave submitted · Routed to ${res.routedTo}`);
    });
  }
  if (act === "approve-leave" || act === "reject-leave") {
    return runAction(async () => {
      const status = act === "approve-leave" ? "Approved" : "Rejected";
      await api.decideLeave(actEl.dataset.lvid, status);
      await refresh();
      toast(`Leave ${status.toLowerCase()} in SQLite`);
    });
  }
  if (act === "simulate-hrms-webhook") {
    return runAction(async () => {
      const res = await api.simulateHrmsWebhook(actEl.dataset.cid);
      await refresh();
      toast(`AntBox People Webhook ${res.eventCode}: ${res.status === "in" ? "Started day" : "Ended day"}`);
    });
  }
  if (act === "sync-metrics-sheet") {
    return runAction(async () => {
      await api.syncQapitaSheet();
      await refresh();
      toast("Synced Qapita Standard vs Actual Metrics Sheet");
    });
  }
  if (act === "reset-demo") {
    return runAction(async () => {
      await api.resetDemoDb();
      closeDrawer();
      await refresh();
      toast("SQLite database re-seeded to initial dataset");
    });
  }
});

document.addEventListener("change", e => {
  if (!DATA) return;
  if (e.target.id === "roleSelect") {
    return runAction(async () => {
      await api.switchPersona(e.target.value);
      UI.floorFilter = "all";
      closeDrawer();
      await refresh();
      toast(`Previewing as ${DATA.persona.name}`);
    });
  }
  if (e.target.id === "perfClientFilter") { UI.perfClient = e.target.value; UI.perfTeam = "all"; return render(); }
  if (e.target.id === "perfTeamFilter") { UI.perfTeam = e.target.value; return render(); }
  if (e.target.id === "depClient") {
    const cl = e.target.value;
    $("#depTeam").value = cl === "Light" ? "CSM" : cl === "Qapita" ? "Qapita Calling Team" : "Kutlerri Launch Pod";
    $("#depMgr").value = cl === "Light" ? "Kristine" : cl === "Qapita" ? "Qapita Manager" : "Kutlerri Manager";
  }
  if (e.target.dataset.reassignAm) {
    return runAction(async () => {
      const cid = e.target.dataset.reassignAm;
      await api.reassignAm(cid, e.target.value);
      await refresh();
      toast(`Assigned ${e.target.value} as AM for ${cid}`);
    });
  }
  if (e.target.dataset.metricEdit) {
    return runAction(async () => {
      const [cid, key] = e.target.dataset.metricEdit.split("|");
      const res = await api.updateMetrics(cid, { [key]: Math.max(0, Number(e.target.value) || 0) });
      await refresh();
      toast(`Saved in SQLite · Weighted Donut Score: ${res.dailyScore}%`);
    });
  }
});

document.addEventListener("input", e => {
  if (e.target.id === "loginEmail") {
    const hint = $("#loginMatchHint");
    if (hint) hint.innerHTML = renderMatchHint(findDirectoryMatch(e.target.value));
    return;
  }
  if (!DATA) return;
  if (e.target.id === "floorSearch") {
    UI.searchQuery = e.target.value; render();
    const inp = $("#floorSearch"); if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  }
  if (e.target.id === "dbSearch") {
    UI.dbSearch = e.target.value; render();
    const inp = $("#dbSearch"); if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  }
  if (e.target.id === "cmdInput") renderCmdResults(DATA, e.target.value);
});

document.addEventListener("mouseover", e => {
  const desk = e.target.closest("[data-hover-candidate]");
  if (desk) showPresencePop(desk.dataset.hoverCandidate, desk.getBoundingClientRect());
});
document.addEventListener("mouseout", e => {
  if (e.target.closest("[data-hover-candidate]")) hidePresencePop();
});
document.addEventListener("keydown", e => {
  if (!DATA) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    $("#cmdBackdrop").classList.contains("open") ? closeCmd() : openCmd();
  }
  if (e.key === "Escape") { closeCmd(); closeDrawer(); }
});

// Boot application: checks signed session cookie; shows Login Page if not signed in
(async () => {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("email")) await api.login(params.get("email"));
    else if (params.get("role")) await api.switchPersona(params.get("role"));
    if (params.get("tab")) UI.tab = params.get("tab");
    if (params.get("theme")) UI.floorTheme = params.get("theme");
    await refresh();
    if (DATA && params.get("drawer")) openCandidateDrawer(DATA, params.get("drawer"));
  } catch (err) {
    await showLoginPage(err.status === 401 ? "" : err.message);
  }
})();
