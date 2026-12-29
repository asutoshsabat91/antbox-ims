import { api } from "./api.js";
import { esc, ICONS, TAB_LABELS, iconSvg, uiIcon, avatarSvg, taskStatusLabel } from "./components.js";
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

function greetingByHour() {
  const hr = new Date().getHours();
  if (hr < 12) return "Good morning";
  if (hr < 17) return "Good afternoon";
  return "Good evening";
}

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
  } catch {}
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
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:9px">
      <div style="width:38px;height:38px;flex:none">${avatarSvg(c.av, c.name, c.avatarUrl)}</div>
      <div style="min-width:0">
        <div style="font-weight:600;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(c.name)}</div>
        <div style="font-size:11.5px;color:var(--muted)">${c.alias ? `${esc(c.alias)} · ` : ""}${esc(c.team)}</div>
      </div>
    </div>
    <div style="font-size:11.5px;color:var(--ink-2);margin-bottom:7px">Manager: <b>${esc(c.manager)}</b>${c.iimManager ? ` · IIM: <b>${esc(c.iimManager)}</b>` : ""}</div>
    ${c.fullAccess ? `
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;padding:6px 9px;background:var(--paper);border:1px solid var(--line);border-radius:7px">
        <span style="display:inline-flex;align-items:center;gap:6px"><span class="seg-dot" style="background:${c.status === "in" ? "var(--ok)" : c.status === "leave" ? "var(--warn)" : "var(--subtle)"}"></span>${c.callingStatus ? esc(c.callingStatus) : c.status === "in" ? "In since " + esc(c.clockIn || "09:00") : c.status === "leave" ? "On leave" : "Ended day"}</span>
        <b class="mono">${c.dailyScore == null ? "Internal" : c.dailyScore + "%"}</b>
      </div>
      <div style="font-size:11px;color:var(--muted);margin-top:6px">Shift: ${esc(c.shiftLabel || "2:00 – 10:00 PM")} · Paid ${c.paidLeaveBalance ?? 8.5}d</div>
      ${activeTask ? `<div style="font-size:11px;color:var(--ink-2);margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">Current task: ${esc(activeTask.text)}</div>` : ""}
    ` : `<div style="font-size:11.5px;color:var(--muted)">Private to their team</div>`}`;
  pop.style.left = Math.min(window.innerWidth - 296, Math.max(16, rect.left + rect.width / 2 - 138)) + "px";
  pop.style.top = (rect.top > 195 ? rect.top - 165 : rect.bottom + 10) + "px";
  pop.classList.add("show");
}
const hidePresencePop = () => $("#presencePop").classList.remove("show");

function render() {
  if (!DATA) return;
  showAppShell();
  const r = DATA.persona;
  if (!r.tabs.includes(UI.tab)) UI.tab = r.tabs[0];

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
    if (t === "Live Floor") badge = `<span class="nav-pill">${active.length}</span>`;
    if (t === "Directory") badge = `<span class="nav-pill">${DATA.counts.totalCandidates}</span>`;
    return `<button class="nav-btn ${UI.tab === t ? "active" : ""}" data-tab="${t}">${iconSvg(ICONS[t] || ICONS["Live Floor"])}<span>${TAB_LABELS[t] || t}</span>${badge}</button>`;
  }).join("");

  $("#sidebarPulse").innerHTML = `
    <div class="pulse-head">
      <span>Online Today</span>
      <span class="live-dot"><i></i>${active.length}/${deployed.length}</span>
    </div>
    ${myCand || myStaff ? `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:7px 9px;background:var(--paper);border:1px solid var(--line);border-radius:7px">
        <div style="font-size:11.5px;line-height:1.25">
          <b style="color:${myStatus === "in" ? "var(--ok-ink)" : "var(--muted)"}">${myStatus === "in" ? "Working" : "Off duty"}</b>
          <div class="mono" style="font-size:10.5px;color:var(--muted)">${myStatus === "in" ? (myClockIn || "Active") : "Synced"}</div>
        </div>
        <button class="btn btn-sm ${myStatus === "in" ? "" : "btn-ok"}" style="padding:4px 8px;font-size:11px" data-action="clock-self">${myStatus === "in" ? "End Day" : "Start Day"}</button>
      </div>` : ""}
    <div class="pulse-avatars">
      ${deployed.slice(0, 10).map(c => `<button class="mini-av ${c.status}" data-open-candidate="${c.id}" title="${esc(c.name)}${c.alias ? " (" + esc(c.alias) + ")" : ""}">${avatarSvg(c.av, c.name, c.avatarUrl)}</button>`).join("")}
      ${deployed.length > 10 ? `<span class="mono" style="font-size:10.5px;color:var(--muted);padding-left:4px">+${deployed.length - 10}</span>` : ""}
    </div>`;

  const pillBtn = $("#hrmsPillBtn");
  if (pillBtn) {
    const isLive = DATA.hrmsConfig?.liveDbConnected || DATA.hrmsConfig?.lastProbeStatus === "connected_live";
    pillBtn.innerHTML = `<span class="live-dot"><i></i>AntBox People</span><span class="sync-state">${isLive ? "Live" : "Connected"}</span>`;
  }

  const myAvatarUrl = myCand?.avatarUrl || myStaff?.avatarUrl || r.avatarUrl || "";
  $("#meCard").innerHTML = `<div class="mini-av ${myStatus}" style="width:32px;height:32px;flex:none">${avatarSvg(r.av, r.name, myAvatarUrl)}</div><div class="me-meta"><div class="me-name">${esc(r.name)}</div><div class="me-role">${esc(r.email || r.dashboard)}</div></div><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" stroke-width="1.8"><path d="m9 18 6-6-6-6"/></svg>`;

  const titles = {
    "Live Floor": "Live Floor",
    Health: "Clients",
    Directory: "People Directory",
    Performance: "Performance",
    Attendance: "Attendance & Time",
    Leave: "Time Off",
    Tickets: "Requests",
    "My day": `${greetingByHour()}, ${r.name.split(" ")[0]}`
  };
  $("#pageTitle").textContent = titles[UI.tab] || UI.tab;
  $("#scopeChip").innerHTML = `<b>${esc(r.dashboard)}</b> · ${esc(r.email || r.scope)}`;
  $("#topTicketBtn").style.display = "inline-flex";

  const vp = $("#viewport");
  const isRoamDark = UI.tab === "Live Floor" && UI.floorTheme === "dark";
  vp.className = "viewport " + (UI.tab === "Live Floor" ? (isRoamDark ? "roam-dark-floor" : "floor-mode") : "page-mode");
  const views = {
    "Live Floor": () => renderFloorView(DATA, UI),
    Health: () => renderHealthView(DATA),
    Directory: () => renderSheetDbView(DATA, UI),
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
    const presColor = UI.myPresence === "Available" ? "#34B37A" : UI.myPresence === "Focus" ? "#D15129" : "#D49A3A";
    dock.innerHTML = `
      <button class="btn btn-sm" data-action="open-my-profile" style="padding:3.5px 9px 3.5px 4px">
        <span class="mini-av ${myStatus}" style="width:24px;height:24px">${avatarSvg(r.av, r.name, myAvatarUrl)}</span>
        <span>${esc(r.name.split(" ")[0])}</span>
      </button>
      <button class="btn btn-sm" data-action="cycle-presence" title="Change availability"><span class="seg-dot" style="background:${presColor}"></span>${UI.myPresence}</button>
      <div class="dock-divider"></div>
      <button class="dock-media-btn ${UI.micOn ? "on" : "muted"}" data-action="toggle-mic" title="${UI.micOn ? "Mute microphone" : "Unmute microphone"}">${uiIcon(UI.micOn ? "mic" : "micOff", 15)}</button>
      <button class="dock-media-btn ${UI.camOn ? "on" : ""}" data-action="toggle-cam" title="${UI.camOn ? "Stop camera" : "Start camera"}">${uiIcon(UI.camOn ? "video" : "videoOff", 15)}</button>
      <button class="dock-media-btn ${UI.screenOn ? "on" : ""}" data-action="toggle-screen" title="Share screen">${uiIcon("screen", 15)}</button>
      <div class="dock-divider"></div>
      ${UI.activeRoom
        ? `<span style="display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:500;padding:0 4px"><span class="eq-bars"><i></i><i></i><i></i></span>${esc(UI.activeRoom)}</span><button class="btn btn-sm btn-danger" data-action="leave-room">Leave</button>`
        : `<span class="mono" style="font-size:11.5px;padding:0 5px;color:${isRoamDark ? "#9CA3B0" : "var(--muted)"}">${active.length} online</span>`}
      <div class="dock-divider"></div>
      ${myCand || myStaff ? `<button class="btn btn-sm ${myStatus === "in" ? "" : "btn-ok"}" data-action="clock-self">${myStatus === "in" ? "End Day" : "Start Day"}</button>` : ""}
      <div class="zoom-pill"><button data-action="zoom-out" aria-label="Zoom out">−</button><span>${Math.round(UI.zoom * 100)}%</span><button data-action="zoom-in" aria-label="Zoom in">+</button></div>
      <button class="btn btn-sm btn-primary" data-action="open-new-ticket">Request</button>`;
  } else {
    dock.style.display = "none";
  }
}

async function refresh() {
  try {
    DATA = await api.bootstrap();
    render();
  } catch (err) {
    if (err.status === 401) await showLoginPage();
    else throw err;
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
    toast(`Welcome, ${res.user.name}`);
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
    if (err.status === 401) return showLoginPage("Please sign in again.");
    toast(err.message || "Something went wrong", true);
  }
}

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
  if (quickBtn) return performEmailLogin(quickBtn.dataset.quickLogin);

  if (!DATA) return;
  const tabBtn = e.target.closest("[data-tab]"); if (tabBtn) { UI.tab = tabBtn.dataset.tab; hidePresencePop(); if (tabBtn.dataset.action === "close-drawer") closeDrawer(); return render(); }
  const floorBtn = e.target.closest("[data-floor-filter]"); if (floorBtn) { UI.floorFilter = floorBtn.dataset.floorFilter; return render(); }
  const stBtn = e.target.closest("[data-status-filter]"); if (stBtn) { UI.statusFilter = stBtn.dataset.statusFilter; return render(); }
  const perfP = e.target.closest("[data-perf-period]"); if (perfP) { UI.perfPeriod = perfP.dataset.perfPeriod; return render(); }
  const dbT = e.target.closest("[data-db-table]"); if (dbT) { UI.dbTable = dbT.dataset.dbTable; return render(); }
  const openCand = e.target.closest("[data-open-candidate]"); if (openCand) { hidePresencePop(); return openCandidateDrawer(DATA, openCand.dataset.openCandidate); }
  const openStaff = e.target.closest("[data-open-staff]"); if (openStaff) {
    const p = DATA.antboxUsers.find(a => a.name === openStaff.dataset.openStaff);
    return openDrawer("AntBox Team", `<div style="display:flex;align-items:center;gap:14px"><div class="desk-avatar-wrap ${p.status}" style="width:54px;height:54px">${avatarSvg(p.av, p.name, p.avatarUrl)}</div><div><div style="font:700 17px/1.2 var(--font-display)">${esc(p.name)}</div><div style="font-size:12.5px;color:var(--muted)">${esc(p.title)}</div><div style="font-size:12px;color:var(--subtle)">${esc(p.email)}</div>${DATA.persona.dashboard === "AntBox" ? `<label class="badge badge-neutral" style="margin-top:6px;cursor:pointer">Update Photo<input type="file" accept="image/*" style="display:none" data-photo-upload-staff="${p.id}"></label>` : ""}</div></div><div style="font-size:13px"><b>Manages:</b> ${p.clientsManaged.join(", ")}</div><button class="btn btn-primary" data-action="quick-ticket-to" data-to="${esc(p.name)}">Send Request</button>`);
  }
  const cmdCand = e.target.closest("[data-cmd-candidate]"); if (cmdCand) { closeCmd(); return openCandidateDrawer(DATA, cmdCand.dataset.cmdCandidate); }
  const cmdRole = e.target.closest("[data-cmd-role]"); if (cmdRole) {
    closeCmd();
    return runAction(async () => {
      await api.switchPersona(cmdRole.dataset.cmdRole);
      UI.floorFilter = "all";
      await refresh();
      toast(`Viewing as ${DATA.persona.name}`);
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
      toast("Signed out");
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
  if (act === "toggle-mic") { UI.micOn = !UI.micOn; render(); return toast(UI.micOn ? "Microphone on" : "Microphone muted"); }
  if (act === "toggle-cam") { UI.camOn = !UI.camOn; render(); return toast(UI.camOn ? "Camera on" : "Camera off"); }
  if (act === "toggle-screen") { UI.screenOn = !UI.screenOn; render(); return toast(UI.screenOn ? "Screen sharing started" : "Screen sharing stopped"); }
  if (act === "cycle-presence") {
    const order = ["Available", "Focus", "Busy"];
    UI.myPresence = order[(order.indexOf(UI.myPresence) + 1) % order.length];
    render();
    return toast(`Status set to ${UI.myPresence}`);
  }
  if (act === "zoom-in") { UI.zoom = Math.min(1.16, +(UI.zoom + 0.08).toFixed(2)); return render(); }
  if (act === "zoom-out") { UI.zoom = Math.max(0.76, +(UI.zoom - 0.08).toFixed(2)); return render(); }
  if (act === "join-room") { UI.activeRoom = actEl.dataset.room; render(); return toast(`Joined ${UI.activeRoom}`); }
  if (act === "leave-room") { const prev = UI.activeRoom; UI.activeRoom = null; render(); return toast(`Left ${prev}`); }
  if (act === "jump-perf") { UI.perfClient = actEl.dataset.client; UI.tab = "Performance"; return render(); }
  if (act === "knock-desk") return toast(`Sent a ping to ${actEl.dataset.name}`);
  if (act === "quick-ticket-to") return openNewTicketDrawer(DATA, { to: actEl.dataset.to, client: actEl.dataset.client, type: actEl.dataset.subject ? "Tool access" : "General", subject: actEl.dataset.subject || "" });
  if (act === "request-seat") {
    const cid = actEl.dataset.client;
    const cl = DATA.clients.find(x => x.id === cid);
    return openNewTicketDrawer(DATA, { type: "New candidate", to: cl?.am || "Ishita Pattnaik", client: cid, subject: `New intern request for ${actEl.dataset.team} (${cid})`, note: `Requested from Live Floor for ${cid} · ${actEl.dataset.team}.` });
  }

  if (act === "probe-hrms") {
    return runAction(async () => {
      const res = await api.probeHrms();
      await refresh();
      if ($("#drawer").classList.contains("open")) openIntegrationsDrawer(DATA);
      toast(res.status === "connected_live" ? "Connected live to AntBox People" : "AntBox People is online");
    });
  }
  if (act === "pull-hrms") {
    return runAction(async () => {
      const res = await api.pullHrms();
      await refresh();
      if ($("#drawer").classList.contains("open")) openIntegrationsDrawer(DATA);
      toast(res.ok ? `Synced with AntBox People (${res.updated} updated)` : res.message, !res.ok);
    });
  }
  if (act === "flush-hrms-outbox") {
    return runAction(async () => {
      const res = await api.flushHrmsOutbox();
      await refresh();
      toast(`Synced ${res.flushed} pending updates`);
    });
  }
  if (act === "save-hrms-config") {
    return runAction(async () => {
      await api.saveHrmsConfig({
        baseUrl: $("#hrmsBaseUrl")?.value.trim(),
        externalDbUrl: $("#hrmsDbUrl")?.value.trim(),
        apiKey: $("#hrmsApiKey")?.value.trim()
      });
      await refresh();
      toast("AntBox People connection settings saved");
    });
  }
  if (act === "import-hrms-bulk") {
    return runAction(async () => {
      const raw = $("#hrmsImportText").value.trim();
      if (!raw) return toast("Please paste attendance rows first.", true);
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
      toast(res.status === "in" ? "Day started · Synced with AntBox People" : "Day ended · Synced with AntBox People");
    });
  }
  if (act === "confirm-add-candidate") {
    return runAction(async () => {
      const name = $("#newCandName").value.trim();
      if (!name) return toast("Please enter a name.", true);
      const res = await api.addCandidate({ name, email: $("#newCandEmail").value.trim(), empId: $("#newCandEmpId").value.trim() });
      closeDrawer();
      await refresh();
      toast(`${res.name} added to Available Pool`);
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
      toast(`Assigned to ${res.clientId} · ${res.team}`);
    });
  }
  if (act === "create-ticket") {
    return runAction(async () => {
      const subject = $("#tkSubject").value.trim();
      if (!subject) return toast("Please enter a subject.", true);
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
      toast(`Request sent to ${res.to}`);
    });
  }
  if (act === "submit-remove-replace") {
    return runAction(async () => {
      const res = await api.removeReplace(actEl.dataset.cid, { type: $("#rrType").value, reason: $("#rrReason").value.trim() });
      closeDrawer();
      UI.tab = "Tickets";
      await refresh();
      toast(`${res.type} request sent to ${res.assignedTo} & Rohit`);
    });
  }
  if (act === "execute-direct-remove") {
    return runAction(async () => {
      const repEl = $("#execRepCand");
      const reasonEl = $("#execReason");
      const res = await api.executeRemove(actEl.dataset.cid, {
        replacementCandidateId: repEl ? repEl.value || null : null,
        reason: reasonEl ? reasonEl.value.trim() : "Confirmed by AntBox"
      });
      closeDrawer();
      await refresh();
      toast(res.replacedBy ? `Replaced with ${res.replacedBy} in ${res.removedFrom}` : `Moved back to Available Pool`);
    });
  }
  if (act === "reply-ticket") {
    return runAction(async () => {
      const id = actEl.dataset.tkid;
      const msg = $(`#rep-${id}`).value.trim();
      if (!msg) return;
      await api.replyTicket(id, msg);
      await refresh();
      toast("Reply added");
    });
  }
  if (act === "forward-ticket") {
    return runAction(async () => {
      const id = actEl.dataset.tkid;
      const to = $(`#fwd-${id}`).value;
      await api.forwardTicket(id, to);
      await refresh();
      toast(`Forwarded to ${to}`);
    });
  }
  if (act === "resolve-ticket") {
    return runAction(async () => {
      await api.resolveTicket(actEl.dataset.tkid);
      await refresh();
      toast("Request resolved");
    });
  }
  if (act === "set-task-status") {
    return runAction(async () => {
      const st = actEl.dataset.status;
      const res = await api.updateActionItem(actEl.dataset.tid, { status: st });
      await refresh();
      toast(`Marked "${taskStatusLabel(st)}" · Today's Score: ${res.dailyScore}%`);
    });
  }
  if (act === "verify-task") {
    return runAction(async () => {
      const rev = actEl.dataset.reviewed === "1";
      await api.updateActionItem(actEl.dataset.tid, { reviewed: rev });
      await refresh();
      toast(rev ? "Task reviewed" : "Review cleared");
    });
  }
  if (act === "add-task") {
    return runAction(async () => {
      const title = $("#newTaskInput").value.trim();
      if (!title) return toast("Please enter a task first.", true);
      const res = await api.addActionItem({ candidateId: actEl.dataset.cid, title });
      await refresh();
      toast(`Task added · Today's Score: ${res.dailyScore}%`);
    });
  }
  if (act === "rollover-tasks") {
    return runAction(async () => {
      const res = await api.rolloverTasks();
      await refresh();
      toast(`Moved ${res.rolledCount} unfinished tasks to ${res.nextDate}`);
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
      toast("Qapita targets updated");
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
      toast(`Saved ${r0.candidateName}'s numbers · Score: ${r0.dailyScore}%`);
    });
  }
  if (act === "apply-leave") {
    return runAction(async () => {
      const date = $("#lvDate").value;
      const reason = $("#lvReason").value.trim();
      if (!date || !reason) return toast("Please choose a date and reason.", true);
      const res = await api.applyLeave({ date, reason });
      await refresh();
      toast(`Time-off request sent to ${res.routedTo}`);
    });
  }
  if (act === "approve-leave" || act === "reject-leave") {
    return runAction(async () => {
      const status = act === "approve-leave" ? "Approved" : "Rejected";
      await api.decideLeave(actEl.dataset.lvid, status);
      await refresh();
      toast(`Time off ${status.toLowerCase()}`);
    });
  }
  if (act === "simulate-hrms-webhook") {
    return runAction(async () => {
      const res = await api.simulateHrmsWebhook(actEl.dataset.cid);
      await refresh();
      toast(`Attendance refreshed (${res.status === "in" ? "Active" : "Ended day"})`);
    });
  }
  if (act === "sync-metrics-sheet") {
    return runAction(async () => {
      await api.syncQapitaSheet();
      await refresh();
      toast("Qapita sheet refreshed");
    });
  }
  if (act === "sync-work-photos") {
    return runAction(async () => {
      toast("Syncing profile photos from work emails...");
      const res = await api.syncWorkPhotos();
      if (res.needsGoogleAuth && res.googleAuthUrl) {
        window.location.href = res.googleAuthUrl;
        return;
      }
      await refresh();
      const parts = [];
      if (res.fromGoogleWorkspace) parts.push(`${res.fromGoogleWorkspace} from Google Workspace`);
      if (res.fromHrmsProfile) parts.push(`${res.fromHrmsProfile} from AntBox People`);
      if (res.fromGoogleOAuth) parts.push(`${res.fromGoogleOAuth} from Google Sign-In`);
      if (res.fromGravatar) parts.push(`${res.fromGravatar} from Gravatar`);
      toast(res.totalWithPhotos
        ? `Photos synced: ${res.totalWithPhotos}/${res.totalPeople}${parts.length ? ` (${parts.join(", ")})` : ""}`
        : "No profile photos found yet in AntBox People or Google Workspace");
    });
  }
  if (act === "reset-demo") {
    return runAction(async () => {
      await api.resetDemoDb();
      closeDrawer();
      await refresh();
      toast("Sample data reset");
    });
  }
});

document.addEventListener("change", e => {
  if (!DATA) return;
  if (e.target.dataset.photoUploadCand || e.target.dataset.photoUploadStaff) {
    const file = e.target.files?.[0];
    if (!file) return;
    const candId = e.target.dataset.photoUploadCand || null;
    const staffId = e.target.dataset.photoUploadStaff || null;
    return runAction(async () => {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Could not read image file."));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error("Invalid image file."));
          img.onload = () => {
            const size = 256;
            const canvas = document.createElement("canvas");
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext("2d");
            const minSide = Math.min(img.width, img.height);
            const sx = (img.width - minSide) / 2;
            const sy = Math.max(0, (img.height - minSide) / 3);
            ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
            resolve(canvas.toDataURL("image/jpeg", 0.86));
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(file);
      });
      await api.updateProfilePhoto({ candidateId: candId, staffId, photoUrl: dataUrl });
      await refresh();
      if (candId) openCandidateDrawer(DATA, candId);
      else openMyProfileDrawer(DATA);
      toast("Profile photo updated");
    });
  }
  if (e.target.id === "roleSelect") {
    return runAction(async () => {
      await api.switchPersona(e.target.value);
      UI.floorFilter = "all";
      closeDrawer();
      await refresh();
      toast(`Viewing as ${DATA.persona.name}`);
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
      toast(`Assigned ${e.target.value} to ${cid}`);
    });
  }
  if (e.target.dataset.metricEdit) {
    return runAction(async () => {
      const [cid, key] = e.target.dataset.metricEdit.split("|");
      const res = await api.updateMetrics(cid, { [key]: Math.max(0, Number(e.target.value) || 0) });
      await refresh();
      toast(`Updated · Score: ${res.dailyScore}%`);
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

(async () => {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("email")) await api.login(params.get("email"));
    else if (params.get("role")) await api.switchPersona(params.get("role"));
    if (params.get("tab")) UI.tab = params.get("tab") === "Sheet DB" ? "Directory" : params.get("tab");
    if (params.get("theme")) UI.floorTheme = params.get("theme");
    await refresh();
    if (DATA && params.get("photosSynced") !== null) {
      const cnt = params.get("photosSynced");
      const gws = params.get("gws");
      const errTxt = params.get("err");
      toast(Number(gws) > 0
        ? `Google Workspace connected · ${cnt} team profile photos synced`
        : errTxt ? `Google connected (${errTxt.slice(0, 70)})` : `Photos synced (${cnt} total)`);
      window.history.replaceState({}, "", "/");
    } else if (params.get("photoSyncError")) {
      toast(`Google photo sync: ${params.get("photoSyncError")}`, true);
      window.history.replaceState({}, "", "/");
    }
    if (DATA && params.get("drawer")) openCandidateDrawer(DATA, params.get("drawer"));
  } catch (err) {
    await showLoginPage(err.status === 401 ? "" : err.message);
  }
})();
