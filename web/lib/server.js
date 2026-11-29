// Chi dung phia server (API routes). KHONG import file nay tu client component.
import crypto from "node:crypto";

export const GH_PAT = process.env.GH_PAT || "";
export const GH_REPO = process.env.GH_REPO || "Pythondie/Auto-TF";
export const GH_REF = process.env.GH_REF || "main";
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || "";
const ADMIN_CHAT_ID = (process.env.ADMIN_CHAT_ID || "").split(",")[0].trim();
const TELEGRAM_API = process.env.TELEGRAM_API_URL || "https://api.telegram.org";

export const SESSION_COOKIE = "atf_session";
export const SESSION_DAYS = 7;
export const CODE_TTL_SECONDS = 300;

export function configStatus() {
  return {
    github: Boolean(GH_PAT),
    telegram: Boolean(TELEGRAM_BOT_TOKEN && ADMIN_CHAT_ID),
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

export function isAuthenticated(request) {
  try {
    const payload = verify(request.cookies.get(SESSION_COOKIE)?.value);
    return Boolean(payload && payload.t === "session");
  } catch {
    return false;
  }
}

// Ma dang nhap: 8 ky tu (bo ky tu de nham 0/O/1/I) ~ 32^8 to hop
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function newLoginCode() {
  let code = "";
  for (let i = 0; i < 8; i++) code += ALPHABET[crypto.randomInt(ALPHABET.length)];
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

export function normalizeCode(code) {
  return String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function codeDigest(code, nonce) {
  return hmac(`code|${nonce}|${normalizeCode(code)}`);
}

export function randomNonce() {
  return crypto.randomBytes(12).toString("base64url");
}

// Chong CSRF: chi chap nhan request POST tu chinh trang web nay
export function sameOrigin(request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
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

export async function github(path, init = {}) {
  const res = await fetch(`https://api.github.com/repos/${GH_REPO}${path}`, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${GH_PAT}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "auto-tf-dashboard",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
    cache: "no-store",
  });
  return res;
}

export function clientIp(request) {
  return (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "?";
}
