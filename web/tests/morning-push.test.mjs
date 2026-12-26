// Que sang (lib/morning) + thong bao day (lib/push): ket qua on dinh theo ngay, dang ky an toan, gui / xoa dang ky het han.
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

process.env.TURSO_DATABASE_URL = "libsql://test";
const { morningReading, vnDate, dateKey } = await import("../lib/morning.js");
const push = await import("../lib/push.js");
const { sqlite } = await import("./mocks/db.mjs");

test("vnDate: doi ngay luc 00:00 gio Viet Nam", () => {
  assert.deepEqual(vnDate(Date.parse("2026-11-28T16:59:59Z")), { y: 2026, m: 11, d: 28 });
  assert.deepEqual(vnDate(Date.parse("2026-11-28T17:00:00Z")), { y: 2026, m: 11, d: 29 });
  assert.equal(dateKey({ y: 2026, m: 1, d: 5 }), "2026-01-05");
});

test("morningReading: cung ngay cung nguoi -> cung la bai (trinh duyet = thong bao); noi dung ngan gon", () => {
  const a = morningReading({ y: 2026, m: 11, d: 28 }, { chi: 4, menhElement: "Mộc" });
  const b = morningReading({ y: 2026, m: 11, d: 28 }, { chi: 4, menhElement: "Mộc" });
  assert.deepEqual([a.card.id, a.card.reversed], [b.card.id, b.card.reversed]);
  assert.equal(a.day.canChi, b.day.canChi);
  assert.ok(a.card.keywords.length >= 1 && a.card.keywords.length <= 3);
  assert.match(a.title, /Quẻ sáng 28\/11/);
  assert.ok(a.body.length < 240);
  assert.equal(a.url, "/?app=huyenhoc&tab=quesang");
  const ids = new Set(Array.from({ length: 30 }, (_, i) => morningReading({ y: 2026, m: 12, d: i + 1 }).card.id));
  assert.ok(ids.size > 10, "moi ngay 1 la khac nhau");
});

const browserSub = () => {
  const ua = crypto.createECDH("prime256v1");
  ua.generateKeys();
  return { endpoint: `https://fcm.googleapis.com/fcm/send/${crypto.randomBytes(6).toString("hex")}`, keys: { p256dh: ua.getPublicKey().toString("base64url"), auth: crypto.randomBytes(16).toString("base64url") } };
};

test("parseSubscription: chi nhan endpoint push that + khoa hop le; prefs chi giu Chi / hanh", () => {
  const s = browserSub();
  const p = push.parseSubscription({ subscription: s, prefs: { chi: 4, menh: "Mộc", birth: "1995-06-15" } });
  assert.deepEqual(p.prefs, { chi: 4, menhElement: "Mộc" });
  assert.equal(push.parseSubscription({ subscription: { ...s, endpoint: "https://evil.com/x" } }), null);
  assert.equal(push.parseSubscription({ subscription: { ...s, keys: { ...s.keys, auth: "abc" } } }), null);
  assert.equal(push.parseSubscription({ subscription: { ...s, keys: { ...s.keys, p256dh: "xx" } } }), null);
  assert.equal(push.parseSubscription({}), null);
  assert.equal(push.parseSubscription({ subscription: s, prefs: { chi: 13, menh: "Gỗ" } }).prefs.chi, undefined);
});

test("vapid on dinh; sendMorning: gui 1 lan / ngay, xoa dang ky 410", async () => {
  assert.equal(push.vapid().publicKey, push.vapid().publicKey);
  assert.ok(push.pushEnabled());
  const ok = push.parseSubscription({ subscription: browserSub(), prefs: { chi: 1 } });
  const gone = push.parseSubscription({ subscription: browserSub() });
  await push.saveSubscription(ok);
  await push.saveSubscription(gone);
  await push.saveSubscription({ ...ok, prefs: { chi: 2 } }); // dang ky lai -> cap nhat, khong nhan doi
  const sent = [];
  const fetchImpl = async (url, init) => {
    sent.push(url);
    assert.equal(init.headers["Content-Encoding"], "aes128gcm");
    return new Response(null, { status: url === gone.endpoint ? 410 : 201 });
  };
  const now = Date.parse("2026-11-29T00:00:00Z");
  const r1 = await push.sendMorning({ now, fetchImpl });
  assert.deepEqual(r1, { sent: 1, failed: 1, removed: 1, total: 2 });
  const rows = sqlite.prepare("SELECT endpoint, prefs, last_sent FROM push_subs").all();
  assert.equal(rows.length, 1);
  assert.equal(JSON.parse(rows[0].prefs).chi, 2);
  const r2 = await push.sendMorning({ now: now + 3600_000, fetchImpl });
  assert.equal(r2.total, 0);
  const r3 = await push.sendMorning({ now: now + 86_400_000, fetchImpl });
  assert.equal(r3.sent, 1);
  await push.removeSubscription(ok.endpoint);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM push_subs").get().n, 0);
});
