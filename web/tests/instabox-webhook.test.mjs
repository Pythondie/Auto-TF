// Kiem thu lib/instabox-webhook.js: chu ky Standard Webhooks (whsec_), lech gio 5 phut, xoay secret, chong trung,
// tra loi nhanh (viec cham chay sau), bao Telegram co chon loc, tu thu hoi phien Cloud Android cua nguoi co ma khi bi tam dung.
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

process.env.INSTABOX_API_KEY = "ibk_test_secret_key";
const SECRET = `whsec_${Buffer.from("tocvinhuni-webhook-secret-32bytes!").toString("base64")}`;
const NEW_SECRET = `whsec_${crypto.randomBytes(32).toString("base64")}`;
process.env.INSTABOX_WEBHOOK_SECRET = SECRET;
const wh = await import("../lib/instabox-webhook.js");
const { telegram } = await import("./mocks/server.mjs");
const { sqlite } = await import("./mocks/db.mjs");

const NOW = Date.UTC(2026, 11, 2, 10, 0);
const TS = String(Math.floor(NOW / 1000));
const MID = "m_ffffffffffffffffffffffffff";

const realFetch = globalThis.fetch;
let calls = [];
function mockFetch(routes = {}) {
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(url);
    const key = `${(init.method || "GET").toUpperCase()} ${u.pathname}`;
    calls.push({ key, headers: init.headers || {} });
    const h = routes[key];
    if (!h) return new Response(JSON.stringify({ error: { code: "not_found" } }), { status: 404 });
    const [status, body] = h();
    return new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  };
}

const event = (type, data = {}, id = "evt_1") => JSON.stringify({ id, type, createdAt: "2026-12-02T10:00:00Z", orgId: "org_1", data });
function request(body, { id = "msg_1", ts = TS, secret = SECRET, sig } = {}) {
  return { rawBody: body, headers: new Headers({ "webhook-id": id, "webhook-timestamp": ts, "webhook-signature": sig ?? wh.signPayload(secret, id, ts, body) }), now: NOW };
}
const deferred = [];
const defer = (fn) => deferred.push(fn);
const flush = async () => { while (deferred.length) await deferred.shift()(); };

beforeEach(() => {
  calls = [];
  telegram.length = 0;
  deferred.length = 0;
  process.env.INSTABOX_WEBHOOK_SECRET = SECRET;
  for (const t of ["instabox_events", "cloud_phone_sessions", "sandbox_launches"]) {
    try { sqlite.exec(`DELETE FROM ${t}`); } catch { /* chua co bang */ }
  }
  mockFetch();
});
afterEach(() => { globalThis.fetch = realFetch; });

test("webhook: chu ky hop le -> 200 ngay, ghi nhat ky; viec cham (Telegram) chay SAU khi tra loi", async () => {
  const body = event("webhook.test");
  const r = await wh.processWebhook({ ...request(body), defer });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { ok: true, type: "webhook.test" });
  assert.equal(telegram.length, 0, "chua gui Telegram truoc khi tra loi");
  assert.equal(deferred.length, 1);
  await flush();
  assert.equal(telegram.length, 1);
  assert.match(telegram[0], /Webhook thử[\s\S]*Chữ ký hợp lệ/);
  const rows = await wh.recentEvents();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].type, "webhook.test");
  assert.equal(rows[0].notified, true);
});

test("webhook: sai chu ky / thieu header / lech gio > 5 phut / secret khac -> 401, khong ghi gi", async () => {
  const body = event("sandbox.error", { sandbox: { id: MID } });
  const cases = [
    [{ sig: "v1,AAAA" }, "signature"],
    [{ sig: "" }, "missing_headers"],
    [{ ts: String(Number(TS) - 301) }, "timestamp"],
    [{ ts: String(Number(TS) + 301) }, "timestamp"],
    [{ secret: NEW_SECRET }, "signature"],
  ];
  for (const [opt, reason] of cases) {
    const r = await wh.processWebhook({ ...request(body, opt), defer });
    assert.equal(r.status, 401, reason);
    assert.equal(r.body.code, reason);
  }
  // body bi sua sau khi ky
  const req = request(body);
  const r = await wh.processWebhook({ ...req, rawBody: body.replace("sandbox.error", "webhook.test"), defer });
  assert.equal(r.status, 401);
  assert.equal(deferred.length, 0);
  assert.deepEqual(await wh.recentEvents(), []);
  // lech 299 giay van hop le
  assert.equal((await wh.processWebhook({ ...request(body, { ts: String(Number(TS) - 299) }), defer })).status, 200);
});

test("webhook: xoay secret - header co 2 chu ky (cu + moi), env co 2 secret -> chap nhan; chua dat secret -> 503", async () => {
  const body = event("sandbox.started", { sandbox: { id: MID } });
  const both = `${wh.signPayload(NEW_SECRET, "msg_r", TS, body)} ${wh.signPayload(SECRET, "msg_r", TS, body)}`;
  assert.equal((await wh.processWebhook({ ...request(body, { id: "msg_r", sig: both }), defer })).status, 200);
  process.env.INSTABOX_WEBHOOK_SECRET = `${SECRET}, ${NEW_SECRET}`;
  assert.equal((await wh.processWebhook({ ...request(body, { id: "msg_n", secret: NEW_SECRET }), defer })).status, 200);
  process.env.INSTABOX_WEBHOOK_SECRET = "";
  const r = await wh.processWebhook({ ...request(body, { id: "msg_x" }), defer });
  assert.equal(r.status, 503);
  assert.equal(r.body.code, "not_configured");
  process.env.INSTABOX_WEBHOOK_SECRET = "khong-phai-whsec";
  assert.equal(wh.webhookConfigured(), false);
});

test("webhook: cung webhook-id gui lai -> 200 duplicate, khong bao Telegram lan 2", async () => {
  const body = event("sandbox.error", { sandbox: { id: MID, name: "x", metadata: {} }, state: "error" });
  const a = await wh.processWebhook({ ...request(body, { id: "msg_dup" }), defer });
  await flush();
  const b = await wh.processWebhook({ ...request(body, { id: "msg_dup" }), defer });
  assert.equal(a.status, 200);
  assert.deepEqual(b.body, { ok: true, duplicate: true });
  assert.equal(deferred.length, 0);
  assert.equal(telegram.length, 1);
});

test("webhook: JSON hong -> 400; body > 256 KB -> 413", async () => {
  assert.equal((await wh.processWebhook({ ...request("{not json"), defer })).status, 400);
  const big = JSON.stringify({ type: "x", pad: "a".repeat(wh.MAX_BODY_BYTES) });
  assert.equal((await wh.processWebhook({ ...request(big), defer })).status, 413);
});

test("webhook Telegram co chon loc: loi / may la / tam dung vi ranh -> bao; may cua web tao + thao tac cua nguoi dung -> khong", () => {
  const s = (type, data = {}) => wh.summarizeEvent(JSON.parse(event(type, data)));
  const ours = { id: MID, name: "phone-1", metadata: { app: "tocvinhuni", via: "phone", owner: "admin" } };
  assert.equal(wh.shouldNotify(s("sandbox.error", { sandbox: ours })), true);
  assert.equal(wh.shouldNotify(s("snapshot.failed", { snapshot: { id: "sn_x" } })), true);
  assert.equal(wh.shouldNotify(s("sandbox.created", { sandbox: { id: MID, metadata: {} } })), true, "may khong do web tao -> canh bao lo khoa");
  assert.equal(wh.shouldNotify(s("sandbox.suspended", { sandbox: ours, reason: "idle" })), true);
  assert.equal(wh.shouldNotify(s("sandbox.created", { sandbox: ours })), false);
  assert.equal(wh.shouldNotify(s("sandbox.started", { sandbox: ours })), false);
  assert.equal(wh.shouldNotify(s("sandbox.deleted", { sandbox: ours, reason: "user" })), false);
  const msg = wh.formatTelegram(s("sandbox.created", { sandbox: { id: MID, name: "la", metadata: {} } }));
  assert.match(msg, /KHÔNG do web tạo.*thu hồi INSTABOX_API_KEY/);
  assert.ok(!msg.includes("ibk_"), "khong bao gio chua khoa");
});

test("webhook: phien Cloud Android cua nguoi co ma bi tam dung vi ranh -> tu xoa may (giai phong slot) + bao Telegram; phien admin giu nguyen", async () => {
  mockFetch({
    [`DELETE /v1/machines/${MID}/desktop/stream`]: () => [204, null],
    [`DELETE /v1/machines/${MID}`]: () => [202, { id: "op_del" }],
  });
  const vipBox = { id: MID, name: "phone-v", metadata: { app: "tocvinhuni", via: "phone", owner: "c_0123456789abcdef" } };
  await wh.processWebhook({ ...request(event("sandbox.suspended", { sandbox: vipBox, state: "suspended", previousState: "suspending", reason: "idle" }), { id: "msg_s" }), defer });
  await flush();
  assert.ok(calls.some((c) => c.key === `DELETE /v1/machines/${MID}` && c.headers["X-Confirm-Delete"] === MID));
  assert.match(telegram.at(-1), /tạm dừng[\s\S]*Điện thoại Cloud[\s\S]*rảnh quá lâu[\s\S]*thu hồi tự động/);

  calls = [];
  const adminBox = { ...vipBox, metadata: { ...vipBox.metadata, owner: "admin" } };
  await wh.processWebhook({ ...request(event("sandbox.suspended", { sandbox: adminBox, reason: "idle" }), { id: "msg_a" }), defer });
  await flush();
  assert.ok(!calls.some((c) => c.key.startsWith("DELETE")), "khong xoa may cua admin");
});

test("webhook verifySignature: dung vi du Node trong tai lieu InstaBox (HMAC base64 cua id.timestamp.body)", () => {
  const key = Buffer.from(SECRET.slice(6), "base64");
  const body = '{"type":"webhook.test"}';
  const sig = crypto.createHmac("sha256", key).update(`msg_doc.${TS}.${body}`).digest("base64");
  assert.deepEqual(wh.verifySignature({ id: "msg_doc", timestamp: TS, signature: `v1,${sig}`, body }, wh.webhookKeys(), Number(TS)), { ok: true });
  assert.equal(wh.verifySignature({ id: "msg_doc", timestamp: TS, signature: `v2,${sig}`, body }, wh.webhookKeys(), Number(TS)).ok, false);
});
