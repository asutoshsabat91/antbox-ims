import { esc, avatarSvg, ringSvg, taskDonutSvg, taskStatusLabel, taskStatusBadge } from "./components.js";

const $ = s => document.querySelector(s);

export function openDrawer(title, html) {
  $("#drawerTitle").textContent = title;
  $("#drawerBody").innerHTML = html;
  $("#drawerBackdrop").classList.add("open");
  $("#drawer").classList.add("open");
}

export function closeDrawer() {
  $("#drawerBackdrop").classList.remove("open");
  $("#drawer").classList.remove("open");
}

export function openCandidateDrawer(data, cid) {
  const c = data.candidates.find(x => x.id === cid);
  if (!c) return;
  const r = data.persona;
  const isClientMgr = r.dashboard === "Client" && c.fullAccess && c.client;
  const canDirectRemove = Boolean(c.canDirectRemove);
  const benchPool = data.candidates.filter(x => x.client === null);
  const cLeaves = data.leaves.filter(l => l.candidateId === c.id);

  openDrawer(!c.client ? "AntBox Candidate (Bench Pool)" : c.fullAccess ? "Candidate Profile" : "Summary Profile (Scoped)", `
    <div style="display:flex;align-items:center;gap:14px">
      <div class="desk-avatar-wrap ${c.fullAccess ? c.status : "out"}" style="width:64px;height:64px;flex:none">${avatarSvg(c.av)}${c.fullAccess ? `<span class="desk-status-badge ${c.status}"></span>` : ""}</div>
      <div style="flex:1">
        <div style="font:800 18.5px/1.2 var(--font-display)">${esc(c.name)}</div>
        <div style="font-size:12.5px;color:var(--muted)">${esc(c.team)}${c.client ? ` · ${c.client}` : ""}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">
          ${c.alias ? `<span class="badge badge-brand">Alias: ${esc(c.alias)}</span>` : ""}
          ${c.cohort ? `<span class="badge badge-blue">${esc(c.cohort)}</span>` : ""}
          ${c.callingStatus ? `<span class="badge ${c.callingStatus === "Active" ? "badge-ok" : "badge-warn"}">${esc(c.callingStatus)}</span>` : ""}
          ${!c.client ? `<span class="badge badge-warn">Unassigned · candidates table only</span>` : ""}
        </div>
      </div>
    </div>

    ${!c.client ? `
      <div style="background:var(--brand-soft);border:1px solid var(--brand-ring);border-radius:14px;padding:14px;font-size:12.5px">
        <b>Relational SQLite State:</b> <b>${esc(c.name)}</b> exists in <span class="mono">candidates</span> only and has no row in <span class="mono">client_deployments</span> yet.
      </div>
      <button class="btn btn-primary" data-action="open-deploy-bench" data-cid="${c.id}">Deploy ${esc(c.name)} to a Client Table →</button>
    ` : !c.fullAccess ? `
      <div style="background:var(--paper);border:1px dashed var(--line-strong);border-radius:16px;padding:15px;font-size:13px;color:var(--muted)">
        <b>Access-Controlled Summary View (Server-Enforced)</b><br><br>
        <b>Manager:</b> ${esc(c.manager)}${c.iimManager ? ` · <b>IIM Manager:</b> ${esc(c.iimManager)}` : ""}<br>
        Clock timings, scores, action items, and leave history are stripped by the backend for teams outside your scope.
      </div>
    ` : `
      <div style="background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:12px;font-size:12.5px;display:flex;align-items:center;justify-content:space-between;gap:12px">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;flex:1">
          <div><span style="color:var(--muted)">Client Manager</span><br><b>${esc(c.manager)}</b></div>
          <div><span style="color:var(--muted)">${c.iimManager ? "IIM Manager" : "Client Head"}</span><br><b>${esc(c.iimManager || c.head || "—")}</b></div>
          <div><span style="color:var(--muted)">AntBox People Shift</span><br><b>${esc(c.shiftLabel || "2:00 – 10:00 PM")}</b></div>
          <div><span style="color:var(--muted)">HRMS Attendance</span><br><b>${c.status === "in" ? "In · " + c.clockIn : c.status === "leave" ? "On Leave" : "Ended day"}</b></div>
          <div><span style="color:var(--muted)">Paid / Sick Leave</span><br><b class="mono">${c.paidLeaveBalance ?? 8.5}d / ${c.sickLeaveBalance ?? 4}d</b></div>
          <div><span style="color:var(--muted)">AntBox AM</span><br><b>${esc(c.amName)}</b></div>
          <div style="grid-column:1/-1"><span style="color:var(--muted)">AntBox Email (HRMS)</span><br><span class="mono" style="font-size:11.5px">${esc(c.email || "—")}</span></div>
          ${c.clientEmail ? `<div style="grid-column:1/-1"><span style="color:var(--muted)">${esc(c.client)} Email</span><br><span class="mono" style="font-size:11.5px;color:var(--brand-deep);font-weight:600">${esc(c.clientEmail)}</span></div>` : ""}
        </div>
        ${c.clientModel === "Task-based" ? taskDonutSvg(c.taskBreakdown, c.dailyScore, 74) : ringSvg(c.dailyScore, 74, c.clientModel === "Target-based" ? "var(--blue)" : "var(--muted)")}
      </div>

      <div style="display:flex;gap:8px">
        ${r.dashboard !== "Candidate" ? `<button class="btn btn-sm btn-primary" style="flex:1" data-action="quick-ticket-to" data-to="${esc(c.amName)}" data-client="${esc(c.client)}" data-subject="Query for ${esc(c.name)}">Raise Ticket to AM</button>` : ""}
        <button class="btn btn-sm" style="flex:1" data-action="knock-desk" data-name="${esc(c.alias || c.name)}">👋 Knock / Wave</button>
      </div>

      ${c.clientModel === "Task-based" ? `
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:7px">
            <span style="font:700 13px/1.2 var(--font-display)">Daily Action Items (${esc(data.currentWorkDate)})</span>
            <span class="mono" style="font-size:11px;color:var(--muted)">${c.taskBreakdown?.completed || 0} done · ${c.taskBreakdown?.inProgress || 0} WIP · ${c.taskBreakdown?.notStarted || 0} pending</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px">
            ${c.actionItems.map(i => `<div style="font-size:12px;padding:8px 10px;border:1px solid var(--line);border-radius:10px;background:var(--paper);display:flex;justify-content:space-between;align-items:center;gap:8px">
              <div><span>${esc(i.text)}</span>${i.rolledOverFrom ? ` <span class="badge badge-warn" style="font-size:9.5px;padding:1px 5px">Rolled from ${esc(i.rolledOverFrom)}</span>` : ""}</div>
              <span class="badge ${taskStatusBadge(i.status)}" style="font-size:10px;padding:2px 7px;white-space:nowrap">${taskStatusLabel(i.status)}</span>
            </div>`).join("") || `<div style="font-size:12px;color:var(--muted)">No tasks logged for today.</div>`}
          </div>
        </div>`
      : c.clientModel === "Target-based" ? `
        <div>
          <div style="font:700 13px/1.2 var(--font-display);margin-bottom:7px">Standard vs Actual Metrics (Qapita Sheet)</div>
          <div style="display:flex;flex-direction:column;gap:8px">
            ${(c.metricBreakdown || []).map(m => `<div style="font-size:12px">
              <div style="display:flex;justify-content:space-between;margin-bottom:4px"><span>${esc(m.label)} (${m.weightPct}%)</span><span class="mono">Actual <b>${m.actual}</b> / Std ${m.standard} (${m.pct}%)</span></div>
              <div class="bar"><i class="${m.pct >= 100 ? "ok" : ""}" style="width:${m.pct}%"></i></div>
            </div>`).join("")}
          </div>
        </div>` : ""}

      <div>
        <div style="font:700 13px/1.2 var(--font-display);margin-bottom:7px">Leave History</div>
        ${cLeaves.length ? cLeaves.map(l => `<div style="display:flex;justify-content:space-between;padding:8px 10px;border:1px solid var(--line);border-radius:10px;font-size:12px;margin-bottom:5px"><span><b>${esc(l.dates)}</b> · ${esc(l.reason)}</span><span class="badge ${l.status === "Approved" ? "badge-ok" : "badge-warn"}">${l.status}</span></div>`).join("") : `<div style="font-size:12px;color:var(--muted)">No leave requests recorded.</div>`}
      </div>

      ${isClientMgr ? `
        <div style="border-top:1px solid var(--line);padding-top:14px">
          <div style="font:700 13px/1.2 var(--font-display);color:var(--danger-ink);margin-bottom:5px">Request Removal / Replacement</div>
          <div style="font-size:12px;color:var(--muted);margin-bottom:9px">Creates a priority ticket to <b>${esc(c.amName)}</b> (AntBox AM) &amp; <b>Rohit (Admin)</b>. Candidate stays active until AntBox AM or Rohit executes removal.</div>
          <div style="display:flex;flex-direction:column;gap:8px">
            <select id="rrType" class="select"><option value="Replacement">Request Replacement</option><option value="Removal">Request Removal</option></select>
            <input id="rrReason" class="input" placeholder="Reason for request...">
            <button class="btn btn-danger" data-action="submit-remove-replace" data-cid="${c.id}">Send Removal / Replacement Ticket</button>
          </div>
        </div>` : ""}

      ${canDirectRemove ? `
        <div style="border-top:1px solid var(--line);background:var(--danger-soft);border:1px solid #FECACA;border-radius:14px;padding:13px">
          <div style="font:700 13px/1.2 var(--font-display);color:var(--danger-ink);margin-bottom:5px">AntBox Direct Removal / Replacement Authority</div>
          <div style="font-size:11.5px;color:var(--danger-ink);margin-bottom:9px">Only <b>${esc(c.amName)}</b> (${esc(c.client)} AM) or <b>Rohit (Admin)</b> can directly remove or swap a deployed candidate.</div>
          <div style="display:flex;flex-direction:column;gap:8px">
            <select id="execRepCand" class="select">
              <option value="">Remove only (return ${esc(c.name)} to AntBox bench)</option>
              ${benchPool.map(b => `<option value="${b.id}">Replace immediately with bench candidate: ${esc(b.name)}</option>`).join("")}
            </select>
            <input id="execReason" class="input" placeholder="Audit reason (optional)">
            <button class="btn btn-danger" data-action="execute-direct-remove" data-cid="${c.id}">Execute Direct Remove / Replace</button>
          </div>
        </div>` : ""}
    `}
  `);
}

export function openAddCandidateDrawer() {
  openDrawer("Add New AntBox Candidate (Bench Pool)", `
    <div style="font-size:12.5px;color:var(--muted)">Inserts a new candidate into the master SQLite <span class="mono">candidates</span> table (unassigned until deployed to Light, Qapita, or Kutlerri).</div>
    <div class="field"><label for="newCandName">Full Name</label><input id="newCandName" class="input" placeholder="e.g., Riya Sharma"></div>
    <div class="field"><label for="newCandEmail">Work Email (optional)</label><input id="newCandEmail" class="input" placeholder="riya.sharma@theantbox.com"></div>
    <div class="field"><label for="newCandEmpId">Employee ID (optional)</label><input id="newCandEmpId" class="input" placeholder="Auto-generated if blank"></div>
    <button class="btn btn-primary" data-action="confirm-add-candidate">Save to SQLite candidates Table</button>
  `);
}

export function openDeployBenchDrawer(data, presetClient = "Kutlerri", presetCid = "") {
  const bench = data.candidates.filter(c => c.client === null);
  if (!bench.length) {
    return openDrawer("No Bench Candidates Available", `
      <div style="font-size:13px;color:var(--muted)">Every candidate in <span class="mono">candidates</span> is already deployed. Add a new bench candidate first.</div>
      <button class="btn btn-primary" data-action="open-add-candidate">+ Add Bench Candidate</button>
    `);
  }
  openDrawer("Deploy Candidate to Client Table", `
    <div style="font-size:12.5px;color:var(--muted)">Creates a persistent foreign-key row in SQLite <span class="mono">client_deployments</span> linking the candidate into the selected client &amp; team.</div>
    <div class="field"><label for="depCand">Select Bench Candidate</label><select id="depCand" class="select">${bench.map(c => `<option value="${c.id}" ${c.id === presetCid ? "selected" : ""}>${esc(c.name)} (${c.empId})</option>`).join("")}</select></div>
    <div class="field"><label for="depClient">Target Client Table</label><select id="depClient" class="select">${["Kutlerri", "Light", "Qapita"].map(cl => `<option value="${cl}" ${cl === presetClient ? "selected" : ""}>${cl}</option>`).join("")}</select></div>
    <div class="field"><label for="depTeam">Team Name</label><input id="depTeam" class="input" value="${presetClient === "Light" ? "CSM" : presetClient === "Qapita" ? "Qapita Calling Team" : "Kutlerri Launch Pod"}"></div>
    <div class="field"><label for="depMgr">Team Manager</label><input id="depMgr" class="input" value="${presetClient === "Light" ? "Kristine" : presetClient === "Qapita" ? "Qapita Manager" : "Kutlerri Manager"}"></div>
    <div class="field"><label for="depAlias">Alias (used for Light)</label><input id="depAlias" class="input" placeholder="e.g., Nova"></div>
    <button class="btn btn-primary" data-action="confirm-deploy-bench">Map into Client Table &amp; Live Floor</button>
  `);
}

export function openNewTicketDrawer(data, preset = {}) {
  const r = data.persona;
  const people = data.ticketRecipients.filter(n => n !== r.name);
  const allowedTypes = r.dashboard === "Candidate"
    ? ["Tool access", "General"]
    : ["New candidate", "Removal", "Replacement", "Tool access", "General"];

  openDrawer(r.dashboard === "Candidate" ? "Raise a Ticket to Managers" : "Raise a Ticket (Managers ↔ Managers)", `
    <div style="font-size:12px;color:var(--muted)">${r.dashboard === "Candidate"
      ? "Interns can raise tickets to Client Managers or AntBox Managers (Rohit & AM) only — never to other interns."
      : "Managers (Client & AntBox) can raise and forward tickets between each other. Recipients are restricted to managers only."}</div>
    <div class="field"><label for="tkType">Ticket Type</label><select id="tkType" class="select">${allowedTypes.map(t => `<option value="${t}" ${preset.type === t ? "selected" : ""}>${t}</option>`).join("")}</select></div>
    <div class="field"><label for="tkTo">Send To (Client &amp; AntBox Managers Only)</label><select id="tkTo" class="select">${people.map(p => `<option value="${esc(p)}" ${preset.to === p ? "selected" : ""}>${esc(p)}</option>`).join("")}</select></div>
    <div class="field"><label for="tkSubject">Subject</label><input id="tkSubject" class="input" placeholder="What do you need?" value="${esc(preset.subject || "")}"></div>
    <div class="field"><label for="tkNote">Details</label><textarea id="tkNote" class="textarea" rows="3">${esc(preset.note || "")}</textarea></div>
    <button class="btn btn-primary" data-action="create-ticket" data-client="${esc(preset.client || r.client || "Light")}">Send Ticket</button>
  `);
}

export function openIntegrationsDrawer(data) {
  const cfg = data.hrmsConfig || {};
  const probeBadge = cfg.lastProbeStatus === "connected_live" ? "badge-ok"
    : cfg.lastProbeStatus === "offline_or_blocked" ? "badge-danger" : "badge-warn";
  openDrawer("AntBox People HRMS & SQLite Connector", `
    <div style="display:flex;flex-direction:column;gap:10px">
      <div style="padding:12px;border:1px solid var(--brand-ring);background:var(--brand-soft);border-radius:14px">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <b>1. AntBox People HRMS</b>
          <span class="badge ${probeBadge}">${esc(cfg.lastProbeStatus || "ready")}</span>
        </div>
        <div style="font-size:12px;color:var(--ink-2);margin-top:5px">
          Portal: <a href="${esc(data.hrmsBaseUrl)}" target="_blank" rel="noopener noreferrer" style="color:var(--brand-deep);font-weight:700">${esc(cfg.baseUrl || "https://people.theantbox.com")} ↗</a><br>
          ${esc(cfg.lastProbeDetail || "")}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:9px">
          <button class="btn btn-sm btn-primary" data-action="probe-hrms">⚡ Test Live Connection</button>
          <button class="btn btn-sm" data-action="pull-hrms">↓ Pull Live Data</button>
          <button class="btn btn-sm" data-action="flush-hrms-outbox">↑ Flush Outbox (${cfg.outbox?.pending || 0})</button>
        </div>
      </div>

      <div style="padding:12px;border:1px solid var(--line);background:var(--paper);border-radius:14px">
        <div style="display:flex;justify-content:space-between"><b>2. SQLite Relational DB</b><span class="badge badge-ok">${data.counts.totalCandidates} Candidates</span></div>
        <div style="font-size:12px;color:var(--muted);margin-top:4px">File: <span class="mono">db/antbox_ims.sqlite</span> · Date: <b class="mono">${esc(data.currentWorkDate)}</b> · Outbox: <b>${cfg.outbox?.synced || 0} synced</b>, <b>${cfg.outbox?.pending || 0} queued</b></div>
      </div>

      <div style="padding:12px;border:1px solid var(--line);background:var(--paper);border-radius:14px">
        <div style="display:flex;justify-content:space-between"><b>3. Linked Google Sheets</b><span class="badge badge-blue">2 Sheets</span></div>
        <div style="font-size:11.5px;color:var(--muted);margin-top:4px;line-height:1.6">
          <b>Master Client Teams:</b> <a href="https://docs.google.com/spreadsheets/d/${esc(data.sheetIds.masterSheetId)}/edit" target="_blank" rel="noopener noreferrer" style="color:var(--brand-deep)">Open Sheet ↗</a><br>
          <b>Qapita Standard Metrics:</b> <a href="https://docs.google.com/spreadsheets/d/${esc(data.sheetIds.qapitaSheetId)}/edit" target="_blank" rel="noopener noreferrer" style="color:var(--brand-deep)">Open Sheet ↗</a>
        </div>
      </div>
    </div>

    <div>
      <div style="font:700 13px/1.2 var(--font-display);margin-bottom:8px">Recent Two-Way HRMS Sync Events</div>
      <div style="display:flex;flex-direction:column;gap:6px">${data.hrmsLog.slice(0, 6).map(e => `<div style="padding:8px 10px;border:1px solid var(--line);border-radius:10px;background:var(--paper);font-size:12px"><div style="display:flex;justify-content:space-between"><span class="mono" style="color:var(--brand-deep);font-weight:600">${e.id} · ${e.time}</span><span class="badge badge-neutral" style="font-size:10px;padding:1px 6px">${esc(e.dir)}</span></div><div>${esc(e.msg)}</div></div>`).join("")}</div>
    </div>

    ${data.persona.dashboard === "AntBox" ? `<div style="border-top:1px solid var(--line);padding-top:12px;display:flex;justify-content:space-between;align-items:center"><button class="btn btn-sm btn-primary" data-tab="Attendance" data-action="close-drawer">Open Full HRMS Settings →</button><button class="btn btn-sm" data-action="reset-demo">Reset SQLite DB</button></div>` : ""}
  `);
}

export function openMyProfileDrawer(data) {
  const r = data.persona;
  openDrawer("My Profile & Access Scope", `
    <div style="display:flex;align-items:center;gap:14px"><div class="desk-avatar-wrap in" style="width:60px;height:60px">${avatarSvg(r.av)}</div><div><div style="font:800 18px/1.2 var(--font-display)">${esc(r.name)}</div><div style="font-size:13px;color:var(--muted)">${esc(r.label)}</div></div></div>
    <div style="background:var(--brand-soft);border:1px solid var(--brand-ring);border-radius:14px;padding:14px;font-size:13px"><b>Dashboard:</b> ${r.dashboard}<br><b>Server-Enforced Access Scope:</b> ${esc(r.scope)}</div>
  `);
}

export function renderCmdResults(data, q) {
  const query = q.trim().toLowerCase(), matches = [];
  data.candidates.forEach(c => {
    const hay = `${c.name} ${c.alias} ${c.client || "bench"} ${c.team} ${c.manager} ${c.iimManager}`.toLowerCase();
    if (!query || hay.includes(query)) {
      matches.push({
        title: `${c.name}${c.alias ? ` (${c.alias})` : ""}`,
        sub: `${c.client || "AntBox Bench"} · ${c.team} · Mgr: ${c.manager}${c.iimManager ? ` · IIM: ${c.iimManager}` : ""}`,
        badge: c.client || "Bench",
        attr: `data-cmd-candidate="${c.id}"`
      });
    }
  });
  data.personas.forEach(v => {
    if (!query || `${v.name} ${v.label}`.toLowerCase().includes(query)) {
      matches.push({ title: `Switch Persona → ${v.name}`, sub: v.label, badge: v.dashboard, attr: `data-cmd-role="${v.id}"` });
    }
  });
  $("#cmdResults").innerHTML = matches.slice(0, 12).map(m => `<button class="cmd-item" ${m.attr}><div><div style="font-weight:600;font-size:13px">${esc(m.title)}</div><div style="font-size:11.5px;color:var(--muted)">${esc(m.sub)}</div></div><span class="badge badge-neutral">${esc(m.badge)}</span></button>`).join("") || `<div style="padding:20px;text-align:center;color:var(--muted)">No matches found</div>`;
}
