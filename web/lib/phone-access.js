// Quyen dung Cloud Android bang MA RIENG (ngoai admin). CHI chay phia server.
//  - Admin dat ma trong bien moi truong PHONE_ACCESS_CODE (>= 8 ky tu; trong = chi admin dung duoc).
//  - Nguoi nhap dung ma (POST /api/phone/access) nhan cookie HttpOnly ky HMAC: { gid ngau nhien, dau van tay ma, exp }.
//    Doi ma -> dau van tay khac -> moi cookie cu het hieu luc ngay.
//  - Them: ma do admin tao tren web (lib/phone-codes, Turso) -> cookie mang cid; thu hoi / het han ma = mat quyen.
//  - So sanh ma hang so thoi gian (bam truoc khi so), gioi han so lan thu theo IP + toan instance
//    (them lop rate limit cua middleware o tang edge).
import "server-only";
import crypto from "node:crypto";
import { cookieOptions, keyedHash, sign, verify } from "./server";
import { throttle } from "./throttle";
import { phoneCodeActive, phoneCodesEnabled } from "./phone-codes";

export const PHONE_COOKIE = "atf_phone";
export const PHONE_GRANT_DAYS = 30;
const MIN_CODE = 8;

const rawCode = () => String(process.env.PHONE_ACCESS_CODE || "").trim();
/** Admin da dat ma chung (env) hop le chua. */
export const phoneCodeConfigured = () => rawCode().length >= MIN_CODE;
/** Co cach nao de nguoi khong phai admin nhap ma khong (ma chung env hoac ma admin tao tren web). */
export const phoneAccessAvailable = () => phoneCodeConfigured() || phoneCodesEnabled();

const normalize = (s) => String(s ?? "").trim().slice(0, 128);
const fingerprint = () => keyedHash(`phone-code|${rawCode()}`).slice(0, 16);

/** So khop ma (hang so thoi gian, khong lo do dai). */
export function codeMatches(input) {
  if (!phoneCodeConfigured()) return false;
  const a = crypto.createHash("sha256").update(`pc|${normalize(input)}`).digest();
  const b = crypto.createHash("sha256").update(`pc|${rawCode()}`).digest();
  return crypto.timingSafeEqual(a, b);
}

/** Gioi han thu ma: 5 lan / 15 phut / IP va 40 lan / 15 phut / instance. Tra { ok, retryAfter }. */
export function codeAttempt(ip) {
  const per = throttle(`phone-code:${ip || "?"}`, 5, 15 * 60_000);
  if (!per.ok) return per;
  return throttle("phone-code:*", 40, 15 * 60_000);
}

/**
 * Ma quyen moi (sau khi nhap dung ma). Ma chung env -> { fp } (doi ma = het hieu luc).
 * Ma admin tao -> { cid, codeExp }: cookie khong song lau hon ma. Tra { gid, token, maxAge (giay) }.
 */
export function issueGrant(now = Date.now(), dbCode = null) {
  const gid = crypto.randomBytes(12).toString("base64url");
  const cap = Math.floor(now / 1000) + PHONE_GRANT_DAYS * 86_400;
  const exp = dbCode ? Math.min(cap, Math.floor(dbCode.expiresAt / 1000)) : cap;
  const claims = dbCode ? { k: "phone", gid, cid: dbCode.id, exp } : { k: "phone", gid, fp: fingerprint(), exp };
  return { gid, token: sign(claims), maxAge: Math.max(60, exp - Math.floor(now / 1000)) };
}

export function setGrantCookie(response, token, maxAge = PHONE_GRANT_DAYS * 86_400) {
  response.cookies.set(PHONE_COOKIE, token, cookieOptions(maxAge));
}

export function clearGrantCookie(response) {
  response.cookies.set(PHONE_COOKIE, "", cookieOptions(0));
}

function grantClaims(request) {
  const token = request?.cookies?.get?.(PHONE_COOKIE)?.value;
  if (!token) return null;
  let p = null;
  try {
    p = verify(token);
  } catch {
    return null;
  }
  return p && p.k === "phone" && typeof p.gid === "string" ? p : null;
}

/** gid cua cookie quyen MA CHUNG (env) hop le (dung ma hien tai, chua het han) hoac null. Dong bo, khong goi DB. */
export function phoneGrantOf(request) {
  if (!phoneCodeConfigured()) return null;
  const p = grantClaims(request);
  if (!p || p.cid || p.fp !== fingerprint()) return null;
  return p.gid;
}

/**
 * gid cua cookie quyen bat ky (ma chung env HOAC ma admin tao con hieu luc) hoac null.
 * Ma admin tao: kiem Turso (cache ngan) -> loi Turso NEM ra (route tra 503, khong mo khoa nham).
 */
export async function phoneGrantAsync(request) {
  const p = grantClaims(request);
  if (!p) return null;
  if (!p.cid) return phoneGrantOf(request);
  if (typeof p.cid !== "string" || !(await phoneCodeActive(p.cid))) return null;
  return p.gid;
}
