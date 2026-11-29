// Ma OTP dang nhap admin (6 chu so, het han 5 phut) - CHI chay phia server.
//  - Turso da cau hinh: luu HASH ma vao bang admin_otp -> khong mat trang thai khi cold start,
//    gioi han 1 ma / 60 giay dung chung MOI instance, toi da 5 lan nhap sai / ma, ma dung 1 lan.
//  - Chua cau hinh Turso HOAC Turso dang loi (sai token, DB bi xoa, mat mang): du phong "challenge" ky HMAC
//    (khong trang thai) + gioi han theo instance, de dang nhap admin khong bao gio bi khoa vi DB.
import "server-only";
import crypto from "node:crypto";
import { db, dbConfigured, ensureAuthSchema } from "./db";
import { CODE_TTL_SECONDS, keyedHash, randomNonce, sign, verify } from "./server";

export const OTP_DIGITS = 6;
export const OTP_COOLDOWN_SECONDS = 60;
export const OTP_MAX_ATTEMPTS = 5;
const KEEP_MS = 24 * 3600 * 1000; // don ban ghi OTP cu hon 1 ngay

export class OtpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

export function newOtp() {
  return String(crypto.randomInt(0, 10 ** OTP_DIGITS)).padStart(OTP_DIGITS, "0");
}

const normalize = (code) => String(code || "").replace(/\D/g, "").slice(0, OTP_DIGITS);
const digest = (id, code) => keyedHash(`otp|${id}|${normalize(code)}`);

function sameDigest(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

const cooldownError = (waitMs) => {
  const wait = Math.max(1, Math.ceil(waitMs / 1000));
  return new OtpError(429, `Vừa gửi mã, thử lại sau ${wait} giây.`, { retryAfter: wait });
};

/**
 * Tao ma moi. Tra { id, code, challenge, store }. `challenge` (ky HMAC, khong chua ma) gui ve trinh duyet
 * de buoc xac nhan biet dang kiem tra ma nao. Nem OtpError(429) neu chua het 60 giay.
 */
export async function issueOtp(ip = "") {
  const now = Date.now();
  const exp = Math.floor(now / 1000) + CODE_TTL_SECONDS;
  const code = newOtp();
  const id = randomNonce();

  if (!dbConfigured()) return issueStateless(id, code, now, exp);
  try {
    return await issueTurso(id, code, now, exp, ip);
  } catch (err) {
    if (err instanceof OtpError) throw err;
    // Turso loi -> van cho admin dang nhap (ma ky HMAC), chi ghi log server
    console.error(`[otp] Turso loi, dung ma khong trang thai: ${dbErrorCode(err)}`);
    return issueStateless(id, code, now, exp);
  }
}

/** Ma loi ngan gon (khong chua secret) de ghi log / hien thi chan doan. */
export function dbErrorCode(err) {
  const code = err?.code || err?.cause?.code || "";
  const msg = String(err?.cause?.message || err?.message || err || "").replace(/(token|Bearer)\S*\s*\S+/gi, "$1 ***");
  return [code, msg.slice(0, 160)].filter(Boolean).join(": ");
}

function issueStateless(id, code, now, exp) {
  const last = globalThis.__atfLastCodeAt || 0;
  if (now - last < OTP_COOLDOWN_SECONDS * 1000) throw cooldownError(OTP_COOLDOWN_SECONDS * 1000 - (now - last));
  globalThis.__atfLastCodeAt = now;
  return { id, code, store: "stateless", challenge: sign({ t: "challenge", n: id, d: digest(id, code), exp }) };
}

// Che do khong trang thai: dem lan thu + ma da dung theo instance (Map nho, tu don khi het han)
const statelessTries = (globalThis.__atfOtpTries ??= new Map());

function consumeStateless(ch, code) {
  const now = Date.now();
  for (const [k, v] of statelessTries) if (v.exp * 1000 < now) statelessTries.delete(k);
  const entry = statelessTries.get(ch.n) || { tries: 0, used: false, exp: ch.exp };
  if (entry.used) throw new OtpError(401, "Mã đã được dùng.");
  if (entry.tries >= OTP_MAX_ATTEMPTS) throw new OtpError(429, `Nhập sai quá ${OTP_MAX_ATTEMPTS} lần – hãy yêu cầu mã mới.`);
  entry.tries += 1;
  statelessTries.set(ch.n, entry);
  if (!sameDigest(digest(ch.n, code), ch.d)) {
    const left = OTP_MAX_ATTEMPTS - entry.tries;
    throw new OtpError(401, left ? `Mã không đúng (còn ${left} lần thử).` : `Mã không đúng – đã hết ${OTP_MAX_ATTEMPTS} lần thử, hãy yêu cầu mã mới.`);
  }
  entry.used = true;
  return true;
}

async function issueTurso(id, code, now, exp, ip) {
  await ensureAuthSchema();
  // Chen CO DIEU KIEN trong 1 cau lenh (nguyen tu): 2 request dong thoi khong the cung qua gioi han 60 giay
  const inserted = await db().execute({
    sql: `INSERT INTO admin_otp (id, code_hash, created_at, expires_at, attempts, used_at, ip)
          SELECT ?, ?, ?, ?, 0, NULL, ?
          WHERE NOT EXISTS (SELECT 1 FROM admin_otp WHERE created_at > ?)`,
    args: [id, digest(id, code), now, exp * 1000, String(ip).slice(0, 64), now - OTP_COOLDOWN_SECONDS * 1000],
  });
  if (!inserted.rowsAffected) {
    const last = await db().execute("SELECT MAX(created_at) AS t FROM admin_otp");
    throw cooldownError(OTP_COOLDOWN_SECONDS * 1000 - (now - Number(last.rows[0]?.t || now)));
  }
  // Ma moi thay the moi ma cu chua dung; don ban ghi qua 1 ngay
  await db().batch([
    { sql: "UPDATE admin_otp SET used_at = ? WHERE used_at IS NULL AND id <> ?", args: [now, id] },
    { sql: "DELETE FROM admin_otp WHERE created_at < ?", args: [now - KEEP_MS] },
  ], "write");
  return { id, code, store: "turso", challenge: sign({ t: "otp", i: id, exp }) };
}

/** Gui Telegram that bai -> huy ma vua tao de nguoi dung bam gui lai ngay (khong phai cho 60 giay). */
export async function revokeOtp(issued) {
  if (issued?.store === "turso") {
    await db().execute({ sql: "DELETE FROM admin_otp WHERE id = ?", args: [issued.id] }).catch(() => {});
  } else {
    globalThis.__atfLastCodeAt = 0;
  }
}

/** Kiem tra ma. Thanh cong -> tra true (ma bi danh dau da dung). That bai -> nem OtpError. */
export async function consumeOtp(challengeToken, code) {
  const ch = verify(challengeToken);
  if (!ch || (ch.t !== "otp" && ch.t !== "challenge")) throw new OtpError(401, "Mã đã hết hạn, hãy yêu cầu mã mới.");
  if (normalize(code).length !== OTP_DIGITS) throw new OtpError(400, `Mã gồm ${OTP_DIGITS} chữ số.`);

  if (ch.t === "challenge") return consumeStateless(ch, code);

  if (!dbConfigured()) throw new OtpError(503, "Server mất cấu hình Turso – hãy yêu cầu mã mới.");
  await ensureAuthSchema();
  const now = Date.now();
  // Tru 1 luot thu TRUOC khi so sanh (nguyen tu) -> doan song song cung khong vuot qua 5 lan
  const slot = await db().execute({
    sql: "UPDATE admin_otp SET attempts = attempts + 1 WHERE id = ? AND used_at IS NULL AND expires_at > ? AND attempts < ?",
    args: [ch.i, now, OTP_MAX_ATTEMPTS],
  });
  if (!slot.rowsAffected) {
    const row = (await db().execute({ sql: "SELECT expires_at, attempts, used_at FROM admin_otp WHERE id = ?", args: [ch.i] })).rows[0];
    if (!row || row.used_at != null) throw new OtpError(401, "Mã đã được dùng hoặc đã bị thay bằng mã mới.");
    if (Number(row.expires_at) <= now) throw new OtpError(401, "Mã đã hết hạn, hãy yêu cầu mã mới.");
    throw new OtpError(429, `Nhập sai quá ${OTP_MAX_ATTEMPTS} lần – hãy yêu cầu mã mới.`);
  }
  const row = (await db().execute({ sql: "SELECT code_hash, attempts FROM admin_otp WHERE id = ?", args: [ch.i] })).rows[0];
  if (!row || !sameDigest(digest(ch.i, code), row.code_hash)) {
    const left = Math.max(0, OTP_MAX_ATTEMPTS - Number(row?.attempts || OTP_MAX_ATTEMPTS));
    throw new OtpError(401, left ? `Mã không đúng (còn ${left} lần thử).` : `Mã không đúng – đã hết ${OTP_MAX_ATTEMPTS} lần thử, hãy yêu cầu mã mới.`);
  }
  // Danh dau da dung (chi 1 request thang neu gui trung)
  const used = await db().execute({ sql: "UPDATE admin_otp SET used_at = ? WHERE id = ? AND used_at IS NULL", args: [now, ch.i] });
  if (!used.rowsAffected) throw new OtpError(401, "Mã đã được dùng.");
  return true;
}
