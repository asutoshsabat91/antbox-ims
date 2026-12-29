export const esc = s =>
  String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const ICONS = {
  "Live Floor": '<rect x="3" y="3" width="7.5" height="7.5" rx="1.8"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.8"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.8"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.8"/>',
  Floor: '<rect x="3" y="3" width="7.5" height="7.5" rx="1.8"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.8"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.8"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.8"/>',
  Health: '<path d="M3 12h4l2.5-7 5 14 2.5-7H21"/>',
  Directory: '<path d="M16 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="3.5"/><path d="M22 20v-2a3.5 3.5 0 0 0-2.6-3.4"/><path d="M16.5 3.6a3.5 3.5 0 0 1 0 6.8"/>',
  Performance: '<path d="M18 20V10M12 20V4M6 20v-6"/>',
  Attendance: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  Leave: '<rect x="3.5" y="4.5" width="17" height="16" rx="2.5"/><path d="M3.5 10h17M8 2.5v4M16 2.5v4"/>',
  Tickets: '<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5v-11Z"/><path d="M8 10h8M8 14h5"/>',
  "My day": '<circle cx="12" cy="12" r="3.8"/><path d="M12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'
};

export const UI_ICONS = {
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6"/>',
  micOff: '<path d="M9 5a3 3 0 0 1 6 0v5.5M5.5 11a6.5 6.5 0 0 0 10.6 5M12 17.5V21M9 21h6M3 3l18 18"/>',
  video: '<rect x="3" y="6.5" width="12.5" height="11" rx="2.2"/><path d="m15.5 10.5 5.5-3v9l-5.5-3"/>',
  videoOff: '<path d="M10.5 6.5H13a2.5 2.5 0 0 1 2.5 2.5v1.5m0 5v.5a2.5 2.5 0 0 1-2.5 2.5H5.5A2.5 2.5 0 0 1 3 16V9a2.5 2.5 0 0 1 1.5-2.3M15.5 10.5l5.5-3v9l-4-2.2M3 3l18 18"/>',
  screen: '<rect x="3" y="4.5" width="18" height="12.5" rx="2"/><path d="M8.5 20.5h7M12 17v3.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M3 12h2M19 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z"/>',
  refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.6L20 8.5"/><path d="M20 4v4.5h-4.5"/>',
  external: '<path d="M14 5h5v5M10 14 19 5M19 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5"/>',
  arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  stage: '<path d="M4 18V7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5V18"/><path d="M2.5 18h19"/><path d="M8 10h8M9.5 13.5h5"/>',
  hand: '<path d="M7 12V6.5a1.5 1.5 0 0 1 3 0V11M10 10V5a1.5 1.5 0 0 1 3 0v6M13 10.5V6a1.5 1.5 0 0 1 3 0v6.5M16 11.5V8.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-1.5a5.5 5.5 0 0 1-4.8-2.8L5 14a1.5 1.5 0 0 1 2-2"/>',
  download: '<path d="M12 4v11m0 0-4-4m4 4 4-4M4.5 19h15"/>'
};

export const TAB_LABELS = {
  "Live Floor": "Live Floor",
  Health: "Clients",
  Directory: "Directory",
  Performance: "Performance",
  Attendance: "Attendance",
  Leave: "Time Off",
  Tickets: "Requests",
  "My day": "My Day"
};

export const iconSvg = (path, size = 16) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;

export const uiIcon = (name, size = 14) => iconSvg(UI_ICONS[name] || "", size);

// Sculptural Studio Portrait Monograms harmonized with AntBox Extended Navy & Plum Palette
const STUDIO_PALETTES = [
  ["#1A3759", "#001A39", "#E6E9ED"], // AntBox Navy
  ["#552867", "#2B1434", "#F4ECF7"], // AntBox Plum
  ["#243E35", "#14241F", "#DCEEE6"], // Deep Pine
  ["#334D6C", "#162A42", "#E6E9ED"], // Steel Navy
  ["#472256", "#1C0D22", "#E8D9EE"], // Deep Orchid
  ["#2B3B4E", "#141F2B", "#E2E8F0"], // Slate Ink
  ["#3B3226", "#211B14", "#EFE6D8"], // Warm Umber
  ["#203B42", "#102126", "#D9ECEF"], // Deep Petrol
  ["#3D2A3C", "#211520", "#EFE1EE"], // Smoked Fig
  ["#29384D", "#121D2B", "#E4EAF2"]  // Midnight Blue
];

function getInitials(name = "", seed = 0) {
  const clean = String(name || "").trim();
  if (clean) {
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    return clean.slice(0, 2).toUpperCase();
  }
  const fallback = ["AB", "RM", "KN", "PS", "VD", "SK", "AR", "NM", "TK", "DL"];
  return fallback[Math.abs(seed) % fallback.length];
}

export function avatarSvg(seed = 0, name = "", photoUrl = "") {
  const i = Math.abs(Number(seed) || 0);
  const [topCol, botCol, textCol] = STUDIO_PALETTES[i % STUDIO_PALETTES.length];
  const initials = getInitials(name, i);
  const gid = `av_${i}_${initials.charCodeAt(0) || 65}_${initials.charCodeAt(1) || 66}`;
  const svg = `<svg viewBox="0 0 56 56" aria-hidden="true">
    <defs>
      <radialGradient id="${gid}" cx="32%" cy="24%" r="78%">
        <stop offset="0%" stop-color="${topCol}"/>
        <stop offset="100%" stop-color="${botCol}"/>
      </radialGradient>
    </defs>
    <rect width="56" height="56" rx="28" fill="url(#${gid})"/>
    <circle cx="28" cy="28" r="26.8" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="1"/>
    <text x="28" y="29.5" text-anchor="middle" dominant-baseline="central" fill="${textCol}" font-family="'Poppins', 'Century Gothic', system-ui, sans-serif" font-size="18" font-weight="600" letter-spacing="-0.02em">${esc(initials)}</text>
  </svg>`;
  const cleanPhoto = String(photoUrl || "").trim();
  if (!cleanPhoto) return svg;
  return `<span class="av-photo-wrap">${svg}<img class="av-photo" src="${esc(cleanPhoto)}" alt="${esc(name || "Profile")}" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()"></span>`;
}

export function ringSvg(pct, size = 74, color = "var(--ink)") {
  const r = (size - 10) / 2, c = 2 * Math.PI * r, dash = pct == null ? 0 : (Math.min(100, Math.max(0, pct)) / 100) * c;
  return `<div class="ring-wrap" style="width:${size}px;height:${size}px">
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="var(--line)" stroke-width="5.5"/>
      <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="${color}" stroke-width="5.5" stroke-linecap="round" stroke-dasharray="${dash} ${c}"/>
    </svg>
    <div class="ring-label tnum">${pct == null ? "—" : pct + "%"}</div>
  </div>`;
}

export function taskDonutSvg(breakdown, pct, size = 82) {
  const total = breakdown?.total || 0;
  const r = (size - 12) / 2;
  const c = 2 * Math.PI * r;
  const doneLen = total ? (breakdown.completed / total) * c : 0;
  const ipLen = total ? (breakdown.inProgress / total) * c : 0;
  return `<div class="ring-wrap" style="width:${size}px;height:${size}px">
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="var(--line)" stroke-width="6"/>
      ${ipLen > 0 ? `<circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="var(--brand)" stroke-width="6" stroke-dasharray="${ipLen} ${c}" stroke-dashoffset="${-doneLen}"/>` : ""}
      ${doneLen > 0 ? `<circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="var(--ok)" stroke-width="6" stroke-dasharray="${doneLen} ${c}" stroke-dashoffset="0"/>` : ""}
    </svg>
    <div class="ring-label tnum">${pct == null ? "—" : pct + "%"}</div>
  </div>`;
}

export function sparklineSvg(arr, w = 96, h = 24) {
  if (!arr || !arr.length) return `<span style="font-size:11.5px;color:var(--subtle)">Internal</span>`;
  const pts = arr.map((v, i) => `${(5 + (i / (arr.length - 1)) * (w - 10)).toFixed(1)},${(h - 4 - (Math.max(0, Math.min(100, v)) / 100) * (h - 8)).toFixed(1)}`).join(" ");
  const last = arr[arr.length - 1], col = last >= 85 ? "#1F7A54" : last >= 65 ? "#1C1E24" : "#B83B28";
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <polyline fill="none" stroke="${col}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" points="${pts}"/>
    ${arr.map((v, i) => `<circle cx="${(5 + (i / (arr.length - 1)) * (w - 10)).toFixed(1)}" cy="${(h - 4 - (Math.max(0, Math.min(100, v)) / 100) * (h - 8)).toFixed(1)}" r="${i === arr.length - 1 ? 2.5 : 1.3}" fill="${col}"/>`).join("")}
  </svg>`;
}

export const scoreClass = v => (v == null ? "" : v >= 85 ? "ok" : v >= 65 ? "" : "danger");
export const scoreByPeriod = (c, period) => (period === "weekly" ? c.weeklyScore : period === "monthly" ? c.monthlyScore : c.dailyScore);
export const taskStatusLabel = st => st === "completed" ? "Completed" : st === "in_progress" ? "In progress" : "Not started";
export const taskStatusBadge = st => st === "completed" ? "badge-ok" : st === "in_progress" ? "badge-brand" : "badge-neutral";
