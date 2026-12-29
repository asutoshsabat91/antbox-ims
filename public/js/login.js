import { esc, avatarSvg, uiIcon } from "./components.js";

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
      <section class="login-hero">
        <!-- Sculptural Twilight Dune Silhouette (Roam-inspired atmospheric depth) -->
        <svg class="login-dune" viewBox="0 0 900 420" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="dune1" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#283447" stop-opacity=".75"/>
              <stop offset="100%" stop-color="#0B0E14" stop-opacity="1"/>
            </linearGradient>
            <linearGradient id="dune2" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#1E2736" stop-opacity=".85"/>
              <stop offset="100%" stop-color="#090C11" stop-opacity="1"/>
            </linearGradient>
          </defs>
          <path d="M0 240 Q 260 110 540 210 T 900 175 L 900 420 L 0 420 Z" fill="url(#dune1)"/>
          <path d="M0 300 Q 340 190 610 285 T 900 245 L 900 420 L 0 420 Z" fill="url(#dune2)"/>
        </svg>

        <div class="login-brand-bar">
          <div style="display:flex;align-items:center;gap:11px">
            <svg width="32" height="32" viewBox="0 0 36 36" fill="none" aria-hidden="true">
              <rect width="36" height="36" rx="9" fill="#171B24" stroke="rgba(255,255,255,.14)"/>
              <path d="M18 6.5 27.5 12v11.5L18 29l-9.5-5.5V12L18 6.5Z" fill="#202633" stroke="#ECEEF2" stroke-width="1.3" stroke-linejoin="round"/>
              <path d="M18 6.5v11.2m0 0 9.5-5.7m-9.5 5.7L8.5 12" stroke="#ECEEF2" stroke-width="1.15" stroke-opacity=".5"/>
              <path d="M18 17.7V29" stroke="#D15129" stroke-width="1.5"/>
              <circle cx="18" cy="17.7" r="2" fill="#FFFFFF"/>
            </svg>
            <div>
              <div style="font:700 16.5px/1 var(--font-display);color:#fff;letter-spacing:-.02em">AntBox <span style="font-weight:400;color:#8992A2;font-size:14px">Virtual Office</span></div>
            </div>
          </div>
          <span class="login-live-chip"><i class="seg-dot" style="background:#34B37A"></i>Synced with AntBox People</span>
        </div>

        <div class="login-copy">
          <h1>Your virtual office, your daily progress. <em>In one place.</em></h1>
          <p>Drop into live team rooms, check off daily goals, track performance across Light, Qapita, and Kutlerri, and stay synced with AntBox People using your work email.</p>
        </div>

        <!-- Authentic Matte Obsidian Roam Preview -->
        <div class="login-roam-preview" aria-hidden="true">
          <div class="login-preview-bar">
            <div class="roam-traffic"><i></i><i></i><i></i></div>
            <span style="font:500 11px/1 var(--font-mono);color:#98A0AE;letter-spacing:.08em">ANTBOX · LIVE FLOOR</span>
            <span style="font:500 11px/1 var(--font-mono);color:#7DE0B3">38 Online</span>
          </div>
          <div class="login-preview-grid">
            <div class="lp-room lp-glow">
              <div class="lp-rhead">
                <div><b>Implementation</b><span>Rasmus · Light</span></div>
                <span class="lp-live-pill"><span class="eq-bars"><i></i><i></i><i></i></span>Live</span>
              </div>
              <div class="lp-avs">
                ${[["Piyush Pandey", "Philips P", 9], ["Sheikh Asif", "Aaron A", 10], ["Suhani Dwivedi", "Sky D", 11], ["Md Zaid", "Zac M", 12]].map(([full, short, seed]) => `<div class="lp-av-col"><div class="lp-av">${avatarSvg(seed, full)}</div><span>${short}</span></div>`).join("")}
              </div>
            </div>
            <div class="lp-room">
              <div class="lp-rhead">
                <div><b>CSM Team</b><span>Kristine · Light</span></div>
                <span class="lp-chip">Drop In</span>
              </div>
              <div class="lp-avs">
                ${[["Shinjini Majumdar", "Sydney", 0], ["Smriti Rajgopal", "Sasha", 1], ["Rojalini Panda", "Rosa", 2]].map(([full, short, seed]) => `<div class="lp-av-col"><div class="lp-av">${avatarSvg(seed, full)}</div><span>${short}</span></div>`).join("")}
              </div>
            </div>
            <div class="lp-room">
              <div class="lp-rhead">
                <div><b>Qapita · Cohort 2</b><span>Calling Team</span></div>
                <span class="lp-chip">Active</span>
              </div>
              <div class="lp-avs">
                ${[["Arunima Mukhopadhyay", "Arunima", 6], ["Devjoyti Jana", "Devjoyti", 7], ["Swagat Nayak", "Swagat", 8]].map(([full, short, seed]) => `<div class="lp-av-col"><div class="lp-av">${avatarSvg(seed, full)}</div><span>${short}</span></div>`).join("")}
              </div>
            </div>
            <div class="lp-room lp-shift">
              <div style="font-size:11px;color:#8992A2">AntBox People · Today's shift</div>
              <div style="font:600 18px/1.15 var(--font-display);color:#fff;margin-top:4px;display:flex;align-items:center;gap:7px"><span class="seg-dot" style="background:#34B37A"></span>2:00 – 10:00 PM</div>
              <div style="display:flex;gap:8px;margin-top:8px;font:500 11px/1 var(--font-mono);color:#98A0AE">
                <span>Paid 8.5d</span><span>·</span><span>Sick 4.0d</span><span>·</span><span style="color:#7DE0B3">Synced</span>
              </div>
            </div>
          </div>
        </div>

        <div class="login-hero-foot">
          <span>AntBox · Light · Qapita · Kutlerri</span>
          <span>45 Team Members · 3 Client Teams</span>
        </div>
      </section>

      <section class="login-panel">
        <div class="login-card">
          <div style="margin-bottom:22px">
            <div style="font:500 11px/1 var(--font-mono);text-transform:uppercase;letter-spacing:.08em;color:var(--brand);margin-bottom:8px">Work Email Sign-In</div>
            <h2>Welcome to AntBox</h2>
            <p style="font-size:13.5px;color:var(--muted);margin-top:6px">Enter your <b style="color:var(--ink)">@theantbox.com</b>, <b style="color:var(--ink)">@light.inc</b>, <b style="color:var(--ink)">@qapita.com</b>, or <b style="color:var(--ink)">@kutlerri.com</b> email to open your workspace.</p>
          </div>

          <form id="loginForm" style="display:flex;flex-direction:column;gap:14px">
            <div class="field">
              <label for="loginEmail">Work Email</label>
              <input id="loginEmail" name="email" type="email" class="input login-input" placeholder="name@theantbox.com" value="${esc(emailValue)}" autocomplete="email" required>
            </div>

            <div id="loginMatchHint">${renderMatchHint(matched)}</div>

            ${errorMsg ? `<div class="login-error" role="alert">${esc(errorMsg)}</div>` : ""}

            <button type="submit" class="btn btn-primary login-submit" id="loginSubmitBtn">
              <span>Continue to Workspace</span>
              ${uiIcon("arrowRight", 14)}
            </button>
          </form>

          <div class="login-divider"><span>Or pick a team account</span></div>

          <div class="seg-group" style="width:100%;justify-content:space-between;margin-bottom:10px;padding:3px">
            ${groups.map(g => `<button type="button" class="seg-btn ${ACTIVE_GROUP === g ? "active" : ""}" style="flex:1;justify-content:center;padding:5px 6px;font-size:11px" data-login-group="${esc(g)}">${esc(g.replace(" Interns", ""))}</button>`).join("")}
          </div>

          <div class="login-quick-list">
            ${visibleAccounts.slice(0, 8).map(a => `
              <button type="button" class="login-quick-item" data-quick-login="${esc(a.altEmail && ACTIVE_GROUP === "Light Interns" ? a.altEmail : a.email)}">
                <div style="width:28px;height:28px;flex:none">${avatarSvg(a.av, a.name)}</div>
                <div style="min-width:0;flex:1;text-align:left">
                  <div style="font-weight:600;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(a.name)}</div>
                  <div style="font-size:10.5px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(a.altEmail && ACTIVE_GROUP === "Light Interns" ? a.altEmail : a.email)}</div>
                </div>
              </button>
            `).join("")}
          </div>

          <p style="font-size:11.5px;color:var(--muted);margin-top:16px;text-align:center">
            Connected with <a href="https://people.theantbox.com/" target="_blank" rel="noopener noreferrer" style="color:var(--ink);font-weight:500;text-decoration:underline;text-underline-offset:3px">AntBox People</a>
          </p>
        </div>
      </section>
    </div>`;
}

export function renderMatchHint(matched) {
  if (!matched) return "";
  return `<div class="login-match-pill">
    <div style="width:26px;height:26px;flex:none">${avatarSvg(matched.av, matched.name)}</div>
    <div style="min-width:0;flex:1">
      <div style="font-size:12px;font-weight:600;color:var(--ok-ink)">${esc(matched.name)}</div>
      <div style="font-size:11px;color:var(--muted)">${esc(matched.sub)}</div>
    </div>
  </div>`;
}

export function setLoginGroup(group) {
  ACTIVE_GROUP = group;
}
