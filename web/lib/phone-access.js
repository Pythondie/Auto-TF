// Quyen dung Cloud Android bang MA RIENG (ngoai admin). CHI chay phia server.
//  - Admin dat ma trong bien moi truong PHONE_ACCESS_CODE (>= 8 ky tu; trong = chi admin dung duoc).
//  - Nguoi nhap dung ma (POST /api/phone/access) nhan cookie HttpOnly ky HMAC: { gid ngau nhien, dau van tay ma, exp }.
//    Doi ma -> dau van tay khac -> moi cookie cu het hieu luc ngay.
//  - So sanh ma hang so thoi gian (bam truoc khi so), gioi han so lan thu theo IP + toan instance
//    (them lop rate limit cua middleware o tang edge).
import "server-only";
import crypto from "node:crypto";
import { cookieOptions, keyedHash, sign, verify } from "./server";
import { throttle } from "./throttle";

export const PHONE_COOKIE = "atf_phone";
export const PHONE_GRANT_DAYS = 30;
const MIN_CODE = 8;

const rawCode = () => String(process.env.PHONE_ACCESS_CODE || "").trim();
/** Admin da dat ma hop le chua. */
export const phoneCodeConfigured = () => rawCode().length >= MIN_CODE;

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

/** Ma quyen moi (sau khi nhap dung ma). */
export function issueGrant(now = Date.now()) {
  const gid = crypto.randomBytes(12).toString("base64url");
  const exp = Math.floor(now / 1000) + PHONE_GRANT_DAYS * 86_400;
  return { gid, token: sign({ k: "phone", gid, fp: fingerprint(), exp }) };
}

export function setGrantCookie(response, token) {
  response.cookies.set(PHONE_COOKIE, token, cookieOptions(PHONE_GRANT_DAYS * 86_400));
}

export function clearGrantCookie(response) {
  response.cookies.set(PHONE_COOKIE, "", cookieOptions(0));
}

/** gid cua cookie quyen hop le (dung ma hien tai, chua het han) hoac null. */
export function phoneGrantOf(request) {
  if (!phoneCodeConfigured()) return null;
  const token = request?.cookies?.get?.(PHONE_COOKIE)?.value;
  if (!token) return null;
  let p = null;
  try {
    p = verify(token);
  } catch {
    return null;
  }
  if (!p || p.k !== "phone" || typeof p.gid !== "string" || p.fp !== fingerprint()) return null;
  return p.gid;
}
