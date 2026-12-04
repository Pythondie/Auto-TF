// Kiem thu lib/cloud-phone.js (Dien thoai ao -> Cloud Android): quyen Guest / User / VIP / Admin, may 1/1 dung chung,
// gioi han phien VIP / ngay, bao ve han ngach (L3 + phut), chu may moi ngat duoc, khong lo khoa / loi cau hinh cho VIP.
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";

process.env.INSTABOX_API_KEY = "ibk_test_secret_key";
delete process.env.INSTABOX_PHONE_SNAPSHOTS;
const phone = await import("../lib/cloud-phone.js");
const { InstaBoxError } = await import("../lib/instabox.js");
const { sqlite } = await import("./mocks/db.mjs");

const MID = "m_cccccccccccccccccccccccccc";
const OTHER = "m_dddddddddddddddddddddddddd";
const SNAP = "sn_eeeeeeeeeeeeeeeeeeeeeeeeee";
const NOW = Date.UTC(2026, 11, 2, 10, 0);
const iso = (t) => new Date(t).toISOString();

const realFetch = globalThis.fetch;
let calls = [];
function mockFetch(routes) {
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(url);
    const method = (init.method || "GET").toUpperCase();
    const key = `${method} ${u.pathname}`;
    calls.push({ key, headers: init.headers || {}, body: init.body ? JSON.parse(init.body) : undefined, signal: init.signal });
    const h = routes[key];
    if (!h) return new Response(JSON.stringify({ error: { code: "not_found", message: "no route" } }), { status: 404 });
    const [status, body] = await h(init);
    return new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  };
}

const usage = ({ day = 20, hour = 2, minute = 0, machines = 0, tier = "free" } = {}) => () => [200, {
  org: { tier }, machines, snapshots: 1, limits: { maxMachines: 1, maxSnapshots: 5 },
  cost: { starts: { enforced: true, windows: [
    { window: "day", included: 100, used: day, max: 100 },
    { window: "hour", included: 50, used: hour, max: 50 },
    { window: "minute", included: 3, used: minute, max: 3 },
  ] } },
}];

const VIP = { role: "vip", vip: true, user: { id: "user-123", username: "vipa" } };
const VIP2 = { role: "vip", vip: true, user: { id: "user-456" } };
const ADMIN = { role: "admin", vip: true, user: null };
const vipActor = phone.phoneActor(VIP);
const vip2Actor = phone.phoneActor(VIP2);
const adminActor = phone.phoneActor(ADMIN);

const phoneMachine = (owner, extra = {}) => ({
  id: MID, name: "phone-x", state: "running", createdAt: iso(NOW - 60_000), runtime: { ready: true },
  metadata: { app: "tocvinhuni", via: "phone", owner }, ...extra,
});

function routes(over = {}, list = []) {
  return {
    "GET /v1/usage": usage({ machines: list.length }),
    "GET /v1/machines": () => [200, { machines: list }],
    "GET /v1/snapshots": () => [200, { snapshots: [{ id: SNAP, name: "android-apps", status: "ready" }] }],
    "POST /v1/machines": () => [202, { id: "op_create", machineId: MID, state: "queued" }],
    "GET /v1/operations/op_create": () => [200, { id: "op_create", state: "succeeded" }],
    [`GET /v1/machines/${MID}`]: () => [200, phoneMachine(vipActor.owner, { createdAt: iso(NOW) })],
    [`POST /v1/machines/${MID}/desktop`]: () => [200, { installed: true, running: true }],
    [`POST /v1/machines/${MID}/desktop/stream`]: () => [200, { url: `https://dashboard.instabox.sh/desktop/${MID}#token=tok_p`, expiresAt: "2026-12-02T11:00:00Z" }],
    [`DELETE /v1/machines/${MID}/desktop/stream`]: () => [204, null],
    [`DELETE /v1/machines/${MID}`]: () => [202, { id: "op_del", state: "queued" }],
    ...over,
  };
}

beforeEach(() => {
  calls = [];
  for (const t of ["sandbox_launches", "cloud_phone_sessions"]) {
    try { sqlite.exec(`DELETE FROM ${t}`); } catch { /* chua co bang */ }
  }
  delete process.env.INSTABOX_PHONE_SNAPSHOTS;
});
afterEach(() => { globalThis.fetch = realFetch; });

test("phone quyen: khach / thanh vien thuong / VIP het han -> 403 vip_required; VIP + admin duoc phep", () => {
  for (const access of [null, { role: "guest" }, { role: "user", user: { id: "u1" } }, { role: "vip", vip: false, user: { id: "u2" } }]) {
    assert.throws(() => phone.phoneActor(access), (e) => e.code === "vip_required" && e.status === 403);
  }
  assert.equal(adminActor.role, "admin");
  assert.equal(adminActor.owner, "admin");
  assert.equal(vipActor.role, "vip");
  assert.match(vipActor.owner, /^u_[0-9a-f]{16}$/);
  assert.ok(!vipActor.owner.includes("user-123"), "metadata khong chua id thanh vien that");
  assert.notEqual(vipActor.owner, vip2Actor.owner);
});

test("phone: thong bao nang cap tieng Viet khac nhau cho khach va thanh vien Free", async () => {
  const guest = phone.phoneError(Object.assign(new InstaBoxError("", { code: "vip_required" }), { role: "guest" }));
  const user = phone.phoneError(Object.assign(new InstaBoxError("", { code: "vip_required" }), { role: "user" }));
  assert.equal(guest.status, 403);
  assert.match((await guest.json()).error, /đăng nhập Telegram và nâng cấp/);
  assert.match((await user.json()).error, /gói Free/);
});

test("phone status (VIP): han ngach phut / gio / ngay / may + gioi han VIP, chi template android, khong lo danh sach may", async () => {
  mockFetch(routes());
  const s = await phone.phoneStatus(vipActor, NOW);
  assert.deepEqual(s.quota.minute, { used: 0, max: 3, remaining: 3 });
  assert.deepEqual(s.quota.hour, { used: 2, max: 50, remaining: 48 });
  assert.deepEqual(s.quota.day, { used: 20, max: 100, remaining: 80 });
  assert.deepEqual(s.quota.slot, { used: 0, max: 1 });
  assert.deepEqual(s.daily, { used: 0, max: 3 });
  assert.equal(s.maxMinutes, 30);
  assert.deepEqual(s.sources.map((x) => x.id), ["template:android"]);
  assert.equal(s.busy, false);
  assert.equal(s.machines, undefined);
  assert.ok(!calls.some((c) => c.key === "GET /v1/snapshots"), "VIP khong co snapshot duoc phep -> khong can doc snapshot");
});

test("phone status: may 1/1 dang do nguoi khac giu -> VIP thay busy (khong ID), admin thay ai dang giu", async () => {
  const held = [phoneMachine(vip2Actor.owner, { id: OTHER })];
  mockFetch(routes({}, held));
  const s = await phone.phoneStatus(vipActor, NOW);
  assert.equal(s.busy, true);
  assert.equal(s.holder, null);
  assert.equal(s.mine, null);
  assert.ok(!JSON.stringify(s).includes(OTHER), "VIP khong thay ID may cua nguoi khac");
  const a = await phone.phoneStatus(adminActor, NOW);
  assert.equal(a.holder.id, OTHER);
  assert.equal(a.holder.owner, "vip");
});

test("phone launch (VIP): tao tu template android, metadata owner, vault tat, iframe dashboard.instabox.sh, ghi so", async () => {
  mockFetch(routes());
  const r = await phone.launchPhone(vipActor, {}, NOW);
  assert.equal(r.sandboxId, MID);
  assert.equal(r.created, true);
  assert.equal(r.iframeUrl, `https://dashboard.instabox.sh/desktop/${MID}#token=tok_p`);
  assert.equal(r.endsAt, iso(NOW + 30 * 60_000), "VIP: han phien = luc tao + 30 phut");
  const create = calls.find((c) => c.key === "POST /v1/machines");
  assert.equal(create.body.templateId, "android");
  assert.equal(create.body.snapshotId, undefined);
  assert.deepEqual(create.body.metadata, { app: "tocvinhuni", via: "phone", owner: vipActor.owner });
  assert.equal(create.body.vault, false);
  assert.equal(create.body.failFast, true);
  assert.equal(create.body.autoSuspendAfterSeconds, undefined);
  assert.equal(calls.find((c) => c.key.endsWith("/desktop/stream")).body.viewOnly, false);
  for (const c of calls) assert.ok(c.signal, `${c.key}: moi request phai co timeout`);
  assert.ok(!JSON.stringify(r).includes("ibk_test_secret_key"));
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM sandbox_launches").get().n, 1, "dem chung luot tao may voi Trinh gia lap");
  assert.equal(sqlite.prepare("SELECT owner FROM cloud_phone_sessions").get().owner, vipActor.owner);
});

test("phone launch (VIP): da dung 3/3 phien hom nay -> 429 vip_daily, khong tao may; admin khong bi gioi han nay", async () => {
  const ins = sqlite.prepare("INSERT INTO cloud_phone_sessions (machine_id, owner, source, created_at) VALUES (?, ?, 'x', ?)");
  try { mockFetch(routes()); await phone.phoneStatus(vipActor, NOW); } catch { /* tao bang */ }
  for (let i = 0; i < 3; i++) ins.run(`m_${String(i).padStart(26, "z")}`, vipActor.owner, NOW - 3_600_000 * (i + 1));
  calls = [];
  mockFetch(routes());
  await assert.rejects(phone.launchPhone(vipActor, {}, NOW), (e) => e.code === "vip_daily" && e.status === 429 && e.used === 3);
  assert.ok(!calls.some((c) => c.key === "POST /v1/machines"));
  const res = phone.phoneError(Object.assign(new InstaBoxError("", { code: "vip_daily" }), { used: 3, max: 3 }));
  assert.equal(res.status, 429);
  assert.match((await res.json()).error, /3\/3 phiên.*00:00 UTC/);
  mockFetch(routes({ [`GET /v1/machines/${MID}`]: () => [200, phoneMachine(vip2Actor.owner, { createdAt: iso(NOW) })] }));
  const other = await phone.launchPhone(vip2Actor, {}, NOW);
  assert.equal(other.sandboxId, MID, "VIP khac van con luot");
});

test("phone launch: may 1/1 bi giu -> VIP 409 slot_busy, admin 409 slot_full; phien cua chinh minh -> 409 phone_exists kem sandboxId", async () => {
  mockFetch(routes({}, [phoneMachine(vip2Actor.owner, { id: OTHER })]));
  await assert.rejects(phone.launchPhone(vipActor, {}, NOW), (e) => e.code === "slot_busy" && e.status === 409);
  await assert.rejects(phone.launchPhone(adminActor, {}, NOW), (e) => e.code === "slot_full");
  assert.ok(!calls.some((c) => c.key === "POST /v1/machines"));
  const busy = await phone.phoneError(new InstaBoxError("", { code: "slot_busy" })).json();
  assert.match(busy.error, /Tất cả máy Cloud Android đang có người dùng/);

  mockFetch(routes({}, [phoneMachine(vipActor.owner)]));
  await assert.rejects(phone.launchPhone(vipActor, {}, NOW), (e) => e.code === "phone_exists" && e.sandboxId === MID);
});

test("phone L3: con 9 luot/ngay -> 429 quota_low; het 3/3 luot trong phut -> 429 minute_full (khong tao may)", async () => {
  mockFetch(routes({ "GET /v1/usage": usage({ day: 91 }) }));
  await assert.rejects(phone.launchPhone(adminActor, {}, NOW), (e) => e.code === "quota_low" && e.status === 429);
  mockFetch(routes({ "GET /v1/usage": usage({ minute: 3 }) }));
  await assert.rejects(phone.launchPhone(vipActor, {}, NOW), (e) => e.code === "minute_full" && e.retryAfter === 60);
  assert.ok(!calls.some((c) => c.key === "POST /v1/machines"));
  const res = phone.phoneError(Object.assign(new InstaBoxError("", { code: "minute_full", retryAfter: 60 }), { quota: { minute: { used: 3, max: 3 } } }));
  assert.equal(res.status, 429);
  assert.equal(res.headers.get("retry-after"), "60");
});

test("phone nguon: VIP chi dung snapshot admin cho phep; admin dung moi snapshot san sang", async () => {
  mockFetch(routes());
  await assert.rejects(phone.launchPhone(vipActor, { source: `snapshot:${SNAP}` }, NOW), (e) => e.code === "source_unknown");
  await assert.rejects(phone.launchPhone(vipActor, { source: "template:omarchy" }, NOW), (e) => e.code === "source_unknown");
  process.env.INSTABOX_PHONE_SNAPSHOTS = SNAP;
  calls = [];
  await phone.launchPhone(vipActor, { source: `snapshot:${SNAP}` }, NOW);
  const create = calls.find((c) => c.key === "POST /v1/machines");
  assert.equal(create.body.snapshotId, SNAP);
  assert.equal(create.body.templateId, undefined);
  delete process.env.INSTABOX_PHONE_SNAPSHOTS;
  const sources = await phone.phoneSources(adminActor);
  assert.deepEqual(sources.map((s) => s.id), ["template:android", `snapshot:${SNAP}`]);
});

test("phone stop: VIP khac -> 403 not_owner (khong xoa); chu may / admin -> thu hoi link + xoa; may khong phai phone -> 403", async () => {
  mockFetch(routes());
  await assert.rejects(phone.stopPhone(vip2Actor, MID, NOW), (e) => e.code === "not_owner" && e.status === 403);
  assert.ok(!calls.some((c) => c.key.startsWith("DELETE")));
  await assert.rejects(phone.launchPhone(vip2Actor, { sandboxId: MID }, NOW), (e) => e.code === "not_owner");

  calls = [];
  const r = await phone.stopPhone(vipActor, MID, NOW);
  assert.equal(r.success, true);
  assert.deepEqual(calls.filter((c) => c.key.startsWith("DELETE")).map((c) => c.key), [`DELETE /v1/machines/${MID}/desktop/stream`, `DELETE /v1/machines/${MID}`]);
  assert.equal(calls.find((c) => c.key === `DELETE /v1/machines/${MID}`).headers["X-Confirm-Delete"], MID);

  calls = [];
  assert.equal((await phone.stopPhone(adminActor, MID, NOW)).success, true);

  mockFetch(routes({ [`GET /v1/machines/${MID}`]: () => [200, { id: MID, state: "running", metadata: { app: "tocvinhuni", via: "emulator" } }] }));
  await assert.rejects(phone.stopPhone(adminActor, MID, NOW), (e) => e.code === "not_phone");
  mockFetch(routes({ [`GET /v1/machines/${MID}`]: () => [404, { error: { code: "not_found" } }] }));
  assert.deepEqual(await phone.stopPhone(vipActor, MID, NOW), { success: true, alreadyGone: true });
});

test("phone: phien VIP qua 30 phut bi xoa tu dong; phien admin giu nguyen", async () => {
  const old = phoneMachine(vipActor.owner, { createdAt: iso(NOW - 31 * 60_000) });
  const adminOld = phoneMachine("admin", { id: OTHER, createdAt: iso(NOW - 90 * 60_000) });
  mockFetch(routes());
  const done = await phone.reapExpired([old, adminOld], NOW);
  assert.deepEqual(done, [MID]);
  assert.ok(calls.some((c) => c.key === `DELETE /v1/machines/${MID}`));
  assert.ok(!calls.some((c) => c.key.includes(OTHER)));
});

test("phone loi cau hinh server (sai khoa / thieu quyen stream): VIP chi thay thong bao chung, admin thay chi tiet", async () => {
  const bad = new InstaBoxError("bad key", { code: "invalid_key", status: 401 });
  const v = phone.phoneError(bad, "vip");
  assert.equal(v.status, 503);
  const vb = await v.json();
  assert.equal(vb.code, "unavailable");
  assert.ok(!/INSTABOX|key/i.test(vb.error), "VIP khong thay ten bien moi truong / chi tiet khoa");
  const a = await phone.phoneError(new InstaBoxError("bad key", { code: "invalid_key", status: 401 }), "admin").json();
  assert.match(a.error, /INSTABOX_API_KEY/);
  const pd = Object.assign(new InstaBoxError("", { code: "permission_denied", status: 403 }), { sandboxId: MID });
  const pv = await phone.phoneError(pd, "vip").json();
  assert.equal(pv.sandboxId, MID, "van tra sandboxId de VIP Ngat ket noi duoc");
});
