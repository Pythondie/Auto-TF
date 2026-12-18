// Kiem tra suc khoe kenh TV (lib/tv/health.ts) + chan dau vao API (lib/api-guard.ts) + chu ky client (lib/api-sig.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { classify, safeTarget, probe, checkHealth, pool, HEALTH_REFERER } from "../lib/tv/health.ts";
import { urlHash } from "../lib/tv/hash.ts";
import { readJson, formGuard, MAX_BODY_BYTES } from "../lib/api-guard.ts";
import { signRequest, signatureBase, SIG_HEADER, SIG_TS_HEADER, SIG_NONCE_HEADER } from "../lib/api-sig.ts";
import { SOURCES, DEFAULT_SOURCES } from "../lib/tv/channels.ts";
import * as z from "zod/mini";

test("classify: chi 404/410 la dead, 403/429/5xx la unknown", () => {
  assert.equal(classify(200), "ok");
  assert.equal(classify(302), "ok");
  assert.equal(classify(404), "dead");
  assert.equal(classify(410), "dead");
  for (const s of [401, 403, 429, 500, 502, 503]) assert.equal(classify(s), "unknown");
});

test("safeTarget chan SSRF: http, IP, localhost, cong la, user:pass", () => {
  assert.equal(safeTarget("https://cdn.example.com/live/index.m3u8#x"), "https://cdn.example.com/live/index.m3u8");
  for (const bad of ["http://cdn.example.com/a.m3u8", "https://127.0.0.1/a", "https://10.0.0.1/a", "https://localhost/a", "https://[::1]/a",
    "https://a.internal/x", "https://cdn.example.com:8443/a", "https://u:p@cdn.example.com/a", "javascript:alert(1)", 42, null, "x".repeat(3000)]) {
    assert.equal(safeTarget(bad), null, String(bad));
  }
});

test("probe: header trinh duyet + Referer, HEAD 405 -> GET Range, loi mang -> unknown, khong theo redirect", async () => {
  const calls = [];
  const fake = async (url, init) => {
    calls.push({ url, ...init });
    if (init.method === "HEAD") return new Response(null, { status: 405 });
    return new Response("x", { status: 206 });
  };
  assert.equal(await probe("https://cdn.example.com/a.m3u8", { fetchImpl: fake }), "ok");
  assert.equal(calls.length, 2);
  assert.equal(calls[0].headers.Referer, HEALTH_REFERER);
  assert.match(calls[0].headers["User-Agent"], /Chrome/);
  assert.equal(calls[1].headers.Range, "bytes=0-1024");
  assert.equal(calls[0].redirect, "manual");
  assert.equal(await probe("https://x.example.com/a", { fetchImpl: async () => { throw new TypeError("net"); } }), "unknown");
  assert.equal(await probe("https://x.example.com/a", { fetchImpl: async () => new Response(null, { status: 410 }) }), "dead");
});

test("checkHealth: bo URL khong an toan / trung, tra theo urlHash", async () => {
  const seen = [];
  const out = await checkHealth(["https://a.example.com/1.m3u8", "https://a.example.com/1.m3u8", "http://b.example.com/2", "https://c.example.com/3"], {
    probeFn: async (u) => { seen.push(u); return u.includes("/3") ? "dead" : "ok"; },
  });
  assert.equal(seen.length, 2);
  assert.deepEqual(out, { [urlHash("https://a.example.com/1.m3u8")]: "ok", [urlHash("https://c.example.com/3")]: "dead" });
});

test("pool giu thu tu + gioi han dong thoi", async () => {
  let live = 0; let peak = 0;
  const out = await pool([1, 2, 3, 4, 5, 6], 2, async (x) => { live += 1; peak = Math.max(peak, live); await new Promise((r) => setTimeout(r, 5)); live -= 1; return x * 2; });
  assert.deepEqual(out, [2, 4, 6, 8, 10, 12]);
  assert.equal(peak, 2);
});

test("readJson: 32 KB, JSON hong, schema sai -> {error tieng Viet, code}", async () => {
  const S = z.object({ a: z.string() });
  const mk = (body, headers = {}) => new Request("https://x.test/api", { method: "POST", body, headers });
  const ok = await readJson(mk(JSON.stringify({ a: "1" })), S);
  assert.equal(ok.ok, true);
  const big = await readJson(mk(JSON.stringify({ a: "x".repeat(MAX_BODY_BYTES) })), S);
  assert.equal(big.ok, false);
  assert.equal(big.response.status, 413);
  assert.equal((await big.response.json()).code, "payload_too_large");
  const bad = await readJson(mk("{nope"), S);
  assert.equal(bad.response.status, 400);
  const inv = await readJson(mk(JSON.stringify({ a: 1 })), S);
  const j = await inv.response.json();
  assert.equal(j.code, "invalid_input");
  assert.match(j.error, /[ạ-ỹ]/); // cau tieng Viet, khong lo loi zod
});

test("formGuard: honeypot / thieu t / duoi 2 giay bi chan", () => {
  assert.equal(formGuard({ hp: "", t: 2500 }), null);
  assert.equal(formGuard({ hp: "spam", t: 5000 }).status, 400);
  assert.equal(formGuard({}).status, 400);
  assert.equal(formGuard({ t: 800 }).status, 429);
});

test("signRequest: HMAC-SHA256 kiem duoc bang Web Crypto", async () => {
  const h = await signRequest("csrf-token-abc", "post", "/api/tarot?kind=write");
  assert.ok(h[SIG_HEADER] && h[SIG_TS_HEADER] && h[SIG_NONCE_HEADER]);
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode("csrf-token-abc"), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const sig = Uint8Array.from(atob(h[SIG_HEADER].replace(/-/g, "+").replace(/_/g, "/") + "==".slice((h[SIG_HEADER].length + 2) % 4 || 2)), (c) => c.charCodeAt(0));
  const base = signatureBase("POST", "/api/tarot?kind=write", Number(h[SIG_TS_HEADER]), h[SIG_NONCE_HEADER]);
  assert.equal(await crypto.subtle.verify("HMAC", key, sig, new TextEncoder().encode(base)), true);
  assert.equal(await crypto.subtle.verify("HMAC", key, sig, new TextEncoder().encode(base.replace("POST", "GET"))), false);
});

test("danh muc kenh: id duy nhat, mirror https", () => {
  assert.equal(new Set(SOURCES.map((s) => s.id)).size, SOURCES.length);
  assert.equal(DEFAULT_SOURCES.length, SOURCES.length);
  for (const s of SOURCES) for (const m of s.mirrors) assert.match(m, /^https:\/\//);
});

test("api-sig: bu lech gio may (clockOffset) + chuan hoa path tieng Viet giong trinh duyet", async () => {
  const { canonicalPath, SIG_ERROR_CODE } = await import("../lib/api-sig.ts");
  assert.equal(SIG_ERROR_CODE, "bad_signature");
  assert.equal(canonicalPath("/api/social?q=Hà Nội&x=1"), "/api/social?q=H%C3%A0%20N%E1%BB%99i&x=1");
  assert.equal(canonicalPath("/api/tarot"), "/api/tarot");
  // May cham 10 phut: offset +10 phut -> ts ky = gio server (trong cua so 5 phut)
  const offset = 10 * 60_000;
  const before = Date.now() + offset;
  const h = await signRequest("csrf-token-test-0123456789", "POST", "/api/social?q=Hà Nội", offset);
  const ts = Number(h[SIG_TS_HEADER]);
  assert.ok(ts >= before && ts <= Date.now() + offset);
  // Chu ky ky tren path DA chuan hoa -> server (nextUrl) kiem dung
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode("csrf-token-test-0123456789"), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const sig = Uint8Array.from(atob(h[SIG_HEADER].replace(/-/g, "+").replace(/_/g, "/") + "==".slice(0, (4 - (h[SIG_HEADER].length % 4)) % 4)), (c) => c.charCodeAt(0));
  const ok = await crypto.subtle.verify("HMAC", key, sig, new TextEncoder().encode(signatureBase("POST", "/api/social?q=H%C3%A0%20N%E1%BB%99i", ts, h[SIG_NONCE_HEADER])));
  assert.equal(ok, true);
});
