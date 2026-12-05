// Kiem thu lib/sandbox-emulator.js (Trinh gia lap): fetch gia, Turso gia (SQLite bo nho).
// Luat: khong lo khoa, chan khi con < 10 luot, link stream chi tu dashboard.instabox.sh, ngat ket noi thu hoi + xoa may.
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

process.env.INSTABOX_API_KEY = "ibk_test_secret_key";
const SNAP = "sn_aaaaaaaaaaaaaaaaaaaaaaaaaa";
const MID = "m_bbbbbbbbbbbbbbbbbbbbbbbbbb";
process.env.INSTABOX_SNAPSHOT_ID = SNAP;
const emu = await import("../lib/sandbox-emulator.js");
const { sqlite } = await import("./mocks/db.mjs");

const realFetch = globalThis.fetch;
let calls = [];
function mockFetch(routes) {
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(url);
    const method = (init.method || "GET").toUpperCase();
    const key = `${method} ${u.pathname}`;
    calls.push({ key, url: String(url), headers: init.headers || {}, body: init.body ? JSON.parse(init.body) : undefined, signal: init.signal });
    const h = routes[key];
    if (!h) return new Response(JSON.stringify({ error: { code: "not_found", message: "no route" } }), { status: 404 });
    const [status, body, headers = {}] = await h(init);
    return new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
  };
}

const NOW = Date.UTC(2026, 11, 2, 10, 0);
const usage = (dayUsed, hourUsed = 2, tier = "free") => () => [200, {
  org: { tier }, machines: 0, snapshots: 1, limits: { maxMachines: 1, maxSnapshots: 5 },
  cost: { starts: { enforced: true, windows: [
    { window: "day", included: 100, used: dayUsed, max: 100, charge: false },
    { window: "hour", included: 50, used: hourUsed, max: 50, charge: false },
    { window: "minute", included: 3, used: 0, max: 3, charge: false },
  ] } },
}];
const machine = (extra = {}) => ({ id: MID, name: "emu-x", state: "running", runtime: { ready: true }, metadata: { app: "tocvinhuni", via: "emulator" }, ...extra });

function happyRoutes(over = {}) {
  return {
    "GET /v1/usage": usage(82),
    "GET /v1/machines": () => [200, { machines: [] }],
    "POST /v1/machines": () => [202, { id: "op_create", machineId: MID, type: "create", state: "queued" }],
    "GET /v1/operations/op_create": () => [200, { id: "op_create", state: "succeeded" }],
    [`GET /v1/machines/${MID}`]: () => [200, machine()],
    [`POST /v1/machines/${MID}/desktop`]: () => [200, { installed: true, installing: false, running: true, failed: false }],
    [`POST /v1/machines/${MID}/desktop/stream`]: () => [200, { url: `https://dashboard.instabox.sh/desktop/${MID}#token=tok_abc`, expiresAt: "2026-12-02T11:00:00Z" }],
    ...over,
  };
}

beforeEach(() => {
  calls = [];
  try {
    sqlite.exec("DELETE FROM sandbox_launches"); // bang do lib tao 1 lan / tien trinh
  } catch { /* chua co bang */ }
});
afterEach(() => { globalThis.fetch = realFetch; });

test("emulator: khoi dong tu snapshot -> iframeUrl dashboard.instabox.sh, khong lo khoa, ghi so Turso", async () => {
  mockFetch(happyRoutes());
  const r = await emu.launchEmulator({}, NOW);
  assert.equal(r.sandboxId, MID);
  assert.equal(r.iframeUrl, `https://dashboard.instabox.sh/desktop/${MID}#token=tok_abc`);
  assert.ok(!JSON.stringify(r).includes("ibk_test_secret_key"));
  const create = calls.find((c) => c.key === "POST /v1/machines");
  assert.equal(create.body.snapshotId, SNAP);
  assert.deepEqual(create.body.metadata, { app: "tocvinhuni", via: "emulator" });
  assert.equal(create.body.vault, false, "khong giao Vault cua chu tai khoan vao may gia lap");
  assert.equal(create.body.autoSuspendAfterSeconds, undefined, "goi Free tu choi idle khac 30 phut -> khong gui");
  assert.ok(create.headers["Idempotency-Key"]);
  const stream = calls.find((c) => c.key.endsWith("/desktop/stream"));
  assert.equal(stream.body.viewOnly, false);
  const desk = calls.find((c) => c.key.endsWith("/desktop"));
  assert.equal(desk.body.action, "start");
  for (const c of calls) {
    assert.equal(c.headers["X-API-Key"], "ibk_test_secret_key");
    assert.ok(c.signal, `${c.key}: moi request phai co timeout`);
  }
  const rows = sqlite.prepare("SELECT machine_id, snapshot_id FROM sandbox_launches").all();
  assert.deepEqual(rows.map((x) => ({ ...x })), [{ machine_id: MID, snapshot_id: SNAP }]);
});

test("emulator: goi tra phi -> tu tam dung sau 300 giay", async () => {
  mockFetch(happyRoutes({ "GET /v1/usage": usage(10, 2, "pro") }));
  await emu.launchEmulator({}, NOW);
  assert.equal(calls.find((c) => c.key === "POST /v1/machines").body.autoSuspendAfterSeconds, 300);
});

test("emulator L3: con 9 luot/ngay -> 429 quota_low, KHONG tao may; con dung 10 -> duoc phep", async () => {
  mockFetch(happyRoutes({ "GET /v1/usage": usage(91) }));
  await assert.rejects(emu.launchEmulator({}, NOW), (e) => e.code === "quota_low" && e.status === 429);
  assert.ok(!calls.some((c) => c.key === "POST /v1/machines"), "khong duoc goi tao may");
  const res = emu.emulatorError(Object.assign(new (await import("../lib/instabox.js")).InstaBoxError("", { code: "quota_low" }), { which: "day", quota: { remaining: 9, day: { remaining: 9 }, hour: { remaining: 48 } } }));
  assert.equal(res.status, 429);
  assert.match((await res.json()).error, /Chỉ còn 9 lượt.*dưới 10/);

  calls = [];
  mockFetch(happyRoutes({ "GET /v1/usage": usage(90) }));
  const ok = await emu.launchEmulator({}, NOW);
  assert.equal(ok.sandboxId, MID);
});

test("emulator L3: InstaBox bao it nhung so Turso con 41 luot/gio -> van chan (lay so lon hon)", async () => {
  mockFetch(happyRoutes({ "GET /v1/usage": usage(41, 0) }));
  await emu.launchEmulator({}, NOW - 7_200_000); // dam bao bang so dem da tao (luot nay ngoai cua so 60 phut)
  const ins = sqlite.prepare("INSERT INTO sandbox_launches (machine_id, created_at) VALUES (?, ?)");
  for (let i = 0; i < 41; i++) ins.run(`m_${String(i).padStart(26, "a")}`, NOW - 60_000 * (i + 1) / 2);
  calls = [];
  await assert.rejects(emu.launchEmulator({}, NOW), (e) => e.code === "quota_low" && e.which === "hour");
  assert.ok(!calls.some((c) => c.key === "POST /v1/machines"));
});

test("emulator: khong doc duoc han ngach (mat ket noi) -> tu choi, khong tao may", async () => {
  globalThis.fetch = async () => { throw new TypeError("fetch failed"); };
  await assert.rejects(emu.launchEmulator({}, NOW), (e) => e.code === "network");
});

test("emulator: da co phien gia lap giu slot -> 409 emulator_exists kem sandboxId (de ket noi lai / ngat)", async () => {
  mockFetch(happyRoutes({
    "GET /v1/usage": () => { const [s, b] = usage(50)(); return [s, { ...b, machines: 1 }]; },
    "GET /v1/machines": () => [200, { machines: [machine()] }],
  }));
  await assert.rejects(emu.launchEmulator({}, NOW), (e) => e.code === "emulator_exists" && e.sandboxId === MID);
});

test("emulator: link stream tu domain la -> chan, loi van kem sandboxId de ngat ket noi", async () => {
  mockFetch(happyRoutes({ [`POST /v1/machines/${MID}/desktop/stream`]: () => [200, { url: "https://evil.example/desktop/x", expiresAt: null }] }));
  await assert.rejects(emu.launchEmulator({}, NOW), (e) => e.code === "stream_url_invalid" && e.sandboxId === MID);
  assert.throws(() => emu.checkStreamUrl("https://dashboard.instabox.sh.evil.example/desktop/x"));
  assert.throws(() => emu.checkStreamUrl("http://dashboard.instabox.sh/desktop/x"));
  assert.equal(emu.checkStreamUrl("https://dashboard.instabox.sh/desktop/m_1#token=t"), "https://dashboard.instabox.sh/desktop/m_1#token=t");
});

test("emulator: workspace key bi 403 permission_denied khi tao link -> thong bao can personal key", async () => {
  mockFetch(happyRoutes({ [`POST /v1/machines/${MID}/desktop/stream`]: () => [403, { error: { code: "permission_denied", message: "creator only" } }] }));
  const err = await emu.launchEmulator({}, NOW).catch((e) => e);
  const res = emu.emulatorError(err);
  const body = await res.json();
  assert.equal(res.status, 502, "khong tra 403 (de client khong nham la mat phien admin)");
  assert.equal(body.sandboxId, MID);
  assert.match(body.error, /personal key/);
});

test("emulator: may len cham hon ngan sach -> { pending }, goi tiep bang sandboxId khong tao may moi", async () => {
  mockFetch(happyRoutes({ "GET /v1/operations/op_create": () => [200, { id: "op_create", state: "running" }] }));
  const r = await emu.launchEmulator({}, NOW, 1000);
  assert.equal(r.pending, true);
  assert.equal(r.sandboxId, MID);
  calls = [];
  mockFetch(happyRoutes());
  const done = await emu.launchEmulator({ sandboxId: MID });
  assert.ok(done.iframeUrl);
  assert.ok(!calls.some((c) => c.key === "POST /v1/machines"), "tiep tuc khong ton luot tao may");
  assert.ok(!calls.some((c) => c.key === "GET /v1/usage"));
});

test("emulator: snapshot khong khoa -> chi nhan snapshot co that trong tai khoan", async () => {
  delete process.env.INSTABOX_SNAPSHOT_ID;
  try {
    mockFetch(happyRoutes({ "GET /v1/snapshots": () => [200, { snapshots: [{ id: SNAP, name: "base", status: "ready" }] }] }));
    await assert.rejects(emu.launchEmulator({ snapshotId: "sn_cccccccccccccccccccccccccc" }, NOW), (e) => e.code === "snapshot_unknown");
    await assert.rejects(emu.launchEmulator({}, NOW), (e) => e.code === "snapshot_required");
    assert.ok(!calls.some((c) => c.key === "POST /v1/machines"));
    const ok = await emu.launchEmulator({ snapshotId: SNAP }, NOW);
    assert.equal(ok.sandboxId, MID);
  } finally {
    process.env.INSTABOX_SNAPSHOT_ID = SNAP;
  }
});

test("emulator: ngat ket noi -> thu hoi link + DELETE co X-Confirm-Delete; may la -> 403; may da mat -> thanh cong", async () => {
  mockFetch({
    [`GET /v1/machines/${MID}`]: () => [200, machine()],
    [`DELETE /v1/machines/${MID}/desktop/stream`]: () => [204],
    [`DELETE /v1/machines/${MID}`]: () => [202, { id: "op_del", state: "queued" }],
  });
  const r = await emu.stopEmulator(MID, NOW);
  assert.equal(r.success, true);
  const keys = calls.map((c) => c.key);
  assert.ok(keys.indexOf(`DELETE /v1/machines/${MID}/desktop/stream`) < keys.indexOf(`DELETE /v1/machines/${MID}`), "thu hoi link truoc khi xoa");
  assert.equal(calls.find((c) => c.key === `DELETE /v1/machines/${MID}`).headers["X-Confirm-Delete"], MID);

  calls = [];
  mockFetch({ [`GET /v1/machines/${MID}`]: () => [200, machine({ metadata: { app: "tocvinhuni", by: "admin" } })] });
  await assert.rejects(emu.stopEmulator(MID, NOW), (e) => e.code === "not_emulator");
  assert.ok(!calls.some((c) => c.key.startsWith("DELETE")));

  mockFetch({});
  assert.deepEqual(await emu.stopEmulator(MID, NOW), { success: true, alreadyGone: true });
  await assert.rejects(emu.stopEmulator("m_1; rm -rf", NOW), (e) => e.code === "bad_request");
});

test("CSP: frame-src khai bao dung origin trinh xem, khong wildcard *, script-src khong unsafe-inline", () => {
  const src = readFileSync(new URL("../middleware.ts", import.meta.url), "utf8");
  const frame = src.match(/"frame-src ([^"]+)"/)[1];
  assert.ok(frame.split(/\s+/).includes(emu.STREAM_ORIGIN), "frame-src phai co https://dashboard.instabox.sh");
  assert.ok(!frame.includes("*"), "khong wildcard trong frame-src");
  const script = src.match(/`script-src ([^`]+)`/)[1];
  assert.ok(!script.includes("unsafe-inline"));
});

test("emulator: may 'stopped' nhung con thao tac dang chay (admin vua bam Khoi dong) -> cho thao tac do, khong gui start trung", async () => {
  let n = 0;
  mockFetch(happyRoutes({
    [`GET /v1/machines/${MID}`]: () => [200, n++ === 0 ? machine({ state: "stopped", operationId: "op_admin" }) : machine()],
    "GET /v1/operations/op_admin": () => [200, { id: "op_admin", type: "start", state: "succeeded" }],
  }));
  const r = await emu.bringUp(MID, Date.now() + 30000);
  assert.ok(!r.pending);
  assert.ok(calls.some((c) => c.key === "GET /v1/operations/op_admin"));
  assert.ok(!calls.some((c) => c.key === `POST /v1/machines/${MID}/start`), "khong gui start khi may dang co thao tac");
});

test("emulator: start bi 409 operation_conflict (thao tac chen vao) -> doc lai may roi tiep tuc, khong bao loi", async () => {
  let n = 0;
  mockFetch(happyRoutes({
    [`GET /v1/machines/${MID}`]: () => [200, n++ === 0 ? machine({ state: "stopped" }) : machine()],
    [`POST /v1/machines/${MID}/start`]: () => [409, { error: { code: "operation_conflict", message: "busy", retryable: false } }],
  }));
  const r = await emu.bringUp(MID, Date.now() + 30000);
  assert.ok(!r.pending);
  assert.equal(calls.filter((c) => c.key === `POST /v1/machines/${MID}/start`).length, 1);
});
