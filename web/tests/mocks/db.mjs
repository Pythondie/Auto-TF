// Turso gia: SQLite trong bo nho (node:sqlite) voi API giong @libsql/client (execute / batch, rows, rowsAffected).
import { DatabaseSync } from "node:sqlite";

export const sqlite = new DatabaseSync(":memory:");
const run = (stmt) => {
  const { sql, args = [] } = typeof stmt === "string" ? { sql: stmt } : stmt;
  const p = sqlite.prepare(sql);
  if (/^\s*(select|with)/i.test(sql)) return { rows: p.all(...args), rowsAffected: 0 };
  if (/\breturning\b/i.test(sql)) {
    const rows = p.all(...args);
    return { rows, rowsAffected: rows.length };
  }
  const r = p.run(...args);
  return { rows: [], rowsAffected: Number(r.changes) };
};
const client = {
  execute: async (stmt) => run(stmt),
  batch: async (stmts) => stmts.map(run),
};
export const db = () => client;
export const dbConfigured = () => true;
export async function ensureSchema() {
  sqlite.exec(`CREATE TABLE IF NOT EXISTS media_items (id TEXT PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL, url TEXT NOT NULL,
    meta TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`);
}
export async function ensureAuthSchema() {
  sqlite.exec(`CREATE TABLE IF NOT EXISTS admin_otp (id TEXT PRIMARY KEY, code_hash TEXT NOT NULL, created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, used_at INTEGER, ip TEXT NOT NULL DEFAULT '')`);
}
