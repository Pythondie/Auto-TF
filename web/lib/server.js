// Chi dung phia server (API routes). "server-only" lam BUILD THAT BAI neu file nay
// (va cac bien moi truong bi mat ben trong) bi import vao client component.
import "server-only";
import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  CLIENT_HEADER, CLIENT_HEADER_VALUE, CSRF_COOKIE, CSRF_HEADER, isAllowedOrigin, isTrustedSource,
} from "./site";

export const GH_PAT = process.env.GH_PAT || "";
export const GH_REPO = process.env.GH_REPO || "Pythondie/Auto-TF";
export const GH_REF = process.env.GH_REF || "main";
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || "";
// ID Telegram nhan ma OTP: ADMIN_TELEGRAM_ID (moi) hoac ADMIN_CHAT_ID (ten cu, van ho tro)
const ADMIN_CHAT_ID = (process.env.ADMIN_TELEGRAM_ID || process.env.ADMIN_CHAT_ID || "").split(",")[0].trim();
const TELEGRAM_API = process.env.TELEGRAM_API_URL || "https://api.telegram.org";

export const SESSION_COOKIE = "atf_session";
export const SESSION_DAYS = 7;
export const CODE_TTL_SECONDS = 300;
export const ROLE_ADMIN = "admin";
export const ROLE_USER = "user";
const CSRF_DAYS = 7;
const IS_PROD = process.env.NODE_ENV === "production";

export function configStatus() {
  return {
    github: Boolean(GH_PAT),
    telegram: Boolean(TELEGRAM_BOT_TOKEN && ADMIN_CHAT_ID),
    turso: Boolean(process.env.TURSO_DATABASE_URL && process.env.TURSO_AUTH_TOKEN),
  };
}

// ---------------------------------------------------------------------------
// Ky / xac thuc token (HMAC-SHA256). Khoa bi mat suy ra tu GH_PAT + bot token,
// nen khong can them secret moi; doi GH_PAT -> moi phien cu tu het hieu luc.
// ---------------------------------------------------------------------------
function secretKey() {
  if (!GH_PAT || !TELEGRAM_BOT_TOKEN) throw new Error("Server chua cau hinh GH_PAT / TELEGRAM_BOT_TOKEN");
  return crypto.createHash("sha256").update(`auto-tf-dashboard|${GH_PAT}|${TELEGRAM_BOT_TOKEN}`).digest();
}

function hmac(data) {
  return crypto.createHmac("sha256", secretKey()).update(data).digest("base64url");
}

/** HMAC voi khoa bi mat cua server (dung bam ma OTP truoc khi luu Turso). */
export const keyedHash = hmac;

export function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${hmac(body)}`;
}

export function verify(token) {
  if (typeof token !== "string" || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  const expected = hmac(body);
  const a = Buffer.from(sig || "");
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString());
    if (!payload.exp || payload.exp < Date.now() / 1000) return null;
    return payload;
  } catch {
    return null;
  }
}

/**
 * Quyen cua request: "admin" (cookie phien HttpOnly hop le, cap sau khi nhap dung OTP Telegram)
 * hoac "guest" (khach vang lai - dung tu do cac ung dung, du lieu chi luu tren trinh duyet).
 */
export function roleOf(request) {
  return readSession(request)?.role === ROLE_ADMIN ? ROLE_ADMIN : "guest";
}

/**
 * Noi dung cookie phien da xac thuc chu ky + han dung, hoac null.
 *  - { role: "admin" }            : sau OTP Telegram cua admin
 *  - { role: "user", uid: "..." } : thanh vien dang nhap bang Telegram (xem lib/members.js)
 */
export function readSession(request) {
  const s = safeVerify(request.cookies.get(SESSION_COOKIE)?.value);
  return s?.t === "session" && (s.role === ROLE_ADMIN || s.role === ROLE_USER) ? s : null;
}

export function isAdmin(request) {
  return roleOf(request) === ROLE_ADMIN;
}

/** Tra 401 cho route chi danh cho admin (GitHub Actions, ghi Turso...). null = hop le. */
export function requireAdmin(request) {
  if (isAdmin(request)) return null;
  return NextResponse.json(
    { error: "Cần đăng nhập admin (mã OTP Telegram)" },
    { status: 401, headers: { "Cache-Control": "no-store" } },
  );
}

/** Cookie phien admin (HttpOnly, SameSite=Strict, Secure tren production). */
export function setAdminSession(response) {
  const maxAge = SESSION_DAYS * 86400;
  response.cookies.set(
    SESSION_COOKIE,
    sign({ t: "session", role: ROLE_ADMIN, sid: randomNonce(), exp: Math.floor(Date.now() / 1000) + maxAge }),
    cookieOptions(maxAge),
  );
}

export function randomNonce() {
  return crypto.randomBytes(12).toString("base64url");
}

function safeVerify(token) {
  try {
    return verify(token);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Chong CSRF (signed double-submit token)
//  - GET /api/session cap token (ky HMAC) vao cookie httpOnly + tra ve trong JSON.
//  - Moi request nhay cam phai gui lai token qua header X-CSRF-Token, khop voi cookie.
//  Trang khac khong doc duoc token (same-origin policy) nen khong gia mao duoc request.
// ---------------------------------------------------------------------------
export function cookieOptions(maxAge) {
  return { httpOnly: true, secure: IS_PROD, sameSite: "strict", path: "/", maxAge };
}

/** Tra ve { token, isNew } - token hien tai neu con hop le, neu khong thi tao moi. */
export function csrfToken(request) {
  const current = request.cookies.get(CSRF_COOKIE)?.value;
  if (safeVerify(current)?.t === "csrf") return { token: current, isNew: false };
  const token = sign({
    t: "csrf", r: randomNonce(), exp: Math.floor(Date.now() / 1000) + CSRF_DAYS * 86400,
  });
  return { token, isNew: true };
}

export function setCsrfCookie(response, token) {
  response.cookies.set(CSRF_COOKIE, token, cookieOptions(CSRF_DAYS * 86400));
}

function validCsrf(request) {
  const header = request.headers.get(CSRF_HEADER) || "";
  const cookie = request.cookies.get(CSRF_COOKIE)?.value || "";
  if (!header || !cookie) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(cookie);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  return safeVerify(cookie)?.t === "csrf";
}

function deny(status, error) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

/**
 * Kiem tra bat buoc cho moi API thay doi trang thai (POST).
 * Lop 2 sau middleware (phong khi middleware bi bo qua / cau hinh sai matcher).
 * Tra ve NextResponse loi, hoac null neu hop le.
 */
export function guardMutation(request) {
  if (!isTrustedSource(request.headers)) return deny(403, "Origin không hợp lệ");
  if (request.headers.get(CLIENT_HEADER) !== CLIENT_HEADER_VALUE) return deny(403, "Thiếu header bảo mật");
  if (!validCsrf(request)) return deny(403, "CSRF token không hợp lệ – hãy tải lại trang.");
  return null;
}

/** Kiem tra cho API chi doc (GET) can bao ve. */
export function guardRead(request) {
  if (request.headers.get(CLIENT_HEADER) !== CLIENT_HEADER_VALUE) return deny(403, "Thiếu header bảo mật");
  const origin = request.headers.get("origin");
  if (origin && !isAllowedOrigin(origin)) return deny(403, "Origin không hợp lệ");
  return null;
}

// ---------------------------------------------------------------------------
// Telegram & GitHub
// ---------------------------------------------------------------------------
export async function sendTelegram(text) {
  const res = await fetch(`${TELEGRAM_API}/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: ADMIN_CHAT_ID, text, disable_web_page_preview: true }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Telegram HTTP ${res.status}`);
}

/** Kiem tra bot Telegram bang getMe (KHONG gui tin nhan). Tra { configured, ok, username?, error? }. */
export async function telegramStatus() {
  if (!TELEGRAM_BOT_TOKEN) return { configured: false, ok: false, error: "Thiếu TELEGRAM_BOT_TOKEN" };
  if (!ADMIN_CHAT_ID) return { configured: false, ok: false, error: "Thiếu ADMIN_TELEGRAM_ID / ADMIN_CHAT_ID" };
  try {
    const res = await fetch(`${TELEGRAM_API}/bot${TELEGRAM_BOT_TOKEN}/getMe`, { cache: "no-store", signal: AbortSignal.timeout(5000) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) return { configured: true, ok: false, error: `Telegram HTTP ${res.status}${data.description ? ` – ${String(data.description).slice(0, 120)}` : ""}` };
    return { configured: true, ok: true, username: data.result?.username || "", adminId: `…${ADMIN_CHAT_ID.slice(-3)}` };
  } catch (err) {
    return { configured: true, ok: false, error: err?.name === "TimeoutError" ? "Telegram không phản hồi (5s)" : "Không kết nối được Telegram" };
  }
}

// Cache ETag cho GET: gui If-None-Match -> GitHub tra 304 Not Modified (KHONG tru rate limit)
// va dung lai body da luu. Bo nho theo instance, gioi han so muc (LRU don gian).
const ETAG_MAX = 300;
const etagCache = new Map(); // path -> { etag, body, contentType }
export const etagStats = { hits: 0, misses: 0 };

export async function github(path, init = {}) {
  const method = (init.method || "GET").toUpperCase();
  const cachedEntry = method === "GET" ? etagCache.get(path) : undefined;
  const res = await fetch(`https://api.github.com/repos/${GH_REPO}${path}`, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${GH_PAT}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "auto-tf-dashboard",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(cachedEntry ? { "If-None-Match": cachedEntry.etag } : {}),
    },
    cache: "no-store",
  });

  if (method !== "GET") return res;
  if (res.status === 304 && cachedEntry) {
    etagStats.hits += 1;
    etagCache.delete(path); // dua len cuoi (moi dung gan day)
    etagCache.set(path, cachedEntry);
    return new Response(cachedEntry.body, {
      status: 200,
      headers: { "content-type": cachedEntry.contentType, "x-etag-cache": "hit" },
    });
  }
  etagStats.misses += 1;
  const etag = res.headers.get("etag");
  if (res.ok && etag) {
    const body = await res.text();
    etagCache.delete(path);
    etagCache.set(path, { etag, body, contentType: res.headers.get("content-type") || "application/json" });
    if (etagCache.size > ETAG_MAX) etagCache.delete(etagCache.keys().next().value);
    return new Response(body, { status: res.status, headers: { "content-type": etagCache.get(path).contentType } });
  }
  return res;
}

export function clientIp(request) {
  return (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "?";
}
