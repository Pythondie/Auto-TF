// Thanh vien (dang nhap bang Telegram) + quyen truy cap: guest / user / vip / admin.
// CHI chay phia server. Du lieu nam tren Turso:
//   users      (id, telegram_id, username, role, is_vip, vip_expires_at, ...)
//   tg_login   lien ket "trinh duyet <-> tai khoan Telegram" qua deep link t.me/<bot>?start=<token>
//   user_vault ban sao luu Cloud cua thanh vien VIP (du lieu localStorage: phim / bookmark / lich su)
import "server-only";
import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { db, dbConfigured } from "./db";
import { ROLE_ADMIN, ROLE_USER, SESSION_COOKIE, SESSION_DAYS, cookieOptions, randomNonce, readSession, sign, verify } from "./server";

export const LOGIN_TTL_SECONDS = 600;
const DAY_MS = 86_400_000;
const NO_STORE = { "Cache-Control": "no-store" };

const MEMBER_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    telegram_id TEXT UNIQUE,
    username TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL DEFAULT 'user',
    is_vip INTEGER NOT NULL DEFAULT 0,
    vip_expires_at INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS payment_requests (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    amount INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    content TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    decided_at INTEGER,
    decided_by TEXT,
    tg_message_id INTEGER,
    ip TEXT NOT NULL DEFAULT ''
  )`,
  "CREATE INDEX IF NOT EXISTS idx_payment_user ON payment_requests (user_id, created_at)",
  "CREATE INDEX IF NOT EXISTS idx_payment_status ON payment_requests (status, created_at)",
  `CREATE TABLE IF NOT EXISTS tg_login (
    id TEXT PRIMARY KEY,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    telegram_id TEXT,
    username TEXT NOT NULL DEFAULT '',
    linked_at INTEGER,
    used_at INTEGER
  )`,
  "CREATE INDEX IF NOT EXISTS idx_tg_login_created ON tg_login (created_at)",
  `CREATE TABLE IF NOT EXISTS user_vault (
    user_id TEXT PRIMARY KEY,
    data TEXT NOT NULL,
    size INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
];

let memberSchemaReady = null;

export function ensureMemberSchema() {
  memberSchemaReady ??= db().batch(MEMBER_SCHEMA, "write").catch((err) => {
    memberSchemaReady = null;
    throw err;
  });
  return memberSchemaReady;
}

export class MemberError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

// Ma ngan, de doc qua dien thoai / noi dung chuyen khoan: bo 0/O/1/I de khong nham
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function shortId(len = 8) {
  const bytes = crypto.randomBytes(len);
  let out = "";
  for (const b of bytes) out += ALPHABET[b & 31];
  return out;
}
export const SHORT_ID_RE = /^[A-Z2-9]{8}$/;

// ---------------------------------------------------------------------------- users
export function isVipActive(user, now = Date.now()) {
  return Boolean(user && Number(user.is_vip) === 1 && Number(user.vip_expires_at || 0) > now);
}

const rowToUser = (r) => r && ({
  id: String(r.id),
  telegram_id: r.telegram_id == null ? null : String(r.telegram_id),
  username: String(r.username || ""),
  role: String(r.role || ROLE_USER),
  is_vip: Number(r.is_vip || 0),
  vip_expires_at: r.vip_expires_at == null ? null : Number(r.vip_expires_at),
  created_at: Number(r.created_at || 0),
});

/** Ban gui ve trinh duyet (khong co telegram_id day du). */
export function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    telegram: user.telegram_id ? `…${user.telegram_id.slice(-4)}` : null,
    vip: isVipActive(user),
    vipExpiresAt: user.vip_expires_at,
  };
}

export async function getUser(id) {
  if (!SHORT_ID_RE.test(String(id || ""))) return null;
  await ensureMemberSchema();
  const r = await db().execute({
    sql: "SELECT id, telegram_id, username, role, is_vip, vip_expires_at, created_at FROM users WHERE id = ?",
    args: [id],
  });
  return rowToUser(r.rows[0]);
}

export async function getUserByTelegram(telegramId) {
  await ensureMemberSchema();
  const r = await db().execute({
    sql: "SELECT id, telegram_id, username, role, is_vip, vip_expires_at, created_at FROM users WHERE telegram_id = ?",
    args: [String(telegramId)],
  });
  return rowToUser(r.rows[0]);
}

/** Tao (lan dau) hoac cap nhat username cua thanh vien theo telegram_id. */
export async function upsertTelegramUser(telegramId, username) {
  await ensureMemberSchema();
  const now = Date.now();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const r = await db().execute({
        sql: `INSERT INTO users (id, telegram_id, username, role, is_vip, vip_expires_at, created_at, updated_at)
              VALUES (?, ?, ?, 'user', 0, NULL, ?, ?)
              ON CONFLICT(telegram_id) DO UPDATE SET username = excluded.username, updated_at = excluded.updated_at
              RETURNING id, telegram_id, username, role, is_vip, vip_expires_at, created_at`,
        args: [shortId(), String(telegramId), String(username || "").slice(0, 64), now, now],
      });
      if (r.rows[0]) return rowToUser(r.rows[0]);
    } catch (err) {
      // Trung khoa chinh id ngau nhien (cuc hiem) -> thu lai voi id khac
      if (!/UNIQUE constraint failed: users\.id/i.test(String(err?.message || err?.cause?.message))) throw err;
    }
  }
  throw new MemberError(503, "Không tạo được tài khoản – thử lại.");
}

// ---------------------------------------------------------------------------- session / quyen
/** Cookie phien thanh vien (HttpOnly, SameSite=Strict). Trang thai VIP luon doc lai tu Turso (khong luu trong cookie). */
export function setMemberSession(response, user) {
  const maxAge = SESSION_DAYS * 86400;
  response.cookies.set(
    SESSION_COOKIE,
    sign({ t: "session", role: ROLE_USER, uid: user.id, sid: randomNonce(), exp: Math.floor(Date.now() / 1000) + maxAge }),
    cookieOptions(maxAge),
  );
}

/**
 * Quyen cua request:
 *  - admin : cookie phien admin (OTP Telegram) -> toan quyen, tinh nhu VIP
 *  - vip   : thanh vien co is_vip = 1 va vip_expires_at con han
 *  - user  : thanh vien da dang nhap Telegram, chua / het VIP
 *  - guest : khach (du lieu chi luu localStorage)
 */
export async function accessOf(request) {
  const s = readSession(request);
  if (s?.role === ROLE_ADMIN) return { role: "admin", vip: true, user: null };
  if (s?.role === ROLE_USER && s.uid && dbConfigured()) {
    const user = await getUser(s.uid);
    if (user) {
      const vip = isVipActive(user);
      return { role: vip ? "vip" : "user", vip, user };
    }
  }
  return { role: "guest", vip: false, user: null };
}

const deny = (status, error, extra = {}) => NextResponse.json({ error, ...extra }, { status, headers: NO_STORE });

/** Route chi cho thanh vien da dang nhap (user / vip). Tra { access } hoac { denied: NextResponse }. */
export async function requireMember(request) {
  const access = await accessOf(request);
  if (!access.user) return { access, denied: deny(401, "Cần đăng nhập bằng Telegram (trang /pricing).", { role: access.role }) };
  return { access };
}

/** Route chi cho VIP con han (tinh nang tra phi). Admin khong co ban ghi users -> khong dung duoc kho rieng. */
export async function requireVip(request) {
  const { access, denied } = await requireMember(request);
  if (denied) return { access, denied };
  if (!access.vip) return { access, denied: deny(402, "Tính năng dành cho VIP – nâng cấp tại /pricing.", { role: access.role }) };
  return { access };
}

// ---------------------------------------------------------------------------- dang nhap Telegram (deep link)
const TOKEN_RE = /^[A-Za-z0-9_-]{24,64}$/;
const hashToken = (token) => crypto.createHash("sha256").update(`tg-login|${token}`).digest("hex");
const LOGIN_GLOBAL_CAP = 300; // so link dang nhap toi da / 10 phut (chong spam lam day bang)

/**
 * Tao link dang nhap: token ngau nhien nam trong link t.me/<bot>?start=<token> (bot nhan qua webhook),
 * Turso chi luu HASH. Trinh duyet giu "challenge" (ky HMAC, gan voi hash) -> chi trinh duyet da tao link
 * moi doi duoc ra phien dang nhap, ke ca khi nguoi khac thay link.
 */
export async function createLoginToken() {
  await ensureMemberSchema();
  const now = Date.now();
  const recent = await db().execute({ sql: "SELECT COUNT(*) AS n FROM tg_login WHERE created_at > ?", args: [now - LOGIN_TTL_SECONDS * 1000] });
  if (Number(recent.rows[0]?.n || 0) >= LOGIN_GLOBAL_CAP) throw new MemberError(429, "Hệ thống đang bận – thử lại sau ít phút.");
  const token = crypto.randomBytes(24).toString("base64url");
  const id = hashToken(token);
  const exp = now + LOGIN_TTL_SECONDS * 1000;
  await db().batch([
    { sql: "INSERT INTO tg_login (id, created_at, expires_at) VALUES (?, ?, ?)", args: [id, now, exp] },
    { sql: "DELETE FROM tg_login WHERE created_at < ?", args: [now - DAY_MS] },
  ], "write");
  return { token, challenge: sign({ t: "tglogin", h: id, exp: Math.floor(exp / 1000) }) };
}

/** Webhook: nguoi dung bam Start trong bot voi token -> gan tai khoan Telegram vao link. */
export async function linkLoginToken(token, from) {
  if (!TOKEN_RE.test(String(token || ""))) return false;
  await ensureMemberSchema();
  const now = Date.now();
  const r = await db().execute({
    sql: `UPDATE tg_login SET telegram_id = ?, username = ?, linked_at = ?
          WHERE id = ? AND telegram_id IS NULL AND used_at IS NULL AND expires_at > ?`,
    args: [String(from.id), String(from.username || from.first_name || "").slice(0, 64), now, hashToken(token), now],
  });
  return r.rowsAffected > 0;
}

/**
 * Trinh duyet hoi ket qua: { status: "pending" } | { status: "done", user } (link chi dung 1 lan).
 * Nem MemberError 410 khi challenge / link het han.
 */
export async function claimLogin(challengeToken) {
  let ch = null;
  try {
    ch = verify(challengeToken);
  } catch {
    ch = null;
  }
  if (!ch || ch.t !== "tglogin" || !/^[a-f0-9]{64}$/.test(String(ch.h))) throw new MemberError(410, "Link đăng nhập đã hết hạn – tạo link mới.");
  await ensureMemberSchema();
  const now = Date.now();
  const r = await db().execute({
    sql: `UPDATE tg_login SET used_at = ?
          WHERE id = ? AND telegram_id IS NOT NULL AND used_at IS NULL AND expires_at > ?
          RETURNING telegram_id, username`,
    args: [now, ch.h, now],
  });
  const row = r.rows[0];
  if (!row) {
    const cur = (await db().execute({ sql: "SELECT telegram_id, used_at, expires_at FROM tg_login WHERE id = ?", args: [ch.h] })).rows[0];
    if (!cur || cur.used_at != null || Number(cur.expires_at) <= now) throw new MemberError(410, "Link đăng nhập đã hết hạn hoặc đã dùng – tạo link mới.");
    return { status: "pending" };
  }
  const user = await upsertTelegramUser(row.telegram_id, row.username);
  return { status: "done", user };
}

// ---------------------------------------------------------------------------- kho Cloud cua VIP
export const VAULT_MAX_BYTES = 512 * 1024;

export async function readUserVault(userId) {
  await ensureMemberSchema();
  const r = await db().execute({ sql: "SELECT data, size, updated_at FROM user_vault WHERE user_id = ?", args: [userId] });
  const row = r.rows[0];
  if (!row) return null;
  let tables = {};
  try {
    tables = JSON.parse(String(row.data));
  } catch { /* ban ghi hong -> coi nhu rong */ }
  return { tables, size: Number(row.size), updatedAt: Number(row.updated_at) };
}

export async function writeUserVault(userId, tables) {
  const data = JSON.stringify(tables);
  const size = Buffer.byteLength(data);
  if (size > VAULT_MAX_BYTES) throw new MemberError(413, `Dữ liệu quá lớn (tối đa ${VAULT_MAX_BYTES / 1024} KB)`);
  await ensureMemberSchema();
  const now = Date.now();
  await db().execute({
    sql: `INSERT INTO user_vault (user_id, data, size, updated_at) VALUES (?, ?, ?, ?)
          ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, size = excluded.size, updated_at = excluded.updated_at`,
    args: [userId, data, size, now],
  });
  return { size, updatedAt: now };
}
