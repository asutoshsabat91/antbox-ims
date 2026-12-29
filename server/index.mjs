import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getDb, DEFAULT_DB_PATH } from "../db/database.mjs";
import { seedDatabase } from "../db/seed.mjs";
import { resolveSession } from "./auth.mjs";
import { createRouter } from "./router.mjs";
import { startHrmsScheduler } from "./hrms-connector.mjs";
import { probeHrmsDatabase } from "./hrms-db-bridge.mjs";
import { registerFloorRoutes } from "./routes/floor.routes.mjs";
import { registerDbRoutes } from "./routes/db.routes.mjs";
import { registerPerformanceRoutes } from "./routes/performance.routes.mjs";
import { registerLeaveRoutes } from "./routes/leave.routes.mjs";
import { registerTicketRoutes } from "./routes/tickets.routes.mjs";
import { registerIntegrationRoutes } from "./routes/integrations.routes.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, "../public");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon"
};

const PUBLIC_API_ROUTES = new Set([
  "/api/health",
  "/api/auth/login",
  "/api/auth/logout",
  "/api/auth/me",
  "/api/auth/directory",
  "/api/auth/persona",
  "/api/auth/google-photos/start",
  "/api/auth/google-photos/callback",
  "/api/integrations/hrms/webhook"
]);

export function createRequestHandler({ dbPath = DEFAULT_DB_PATH, serveStatic = true } = {}) {
  const router = createRouter();
  let initPromise = null;

  const ensureReady = () => {
    if (!initPromise) {
      initPromise = seedDatabase(dbPath, { reset: false }).catch(err => {
        initPromise = null;
        throw err;
      });
    }
    return initPromise;
  };

  registerFloorRoutes(router);
  registerDbRoutes(router);
  registerPerformanceRoutes(router);
  registerLeaveRoutes(router);
  registerTicketRoutes(router);
  registerIntegrationRoutes(router);

  router.get("/api/health", async ({ db }) => {
    const hrmsDb = await probeHrmsDatabase(db).catch(() => ({ connected: false }));
    return {
      ok: true,
      service: "antbox-ims",
      database: db.engine,
      hrmsLiveSync: Boolean(hrmsDb?.connected),
      hrms: process.env.HRMS_BASE_URL || "https://people.theantbox.com/",
      runtime: process.env.VERCEL ? "vercel-serverless" : "node-http",
      timestamp: new Date().toISOString()
    };
  });

  return async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

    if (url.pathname.startsWith("/api/")) {
      try {
        await ensureReady();
        const db = getDb(dbPath);
        const persona = await resolveSession(req, db);
        const isPublicAvatar = url.pathname.startsWith("/api/avatar/");
        if (!persona && !PUBLIC_API_ROUTES.has(url.pathname) && !isPublicAvatar) {
          res.writeHead(401, { "Content-Type": "application/json; charset=utf-8" });
          return res.end(JSON.stringify({ authenticated: false, error: "Please sign in with your work email." }));
        }
        const handled = await router.handle(req, res, { db, persona });
        if (!handled) {
          res.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
          res.end(JSON.stringify({ error: `Route not found: ${req.method} ${url.pathname}` }));
        }
      } catch (err) {
        console.error("[API ERROR]", err);
        res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ error: "Something went wrong. Please try again." }));
      }
      return;
    }

    if (!serveStatic) {
      res.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
      return res.end(JSON.stringify({ error: "Not found" }));
    }

    const relPath = url.pathname === "/" || url.pathname === "/login" ? "/index.html" : url.pathname;
    const filePath = path.normalize(path.join(PUBLIC_DIR, relPath));
    if (!filePath.startsWith(PUBLIC_DIR)) {
      res.writeHead(403);
      return res.end("Forbidden");
    }

    const target = fs.existsSync(filePath) && fs.statSync(filePath).isFile()
      ? filePath
      : path.join(PUBLIC_DIR, "index.html");

    const ext = path.extname(target);
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
    fs.createReadStream(target).pipe(res);
  };
}

export function createAppServer({ dbPath = DEFAULT_DB_PATH, enableScheduler = false } = {}) {
  const handler = createRequestHandler({ dbPath, serveStatic: true });
  const stopScheduler = enableScheduler ? startHrmsScheduler(dbPath) : null;
  const server = http.createServer(handler);
  if (stopScheduler) server.on("close", stopScheduler);
  return server;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const PORT = Number(process.env.PORT || 3080);
  const HOST = process.env.HOST || "127.0.0.1";
  const server = createAppServer({ enableScheduler: true });
  server.listen(PORT, HOST, () => {
    console.log(`AntBox IMS running at http://${HOST}:${PORT}`);
  });
}
