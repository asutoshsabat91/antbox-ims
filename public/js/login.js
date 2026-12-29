import { esc, avatarSvg } from "./components.js";

let DIRECTORY = [];
let ACTIVE_GROUP = "AntBox";

export function setLoginDirectory(accounts = []) {
  DIRECTORY = accounts;
}

export function findDirectoryMatch(rawEmail) {
  const q = String(rawEmail || "").trim().toLowerCase();
  if (!q) return null;
  return DIRECTORY.find(a =>
    a.email.toLowerCase() === q || (a.altEmail && a.altEmail.toLowerCase() === q)
  ) || null;
}

export function renderLoginScreen(container, { errorMsg = "", emailValue = "" } = {}) {
  const groups = ["AntBox", "Managers", "Light Interns", "Qapita Interns"];
  const visibleAccounts = DIRECTORY.filter(a => {
    if (ACTIVE_GROUP === "AntBox") return a.group === "AntBox" || a.group === "AntBox Pool";
    return a.group === ACTIVE_GROUP;
  });

  const matched = findDirectoryMatch(emailValue);

  container.innerHTML = `
    <div class="login-shell">
      <!-- LEFT: Virtual Office Showcase -->
      <section class="login-hero">
        <div class="login-brand-bar">
          <div style="display:flex;align-items:center;gap:11px">
            <svg width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true">
              <rect width="36" height="36" rx="10" fill="rgba(124,58,237,.22)" stroke="rgba(167,139,250,.45)"/>
              <path d="M18 7L27.5 12.5V23.5L18 29L8.5 23.5V12.5L18 7Z" stroke="#C4B5FD" stroke-width="1.8"/>
              <path d="M18 7V18M18 18L27.5 12.5M18 18L8.5 12.5" stroke="#8B5CF6" stroke-width="1.8"/>
              <circle cx="18" cy="18" r="3" fill="#fff"/>
            </svg>
            <div>
              <div style="font:800 18px/1 var(--font-display);color:#fff;letter-spacing:-.02em">Ant<span style="color:#A78BFA">Box</span> <span style="font-weight:500;color:#8D97AB;font-size:15px">Virtual Office</span></div>
            </div>
          </div>
          <span class="login-live-chip"><i class="seg-dot" style="background:#10B981;box-shadow:0 0 10px #10B981"></i>Connected with AntBox People</span>
        </div>

        <div class="login-copy">
          <h1>Your virtual office, your daily progress. <span class="login-grad">In one place.</span></h1>
          <p>Drop into live team rooms, check off daily tasks, follow performance goals, and keep attendance in sync with AntBox People — automatically tailored to your work email.</p>
        </div>

        <!-- Mini Virtual Office Preview -->
        <div class="login-roam-preview" aria-hidden="true">
          <div class="login-preview-bar">
            <div class="roam-traffic"><i></i><i></i><i></i></div>
            <span style="font:700 11.5px/1 var(--font-display);color:#C4B5FD;letter-spacing:.04em">ANTBOX · LIVE FLOOR</span>
            <span style="font:600 11px/1 var(--font-sans);color:#34D399">● 38 Online</span>
          </div>
          <div class="login-preview-grid">
            <div class="lp-room lp-glow">
              <div class="lp-rhead">
                <div><b>Implementation</b><span>Rasmus · Light</span></div>
                <span class="lp-live-pill"><span class="eq-bars"><i></i><i></i><i></i></span>Live</span>
              </div>
              <div class="lp-avs">
                ${[9, 10, 11, 12].map((seed, i) => `<div class="lp-av-col"><div class="lp-av">${avatarSvg(seed)}</div><span>${["Philips P", "Aaron A", "Sky D", "Zac M"][i]}</span></div>`).join("")}
              </div>
            </div>
            <div class="lp-room">
              <div class="lp-rhead">
                <div><b>CSM Team</b><span>Kristine · Light</span></div>
                <span class="lp-chip">Drop In</span>
              </div>
              <div class="lp-avs">
                ${[0, 1, 2].map((seed, i) => `<div class="lp-av-col"><div class="lp-av">${avatarSvg(seed)}</div><span>${["Sydney", "Sasha", "Rosa"][i]}</span></div>`).join("")}
              </div>
            </div>
            <div class="lp-room">
              <div class="lp-rhead">
                <div><b>Qapita · Cohort 2</b><span>Calling Team · 92%</span></div>
                <span class="lp-chip">Active</span>
              </div>
              <div class="lp-avs">
                ${[6, 7, 8].map((seed, i) => `<div class="lp-av-col"><div class="lp-av">${avatarSvg(seed)}</div><span>${["Arunima", "Devjoyti", "Swagat"][i]}</span></div>`).join("")}
              </div>
            </div>
            <div class="lp-room lp-shift">
              <div style="font-size:11px;color:#8D97AB">AntBox People · Today's shift</div>
              <div style="font:800 20px/1.1 var(--font-display);color:#fff;margin-top:4px;display:flex;align-items:center;gap:7px"><span class="seg-dot" style="background:#10B981"></span>2:00 – 10:00 PM</div>
              <div style="display:flex;gap:8px;margin-top:8px;font:600 11px/1 var(--font-sans);color:#C4B5FD">
                <span>Paid: 8.5d</span><span>·</span><span>Sick: 4.0d</span><span>·</span><span style="color:#34D399">Synced</span>
              </div>
            </div>
          </div>
        </div>

        <div class="login-hero-foot">
          <span>© 2026 AntBox · Light · Qapita · Kutlerri</span>
          <span>45 Team Members · 3 Client Teams</span>
        </div>
      </section>

      <!-- RIGHT: Work Email Sign-In Panel -->
      <section class="login-panel">
        <div class="login-card">
          <div style="margin-bottom:22px">
            <span class="badge badge-brand" style="margin-bottom:10px">Work Email Sign-In</span>
            <h2 style="font:800 27px/1.15 var(--font-display);letter-spacing:-.03em;color:var(--ink)">Welcome to AntBox</h2>
            <p style="font-size:14px;color:var(--muted);margin-top:6px">Sign in with your <b style="color:var(--ink)">@theantbox.com</b>, <b style="color:var(--ink)">@light.inc</b>, <b style="color:var(--ink)">@qapita.com</b>, or <b style="color:var(--ink)">@kutlerri.com</b> email to open your workspace.</p>
          </div>

          <form id="loginForm" style="display:flex;flex-direction:column;gap:14px">
            <div class="field">
              <label for="loginEmail">Work Email</label>
              <input id="loginEmail" name="email" type="email" class="input login-input" placeholder="e.g. rohit@theantbox.com or philips.p@light.inc" value="${esc(emailValue)}" autocomplete="email" required>
            </div>

            <div id="loginMatchHint">${renderMatchHint(matched)}</div>

            ${errorMsg ? `<div class="login-error" role="alert">${esc(errorMsg)}</div>` : ""}

            <button type="submit" class="btn btn-primary login-submit" id="loginSubmitBtn">
              <span>Continue to Workspace</span>
              <span aria-hidden="true">→</span>
            </button>
          </form>

          <div class="login-divider"><span>Or pick a team account to sign in</span></div>

          <div class="seg-group" style="width:100%;justify-content:space-between;margin-bottom:10px;padding:3px">
            ${groups.map(g => `<button type="button" class="seg-btn ${ACTIVE_GROUP === g ? "active" : ""}" style="flex:1;justify-content:center;padding:5px 6px;font-size:11px" data-login-group="${esc(g)}">${esc(g.replace(" Interns", ""))}</button>`).join("")}
          </div>

          <div class="login-quick-list">
            ${visibleAccounts.slice(0, 8).map(a => `
              <button type="button" class="login-quick-item" data-quick-login="${esc(a.altEmail && ACTIVE_GROUP === "Light Interns" ? a.altEmail : a.email)}">
                <div style="width:30px;height:30px;flex:none">${avatarSvg(a.av)}</div>
                <div style="min-width:0;flex:1;text-align:left">
                  <div style="font-weight:600;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(a.name)} <span class="badge badge-brand" style="font-size:9.5px;padding:1px 5px;margin-left:3px">${esc(a.badge)}</span></div>
                  <div style="font-size:11px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(a.altEmail && ACTIVE_GROUP === "Light Interns" ? a.altEmail : a.email)}</div>
                </div>
                <span style="font-size:12px;color:var(--brand);font-weight:700">→</span>
              </button>
            `).join("")}
          </div>

          <p style="font-size:12px;color:var(--muted);margin-top:16px;text-align:center">
            Works with both <b>@theantbox.com</b> and <b>@light.inc</b> emails · Connected with <a href="https://people.theantbox.com/" target="_blank" rel="noopener noreferrer" style="color:var(--brand-deep);font-weight:600">AntBox People ↗</a>
          </p>
        </div>
      </section>
    </div>`;
}

export function renderMatchHint(matched) {
  if (!matched) return "";
  return `<div class="login-match-pill">
    <div style="width:26px;height:26px;flex:none">${avatarSvg(matched.av)}</div>
    <div style="min-width:0;flex:1">
      <div style="font-size:12px;font-weight:700;color:var(--ok-ink)">✓ ${esc(matched.name)}</div>
      <div style="font-size:11px;color:var(--muted)">${esc(matched.sub)}</div>
    </div>
  </div>`;
}

export function setLoginGroup(group) {
  ACTIVE_GROUP = group;
}
