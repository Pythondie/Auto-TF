// Thanh vien (dang nhap bang Telegram) + quyen truy cap: guest / user / vip / admin.
// CHI chay phia server. Du lieu nam tren Turso:
//   users      (id, telegram_id, username, role: guest|user|vip|admin, is_vip, vip_expires_at, theme_config JSON)
//   tg_login   lien ket "trinh duyet <-> tai khoan Telegram" qua deep link t.me/<bot>?start=<token>
//   user_vault ban sao luu Cloud cua thanh vien VIP (du lieu localStorage: phim / bookmark / lich su)
import "server-only";
import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { db, dbConfigured } from "./db";
import { parseThemeConfig, sanitizeThemeConfig } from "./theme";
import { TABLES, TABLE_NAMES, cleanOps } from "./vault-schema";
import { ROLE_ADMIN, ROLE_USER, SESSION_COOKIE, SESSION_DAYS, cookieOptions, randomNonce, readSession, sign, verify } from "./server";

export const LOGIN_TTL_SECONDS = 600;
const DAY_MS = 86_400_000;
const NO_STORE = { "Cache-Control": "no-store" };

/** Cac quyen hop le (cot users.role). Admin dang nhap bang OTP Telegram (cookie phien), khach khong co ban ghi. */
export const ROLES = Object.freeze(["guest", "user", "vip", "admin"]);
export const normalizeRole = (r) => (ROLES.includes(String(r)) ? String(r) : ROLE_USER);

const MEMBER_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    telegram_id TEXT UNIQUE,
    username TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('guest', 'user', 'vip', 'admin')),
    is_vip INTEGER NOT NULL DEFAULT 0,
    vip_expires_at INTEGER,
    theme_config TEXT,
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
  // Phong xem phim chung: host (VIP / admin) day vi tri phat, nguoi xem (da dang nhap) hoi 5 giay / lan
  `CREATE TABLE IF NOT EXISTS watch_party (
    room_id TEXT PRIMARY KEY,
    host TEXT NOT NULL,
    media_id TEXT NOT NULL,
    link_id TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    "current_time" REAL NOT NULL DEFAULT 0,
    is_playing INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  )`,
  "CREATE INDEX IF NOT EXISTS idx_watch_party_host ON watch_party (host, created_at)",
];

// Nang cap bang users da ton tai tu ban truoc (CREATE TABLE IF NOT EXISTS khong them cot moi).
// Moi buoc doc lap: cot da co -> loi "duplicate column" -> bo qua.
const MEMBER_MIGRATIONS = [
  "ALTER TABLE users ADD COLUMN theme_config TEXT",
  // Ban truoc chi bat is_vip -> dong bo sang cot role
  "UPDATE users SET role = 'vip' WHERE is_vip = 1 AND role = 'user'",
];

async function migrateMembers() {
  for (const sql of MEMBER_MIGRATIONS) {
    try {
      await db().execute(sql);
    } catch (err) {
      if (!/duplicate column/i.test(String(err?.message || err?.cause?.message || err))) throw err;
    }
  }
}

let memberSchemaReady = null;

export function ensureMemberSchema() {
  memberSchemaReady ??= db().batch(MEMBER_SCHEMA, "write").then(migrateMembers).catch((err) => {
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
/** VIP con han: role = 'vip' (hoac is_vip cua ban cu) VA vip_expires_at > bay gio. Het han -> tu tinh la 'user'. */
export function isVipActive(user, now = Date.now()) {
  if (!user) return false;
  const flagged = user.role === "vip" || Number(user.is_vip) === 1;
  return flagged && Number(user.vip_expires_at || 0) > now;
}

/** Quyen hieu luc cua thanh vien (khong tin cot role mot minh: VIP het han -> user). */
export function effectiveRole(user, now = Date.now()) {
  if (!user) return "guest";
  if (isVipActive(user, now)) return "vip";
  return "user";
}

const rowToUser = (r) => r && ({
  id: String(r.id),
  telegram_id: r.telegram_id == null ? null : String(r.telegram_id),
  username: String(r.username || ""),
  role: normalizeRole(r.role || ROLE_USER),
  is_vip: Number(r.is_vip || 0),
  vip_expires_at: r.vip_expires_at == null ? null : Number(r.vip_expires_at),
  theme_config: parseThemeConfig(r.theme_config),
  created_at: Number(r.created_at || 0),
});

const USER_COLUMNS = "id, telegram_id, username, role, is_vip, vip_expires_at, theme_config, created_at";

/** Ban gui ve trinh duyet (khong co telegram_id day du). */
export function publicUser(user) {
  if (!user) return null;
  const vip = isVipActive(user);
  return {
    id: user.id,
    username: user.username,
    telegram: user.telegram_id ? `…${user.telegram_id.slice(-4)}` : null,
    role: effectiveRole(user),
    vip,
    vipExpiresAt: user.vip_expires_at,
    themeConfig: vip ? user.theme_config : null, // theme tuy bien chi ap dung khi VIP con han
  };
}

export async function getUser(id) {
  if (!SHORT_ID_RE.test(String(id || ""))) return null;
  await ensureMemberSchema();
  const r = await db().execute({
    sql: `SELECT ${USER_COLUMNS} FROM users WHERE id = ?`,
    args: [id],
  });
  return rowToUser(r.rows[0]);
}

export async function getUserByTelegram(telegramId) {
  await ensureMemberSchema();
  const r = await db().execute({
    sql: `SELECT ${USER_COLUMNS} FROM users WHERE telegram_id = ?`,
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
              RETURNING ${USER_COLUMNS}`,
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
      return { role: effectiveRole(user), vip, user };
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

/** Server Component (khong co Request): doc quyen tu cookie cua request hien tai. */
export async function accessFromCookies() {
  const { cookies } = await import("next/headers");
  const store = await cookies();
  try {
    return await accessOf({ cookies: store });
  } catch (err) {
    console.error(`[members] access: ${err?.message || err}`);
    return { role: "guest", vip: false, user: null, error: true };
  }
}

/**
 * Du lieu Cloud (Turso) qua /api/sync: CHI 'vip' va 'admin'. Khach / thanh vien thuong -> 403
 * (du lieu cua ho chi nam trong localStorage).
 */
export async function requireCloud(request) {
  const access = await accessOf(request);
  if (access.role === "admin" || access.role === "vip") return { access };
  const msg = access.role === "user"
    ? "Đồng bộ Cloud dành cho VIP – dữ liệu của bạn đang lưu trên trình duyệt này. Nâng cấp tại /pricing."
    : "Đồng bộ Cloud dành cho VIP – đăng nhập và nâng cấp tại /pricing.";
  return { access, denied: deny(403, msg, { role: access.role }) };
}

// ---------------------------------------------------------------------------- theme tuy bien (VIP)
export async function saveThemeConfig(userId, input) {
  const config = input === null ? null : sanitizeThemeConfig(input); // nem ThemeError neu sai
  await ensureMemberSchema();
  await db().execute({
    sql: "UPDATE users SET theme_config = ?, updated_at = ? WHERE id = ?",
    args: [config ? JSON.stringify(config) : null, Date.now(), userId],
  });
  return config;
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

const EMPTY_VAULT = () => Object.fromEntries(TABLE_NAMES.map((n) => [n, []]));

// Thu tu giong client (app/_lib/vault.js): media cu -> moi, bookmark / lich su moi nhat truoc
const VAULT_SORTERS = {
  media_items: (a, b) => a.created_at - b.created_at,
  browser_bookmarks: (a, b) => b.created_at - a.created_at,
  tool_history: (a, b) => b.created_at - a.created_at,
};

function applyVaultOp(tables, op) {
  const list = Array.isArray(tables[op.table]) ? tables[op.table] : [];
  let next;
  if (op.op === "del") next = list.filter((x) => x.id !== op.id);
  else {
    const i = list.findIndex((x) => x.id === op.item.id);
    next = i >= 0 ? list.map((x, j) => (j === i ? op.item : x)) : [...list, op.item];
    next.sort(VAULT_SORTERS[op.table]);
    const { limit } = TABLES[op.table];
    if (next.length > limit) next = op.table === "media_items" ? next.slice(-limit) : next.slice(0, limit);
  }
  return { ...tables, [op.table]: next };
}

/**
 * VIP: ap dung lo thao tac (put / del, da kiem tra bang cleanOps) vao kho Cloud rieng.
 * Doc -> sua -> ghi co dieu kien (updated_at khong doi) de 2 tab cung luc khong ghi de nhau; thu lai 3 lan.
 */
export async function applyUserVaultOps(userId, rawOps) {
  const ops = cleanOps(rawOps); // nem VaultError neu sai
  await ensureMemberSchema();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const r = await db().execute({ sql: "SELECT data, updated_at FROM user_vault WHERE user_id = ?", args: [userId] });
    const row = r.rows[0];
    let tables = EMPTY_VAULT();
    if (row) {
      try {
        tables = { ...tables, ...JSON.parse(String(row.data)) };
      } catch { /* ban ghi hong -> lam lai tu dau */ }
    }
    for (const op of ops) tables = applyVaultOp(tables, op);
    const data = JSON.stringify(tables);
    const size = Buffer.byteLength(data);
    if (size > VAULT_MAX_BYTES) throw new MemberError(413, `Kho Cloud đầy (tối đa ${VAULT_MAX_BYTES / 1024} KB) – xoá bớt mục cũ.`);
    const now = Math.max(Date.now(), Number(row?.updated_at || 0) + 1);
    const w = row
      ? await db().execute({
        sql: "UPDATE user_vault SET data = ?, size = ?, updated_at = ? WHERE user_id = ? AND updated_at = ?",
        args: [data, size, now, userId, Number(row.updated_at)],
      })
      : await db().execute({
        sql: "INSERT INTO user_vault (user_id, data, size, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO NOTHING",
        args: [userId, data, size, now],
      });
    if (w.rowsAffected > 0) return { applied: ops.length, size, updatedAt: now };
  }
  throw new MemberError(409, "Kho Cloud đang được cập nhật ở nơi khác – thử lại.");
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
