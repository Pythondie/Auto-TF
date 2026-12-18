// Ma truy cap Cloud Android do ADMIN TAO NGAY TREN WEB (luu Turso) - bo sung cho ma chung PHONE_ACCESS_CODE.
//  - Moi ma: ghi chu (dua cho ai), han dung, so trinh duyet toi da duoc nhap, co the THU HOI bat cu luc nao.
//  - Chi luu HASH (HMAC) cua ma, khong luu ma that -> lo DB cung khong lo ma. Ma chi hien 1 lan khi tao.
//  - Nhap ma: tang luot dung NGUYEN TU (UPDATE ... WHERE uses < max_uses) -> khong vuot so luot khi nhap dong thoi.
//  - Cookie quyen mang id ma (cid): moi request Cloud kiem lai ma con hieu luc (cache 20 giay / instance).
import "server-only";
import crypto from "node:crypto";
import { db, dbConfigured } from "./db";
import { keyedHash } from "./server";

// Bo 0/O/1/I de doc qua dien thoai khong nham. 12 ky tu x 5 bit = 60 bit ngau nhien.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LEN = 12;
export const MAX_CODES = 200; // tong so ma luu (ke ca da thu hoi / het han)
export const CODE_LIMITS = Object.freeze({ minDays: 1, maxDays: 365, minUses: 1, maxUses: 100, label: 60 });
const DAY_MS = 86_400_000;
const CACHE_MS = 20_000;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS phone_codes (
    id TEXT PRIMARY KEY,
    code_hash TEXT NOT NULL UNIQUE,
    label TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    max_uses INTEGER NOT NULL DEFAULT 1,
    uses INTEGER NOT NULL DEFAULT 0,
    revoked_at INTEGER,
    last_used_at INTEGER
  )`,
  "CREATE INDEX IF NOT EXISTS idx_phone_codes_created ON phone_codes (created_at)",
];
let schemaReady = null;
function ensurePhoneCodeSchema() {
  schemaReady ??= db().batch(SCHEMA, "write").catch((err) => {
    schemaReady = null;
    throw err;
  });
  return schemaReady;
}

export class PhoneCodeError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** Ma do admin tao chi dung duoc khi co Turso. */
export const phoneCodesEnabled = () => dbConfigured();

/** Chuan hoa ma nguoi dung go: bo khoang trang / gach, viet hoa. Tra "" neu sai dinh dang. */
export function normalizeDbCode(input) {
  const s = String(input ?? "").toUpperCase().replace(/[\s-]+/g, "").slice(0, 64);
  if (s.length !== CODE_LEN) return "";
  for (const ch of s) if (!ALPHABET.includes(ch)) return "";
  return s;
}

const hashOf = (normalized) => keyedHash(`phone-dbcode|${normalized}`);
const formatCode = (s) => s.match(/.{1,4}/g).join("-");

function randomCode() {
  const bytes = crypto.randomBytes(CODE_LEN);
  let out = "";
  for (const b of bytes) out += ALPHABET[b & 31];
  return out;
}

const clampInt = (v, lo, hi, dflt) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
};
const cleanLabel = (s) => String(s ?? "").replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, CODE_LIMITS.label);

const rowToCode = (r, now = Date.now()) => {
  const item = {
    id: String(r.id),
    label: String(r.label || ""),
    createdAt: Number(r.created_at),
    expiresAt: Number(r.expires_at),
    maxUses: Number(r.max_uses),
    uses: Number(r.uses),
    revokedAt: r.revoked_at == null ? null : Number(r.revoked_at),
    lastUsedAt: r.last_used_at == null ? null : Number(r.last_used_at),
  };
  item.status = item.revokedAt ? "revoked" : item.expiresAt <= now ? "expired" : item.uses >= item.maxUses ? "used_up" : "active";
  return item;
};

// ---------------------------------------------------------------------------- admin
/** Tao ma moi. Tra { code (hien 1 lan), item }. */
export async function createPhoneCode({ label, days, maxUses } = {}, now = Date.now()) {
  await ensurePhoneCodeSchema();
  const total = await db().execute("SELECT COUNT(*) AS n FROM phone_codes");
  if (Number(total.rows[0]?.n || 0) >= MAX_CODES) {
    // Don ma da het hieu luc lau nhat truoc khi bao day
    await db().execute({
      sql: `DELETE FROM phone_codes WHERE id IN (SELECT id FROM phone_codes WHERE revoked_at IS NOT NULL OR expires_at <= ? OR uses >= max_uses
            ORDER BY created_at LIMIT 20)`,
      args: [now],
    });
    const again = await db().execute("SELECT COUNT(*) AS n FROM phone_codes");
    if (Number(again.rows[0]?.n || 0) >= MAX_CODES) throw new PhoneCodeError(409, `Đã có ${MAX_CODES} mã còn hiệu lực – thu hồi bớt rồi tạo lại.`, "too_many_codes");
  }
  const d = clampInt(days, CODE_LIMITS.minDays, CODE_LIMITS.maxDays, 7);
  const u = clampInt(maxUses, CODE_LIMITS.minUses, CODE_LIMITS.maxUses, 1);
  const raw = randomCode();
  const id = crypto.randomBytes(8).toString("base64url");
  await db().execute({
    sql: "INSERT INTO phone_codes (id, code_hash, label, created_at, expires_at, max_uses, uses) VALUES (?, ?, ?, ?, ?, ?, 0)",
    args: [id, hashOf(raw), cleanLabel(label), now, now + d * DAY_MS, u],
  });
  return { code: formatCode(raw), item: rowToCode({ id, label: cleanLabel(label), created_at: now, expires_at: now + d * DAY_MS, max_uses: u, uses: 0 }, now) };
}

/** Danh sach ma (moi nhat truoc) - khong bao gio co ma that. */
export async function listPhoneCodes(now = Date.now()) {
  await ensurePhoneCodeSchema();
  const r = await db().execute({ sql: "SELECT * FROM phone_codes ORDER BY created_at DESC LIMIT ?", args: [MAX_CODES] });
  return r.rows.map((row) => rowToCode(row, now));
}

/** Thu hoi: moi trinh duyet da nhap ma nay mat quyen (toi da ~20 giay o instance khac). */
export async function revokePhoneCode(id, now = Date.now()) {
  if (typeof id !== "string" || !/^[\w-]{6,24}$/.test(id)) throw new PhoneCodeError(400, "Mã không hợp lệ.", "bad_request");
  await ensurePhoneCodeSchema();
  const r = await db().execute({ sql: "UPDATE phone_codes SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL", args: [now, id] });
  activeCache.delete(id);
  if (!r.rowsAffected) {
    const exists = await db().execute({ sql: "SELECT id FROM phone_codes WHERE id = ?", args: [id] });
    if (!exists.rows.length) throw new PhoneCodeError(404, "Không tìm thấy mã.", "not_found");
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------- nguoi dung
/**
 * Nhap ma: dung + con hieu luc + con luot -> { id, label, expiresAt } (da tru 1 luot). Sai / het -> null.
 * Khong phan biet "sai" voi "het luot" khi tra ve -> khong lo ma nao ton tai.
 */
export async function redeemPhoneCode(input, now = Date.now()) {
  const normalized = normalizeDbCode(input);
  if (!normalized || !phoneCodesEnabled()) return null;
  await ensurePhoneCodeSchema();
  const r = await db().execute({
    sql: `UPDATE phone_codes SET uses = uses + 1, last_used_at = ?
          WHERE code_hash = ? AND revoked_at IS NULL AND expires_at > ? AND uses < max_uses
          RETURNING id, label, expires_at`,
    args: [now, hashOf(normalized), now],
  });
  const row = r.rows[0];
  if (!row) return null;
  activeCache.delete(String(row.id));
  return { id: String(row.id), label: String(row.label || ""), expiresAt: Number(row.expires_at) };
}

const activeCache = new Map(); // id -> { active, at }
/** Ma (theo id) con hieu luc khong: chua thu hoi + chua het han. Het luot KHONG tuoc quyen nguoi da nhap. */
export async function phoneCodeActive(id, now = Date.now()) {
  if (typeof id !== "string" || !id || !phoneCodesEnabled()) return false;
  const hit = activeCache.get(id);
  if (hit && now - hit.at < CACHE_MS) return hit.active;
  await ensurePhoneCodeSchema();
  const r = await db().execute({ sql: "SELECT revoked_at, expires_at FROM phone_codes WHERE id = ?", args: [id] });
  const row = r.rows[0];
  const active = Boolean(row) && row.revoked_at == null && Number(row.expires_at) > now;
  activeCache.set(id, { active, at: now });
  if (activeCache.size > 500) activeCache.delete(activeCache.keys().next().value);
  return active;
}
