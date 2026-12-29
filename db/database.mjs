import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const DEFAULT_DB_PATH = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : process.env.VERCEL
    ? "/tmp/antbox_ims.sqlite"
    : path.join(__dirname, "antbox_ims.sqlite");

const IMS_TABLES = [
  "app_state",
  "antbox_users",
  "clients",
  "client_teams",
  "candidates",
  "client_deployments",
  "action_items",
  "qapita_standard_metrics",
  "qapita_metrics",
  "qapita_metric_dumps",
  "calendar_events",
  "leaves",
  "manager_leaves",
  "tickets",
  "ticket_messages",
  "hrms_connection_config",
  "hrms_attendance_records",
  "hrms_outbox",
  "hrms_sync_events"
];

const TABLE_QUALIFY_RE = new RegExp(
  `\\b(FROM|JOIN|INTO|UPDATE|TABLE)\\s+(?!ims\\.|public\\.)(${IMS_TABLES.join("|")})\\b`,
  "gi"
);

const SERIAL_INSERT_RE = new RegExp(
  `^\\s*INSERT\\s+INTO\\s+ims\\.(qapita_metric_dumps|ticket_messages|hrms_attendance_records|hrms_outbox|hrms_sync_events)\\b`,
  "i"
);

function getPostgresUrl() {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.NEON_DATABASE_URL || "";
}

export function isPostgresConfigured() {
  const url = getPostgresUrl();
  return Boolean(url && /^postgres(ql)?:\/\//i.test(url));
}

function translateToPostgres(sql) {
  let out = sql.replace(/datetime\('now'\)/gi, "NOW()::text");
  out = out.replace(TABLE_QUALIFY_RE, "$1 ims.$2");

  // Replace positional ? placeholders with $1, $2... while ignoring single-quoted string literals
  let idx = 0;
  let inSingle = false;
  let result = "";
  for (let i = 0; i < out.length; i++) {
    const ch = out[i];
    if (ch === "'") {
      if (inSingle && out[i + 1] === "'") {
        result += "''";
        i++;
        continue;
      }
      inSingle = !inSingle;
      result += ch;
    } else if (ch === "?" && !inSingle) {
      idx++;
      result += `$${idx}`;
    } else {
      result += ch;
    }
  }
  return result;
}

function createPgPool(connectionString) {
  const isLocal = /localhost|127\.0\.0\.1/i.test(connectionString);
  return new Pool({
    connectionString,
    ssl: isLocal ? false : { rejectUnauthorized: false },
    max: process.env.VERCEL ? 4 : 8,
    idleTimeoutMillis: 15000,
    connectionTimeoutMillis: 10000
  });
}

function wrapPgExecutor(executor, meta = {}) {
  return {
    engine: "postgres",
    __path: meta.path || "postgres",
    __pgUrl: meta.pgUrl || "",
    pool: meta.pool || null,
    async get(sql, ...params) {
      const q = translateToPostgres(sql);
      const res = await executor.query(q, params);
      return res.rows[0] ?? undefined;
    },
    async all(sql, ...params) {
      const q = translateToPostgres(sql);
      const res = await executor.query(q, params);
      return res.rows;
    },
    async run(sql, ...params) {
      let q = translateToPostgres(sql);
      const wantsId = SERIAL_INSERT_RE.test(q) && !/\bRETURNING\b/i.test(q);
      if (wantsId) q = q.replace(/;\s*$/, "") + " RETURNING id";
      const res = await executor.query(q, params);
      return {
        changes: res.rowCount ?? 0,
        lastInsertRowid: wantsId && res.rows[0]?.id != null ? Number(res.rows[0].id) : 0
      };
    },
    async exec(sql) {
      await executor.query(sql);
    },
    async rawQuery(sql, params = []) {
      return executor.query(sql, params);
    },
    async transaction(fn) {
      if (meta.inTx) return fn(this);
      const client = await meta.pool.connect();
      const tx = wrapPgExecutor(client, { ...meta, inTx: true });
      try {
        await client.query("BEGIN");
        const out = await fn(tx);
        await client.query("COMMIT");
        return out;
      } catch (err) {
        try { await client.query("ROLLBACK"); } catch {}
        throw err;
      } finally {
        client.release();
      }
    }
  };
}

function wrapSqliteExecutor(sqliteDb, dbPath, inTx = false) {
  const api = {
    engine: "sqlite",
    __path: dbPath,
    raw: sqliteDb,
    async get(sql, ...params) {
      return sqliteDb.prepare(sql).get(...params);
    },
    async all(sql, ...params) {
      return sqliteDb.prepare(sql).all(...params);
    },
    async run(sql, ...params) {
      const info = sqliteDb.prepare(sql).run(...params);
      return {
        changes: Number(info.changes ?? 0),
        lastInsertRowid: Number(info.lastInsertRowid ?? 0)
      };
    },
    async exec(sql) {
      sqliteDb.exec(sql);
    },
    async transaction(fn) {
      if (inTx) return fn(api);
      sqliteDb.exec("BEGIN");
      try {
        const out = await fn(wrapSqliteExecutor(sqliteDb, dbPath, true));
        sqliteDb.exec("COMMIT");
        return out;
      } catch (err) {
        try { sqliteDb.exec("ROLLBACK"); } catch {}
        throw err;
      }
    }
  };
  return api;
}

let cached = null;

export function getDb(dbPath = DEFAULT_DB_PATH) {
  // Explicit custom sqlite path (used in unit tests) bypasses Postgres env unless caller uses DEFAULT_DB_PATH
  const forceSqlite = dbPath !== DEFAULT_DB_PATH && !String(dbPath).startsWith("postgres");
  if (!forceSqlite && isPostgresConfigured()) {
    const pgUrl = getPostgresUrl();
    if (cached && cached.engine === "postgres" && cached.__pgUrl === pgUrl) return cached;
    const pool = createPgPool(pgUrl);
    cached = wrapPgExecutor(pool, { path: "postgres", pgUrl, pool });
    return cached;
  }

  if (cached && cached.engine === "sqlite" && cached.__path === dbPath) return cached;
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const sqliteDb = new DatabaseSync(dbPath);
  sqliteDb.exec("PRAGMA foreign_keys = ON;");
  sqliteDb.exec("PRAGMA journal_mode = WAL;");
  cached = wrapSqliteExecutor(sqliteDb, dbPath, false);
  return cached;
}

export async function initSchema(db = getDb()) {
  if (db.engine === "postgres") {
    const schemaSql = fs.readFileSync(path.join(__dirname, "schema.pg.sql"), "utf8");
    await db.exec(schemaSql);
    // Idempotent additive migrations for live databases
    await db.exec(`
      ALTER TABLE ims.antbox_users ADD COLUMN IF NOT EXISTS avatar_url TEXT DEFAULT '';
      ALTER TABLE ims.candidates ADD COLUMN IF NOT EXISTS avatar_url TEXT DEFAULT '';
      ALTER TABLE ims.client_teams ADD COLUMN IF NOT EXISTS manager_avatar_url TEXT DEFAULT '';
    `);
    return db;
  }
  const schemaSql = fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8");
  await db.exec(schemaSql);
  const ensureCol = async (table, col, def) => {
    const cols = await db.all(`PRAGMA table_info(${table})`);
    if (!cols.some(c => c.name === col)) {
      await db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def};`);
    }
  };
  await ensureCol("antbox_users", "avatar_url", "TEXT DEFAULT ''");
  await ensureCol("candidates", "avatar_url", "TEXT DEFAULT ''");
  await ensureCol("client_teams", "manager_avatar_url", "TEXT DEFAULT ''");
  return db;
}

export async function closeDb() {
  if (!cached) return;
  try {
    if (cached.engine === "postgres" && cached.pool) {
      await cached.pool.end();
    } else if (cached.engine === "sqlite" && cached.raw) {
      cached.raw.close();
    }
  } catch {}
  cached = null;
}
