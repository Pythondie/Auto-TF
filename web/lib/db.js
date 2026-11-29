// Turso Cloud (libSQL) - CHI chay phia server. Dung ban "web" cua SDK (HTTP thuan, khong native binding)
// -> nhe, khoi dong nhanh tren Vercel Serverless. Secret doc tu bien moi truong, khong bao gio gui ve client.
import { createClient } from "@libsql/client/web";
import { TABLES, VaultError } from "./vault-schema";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS media_items (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    url TEXT NOT NULL,
    meta TEXT NOT NULL DEFAULT '{}',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  "CREATE INDEX IF NOT EXISTS idx_media_kind ON media_items (kind, created_at)",
  `CREATE TABLE IF NOT EXISTS browser_bookmarks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    url TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS tool_history (
    id TEXT PRIMARY KEY,
    tool TEXT NOT NULL,
    input TEXT NOT NULL,
    output TEXT NOT NULL DEFAULT '',
    meta TEXT NOT NULL DEFAULT '{}',
    created_at INTEGER NOT NULL
  )`,
  "CREATE INDEX IF NOT EXISTS idx_history_tool ON tool_history (tool, created_at)",
];

let client = null;
let schemaReady = null;

export function dbConfigured() {
  return Boolean(process.env.TURSO_DATABASE_URL && process.env.TURSO_AUTH_TOKEN);
}

// Don loi dan secret thuong gap: khoang trang / xuong dong, dau nhay, tien to "Bearer ", "/" cuoi URL
const cleanSecret = (v) => String(v || "").replace(/\s+/g, "").replace(/^["']+|["']+$/g, "");
export const tursoUrl = () => cleanSecret(process.env.TURSO_DATABASE_URL).replace(/\/+$/, "");
export const tursoToken = () => cleanSecret(process.env.TURSO_AUTH_TOKEN).replace(/^Bearer/i, "");

export function db() {
  if (!dbConfigured()) throw new VaultError("Chưa cấu hình Turso (TURSO_DATABASE_URL / TURSO_AUTH_TOKEN)");
  client ??= createClient({ url: tursoUrl(), authToken: tursoToken() });
  return client;
}

/** Tao bang 1 lan / instance (CREATE TABLE IF NOT EXISTS - an toan khi goi lai). */
export function ensureSchema() {
  schemaReady ??= db().batch(SCHEMA, "write").catch((err) => {
    schemaReady = null; // lan sau thu lai
    throw err;
  });
  return schemaReady;
}

// Bang OTP dang nhap admin: luu HASH (HMAC) cua ma, khong luu ma that. Nam tren Turso de
// trang thai khong mat khi Vercel Serverless cold start / request roi vao instance khac.
const AUTH_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS admin_otp (
    id TEXT PRIMARY KEY,
    code_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    used_at INTEGER,
    ip TEXT NOT NULL DEFAULT ''
  )`,
  "CREATE INDEX IF NOT EXISTS idx_admin_otp_created ON admin_otp (created_at)",
];
let authSchemaReady = null;

export function ensureAuthSchema() {
  authSchemaReady ??= db().batch(AUTH_SCHEMA, "write").catch((err) => {
    authSchemaReady = null;
    throw err;
  });
  return authSchemaReady;
}

/** Ban cong khai (khach): CHI danh sach kenh / phim / tap phim dung chung - khong co bookmark / lich su (rieng tu). */
export async function readPublic() {
  await ensureSchema();
  const media = await db().execute({
    sql: "SELECT id, kind, title, url, meta, created_at, updated_at FROM media_items WHERE kind IN ('channel', 'movie', 'episode') ORDER BY created_at ASC LIMIT ?",
    args: [TABLES.media_items.limit],
  });
  return {
    media_items: media.rows.map((r) => ({
      id: r.id, kind: r.kind, title: r.title, url: r.url, meta: parseMeta(r.meta),
      created_at: Number(r.created_at), updated_at: Number(r.updated_at),
    })),
  };
}

const parseMeta = (s) => {
  try {
    return JSON.parse(s || "{}");
  } catch {
    return {};
  }
};

/** Doc toan bo du lieu (gioi han moi bang) trong 1 batch = 1 round-trip. */
export async function readAll() {
  await ensureSchema();
  const [media, bookmarks, history] = await db().batch([
    { sql: "SELECT id, kind, title, url, meta, created_at, updated_at FROM media_items ORDER BY created_at ASC LIMIT ?", args: [TABLES.media_items.limit] },
    { sql: "SELECT id, title, url, created_at FROM browser_bookmarks ORDER BY created_at DESC LIMIT ?", args: [TABLES.browser_bookmarks.limit] },
    { sql: "SELECT id, tool, input, output, meta, created_at FROM tool_history ORDER BY created_at DESC LIMIT ?", args: [TABLES.tool_history.limit] },
  ], "read");
  return {
    media_items: media.rows.map((r) => ({
      id: r.id, kind: r.kind, title: r.title, url: r.url, meta: parseMeta(r.meta),
      created_at: Number(r.created_at), updated_at: Number(r.updated_at),
    })),
    browser_bookmarks: bookmarks.rows.map((r) => ({ id: r.id, title: r.title, url: r.url, created_at: Number(r.created_at) })),
    tool_history: history.rows.map((r) => ({
      id: r.id, tool: r.tool, input: r.input, output: r.output, meta: parseMeta(r.meta), created_at: Number(r.created_at),
    })),
  };
}

function statementFor(op) {
  const { table } = op;
  if (op.op === "del") return { sql: `DELETE FROM ${table} WHERE id = ?`, args: [op.id] };
  const it = op.item;
  if (table === "media_items") {
    return {
      // Ban moi hon (updated_at) moi duoc ghi de -> 2 thiet bi sua cung luc khong mat du lieu moi
      sql: `INSERT INTO media_items (id, kind, title, url, meta, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET kind = excluded.kind, title = excluded.title, url = excluded.url,
              meta = excluded.meta, updated_at = excluded.updated_at
            WHERE excluded.updated_at >= media_items.updated_at`,
      args: [it.id, it.kind, it.title, it.url, JSON.stringify(it.meta), it.created_at, it.updated_at],
    };
  }
  if (table === "browser_bookmarks") {
    return {
      sql: `INSERT INTO browser_bookmarks (id, title, url, created_at) VALUES (?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET title = excluded.title, url = excluded.url`,
      args: [it.id, it.title, it.url, it.created_at],
    };
  }
  return {
    sql: `INSERT INTO tool_history (id, tool, input, output, meta, created_at) VALUES (?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO NOTHING`,
    args: [it.id, it.tool, it.input, it.output, JSON.stringify(it.meta), it.created_at],
  };
}

/** Ghi nhieu thao tac (da qua cleanOps) trong 1 transaction. Ten bang chi lay tu whitelist. */
export async function applyOps(ops) {
  await ensureSchema();
  await db().batch(ops.map(statementFor), "write");
  return ops.length;
}
