import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_DB_PATH = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : process.env.VERCEL
    ? "/tmp/antbox_ims.sqlite"
    : path.join(__dirname, "antbox_ims.sqlite");

let instance = null;

export function getDb(dbPath = DEFAULT_DB_PATH) {
  if (instance && instance.__path === dbPath) return instance;
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.__path = dbPath;
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA journal_mode = WAL;");
  instance = db;
  return db;
}

export function initSchema(db = getDb()) {
  const schemaSql = fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8");
  db.exec(schemaSql);
  return db;
}

export function closeDb() {
  if (instance) {
    try { instance.close(); } catch {}
    instance = null;
  }
}
