export const esc = s =>
  String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const ICONS = {
  "Live Floor": '<path d="M3 9.5 12 3l9 6.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5Z"/><path d="M9 21V12h6v9"/>',
  Floor: '<path d="M3 9.5 12 3l9 6.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5Z"/><path d="M9 21V12h6v9"/>',
  Health: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  Directory: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  Performance: '<path d="M18 20V10M12 20V4M6 20v-6"/>',
  Attendance: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  Leave: '<rect x="3" y="4" width="18" height="17" rx="3"/><path d="M3 10h18M8 2v4M16 2v4"/>',
  Tickets: '<path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2.5a2 2 0 0 0 0 3V16a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2.5a2 2 0 0 0 0-3V8Z"/><path d="M13 6v12" stroke-dasharray="2 3"/>',
  "My day": '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>'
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

export const iconSvg = (path, size = 17) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;

export function avatarSvg(seed = 0) {
  const bgs = ["#EDE9FE","#FEF3C7","#D1FAE5","#DBEAFE","#FCE7F3","#FFEDD5","#E0E7FF","#CCFBF1","#FEE2E2","#F3E8FF","#E0F2FE","#FEF9C3","#141311","#F3E8FF","#DBEAFE","#E0F2FE","#FCE7F3","#FEF3C7","#E2E8F0"];
  const skins = ["#D99B72","#E8B48A","#C48358","#F0C39E","#B6764C","#E2A97E"];
  const shirts = ["#7C3AED","#141311","#0F766E","#2563EB","#B45309","#BE185D","#4338CA","#15803D","#334155"];
  const hairs = ["#1C1917","#292524","#3B2314","#1E1B4B","#44403C"];
  const i = Math.abs(seed || 0);
  const hairPath = [
    "M15 24c0-9 5-13 13-13s13 4 13 13c-3-4-7-6-13-6s-10 2-13 6Z",
    "M14 31c-1-13 4-20 14-20s15 7 14 20c-2-7-6-11-14-12-8 1-12 5-14 12Z",
    "M16 22c1-8 5-12 12-12 7 0 11 4 12 12-4-3-8-4-12-4s-8 1-12 4Z",
    "M15 27c-1-10 4-16 13-16s14 6 13 16c-3-6-7-8-13-8s-10 2-13 8Z"
  ][i % 4];
  const glasses = (i % 5 === 1 || i % 7 === 0)
    ? '<g stroke="#1C1917" stroke-width="1.6" fill="none"><circle cx="23.5" cy="25.5" r="3.4"/><circle cx="32.5" cy="25.5" r="3.4"/><path d="M26.9 25.5h2.2"/></g>'
    : "";
  return `<svg viewBox="0 0 56 56" aria-hidden="true">
    <rect width="56" height="56" rx="28" fill="${bgs[i % bgs.length]}"/>
    <path d="M10 56c2-13 9-18 18-18s16 5 18 18Z" fill="${shirts[(i * 2) % shirts.length]}"/>
    <path d="M24 34h8v7a4 4 0 0 1-8 0v-7Z" fill="${skins[i % skins.length]}"/>
    <circle cx="28" cy="25" r="11.5" fill="${skins[i % skins.length]}"/>
    <path d="${hairPath}" fill="${hairs[i % hairs.length]}"/>
    <circle cx="23.8" cy="25.5" r="1.4" fill="#1C1917"/>
    <circle cx="32.2" cy="25.5" r="1.4" fill="#1C1917"/>
    <path d="M24.5 30.2c2 1.8 5 1.8 7 0" stroke="#1C1917" stroke-width="1.7" stroke-linecap="round" fill="none"/>
    ${glasses}
  </svg>`;
}

export const plantSvg = () =>
  `<svg class="plant-decor" viewBox="0 0 36 36" fill="none" aria-hidden="true">
    <circle cx="18" cy="18" r="9" fill="#E8E1D3" stroke="#CFC7B6" stroke-width="1.2"/>
    <ellipse cx="18" cy="10" rx="4" ry="7" fill="#34D399" fill-opacity=".65"/>
    <ellipse cx="26" cy="18" rx="7" ry="4" fill="#10B981" fill-opacity=".6"/>
    <ellipse cx="18" cy="26" rx="4" ry="7" fill="#059669" fill-opacity=".55"/>
    <ellipse cx="10" cy="18" rx="7" ry="4" fill="#34D399" fill-opacity=".6"/>
    <circle cx="18" cy="18" r="3.2" fill="#047857"/>
  </svg>`;

export function ringSvg(pct, size = 76, color = "var(--brand)") {
  const r = (size - 12) / 2, c = 2 * Math.PI * r, dash = pct == null ? 0 : (Math.min(100, Math.max(0, pct)) / 100) * c;
  return `<div class="ring-wrap" style="width:${size}px;height:${size}px">
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="var(--line)" stroke-width="7"/>
      <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${dash} ${c}"/>
    </svg>
    <div class="ring-label tnum">${pct == null ? "—" : pct + "%"}</div>
  </div>`;
}

export function taskDonutSvg(breakdown, pct, size = 86) {
  const total = breakdown?.total || 0;
  const r = (size - 14) / 2;
  const c = 2 * Math.PI * r;
  const doneLen = total ? (breakdown.completed / total) * c : 0;
  const ipLen = total ? (breakdown.inProgress / total) * c : 0;
  return `<div class="ring-wrap" style="width:${size}px;height:${size}px">
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="var(--line)" stroke-width="8"/>
      ${ipLen > 0 ? `<circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="var(--brand)" stroke-width="8" stroke-dasharray="${ipLen} ${c}" stroke-dashoffset="${-doneLen}"/>` : ""}
      ${doneLen > 0 ? `<circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="var(--ok)" stroke-width="8" stroke-dasharray="${doneLen} ${c}" stroke-dashoffset="0"/>` : ""}
    </svg>
    <div class="ring-label tnum">${pct == null ? "—" : pct + "%"}</div>
  </div>`;
}

export function sparklineSvg(arr, w = 96, h = 26) {
  if (!arr || !arr.length) return `<span style="font-size:11.5px;color:var(--subtle)">Internal</span>`;
  const pts = arr.map((v, i) => `${(6 + (i / (arr.length - 1)) * (w - 12)).toFixed(1)},${(h - 5 - (Math.max(0, Math.min(100, v)) / 100) * (h - 10)).toFixed(1)}`).join(" ");
  const last = arr[arr.length - 1], col = last >= 85 ? "#10B981" : last >= 65 ? "#7C3AED" : "#EF4444";
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <polyline fill="none" stroke="${col}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="${pts}"/>
    ${arr.map((v, i) => `<circle cx="${(6 + (i / (arr.length - 1)) * (w - 12)).toFixed(1)}" cy="${(h - 5 - (Math.max(0, Math.min(100, v)) / 100) * (h - 10)).toFixed(1)}" r="${i === arr.length - 1 ? 3 : 1.8}" fill="${col}"/>`).join("")}
  </svg>`;
}

export const scoreClass = v => (v == null ? "" : v >= 85 ? "ok" : v >= 65 ? "" : "danger");
export const scoreByPeriod = (c, period) => (period === "weekly" ? c.weeklyScore : period === "monthly" ? c.monthlyScore : c.dailyScore);
export const taskStatusLabel = st => st === "completed" ? "Completed" : st === "in_progress" ? "In progress" : "Not started";
export const taskStatusBadge = st => st === "completed" ? "badge-ok" : st === "in_progress" ? "badge-brand" : "badge-neutral";
