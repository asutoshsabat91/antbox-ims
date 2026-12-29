import { esc, avatarSvg, uiIcon, ringSvg, taskDonutSvg, taskStatusLabel, taskStatusBadge } from "./components.js";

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

  openDrawer(!c.client ? "Available Candidate" : c.fullAccess ? "Member Profile" : "Team Member", `
    <div style="display:flex;align-items:center;gap:14px">
      <div class="desk-avatar-wrap ${c.fullAccess ? c.status : "out"}" style="width:58px;height:58px;flex:none">${avatarSvg(c.av, c.name, c.avatarUrl)}${c.fullAccess ? `<span class="desk-status-badge ${c.status}"></span>` : ""}</div>
      <div style="flex:1">
        <div style="font:700 17.5px/1.2 var(--font-display)">${esc(c.name)}</div>
        <div style="font-size:12.5px;color:var(--muted)">${esc(c.team)}${c.client ? ` · ${c.client}` : ""}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">
          ${c.alias ? `<span class="badge badge-brand">${esc(c.alias)}</span>` : ""}
          ${c.cohort ? `<span class="badge badge-blue">${esc(c.cohort)}</span>` : ""}
          ${c.callingStatus ? `<span class="badge ${c.callingStatus === "Active" ? "badge-ok" : "badge-warn"}">${esc(c.callingStatus)}</span>` : ""}
          ${!c.client ? `<span class="badge badge-warn">Available to Assign</span>` : ""}
          ${r.dashboard === "AntBox" || r.candidateId === c.id ? `<label class="badge badge-neutral" style="cursor:pointer">Update Photo<input type="file" accept="image/*" style="display:none" data-photo-upload-cand="${c.id}"></label>` : ""}
        </div>
      </div>
    </div>

    ${!c.client ? `
      <div style="background:var(--paper);border:1px solid var(--line);border-radius:10px;padding:13px;font-size:12.5px;color:var(--ink-2)">
        <b>${esc(c.name)}</b> is currently in the AntBox Available Pool and ready to be assigned to a client team.
      </div>
      <button class="btn btn-primary" data-action="open-deploy-bench" data-cid="${c.id}">Assign ${esc(c.name)} to a Client ${uiIcon("arrowRight", 13)}</button>
    ` : !c.fullAccess ? `
      <div style="background:var(--paper);border:1px dashed var(--line-strong);border-radius:10px;padding:14px;font-size:12.5px;color:var(--muted)">
        <b style="color:var(--ink)">Team Privacy</b><br><br>
        <b>Manager:</b> ${esc(c.manager)}${c.iimManager ? ` · <b>IIM Manager:</b> ${esc(c.iimManager)}` : ""}<br>
        Attendance, daily tasks, and leave details are private to their team and AntBox leadership.
      </div>
    ` : `
      <div style="background:var(--paper);border:1px solid var(--line);border-radius:10px;padding:12px;font-size:12.5px;display:flex;align-items:center;justify-content:space-between;gap:12px">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:9px;flex:1">
          <div><span style="color:var(--muted);font-size:11.5px">Team Manager</span><br><b>${esc(c.manager)}</b></div>
          <div><span style="color:var(--muted);font-size:11.5px">${c.iimManager ? "IIM Manager" : "Client Lead"}</span><br><b>${esc(c.iimManager || c.head || "—")}</b></div>
          <div><span style="color:var(--muted);font-size:11.5px">Shift</span><br><b>${esc(c.shiftLabel || "2:00 – 10:00 PM")}</b></div>
          <div><span style="color:var(--muted);font-size:11.5px">Today</span><br><b>${c.status === "in" ? "In · " + c.clockIn : c.status === "leave" ? "On Leave" : "Ended day"}</b></div>
          <div><span style="color:var(--muted);font-size:11.5px">Paid / Sick Leave</span><br><b>${c.paidLeaveBalance ?? 8.5}d / ${c.sickLeaveBalance ?? 4}d</b></div>
          <div><span style="color:var(--muted);font-size:11.5px">Account Manager</span><br><b>${esc(c.amName)}</b></div>
          <div style="grid-column:1/-1"><span style="color:var(--muted);font-size:11.5px">AntBox Email</span><br><span style="font-size:12px">${esc(c.email || "—")}</span></div>
          ${c.clientEmail ? `<div style="grid-column:1/-1"><span style="color:var(--muted);font-size:11.5px">${esc(c.client)} Email</span><br><span style="font-size:12px;font-weight:500">${esc(c.clientEmail)}</span></div>` : ""}
        </div>
        ${c.clientModel === "Task-based" ? taskDonutSvg(c.taskBreakdown, c.dailyScore, 70) : ringSvg(c.dailyScore, 70, c.clientModel === "Target-based" ? "var(--blue)" : "var(--muted)")}
      </div>

      <div style="display:flex;gap:8px">
        ${r.dashboard !== "Candidate" ? `<button class="btn btn-sm btn-primary" style="flex:1" data-action="quick-ticket-to" data-to="${esc(c.amName)}" data-client="${esc(c.client)}" data-subject="Question about ${esc(c.name)}">Message Account Manager</button>` : ""}
        <button class="btn btn-sm" style="flex:1" data-action="knock-desk" data-name="${esc(c.alias || c.name)}">${uiIcon("hand", 13)} Say Hi</button>
      </div>

      ${c.clientModel === "Task-based" ? `
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:7px">
            <span style="font:600 13px/1.2 var(--font-display)">Daily Tasks (${esc(data.currentWorkDate)})</span>
            <span style="font-size:11.5px;color:var(--muted)">${c.taskBreakdown?.completed || 0} done · ${c.taskBreakdown?.inProgress || 0} active · ${c.taskBreakdown?.notStarted || 0} pending</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px">
            ${c.actionItems.map(i => `<div style="font-size:12px;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--paper);display:flex;justify-content:space-between;align-items:center;gap:8px">
              <div><span>${esc(i.text)}</span>${i.rolledOverFrom ? ` <span class="badge badge-warn" style="font-size:9.5px;padding:1px 5px">Carried</span>` : ""}</div>
              <span class="badge ${taskStatusBadge(i.status)}" style="font-size:10px;padding:2px 7px;white-space:nowrap">${taskStatusLabel(i.status)}</span>
            </div>`).join("") || `<div style="font-size:12px;color:var(--muted)">No tasks added for today yet.</div>`}
          </div>
        </div>`
      : c.clientModel === "Target-based" ? `
        <div>
          <div style="font:600 13px/1.2 var(--font-display);margin-bottom:7px">Target vs Actual Performance</div>
          <div style="display:flex;flex-direction:column;gap:8px">
            ${(c.metricBreakdown || []).map(m => `<div style="font-size:12px">
              <div style="display:flex;justify-content:space-between;margin-bottom:4px"><span>${esc(m.label)} (${m.weightPct}%)</span><span class="mono"><b>${m.actual}</b> / ${m.standard} (${m.pct}%)</span></div>
              <div class="bar"><i class="${m.pct >= 100 ? "ok" : ""}" style="width:${m.pct}%"></i></div>
            </div>`).join("")}
          </div>
        </div>` : ""}

      <div>
        <div style="font:600 13px/1.2 var(--font-display);margin-bottom:7px">Time Off History</div>
        ${cLeaves.length ? cLeaves.map(l => `<div style="display:flex;justify-content:space-between;padding:8px 10px;border:1px solid var(--line);border-radius:8px;font-size:12px;margin-bottom:5px"><span><b>${esc(l.dates)}</b> · ${esc(l.reason)}</span><span class="badge ${l.status === "Approved" ? "badge-ok" : "badge-warn"}">${l.status}</span></div>`).join("") : `<div style="font-size:12px;color:var(--muted)">No time-off requests yet.</div>`}
      </div>

      ${isClientMgr ? `
        <div style="border-top:1px solid var(--line);padding-top:14px">
          <div style="font:600 13px/1.2 var(--font-display);color:var(--danger-ink);margin-bottom:5px">Request Removal or Replacement</div>
          <div style="font-size:12px;color:var(--muted);margin-bottom:9px">Sends a priority request to <b>${esc(c.amName)}</b> (Account Manager) &amp; <b>Rohit</b>. ${esc(c.name)} stays on the team until AntBox confirms the change.</div>
          <div style="display:flex;flex-direction:column;gap:8px">
            <select id="rrType" class="select"><option value="Replacement">Request Replacement</option><option value="Removal">Request Removal</option></select>
            <input id="rrReason" class="input" placeholder="Share a quick reason...">
            <button class="btn btn-danger" data-action="submit-remove-replace" data-cid="${c.id}">Send Request to AntBox</button>
          </div>
        </div>` : ""}

      ${canDirectRemove ? `
        <div style="border-top:1px solid var(--line);background:var(--danger-soft);border:1px solid #ECC5BE;border-radius:10px;padding:13px">
          <div style="font:600 13px/1.2 var(--font-display);color:var(--danger-ink);margin-bottom:5px">Manage Team Assignment</div>
          <div style="font-size:11.5px;color:var(--danger-ink);margin-bottom:9px">As ${esc(c.client)}'s Account Manager or Admin, you can move ${esc(c.name)} back to the Available Pool or swap in a replacement.</div>
          <div style="display:flex;flex-direction:column;gap:8px">
            <select id="execRepCand" class="select">
              <option value="">Remove from team (return to Available Pool)</option>
              ${benchPool.map(b => `<option value="${b.id}">Replace immediately with ${esc(b.name)}</option>`).join("")}
            </select>
            <input id="execReason" class="input" placeholder="Optional note">
            <button class="btn btn-danger" data-action="execute-direct-remove" data-cid="${c.id}">Confirm Change</button>
          </div>
        </div>` : ""}
    `}
  `);
}

export function openAddCandidateDrawer() {
  openDrawer("Add New Candidate", `
    <div style="font-size:12.5px;color:var(--muted)">Add a new person to the AntBox Available Pool so they can be assigned to Light, Qapita, or Kutlerri.</div>
    <div class="field"><label for="newCandName">Full Name</label><input id="newCandName" class="input" placeholder="e.g., Riya Sharma"></div>
    <div class="field"><label for="newCandEmail">Work Email (optional)</label><input id="newCandEmail" class="input" placeholder="riya.sharma@theantbox.com"></div>
    <div class="field"><label for="newCandEmpId">Employee ID (optional)</label><input id="newCandEmpId" class="input" placeholder="Auto-generated if left blank"></div>
    <button class="btn btn-primary" data-action="confirm-add-candidate">Add Candidate</button>
  `);
}

export function openDeployBenchDrawer(data, presetClient = "Kutlerri", presetCid = "") {
  const bench = data.candidates.filter(c => c.client === null);
  if (!bench.length) {
    return openDrawer("No Available Candidates", `
      <div style="font-size:13px;color:var(--muted)">Everyone in the directory is currently assigned to a client team. Add a new candidate first.</div>
      <button class="btn btn-primary" data-action="open-add-candidate">Add Candidate</button>
    `);
  }
  openDrawer("Assign Candidate to a Client", `
    <div style="font-size:12.5px;color:var(--muted)">Place an available candidate into a client team and add them to the Live Floor.</div>
    <div class="field"><label for="depCand">Candidate</label><select id="depCand" class="select">${bench.map(c => `<option value="${c.id}" ${c.id === presetCid ? "selected" : ""}>${esc(c.name)} (${c.empId})</option>`).join("")}</select></div>
    <div class="field"><label for="depClient">Client</label><select id="depClient" class="select">${["Kutlerri", "Light", "Qapita"].map(cl => `<option value="${cl}" ${cl === presetClient ? "selected" : ""}>${cl}</option>`).join("")}</select></div>
    <div class="field"><label for="depTeam">Team</label><input id="depTeam" class="input" value="${presetClient === "Light" ? "CSM" : presetClient === "Qapita" ? "Qapita Calling Team" : "Kutlerri Launch Pod"}"></div>
    <div class="field"><label for="depMgr">Team Manager</label><input id="depMgr" class="input" value="${presetClient === "Light" ? "Kristine" : presetClient === "Qapita" ? "Qapita Manager" : "Kutlerri Manager"}"></div>
    <div class="field"><label for="depAlias">Alias (optional, used at Light)</label><input id="depAlias" class="input" placeholder="e.g., Nova"></div>
    <button class="btn btn-primary" data-action="confirm-deploy-bench">Assign to Team</button>
  `);
}

export function openNewTicketDrawer(data, preset = {}) {
  const r = data.persona;
  const people = data.ticketRecipients.filter(n => n !== r.name);
  const allowedTypes = r.dashboard === "Candidate"
    ? ["Tool access", "General"]
    : ["New candidate", "Removal", "Replacement", "Tool access", "General"];

  openDrawer(r.dashboard === "Candidate" ? "Send a Request to Your Manager" : "New Request", `
    <div style="font-size:12px;color:var(--muted)">${r.dashboard === "Candidate"
      ? "Send tool access or general questions directly to your Client Manager or AntBox Manager."
      : "Coordinate hiring, tool access, or team changes with other managers and the AntBox team."}</div>
    <div class="field"><label for="tkType">Category</label><select id="tkType" class="select">${allowedTypes.map(t => `<option value="${t}" ${preset.type === t ? "selected" : ""}>${t}</option>`).join("")}</select></div>
    <div class="field"><label for="tkTo">Send To</label><select id="tkTo" class="select">${people.map(p => `<option value="${esc(p)}" ${preset.to === p ? "selected" : ""}>${esc(p)}</option>`).join("")}</select></div>
    <div class="field"><label for="tkSubject">Subject</label><input id="tkSubject" class="input" placeholder="How can we help?" value="${esc(preset.subject || "")}"></div>
    <div class="field"><label for="tkNote">Details</label><textarea id="tkNote" class="textarea" rows="3">${esc(preset.note || "")}</textarea></div>
    <button class="btn btn-primary" data-action="create-ticket" data-client="${esc(preset.client || r.client || "Light")}">Send Request</button>
  `);
}

export function openIntegrationsDrawer(data) {
  const cfg = data.hrmsConfig || {};
  const isLive = cfg.lastProbeStatus === "connected_live" || cfg.liveDbConnected;
  openDrawer("AntBox People & Sheets", `
    <div style="display:flex;flex-direction:column;gap:10px">
      <div style="padding:14px;border:1px solid var(--line-strong);background:var(--paper);border-radius:10px">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <b>AntBox People</b>
          <span class="badge ${isLive ? "badge-ok" : "badge-neutral"}">${isLive ? "Live Sync" : "Connected"}</span>
        </div>
        <div style="font-size:12.5px;color:var(--ink-2);margin-top:6px;line-height:1.5">
          ${esc(cfg.lastProbeDetail || "Attendance, shifts, and leave balances stay synced with people.theantbox.com.")}
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
          <button class="btn btn-sm btn-primary" data-action="pull-hrms">${uiIcon("refresh", 13)} Sync Now</button>
          <a class="btn btn-sm" href="${esc(data.hrmsBaseUrl)}" target="_blank" rel="noopener noreferrer">Open AntBox People ${uiIcon("external", 12)}</a>
        </div>
      </div>

      <div style="padding:14px;border:1px solid var(--line);background:var(--surface);border-radius:10px">
        <div style="display:flex;justify-content:space-between;align-items:center"><b>Google Sheets</b><span class="badge badge-neutral">2 Linked</span></div>
        <div style="font-size:12px;color:var(--muted);margin-top:6px;line-height:1.8">
          <b>Team &amp; Client Roster:</b> <a href="https://docs.google.com/spreadsheets/d/${esc(data.sheetIds.masterSheetId)}/edit" target="_blank" rel="noopener noreferrer" style="color:var(--ink);font-weight:500;text-decoration:underline;text-underline-offset:3px">Open Sheet</a><br>
          <b>Qapita Performance Sheet:</b> <a href="https://docs.google.com/spreadsheets/d/${esc(data.sheetIds.qapitaSheetId)}/edit" target="_blank" rel="noopener noreferrer" style="color:var(--ink);font-weight:500;text-decoration:underline;text-underline-offset:3px">Open Sheet</a>
        </div>
      </div>
    </div>

    <div>
      <div style="font:600 13px/1.2 var(--font-display);margin-bottom:8px">Recent Attendance Activity</div>
      <div style="display:flex;flex-direction:column;gap:6px">${data.hrmsLog.slice(0, 6).map(e => `<div style="padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--paper);font-size:12px"><div style="display:flex;justify-content:space-between;margin-bottom:2px"><span class="mono" style="color:var(--muted);font-weight:500">${esc(e.time)}</span><span class="badge badge-neutral" style="font-size:10px;padding:1px 6px">${esc(e.dir)}</span></div><div>${esc(e.msg)}</div></div>`).join("")}</div>
    </div>

    ${data.persona.dashboard === "AntBox" ? `<div style="border-top:1px solid var(--line);padding-top:12px;display:flex;justify-content:space-between;align-items:center"><button class="btn btn-sm btn-primary" data-tab="Attendance" data-action="close-drawer">Open Attendance ${uiIcon("arrowRight", 12)}</button><button class="btn btn-sm" data-action="reset-demo">Reset Sample Data</button></div>` : ""}
  `);
}

export function openMyProfileDrawer(data) {
  const r = data.persona;
  const selfCand = data.candidates.find(c => c.id === r.candidateId);
  const selfStaff = data.antboxUsers.find(u => u.email?.toLowerCase() === r.email?.toLowerCase());
  const myPhoto = selfCand?.avatarUrl || selfStaff?.avatarUrl || r.avatarUrl || "";
  const uploadAttr = selfCand ? `data-photo-upload-cand="${selfCand.id}"` : selfStaff ? `data-photo-upload-staff="${selfStaff.id}"` : "";
  openDrawer("My Profile", `
    <div style="display:flex;align-items:center;gap:14px"><div class="desk-avatar-wrap in" style="width:56px;height:56px">${avatarSvg(r.av, r.name, myPhoto)}</div><div><div style="font:700 17px/1.2 var(--font-display)">${esc(r.name)}</div><div style="font-size:12.5px;color:var(--muted)">${esc(r.label)}</div>${uploadAttr ? `<label class="btn btn-sm" style="margin-top:8px;cursor:pointer">Update Profile Photo<input type="file" accept="image/*" style="display:none" ${uploadAttr}></label>` : ""}</div></div>
    <div style="background:var(--paper);border:1px solid var(--line);border-radius:10px;padding:13px;font-size:12.5px;line-height:1.6"><b>Workspace:</b> ${esc(r.dashboard)}<br><b>Access:</b> ${esc(r.scope)}</div>
    <button class="btn" data-action="logout">Sign Out</button>
  `);
}

export function renderCmdResults(data, q) {
  const query = q.trim().toLowerCase(), matches = [];
  data.candidates.forEach(c => {
    const hay = `${c.name} ${c.alias} ${c.client || "available"} ${c.team} ${c.manager} ${c.iimManager}`.toLowerCase();
    if (!query || hay.includes(query)) {
      matches.push({
        title: `${c.name}${c.alias ? ` (${c.alias})` : ""}`,
        sub: `${c.client || "Available Pool"} · ${c.team} · Mgr: ${c.manager}${c.iimManager ? ` · IIM: ${c.iimManager}` : ""}`,
        badge: c.client || "Available",
        attr: `data-cmd-candidate="${c.id}"`
      });
    }
  });
  if (data.canSwitchPersona) {
    data.personas.forEach(v => {
      if (!query || `${v.name} ${v.label}`.toLowerCase().includes(query)) {
        matches.push({ title: `View as ${v.name}`, sub: v.label, badge: v.dashboard, attr: `data-cmd-role="${v.id}"` });
      }
    });
  }
  $("#cmdResults").innerHTML = matches.slice(0, 12).map(m => `<button class="cmd-item" ${m.attr}><div><div style="font-weight:500;font-size:13px">${esc(m.title)}</div><div style="font-size:11.5px;color:var(--muted)">${esc(m.sub)}</div></div><span class="badge badge-neutral">${esc(m.badge)}</span></button>`).join("") || `<div style="padding:20px;text-align:center;color:var(--muted)">No matches found</div>`;
}
