import crypto from "node:crypto";
import { resolveHrmsPool, hasAntBoxPeopleTables } from "./hrms-db-bridge.mjs";

function normalizeGooglePhotoUrl(url) {
  const clean = String(url || "").trim();
  if (!clean) return "";
  if (clean.startsWith("data:image/")) return clean;
  if (/googleusercontent\.com/i.test(clean)) {
    if (/=s\d+(-c)?$/i.test(clean)) return clean.replace(/=s\d+(-c)?$/i, "=s256-c");
    if (!clean.includes("=")) return `${clean}=s256-c`;
  }
  return clean;
}

function decodeJwtPicture(idToken) {
  try {
    const parts = String(idToken || "").split(".");
    if (parts.length < 2) return "";
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    return normalizeGooglePhotoUrl(payload?.picture || "");
  } catch {
    return "";
  }
}

function base64Url(input) {
  return Buffer.from(input).toString("base64url");
}

async function mintGoogleAccessToken({ clientEmail, privateKey, subject, scope }) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64Url(JSON.stringify({
    iss: clientEmail,
    scope,
    aud: "https://oauth2.googleapis.com/token",
    exp: now + 3600,
    iat: now,
    ...(subject ? { sub: subject } : {})
  }));
  const signingInput = `${header}.${claim}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(signingInput);
  signer.end();
  const normalizedKey = String(privateKey).replace(/\\n/g, "\n");
  const signature = signer.sign(normalizedKey, "base64url");
  const assertion = `${signingInput}.${signature}`;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || `OAuth token failed (${res.status})`);
  }
  return data.access_token;
}

async function fetchGoogleWorkspacePhotos(emails) {
  const clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || "";
  const privateKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY || "";
  const adminEmail = process.env.GOOGLE_WORKSPACE_ADMIN_EMAIL || "";

  if (!clientEmail || !privateKey) {
    return { configured: false, photos: new Map(), error: "" };
  }

  const targetEmails = new Set(emails.map(e => String(e || "").trim().toLowerCase()).filter(Boolean));
  const photos = new Map();
  let lastError = "";

  // Attempt 1: Google Admin Directory API (returns exact Workspace photos even when private to domain)
  try {
    const token = await mintGoogleAccessToken({
      clientEmail,
      privateKey,
      subject: adminEmail || undefined,
      scope: "https://www.googleapis.com/auth/admin.directory.user.readonly"
    });
    const domain = adminEmail.includes("@") ? adminEmail.split("@")[1] : "theantbox.com";
    const listRes = await fetch(
      `https://admin.googleapis.com/admin/directory/v1/users?domain=${encodeURIComponent(domain)}&maxResults=250&projection=basic`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (listRes.ok) {
      const listData = await listRes.json();
      const users = (listData.users || []).filter(u => {
        const primary = String(u.primaryEmail || "").toLowerCase();
        const aliases = (u.aliases || []).map(a => String(a).toLowerCase());
        return targetEmails.has(primary) || aliases.some(a => targetEmails.has(a));
      });

      await Promise.all(users.map(async u => {
        const primary = String(u.primaryEmail || "").toLowerCase();
        try {
          const phRes = await fetch(
            `https://admin.googleapis.com/admin/directory/v1/users/${encodeURIComponent(primary)}/photos/thumbnail`,
            { headers: { Authorization: `Bearer ${token}` } }
          );
          if (phRes.ok) {
            const ph = await phRes.json();
            if (ph.photoData) {
              const stdBase64 = String(ph.photoData).replace(/-/g, "+").replace(/_/g, "/");
              const mime = ph.mimeType || "image/jpeg";
              const dataUri = `data:${mime};base64,${stdBase64}`;
              photos.set(primary, dataUri);
              for (const alias of (u.aliases || [])) photos.set(String(alias).toLowerCase(), dataUri);
            }
          }
        } catch { /* user has no thumbnail */ }
      }));
      return { configured: true, method: "admin_directory", photos, error: "" };
    } else {
      const errTxt = await listRes.text().catch(() => "");
      lastError = `Admin Directory (${listRes.status}): ${errTxt.slice(0, 140)}`;
    }
  } catch (err) {
    lastError = err.message;
  }

  // Attempt 2: Google People API Domain Directory (directory.readonly)
  try {
    const token = await mintGoogleAccessToken({
      clientEmail,
      privateKey,
      subject: adminEmail || undefined,
      scope: "https://www.googleapis.com/auth/directory.readonly"
    });
    const dirRes = await fetch(
      "https://people.googleapis.com/v1/people:listDirectoryPeople?readMask=emailAddresses,photos&sources=DIRECTORY_SOURCE_TYPE_DOMAIN_PROFILE&pageSize=250",
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (dirRes.ok) {
      const dirData = await dirRes.json();
      for (const person of (dirData.people || [])) {
        const realPhoto = (person.photos || []).find(p => p.url && !p.default);
        if (!realPhoto) continue;
        const photoUrl = normalizeGooglePhotoUrl(realPhoto.url);
        for (const em of (person.emailAddresses || [])) {
          const addr = String(em.value || "").trim().toLowerCase();
          if (addr && targetEmails.has(addr)) photos.set(addr, photoUrl);
        }
      }
      return { configured: true, method: "people_directory", photos, error: "" };
    } else {
      const errTxt = await dirRes.text().catch(() => "");
      lastError = `People Directory (${dirRes.status}): ${errTxt.slice(0, 140)}`;
    }
  } catch (err) {
    lastError = err.message;
  }

  return { configured: true, photos, error: lastError };
}

async function fetchHrmsAndGoogleOAuthPhotos(db) {
  const fromProfile = new Map();
  const fromOAuth = new Map();
  const resolved = await resolveHrmsPool(db);
  if (!resolved || !(await hasAntBoxPeopleTables(resolved.pool))) {
    return { connected: false, fromProfile, fromOAuth };
  }

  const pool = resolved.pool;

  // 1. Employee.profilePhoto
  try {
    const empRes = await pool.query(`
      SELECT email, "personalEmail", "profilePhoto"
      FROM public."Employee"
      WHERE "profilePhoto" IS NOT NULL AND TRIM("profilePhoto") <> ''
    `);
    for (const row of empRes.rows) {
      const url = normalizeGooglePhotoUrl(row.profilePhoto);
      if (!url) continue;
      if (row.email) fromProfile.set(row.email.trim().toLowerCase(), url);
      if (row.personalEmail) fromProfile.set(row.personalEmail.trim().toLowerCase(), url);
    }
  } catch { /* optional */ }

  // 2. NextAuth Google Account.id_token -> JWT `picture`
  try {
    const accRes = await pool.query(`
      SELECT u.email AS user_email, e.email AS emp_email, a.id_token
      FROM public."Account" a
      JOIN public."User" u ON u.id = a."userId"
      LEFT JOIN public."Employee" e ON e."userId" = u.id
      WHERE a.provider = 'google' AND a.id_token IS NOT NULL AND a.id_token <> ''
    `);
    for (const row of accRes.rows) {
      const pic = decodeJwtPicture(row.id_token);
      if (!pic) continue;
      if (row.user_email) fromOAuth.set(row.user_email.trim().toLowerCase(), pic);
      if (row.emp_email) fromOAuth.set(row.emp_email.trim().toLowerCase(), pic);
    }
  } catch { /* optional */ }

  return { connected: true, fromProfile, fromOAuth };
}

async function fetchGravatarPhoto(email) {
  const clean = String(email || "").trim().toLowerCase();
  if (!clean) return "";
  const hash = crypto.createHash("md5").update(clean).digest("hex");
  const url = `https://www.gravatar.com/avatar/${hash}?d=404&s=160`;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 2500);
    const res = await fetch(url, { method: "HEAD", signal: ctrl.signal });
    clearTimeout(t);
    return res.ok ? url : "";
  } catch {
    return "";
  }
}

export async function syncProfilePhotosFromWorkEmails(db, { includeGravatar = true } = {}) {
  const [cands, staff, teams, hrmsPhotos] = await Promise.all([
    db.all(`
      SELECT c.id, c.name, c.email, c.avatar_url, d.client_email
      FROM candidates c
      LEFT JOIN client_deployments d ON d.candidate_id = c.id
    `),
    db.all("SELECT id, name, email, avatar_url FROM antbox_users"),
    db.all("SELECT id, manager_name, manager_email, manager_avatar_url FROM client_teams WHERE manager_email IS NOT NULL AND manager_email != ''"),
    fetchHrmsAndGoogleOAuthPhotos(db)
  ]);

  const allEmails = new Set();
  for (const c of cands) {
    if (c.email) allEmails.add(c.email.toLowerCase());
    if (c.client_email) allEmails.add(c.client_email.toLowerCase());
  }
  for (const s of staff) if (s.email) allEmails.add(s.email.toLowerCase());
  for (const t of teams) if (t.manager_email) allEmails.add(t.manager_email.toLowerCase());

  const gws = await fetchGoogleWorkspacePhotos([...allEmails]);

  const stats = {
    ok: true,
    hrmsConnected: hrmsPhotos.connected,
    googleWorkspaceConfigured: gws.configured,
    googleWorkspaceMethod: gws.method || null,
    googleWorkspaceError: gws.error || "",
    fromHrmsProfile: 0,
    fromGoogleOAuth: 0,
    fromGoogleWorkspace: 0,
    fromGravatar: 0,
    alreadySet: 0,
    totalPeople: cands.length + staff.length + teams.length,
    totalWithPhotos: 0,
    missingEmails: []
  };

  async function resolvePhoto(emails, existingUrl) {
    const lowerList = emails.map(e => String(e || "").trim().toLowerCase()).filter(Boolean);

    // Priority 1: Google Workspace official photo (always freshest from work email)
    for (const em of lowerList) {
      if (gws.photos.has(em)) return { url: gws.photos.get(em), source: "google_workspace" };
    }
    // Priority 2: AntBox People Employee.profilePhoto
    for (const em of lowerList) {
      if (hrmsPhotos.fromProfile.has(em)) return { url: hrmsPhotos.fromProfile.get(em), source: "hrms_profile" };
    }
    // Priority 3: AntBox People Google OAuth id_token picture
    for (const em of lowerList) {
      if (hrmsPhotos.fromOAuth.has(em)) return { url: hrmsPhotos.fromOAuth.get(em), source: "google_oauth" };
    }
    // Priority 4: Keep existing manually uploaded/set photo if present
    if (existingUrl && existingUrl.trim()) return { url: existingUrl.trim(), source: "existing" };
    // Priority 5: Gravatar (only if real photo exists, d=404)
    if (includeGravatar) {
      for (const em of lowerList) {
        const g = await fetchGravatarPhoto(em);
        if (g) return { url: g, source: "gravatar" };
      }
    }
    return { url: "", source: "none" };
  }

  function recordSource(src, primaryEmail) {
    if (src === "google_workspace") stats.fromGoogleWorkspace++;
    else if (src === "hrms_profile") stats.fromHrmsProfile++;
    else if (src === "google_oauth") stats.fromGoogleOAuth++;
    else if (src === "gravatar") stats.fromGravatar++;
    else if (src === "existing") stats.alreadySet++;
    if (src !== "none") stats.totalWithPhotos++;
    else if (primaryEmail) stats.missingEmails.push(primaryEmail);
  }

  for (const c of cands) {
    const res = await resolvePhoto([c.email, c.client_email], c.avatar_url);
    recordSource(res.source, c.email);
    if (res.url && res.url !== (c.avatar_url || "")) {
      await db.run("UPDATE candidates SET avatar_url = ? WHERE id = ?", res.url, c.id);
    }
  }

  for (const s of staff) {
    const res = await resolvePhoto([s.email], s.avatar_url);
    recordSource(res.source, s.email);
    if (res.url && res.url !== (s.avatar_url || "")) {
      await db.run("UPDATE antbox_users SET avatar_url = ? WHERE id = ?", res.url, s.id);
    }
  }

  for (const t of teams) {
    const res = await resolvePhoto([t.manager_email], t.manager_avatar_url);
    recordSource(res.source, t.manager_email);
    if (res.url && res.url !== (t.manager_avatar_url || "")) {
      await db.run("UPDATE client_teams SET manager_avatar_url = ? WHERE id = ?", res.url, t.id);
    }
  }

  return stats;
}

export async function pushProfilePhotoToAntBoxPeopleDb(db, { email, photoUrl }) {
  if (!email || !photoUrl) return { pushed: false };
  const resolved = await resolveHrmsPool(db);
  if (!resolved || !(await hasAntBoxPeopleTables(resolved.pool))) return { pushed: false };
  try {
    const res = await resolved.pool.query(
      `UPDATE public."Employee" SET "profilePhoto" = $1, "updatedAt" = NOW() WHERE LOWER(email) = LOWER($2)`,
      [photoUrl, email]
    );
    return { pushed: (res.rowCount || 0) > 0 };
  } catch {
    return { pushed: false };
  }
}
