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
  const photoFor = name => DIRECTORY.find(a => a.name.toLowerCase().startsWith(name.toLowerCase()))?.avatarUrl || "";

  container.innerHTML = `
    <div class="login-shell">
      <section class="login-hero">
        <!-- Subtle architectural depth ridge in AntBox Extended Navy -->
        <svg class="login-dune" viewBox="0 0 900 420" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="abxDune1" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#1A3759" stop-opacity=".65"/>
              <stop offset="100%" stop-color="#001124" stop-opacity="1"/>
            </linearGradient>
            <linearGradient id="abxDune2" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#001A39" stop-opacity=".9"/>
              <stop offset="100%" stop-color="#000D1C" stop-opacity="1"/>
            </linearGradient>
          </defs>
          <path d="M0 245 Q 260 120 540 215 T 900 180 L 900 420 L 0 420 Z" fill="url(#abxDune1)"/>
          <path d="M0 305 Q 340 200 610 290 T 900 250 L 900 420 L 0 420 Z" fill="url(#abxDune2)"/>
        </svg>

        <div class="login-brand-bar">
          <div class="login-brand-lockup">
            <img src="/assets/antbox-wordmark-light.png" alt="antbox">
            <span class="brand-bar" aria-hidden="true"></span>
            <span style="font:500 12px/1 var(--font-geo);letter-spacing:.08em;text-transform:uppercase;color:#B3BCC8">Virtual Office</span>
          </div>
          <span class="login-live-chip"><i class="seg-dot" style="background:#34B37A"></i>Synced with AntBox People</span>
        </div>

        <div class="login-copy">
          <h1>Your virtual office, your daily progress. <em>In one place.</em></h1>
          <p>Drop into live team rooms, check off daily goals, track performance across Light, Qapita, and Kutlerri, and stay synced with AntBox People using your work email.</p>
        </div>

        <!-- AntBox Deep Navy × Roam Live Floor Preview -->
        <div class="login-roam-preview" aria-hidden="true">
          <div class="login-preview-bar">
            <div class="roam-traffic"><i></i><i></i><i></i></div>
            <span style="font:500 10.5px/1 var(--font-mono);color:#B3BCC8;letter-spacing:.09em">ANTBOX · LIVE FLOOR</span>
            <span style="font:500 10.5px/1 var(--font-mono);color:#7DE0B3">Live Sync</span>
          </div>
          <div class="login-preview-grid">
            <div class="lp-room lp-glow">
              <div class="lp-rhead">
                <div><b>Implementation</b><span>Rasmus · Light</span></div>
                <span class="lp-live-pill"><span class="eq-bars"><i></i><i></i><i></i></span>Live</span>
              </div>
              <div class="lp-avs">
                ${[["Piyush Pandey", "Philips P", 9], ["Sheikh Asif", "Aaron A", 10], ["Suhani Dwivedi", "Sky D", 11], ["Md Zaid", "Zac M", 12]].map(([full, short, seed]) => `<div class="lp-av-col"><div class="lp-av">${avatarSvg(seed, full, photoFor(full))}</div><span>${short}</span></div>`).join("")}
              </div>
            </div>
            <div class="lp-room">
              <div class="lp-rhead">
                <div><b>CSM Team</b><span>Kristine · Light</span></div>
                <span class="lp-chip">Drop In</span>
              </div>
              <div class="lp-avs">
                ${[["Shinjini Majumdar", "Sydney", 0], ["Smriti Rajgopal", "Sasha", 1], ["Rojalini Panda", "Rosa", 2]].map(([full, short, seed]) => `<div class="lp-av-col"><div class="lp-av">${avatarSvg(seed, full, photoFor(full))}</div><span>${short}</span></div>`).join("")}
              </div>
            </div>
            <div class="lp-room">
              <div class="lp-rhead">
                <div><b>Qapita · Cohort 2</b><span>Calling Team</span></div>
                <span class="lp-chip">Active</span>
              </div>
              <div class="lp-avs">
                ${[["Arunima Mukhopadhyay", "Arunima", 6], ["Devjoyti Jana", "Devjoyti", 7], ["Swagat Nayak", "Swagat", 8]].map(([full, short, seed]) => `<div class="lp-av-col"><div class="lp-av">${avatarSvg(seed, full, photoFor(full))}</div><span>${short}</span></div>`).join("")}
              </div>
            </div>
            <div class="lp-room lp-shift">
              <div style="font-size:11px;color:#99A6B5">AntBox People · Today's shift</div>
              <div style="font:600 17.5px/1.15 var(--font-display);color:#fff;margin-top:4px;display:flex;align-items:center;gap:7px"><span class="seg-dot" style="background:#34B37A"></span>2:00 – 10:00 PM</div>
              <div style="display:flex;gap:8px;margin-top:8px;font:500 10.5px/1 var(--font-mono);color:#B3BCC8">
                <span>Paid 8.5d</span><span>·</span><span>Sick 4.0d</span><span>·</span><span style="color:#D2B4DE">Live</span>
              </div>
            </div>
          </div>
        </div>

        <div class="login-hero-foot">
          <span>antbox · Light · Qapita · Kutlerri</span>
          <span>45 Team Members · 3 Client Teams</span>
        </div>
      </section>

      <section class="login-panel">
        <div class="login-card">
          <div style="margin-bottom:20px">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:14px">
              <img src="/assets/antbox-wordmark-dark.png" alt="antbox" style="height:22px;width:auto">
              <span class="brand-bar" aria-hidden="true"></span>
              <span style="font:500 10.5px/1 var(--font-mono);text-transform:uppercase;letter-spacing:.08em;color:var(--brand)">Work Email Sign-In</span>
            </div>
            <h2>Welcome back</h2>
            <p style="font-size:13px;color:var(--muted);margin-top:5px">Enter your <b style="color:var(--navy)">@theantbox.com</b>, <b style="color:var(--navy)">@light.inc</b>, <b style="color:var(--navy)">@qapita.com</b>, or <b style="color:var(--navy)">@kutlerri.com</b> email to open your workspace.</p>
          </div>

          <form id="loginForm" style="display:flex;flex-direction:column;gap:13px">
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
                <div style="width:28px;height:28px;flex:none">${avatarSvg(a.av, a.name, a.avatarUrl)}</div>
                <div style="min-width:0;flex:1;text-align:left">
                  <div style="font-weight:600;font-size:11.5px;color:var(--navy);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(a.name)}</div>
                  <div style="font-size:10px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(a.altEmail && ACTIVE_GROUP === "Light Interns" ? a.altEmail : a.email)}</div>
                </div>
              </button>
            `).join("")}
          </div>

          <!-- Official Hand-Drawn Minimalist Ant Team Vignette from AntBox Brand Guideline -->
          <div class="login-sketch-foot">
            <div style="font-size:11.5px;color:var(--muted);line-height:1.5">
              <div style="font-weight:600;color:var(--navy)">Collective execution, made visible.</div>
              Connected live with <a href="https://people.theantbox.com/" target="_blank" rel="noopener noreferrer" style="color:var(--brand);font-weight:500;text-decoration:underline;text-underline-offset:3px">AntBox People</a>
            </div>
            <img src="/assets/antbox-sketch-team.png" alt="AntBox team working together">
          </div>
        </div>
      </section>
    </div>`;
}

export function renderMatchHint(matched) {
  if (!matched) return "";
  return `<div class="login-match-pill">
    <div style="width:26px;height:26px;flex:none">${avatarSvg(matched.av, matched.name, matched.avatarUrl)}</div>
    <div style="min-width:0;flex:1">
      <div style="font-size:12px;font-weight:600;color:var(--ok-ink)">${esc(matched.name)}</div>
      <div style="font-size:11px;color:var(--muted)">${esc(matched.sub)}</div>
    </div>
  </div>`;
}

export function setLoginGroup(group) {
  ACTIVE_GROUP = group;
}
