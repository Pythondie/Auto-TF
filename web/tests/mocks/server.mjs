// lib/server gia: github() tra JSON theo bang globalThis.__gh ({ "METHOD path": [status, body] }), ghi lai moi lan goi.
// sign / verify / sessionClaims toi gian (HMAC khoa co dinh) cho lib/members.js.
import crypto from "node:crypto";
export const GH_REF = "main";
export const GH_PAT = "test-pat";
export const GH_REPO = "o/r";
export const etagStats = { hits: 0, misses: 0 };
export const telegram = [];
export async function sendTelegram(text) { telegram.push(text); }
export async function github(path, init = {}) {
  const method = (init.method || "GET").toUpperCase();
  globalThis.__ghCalls = [...(globalThis.__ghCalls || []), `${method} ${path}`];
  const table = globalThis.__gh || {};
  const key = Object.keys(table).find((k) => k === `${method} ${path}` || (k.endsWith("*") && `${method} ${path}`.startsWith(k.slice(0, -1))));
  const [status, body] = key ? table[key] : [404, { message: "Not Found" }];
  return new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

export const SESSION_COOKIE = "atf_session";
export const SESSION_DAYS = 7;
export const ROLE_ADMIN = "admin";
export const ROLE_USER = "user";
const mac = (body) => crypto.createHmac("sha256", "test-key").update(body).digest("base64url");
export function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${mac(body)}`;
}
export function verify(token) {
  const [body, sig] = String(token || "").split(".");
  if (!body || sig !== mac(body)) return null;
  const p = JSON.parse(Buffer.from(body, "base64url").toString());
  return p.exp && p.exp >= Date.now() / 1000 ? p : null;
}
export const cookieOptions = (maxAge) => ({ httpOnly: true, secure: false, sameSite: "strict", path: "/", maxAge });
export const sessionClaims = (_request, maxAge) => ({ sid: crypto.randomUUID(), ia: Date.now(), exp: Math.floor(Date.now() / 1000) + maxAge });
export async function activeSession() { return null; }
export const keyedHash = (data) => mac(`keyed|${data}`);
// Route test: quyen gia lap qua header "x-test-role" (chi trong test), guard luon cho qua tru khi co "x-test-deny".
export async function roleOf(request) { return request?.headers?.get?.("x-test-role") === "admin" ? "admin" : "guest"; }
export function guardRead() { return null; }
export function guardMutation(request) {
  return request?.headers?.get?.("x-test-deny") ? Response.json({ error: "CSRF token không hợp lệ" }, { status: 403 }) : null;
}
export const clientIp = (request) => request?.headers?.get?.("x-forwarded-for") || "127.0.0.1";
