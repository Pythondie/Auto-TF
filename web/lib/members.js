// Thanh vien (dang ky bang Telegram, ADMIN DUYET) + quyen truy cap: guest / user / admin.
// CHI chay phia server. Du lieu nam tren Turso:
//   users      (id, telegram_id, username, status: pending|approved|rejected, theme_config JSON)
//              cot role / is_vip / vip_expires_at con lai tu ban VIP cu - KHONG con duoc doc.
//   tg_login   lien ket "trinh duyet <-> tai khoan Telegram" qua deep link t.me/<bot>?start=<token>
//   user_vault kho Cloud cua thanh vien DA DUYET (du lieu localStorage: phim / bookmark / lich su)
// Moi tinh nang deu mo cho tat ca; tai khoan chi can de LUU DU LIEU len Cloud -> phai duoc admin duyet.
import "server-only";
import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { db, dbConfigured } from "./db";
import { parseThemeConfig, sanitizeThemeConfig } from "./theme";
import { TABLES, TABLE_NAMES, cleanOps } from "./vault-schema";
import { ROLE_ADMIN, ROLE_USER, SESSION_COOKIE, SESSION_DAYS, activeSession, cookieOptions, sessionClaims, sign, verify } from "./server";

export const LOGIN_TTL_SECONDS = 600;
const DAY_MS = 86_400_000;
const NO_STORE = { "Cache-Control": "no-store" };

/** Quyen hieu luc. Admin dang nhap bang OTP Telegram (cookie phien), khach khong co ban ghi. */
export const ROLES = Object.freeze(["guest", "user", "admin"]);
/** Trang thai dang ky (cot users.status). */
export const STATUSES = Object.freeze(["pending", "approved", "rejected"]);
export const normalizeStatus = (s) => (STATUSES.includes(String(s)) ? String(s) : "pending");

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
  // Phong xem phim chung: host (thanh vien da duyet / admin) day vi tri phat, nguoi xem (da dang nhap) hoi 5 giay / lan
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
  // Dang nhap Telegram co "khop ma so" (chong lua gui link dang nhap ho)
  "ALTER TABLE tg_login ADD COLUMN match_code TEXT",
  "ALTER TABLE tg_login ADD COLUMN req_info TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE tg_login ADD COLUMN pending_tg TEXT",
  "ALTER TABLE tg_login ADD COLUMN outcome TEXT",
  // Dang ky can admin duyet. Moi tai khoan da ton tai (ke ca VIP cu) nhan 'pending' -> cho duyet lai.
  "ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'pending'",
  "ALTER TABLE users ADD COLUMN status_at INTEGER",
  "ALTER TABLE users ADD COLUMN status_by TEXT",
  "ALTER TABLE users ADD COLUMN reg_notified_at INTEGER",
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
/** Tai khoan da duoc admin duyet (duoc luu du lieu len Cloud). */
export const isApproved = (user) => Boolean(user) && user.status === "approved";

const rowToUser = (r) => r && ({
  id: String(r.id),
  telegram_id: r.telegram_id == null ? null : String(r.telegram_id),
  username: String(r.username || ""),
  status: normalizeStatus(r.status),
  status_at: r.status_at == null ? null : Number(r.status_at),
  reg_notified_at: r.reg_notified_at == null ? null : Number(r.reg_notified_at),
  theme_config: parseThemeConfig(r.theme_config),
  created_at: Number(r.created_at || 0),
});

const USER_COLUMNS = "id, telegram_id, username, status, status_at, reg_notified_at, theme_config, created_at";

/** Ban gui ve trinh duyet (khong co telegram_id day du). */
export function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    telegram: user.telegram_id ? `…${user.telegram_id.slice(-4)}` : null,
    status: user.status,
    approved: isApproved(user),
    themeConfig: isApproved(user) ? user.theme_config : null, // theme luu tren Cloud chi khi da duyet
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

/** Tao (lan dau, trang thai 'pending' - cho admin duyet) hoac cap nhat username cua thanh vien theo telegram_id. */
export async function upsertTelegramUser(telegramId, username) {
  await ensureMemberSchema();
  const now = Date.now();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const r = await db().execute({
        sql: `INSERT INTO users (id, telegram_id, username, role, is_vip, vip_expires_at, status, created_at, updated_at)
              VALUES (?, ?, ?, 'user', 0, NULL, 'pending', ?, ?)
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

// ---------------------------------------------------------------------------- duyet dang ky
/** Gui lai yeu cau duyet cho admin toi da 1 lan / 24 gio / tai khoan (dang nhap lai nhieu lan khong spam admin). */
export const REG_RENOTIFY_MS = DAY_MS;

/**
 * Danh dau "da bao admin" mot cach nguyen tu: true = request nay duoc quyen gui tin cho admin.
 * Chi tai khoan 'pending' va chua bao trong 24 gio qua.
 */
export async function claimRegistrationNotice(userId, now = Date.now()) {
  if (!SHORT_ID_RE.test(String(userId || ""))) return false;
  await ensureMemberSchema();
  const r = await db().execute({
    sql: `UPDATE users SET reg_notified_at = ?
          WHERE id = ? AND status = 'pending' AND (reg_notified_at IS NULL OR reg_notified_at < ?)`,
    args: [now, userId, now - REG_RENOTIFY_MS],
  });
  return r.rowsAffected > 0;
}

/** Tra lai quyen gui thong bao (gui Telegram that bai) -> lan dang nhap sau thu lai. */
export async function releaseRegistrationNotice(userId) {
  if (!SHORT_ID_RE.test(String(userId || ""))) return;
  await ensureMemberSchema();
  await db().execute({ sql: "UPDATE users SET reg_notified_at = NULL WHERE id = ? AND status = 'pending'", args: [userId] });
}

/**
 * Admin duyet / tu choi / thu hoi (nut Telegram). Tra { user, changed } hoac null (khong co tai khoan).
 * Bam lai cung quyet dinh -> changed = false (khong nhan tin trung cho thanh vien).
 */
export async function decideRegistration(userId, approve, by = "admin") {
  if (!SHORT_ID_RE.test(String(userId || ""))) return null;
  await ensureMemberSchema();
  const status = approve ? "approved" : "rejected";
  const now = Date.now();
  const r = await db().execute({
    sql: `UPDATE users SET status = ?, status_at = ?, status_by = ?, updated_at = ? WHERE id = ? AND status <> ?
          RETURNING ${USER_COLUMNS}`,
    args: [status, now, String(by).slice(0, 64), now, userId, status],
  });
  if (r.rows[0]) return { user: rowToUser(r.rows[0]), changed: true };
  const user = await getUser(userId);
  return user ? { user, changed: false } : null;
}

/** So lieu cho trang He thong: tong / da duyet / cho duyet. */
export async function memberStats() {
  await ensureMemberSchema();
  const row = (await db().execute(`SELECT COUNT(*) AS users,
    SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approved,
    SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending FROM users`)).rows[0] || {};
  return { users: Number(row.users || 0), approved: Number(row.approved || 0), pending: Number(row.pending || 0) };
}

// ---------------------------------------------------------------------------- session / quyen
/** Cookie phien thanh vien (HttpOnly, SameSite=Strict). Trang thai duyet luon doc lai tu Turso (khong luu trong cookie). */
export function setMemberSession(response, user, request) {
  const maxAge = SESSION_DAYS * 86400;
  response.cookies.set(SESSION_COOKIE, sign({ t: "session", role: ROLE_USER, uid: user.id, ...sessionClaims(request, maxAge) }), cookieOptions(maxAge));
}

/**
 * Quyen cua request: { role, approved, user }
 *  - admin : cookie phien admin (OTP Telegram) -> toan quyen
 *  - user  : thanh vien da dang nhap Telegram (approved = da duoc admin duyet -> luu Cloud)
 *  - guest : khach (du lieu chi luu localStorage)
 */
export async function accessOf(request) {
  const s = await activeSession(request); // chu ky + han + ho trinh duyet + chua bi thu hoi
  if (s?.role === ROLE_ADMIN) return { role: "admin", approved: true, user: null };
  if (s?.role === ROLE_USER && s.uid && dbConfigured()) {
    const user = await getUser(s.uid);
    if (user) return { role: "user", approved: isApproved(user), user };
  }
  return { role: "guest", approved: false, user: null };
}

const deny = (status, error, extra = {}) => NextResponse.json({ error, ...extra }, { status, headers: NO_STORE });

/** Route chi cho thanh vien da dang nhap (moi trang thai). Tra { access } hoac { denied: NextResponse }. */
export async function requireMember(request) {
  const access = await accessOf(request);
  if (!access.user) return { access, denied: deny(401, "Cần đăng nhập bằng Telegram (trang /tai-khoan).", { role: access.role }) };
  return { access };
}

/** Thong bao cho thanh vien chua duoc duyet (dung chung route + giao dien). */
export const notApprovedMessage = (user) => (user?.status === "rejected"
  ? "Tài khoản của bạn chưa được admin duyệt – dữ liệu vẫn lưu trên trình duyệt này."
  : "Tài khoản đang chờ admin duyệt – sau khi duyệt mới lưu được dữ liệu lên Cloud. Dữ liệu vẫn lưu trên trình duyệt này.");

/** Route chi cho thanh vien DA DUYET (luu du lieu len Cloud). Admin khong co ban ghi users -> khong dung kho rieng. */
export async function requireApproved(request) {
  const { access, denied } = await requireMember(request);
  if (denied) return { access, denied };
  if (!access.approved) return { access, denied: deny(403, notApprovedMessage(access.user), { role: access.role, status: access.user.status }) };
  return { access };
}

/** Server Component (khong co Request): doc quyen tu cookie cua request hien tai. */
export async function accessFromCookies() {
  const { cookies, headers } = await import("next/headers");
  const store = await cookies();
  try {
    return await accessOf({ cookies: store, headers: await headers() });
  } catch (err) {
    console.error(`[members] access: ${err?.message || err}`);
    return { role: "guest", approved: false, user: null, error: true };
  }
}

/**
 * Du lieu Cloud (Turso) qua /api/sync: admin + thanh vien DA DUYET. Khach / chua duyet -> 403
 * (du lieu cua ho chi nam trong localStorage).
 */
export async function requireCloud(request) {
  const access = await accessOf(request);
  if (access.role === "admin" || access.approved) return { access };
  const msg = access.user ? notApprovedMessage(access.user) : "Lưu dữ liệu lên Cloud cần tài khoản được admin duyệt – đăng ký tại /tai-khoan.";
  return { access, denied: deny(403, msg, { role: access.role }) };
}

// ---------------------------------------------------------------------------- theme tuy bien (luu Cloud: thanh vien da duyet)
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
const REF_RE = /^[a-f0-9]{32}$/;
const hashToken = (token) => crypto.createHash("sha256").update(`tg-login|${token}`).digest("hex");
const LOGIN_GLOBAL_CAP = 300; // so link dang nhap toi da / 10 phut (chong spam lam day bang)

/** "Chrome · Windows" tu User-Agent (chi de nguoi dung nhan ra thiet bi cua minh). */
export function describeDevice(ua) {
  const s = String(ua || "");
  const browser = /Edg(e|A|iOS)?\//.test(s) ? "Edge" : /OPR\/|Opera/.test(s) ? "Opera" : /SamsungBrowser/.test(s) ? "Samsung Internet"
    : /CriOS|Chrome\//.test(s) ? "Chrome" : /FxiOS|Firefox\//.test(s) ? "Firefox" : /Safari\//.test(s) ? "Safari" : "Trình duyệt lạ";
  const os = /Windows/.test(s) ? "Windows" : /iPhone/.test(s) ? "iPhone" : /iPad/.test(s) ? "iPad" : /Android/.test(s) ? "Android"
    : /Mac OS X|Macintosh/.test(s) ? "macOS" : /CrOS/.test(s) ? "ChromeOS" : /Linux/.test(s) ? "Linux" : "không rõ";
  return `${browser} · ${os}`;
}

/** IP rut gon cho tin nhan xac nhan: 113.161.x.x / 2001:ee0:… (du nhan ra mang, khong lo IP day du). */
export function maskIp(ip) {
  const s = String(ip || "").trim();
  const v4 = /^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(s);
  if (v4) return `${v4[1]}.${v4[2]}.x.x`;
  if (s.includes(":")) return `${s.split(":").slice(0, 3).join(":")}:…`;
  return "không rõ";
}

const twoDigits = () => String(crypto.randomInt(10, 100));

/**
 * Tao link dang nhap: token ngau nhien nam trong link t.me/<bot>?start=<token> (bot nhan qua webhook),
 * Turso chi luu HASH. Trinh duyet giu "challenge" (ky HMAC, gan voi hash) -> chi trinh duyet da tao link
 * moi doi duoc ra phien dang nhap.
 * Chong "lua gui link dang nhap ho" (ke gian tao link roi du nan nhan bam Start -> trinh duyet ke gian vao tai
 * khoan nan nhan): trinh duyet hien MA SO 2 chu so, bot hoi nan nhan chon dung ma do (kem thiet bi / IP / gio tao
 * link). Nan nhan khong thay ma tren trinh duyet cua ke gian -> chon sai / bam "Khong phai toi" -> link bi huy.
 * @param {{ ip?: string, ua?: string }} meta
 */
export async function createLoginToken(meta = {}) {
  await ensureMemberSchema();
  const now = Date.now();
  const recent = await db().execute({ sql: "SELECT COUNT(*) AS n FROM tg_login WHERE created_at > ?", args: [now - LOGIN_TTL_SECONDS * 1000] });
  if (Number(recent.rows[0]?.n || 0) >= LOGIN_GLOBAL_CAP) throw new MemberError(429, "Hệ thống đang bận – thử lại sau ít phút.");
  const token = crypto.randomBytes(24).toString("base64url");
  const id = hashToken(token);
  const exp = now + LOGIN_TTL_SECONDS * 1000;
  const match = twoDigits();
  const info = JSON.stringify({ device: describeDevice(meta.ua), ip: maskIp(meta.ip), at: now });
  await db().batch([
    { sql: "INSERT INTO tg_login (id, created_at, expires_at, match_code, req_info) VALUES (?, ?, ?, ?, ?)", args: [id, now, exp, match, info] },
    { sql: "DELETE FROM tg_login WHERE created_at < ?", args: [now - DAY_MS] },
  ], "write");
  return { token, match, challenge: sign({ t: "tglogin", h: id, exp: Math.floor(exp / 1000) }) };
}

/**
 * Webhook: nguoi dung bam Start voi token -> CHUA dang nhap; tra thong tin de bot hoi xac nhan bang ma so.
 * Chi nguoi bam Start dau tien (pending_tg) moi xac nhan duoc. null = link het han / da dung / sai.
 * @returns {Promise<null | { ref: string, choices: string[], info: { device, ip, at }, legacy: boolean }>}
 */
export async function beginLoginConfirm(token, from) {
  if (!TOKEN_RE.test(String(token || "")) || !from?.id) return null;
  await ensureMemberSchema();
  const now = Date.now();
  const id = hashToken(token);
  const r = await db().execute({
    sql: `UPDATE tg_login SET pending_tg = ?
          WHERE id = ? AND telegram_id IS NULL AND used_at IS NULL AND expires_at > ? AND (pending_tg IS NULL OR pending_tg = ?)`,
    args: [String(from.id), id, now, String(from.id)],
  });
  if (!r.rowsAffected) return null;
  const row = (await db().execute({ sql: "SELECT match_code, req_info FROM tg_login WHERE id = ?", args: [id] })).rows[0] || {};
  let info = {};
  try {
    info = JSON.parse(String(row.req_info || "{}"));
  } catch { /* ban ghi cu */ }
  const match = row.match_code ? String(row.match_code) : "";
  const choices = new Set(match ? [match] : []);
  while (match && choices.size < 3) choices.add(twoDigits());
  const list = [...choices];
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return { ref: id.slice(0, 32), choices: list, info, legacy: !match };
}

/**
 * Webhook: nguoi dung bam 1 nut trong tin xac nhan. pick = "dd" (ma so) | "x" (Khong phai toi) | "ok" (link cu, khong ma).
 * Dung ma -> gan tai khoan Telegram vao link (trinh duyet se dang nhap). Sai ma / tu choi -> HUY link ngay (1 lan chon).
 * @returns {Promise<"ok" | "mismatch" | "denied" | "expired">}
 */
export async function finishLoginConfirm(ref, pick, from) {
  if (!REF_RE.test(String(ref || "")) || !from?.id) return "expired";
  await ensureMemberSchema();
  const now = Date.now();
  const row = (await db().execute({
    sql: `SELECT id, match_code FROM tg_login
          WHERE substr(id, 1, 32) = ? AND pending_tg = ? AND telegram_id IS NULL AND used_at IS NULL AND expires_at > ?`,
    args: [ref, String(from.id), now],
  })).rows[0];
  if (!row) return "expired";
  const match = row.match_code == null ? "" : String(row.match_code);
  const good = pick !== "x" && (match ? pick === match : pick === "ok");
  if (good) {
    const r = await db().execute({
      sql: `UPDATE tg_login SET telegram_id = ?, username = ?, linked_at = ?, outcome = 'ok'
            WHERE id = ? AND telegram_id IS NULL AND used_at IS NULL AND expires_at > ?`,
      args: [String(from.id), String(from.username || from.first_name || "").slice(0, 64), now, row.id, now],
    });
    return r.rowsAffected ? "ok" : "expired";
  }
  const outcome = pick === "x" ? "denied" : "mismatch";
  await db().execute({ sql: "UPDATE tg_login SET used_at = ?, outcome = ? WHERE id = ? AND used_at IS NULL", args: [now, outcome, row.id] });
  return outcome;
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
    const cur = (await db().execute({ sql: "SELECT telegram_id, used_at, expires_at, outcome FROM tg_login WHERE id = ?", args: [ch.h] })).rows[0];
    if (cur && (cur.outcome === "denied" || cur.outcome === "mismatch")) {
      throw new MemberError(410, cur.outcome === "denied"
        ? "Đăng nhập bị từ chối trong Telegram (“Không phải tôi”) – link đã bị huỷ."
        : "Chọn sai mã số trong Telegram – link đã bị huỷ để bảo vệ tài khoản. Tạo link mới nếu đó là bạn.");
    }
    if (!cur || cur.used_at != null || Number(cur.expires_at) <= now) throw new MemberError(410, "Link đăng nhập đã hết hạn hoặc đã dùng – tạo link mới.");
    return { status: "pending" };
  }
  const user = await upsertTelegramUser(row.telegram_id, row.username);
  return { status: "done", user };
}

// ---------------------------------------------------------------------------- kho Cloud cua thanh vien da duyet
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
 * Thanh vien da duyet: ap dung lo thao tac (put / del, da kiem tra bang cleanOps) vao kho Cloud rieng.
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
