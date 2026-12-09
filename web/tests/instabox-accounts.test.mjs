// Kiem thu NHIEU TAI KHOAN InstaBox (INSTABOX_API_KEY + INSTABOX_API_KEY_2): moi tai khoan Free = 1 may.
// May moi tao o tai khoan con cho, thao tac theo ID may dung dung khoa cua tai khoan so huu, so dem Turso tach rieng.
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";

const K1 = "ibk_account_one_key";
const K2 = "ibk_account_two_key";
process.env.INSTABOX_API_KEY = K1;
process.env.INSTABOX_API_KEY_2 = K2;
delete process.env.INSTABOX_SNAPSHOT_ID;
delete process.env.INSTABOX_PHONE_SNAPSHOTS;
const ibx = await import("../lib/instabox.js");
const emu = await import("../lib/sandbox-emulator.js");
const phone = await import("../lib/cloud-phone.js");
const hook = await import("../lib/instabox-webhook.js");
const { sqlite } = await import("./mocks/db.mjs");

const NOW = Date.UTC(2026, 11, 2, 10, 0);
const iso = (t) => new Date(t).toISOString();
const ID = (c) => `m_${c.repeat(26)}`;
const SNAP2 = "sn_ssssssssssssssssssssssssss";

const usage = (machines, { day = 20, hour = 2, minute = 0 } = {}) => [200, {
  org: { tier: "free" }, machines, snapshots: 0, limits: { maxMachines: 1, maxSnapshots: 5 },
  cost: { starts: { enforced: true, windows: [
    { window: "day", included: 100, used: day, max: 100 },
    { window: "hour", included: 50, used: hour, max: 50 },
    { window: "minute", included: 3, used: minute, max: 3 },
  ] } },
}];

/** Tai khoan gia: moi tai khoan co danh sach may / snapshot / luot rieng; route chon theo header X-API-Key. */
function accounts(state) {
  const realFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(url);
    const method = (init.method || "GET").toUpperCase();
    const key = init.headers?.["X-API-Key"];
    const acct = key === K1 ? 1 : key === K2 ? 2 : 0;
    const s = state[acct];
    const path = u.pathname;
    calls.push({ acct, key: `${method} ${path}`, body: init.body ? JSON.parse(init.body) : undefined });
    const res = (status, body) => new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    if (!s) return res(401, { error: { code: "invalid_key", message: "bad key" } });
    if (method === "GET" && path === "/v1/usage") return res(...usage(s.machines.length, s.usage));
    if (method === "GET" && path === "/v1/machines") return res(200, { machines: s.machines });
    if (method === "GET" && path === "/v1/snapshots") return res(200, { snapshots: s.snapshots || [] });
    if (method === "POST" && path === "/v1/machines") {
      const body = JSON.parse(init.body);
      const m = { id: s.newId, name: body.name, state: "running", createdAt: iso(NOW), runtime: { ready: true }, metadata: body.metadata };
      s.machines.push(m);
      return res(202, { id: `op_${acct}`, machineId: m.id, state: "queued" });
    }
    if (method === "GET" && path === `/v1/operations/op_${acct}`) return res(200, { id: `op_${acct}`, state: "succeeded" });
    if (method === "GET" && path.startsWith("/v1/operations/op_")) return res(200, { id: path.split("/").pop(), state: "succeeded" });
    const mm = path.match(/^\/v1\/machines\/(m_[a-z2-7]{26})(\/.*)?$/);
    const m = mm && s.machines.find((x) => x.id === mm[1]);
    if (!m) return res(404, { error: { code: "not_found", message: "no machine" } });
    const rest = mm[2] || "";
    if (method === "GET" && !rest) return res(200, m);
    if (method === "POST" && rest === "/desktop") return res(200, { installed: true, running: true });
    if (method === "POST" && rest === "/desktop/stream") return res(200, { url: `https://dashboard.instabox.sh/desktop/${m.id}#token=t${acct}`, expiresAt: iso(NOW + 3_600_000) });
    if (method === "DELETE" && rest === "/desktop/stream") return res(204, null);
    if (method === "POST" && (rest === "/stop" || rest === "/start")) {
      m.state = rest === "/stop" ? "stopped" : "running";
      return res(202, { id: `op_${rest.slice(1)}_${acct}`, machineId: m.id, type: rest.slice(1), state: "queued" });
    }
    if (method === "DELETE" && !rest) {
      s.machines = s.machines.filter((x) => x !== m);
      return res(202, { id: `op_del_${acct}`, state: "queued" });
    }
    return res(404, { error: { code: "not_found", message: "no route" } });
  };
  return { calls, restore: () => { globalThis.fetch = realFetch; } };
}

const VIP = phone.phoneActor(null, "grant-acct-1"); // nguoi co ma rieng (ten bien VIP giu tu ban cu)
const VIP2 = phone.phoneActor(null, "grant-acct-2"); // nguoi co ma rieng (ten bien VIP giu tu ban cu)
const VIP3 = phone.phoneActor(null, "grant-acct-3"); // nguoi co ma rieng (ten bien VIP giu tu ban cu)
const phoneOf = (id, owner) => ({ id, name: "phone-x", state: "running", createdAt: iso(NOW - 60_000), runtime: { ready: true }, metadata: { app: "tocvinhuni", via: "phone", owner } });

let mock;
beforeEach(() => {
  for (const t of ["sandbox_launches", "cloud_phone_sessions"]) {
    try { sqlite.exec(`DELETE FROM ${t}`); } catch { /* chua co bang */ }
  }
});
afterEach(() => mock?.restore());

test("accounts: doc INSTABOX_API_KEY + _2.._5, bo 'Bearer', bo khoa trung; chi co _2 van tinh la da cau hinh", () => {
  assert.deepEqual(ibx.accountNumbers(), [1, 2]);
  process.env.INSTABOX_API_KEY_3 = `Bearer ${K1}`; // trung tai khoan 1 -> bo
  process.env.INSTABOX_API_KEY_4 = "ibk_four";
  try {
    assert.deepEqual(ibx.accountNumbers(), [1, 2, 4]);
    delete process.env.INSTABOX_API_KEY;
    assert.equal(ibx.instaboxConfigured(), true);
    assert.equal(ibx.currentAccount(), 2);
  } finally {
    process.env.INSTABOX_API_KEY = K1;
    delete process.env.INSTABOX_API_KEY_3;
    delete process.env.INSTABOX_API_KEY_4;
  }
});

test("phone: TK 1 da co nguoi dung -> VIP moi duoc tao may o TK 2 (dung khoa TK 2), so dem Turso ghi account = 2", async () => {
  const busy = ID("a");
  mock = accounts({ 1: { machines: [phoneOf(busy, VIP2.owner)] }, 2: { machines: [], newId: ID("b") } });
  const st = await phone.phoneStatus(VIP, NOW);
  assert.equal(st.busy, false, "con TK 2 -> khong bao 'dang ban'");
  assert.deepEqual(st.quota.slot, { used: 1, max: 2 });
  assert.equal(st.accounts, undefined, "VIP khong thay chi tiet tai khoan");

  const r = await phone.launchPhone(VIP, {}, NOW);
  assert.equal(r.sandboxId, ID("b"));
  assert.match(r.iframeUrl, /#token=t2$/);
  const create = mock.calls.find((c) => c.key === "POST /v1/machines");
  assert.equal(create.acct, 2);
  assert.ok(mock.calls.filter((c) => c.key.startsWith(`POST /v1/machines/${ID("b")}`)).every((c) => c.acct === 2));
  assert.equal(sqlite.prepare("SELECT account FROM sandbox_launches WHERE machine_id = ?").get(ID("b")).account, 2);
});

test("phone: ngat ket noi may o TK 2 -> tu tim tai khoan, DELETE bang khoa TK 2 (khong dung TK 1)", async () => {
  const mine = ID("c");
  mock = accounts({ 1: { machines: [] }, 2: { machines: [phoneOf(mine, VIP.owner)] } });
  const r = await phone.stopPhone(VIP, mine, NOW);
  assert.equal(r.success, true);
  const del = mock.calls.filter((c) => c.key === `DELETE /v1/machines/${mine}`);
  assert.equal(del.length, 1);
  assert.equal(del[0].acct, 2);
});

test("phone: ca 2 tai khoan deu co nguoi dung -> 409 slot_busy; phien cua minh o TK 2 -> 409 phone_exists", async () => {
  mock = accounts({ 1: { machines: [phoneOf(ID("d"), VIP2.owner)] }, 2: { machines: [phoneOf(ID("e"), VIP3.owner)] } });
  await assert.rejects(phone.launchPhone(VIP, {}, NOW), (e) => e.code === "slot_busy");
  const st = await phone.phoneStatus(VIP, NOW);
  assert.equal(st.busy, true);
  mock.restore();
  mock = accounts({ 1: { machines: [phoneOf(ID("f"), VIP2.owner)] }, 2: { machines: [phoneOf(ID("g"), VIP.owner)] } });
  await assert.rejects(phone.launchPhone(VIP, {}, NOW), (e) => e.code === "phone_exists" && e.sandboxId === ID("g"));
});

test("phone: TK 2 con may nhung het luot (con 9/ngay) va TK 1 da day -> 429 quota_low (khong tao)", async () => {
  mock = accounts({ 1: { machines: [phoneOf(ID("h"), VIP2.owner)] }, 2: { machines: [], usage: { day: 91 } } });
  await assert.rejects(phone.launchPhone(VIP, {}, NOW), (e) => e.code === "quota_low");
  assert.equal(mock.calls.filter((c) => c.key === "POST /v1/machines").length, 0);
});

test("emulator: snapshot chi co o TK 2 -> tao o TK 2 du TK 1 dang trong", async () => {
  mock = accounts({
    1: { machines: [], snapshots: [] },
    2: { machines: [], newId: ID("i"), snapshots: [{ id: SNAP2, name: "emu", status: "ready" }] },
  });
  const r = await emu.launchEmulator({ snapshotId: SNAP2 }, NOW);
  assert.equal(r.sandboxId, ID("i"));
  assert.equal(mock.calls.find((c) => c.key === "POST /v1/machines").acct, 2);
  const st = await emu.emulatorStatus(NOW);
  assert.deepEqual(st.snapshots.map((s) => s.id), [SNAP2]);
  assert.equal(st.quota.accounts.length, 2);
});

test("admin: trang thai gop may 2 tai khoan (co so TK), khong lo khoa", async () => {
  mock = accounts({ 1: { machines: [phoneOf(ID("j"), "admin")] }, 2: { machines: [phoneOf(ID("k"), VIP.owner)] } });
  const s = await ibx.instaboxStatus(NOW);
  assert.deepEqual(s.machines.map((m) => [m.id, m.account]), [[ID("j"), 1], [ID("k"), 2]]);
  assert.deepEqual(s.accounts.map((a) => [a.n, a.machines.used, a.machines.max]), [[1, 1, 1], [2, 1, 1]]);
  const text = JSON.stringify(s);
  assert.ok(!text.includes(K1) && !text.includes(K2));
});

test("admin create: tu chon tai khoan con cho; machineAction theo ID dung khoa tai khoan so huu", async () => {
  mock = accounts({ 1: { machines: [phoneOf(ID("l"), "admin")] }, 2: { machines: [], newId: ID("m") } });
  const pick = await ibx.pickCreateAccount({}, NOW);
  assert.equal(pick.account, 2);
  assert.equal(pick.gate.blocked, undefined);
  const created = await ibx.withAccount(pick.account, () => ibx.createSandbox({ name: "thu" }));
  assert.equal(created.account, 2);
  await ibx.machineAction(ID("l"), "stop").catch(() => null);
  const stop = mock.calls.find((c) => c.key === `POST /v1/machines/${ID("l")}/stop`);
  assert.equal(stop?.acct, 1);
});

test("webhook: chap nhan secret cua TK 2 (INSTABOX_WEBHOOK_SECRET_2)", () => {
  const s1 = `whsec_${Buffer.from("secret-for-account-one!").toString("base64")}`;
  const s2 = `whsec_${Buffer.from("secret-for-account-two!").toString("base64")}`;
  process.env.INSTABOX_WEBHOOK_SECRET = s1;
  process.env.INSTABOX_WEBHOOK_SECRET_2 = s2;
  try {
    assert.equal(hook.webhookKeys().length, 2);
    const ts = String(Math.floor(NOW / 1000));
    const sig = hook.signPayload(s2, "msg_1", ts, "{}");
    assert.equal(hook.verifySignature({ id: "msg_1", timestamp: ts, signature: sig, body: "{}" }, hook.webhookKeys(), Number(ts)).ok, true);
  } finally {
    delete process.env.INSTABOX_WEBHOOK_SECRET;
    delete process.env.INSTABOX_WEBHOOK_SECRET_2;
  }
});

// ---------------------------------------------------------------------------- chay song song + nhip tim
const ADMIN = phone.phoneActor({ role: "admin", admin: true });

test("song song: admin mo 2 may cung luc (lane 0/1) -> moi may 1 tai khoan; may thu 3 -> slot_full; VIP van gioi han 1", async () => {
  mock = accounts({ 1: { machines: [], newId: ID("d") }, 2: { machines: [], newId: ID("e") } });
  const [a, b] = await Promise.all([phone.launchPhone(ADMIN, { lane: 0 }, NOW), phone.launchPhone(ADMIN, { lane: 1 }, NOW)]);
  assert.deepEqual([a.sandboxId, b.sandboxId].sort(), [ID("d"), ID("e")]);
  assert.deepEqual(mock.calls.filter((c) => c.key === "POST /v1/machines").map((c) => c.acct).sort(), [1, 2]);
  const st = await phone.phoneStatus(ADMIN, NOW);
  assert.equal(st.sessions.length, 2);
  assert.equal(st.canAddMore, false);
  assert.equal(st.parallel, null, "admin khong gioi han so may (chi theo slot)");
  await assert.rejects(phone.launchPhone(ADMIN, {}, NOW), (e) => e.code === "slot_full");

  mock.restore();
  mock = accounts({ 1: { machines: [phoneOf(ID("f"), VIP.owner)] }, 2: { machines: [], newId: ID("g") } });
  const vs = await phone.phoneStatus(VIP, NOW);
  assert.equal(vs.parallel, 1);
  assert.equal(vs.canAddMore, false, "VIP da giu 1 may -> khong mo them");
  await assert.rejects(phone.launchPhone(VIP, {}, NOW), (e) => e.code === "phone_exists" && e.max === 1);
});

test("song song: INSTABOX_PHONE_VIP_PARALLEL=2 -> VIP mo duoc may thu 2 o TK con trong", async () => {
  process.env.INSTABOX_PHONE_VIP_PARALLEL = "2";
  try {
    mock = accounts({ 1: { machines: [phoneOf(ID("h"), VIP.owner)] }, 2: { machines: [], newId: ID("i") } });
    assert.equal((await phone.phoneStatus(VIP, NOW)).canAddMore, true);
    const r = await phone.launchPhone(VIP, {}, NOW);
    assert.equal(r.sandboxId, ID("i"));
  } finally {
    delete process.env.INSTABOX_PHONE_VIP_PARALLEL;
  }
});

test("nhip tim: detach -> trong 45 giay khong xoa; ping/ket noi lai xoa dau detach; qua han -> reapDetached xoa may", async () => {
  mock = accounts({ 1: { machines: [], newId: ID("j") }, 2: { machines: [], newId: ID("k") } });
  const r = await phone.launchPhone(VIP, {}, NOW);
  const id = r.sandboxId;
  assert.equal(await phone.detachSessions(VIP2, [id], NOW + 1000), 0, "VIP khac khong detach duoc may cua minh");
  assert.equal(await phone.detachSessions(VIP, [id], NOW + 1000), 1);
  assert.deepEqual(await phone.reapDetached([id], NOW + 20_000), [], "con trong 45 giay -> giu may");
  assert.equal(await phone.touchSessions(VIP, [id], NOW + 30_000), 1, "tab moi ping -> xoa dau detach");
  assert.deepEqual(await phone.reapDetached([id], NOW + 120_000), [], "da quay lai -> khong xoa");

  await phone.detachSessions(VIP, [id], NOW + 130_000);
  const gone = await phone.reapDetached([id], NOW + 130_000 + phone.DETACH_GRACE_MS + 1000);
  assert.deepEqual(gone, [id]);
  assert.ok(mock.calls.some((c) => c.key === `DELETE /v1/machines/${id}`));
  assert.equal(sqlite.prepare("SELECT stop_reason FROM cloud_phone_sessions WHERE machine_id = ?").get(id).stop_reason, "abandoned");
});

test("nhip tim: mat nhip tim > 4 phut -> phoneStatus thu hoi may (admin: chi TAT, giu du lieu); phien cu chua co last_seen -> giu", async () => {
  const fresh = ID("l");
  mock = accounts({ 1: { machines: [phoneOf(fresh, "admin")] }, 2: { machines: [phoneOf(ID("m"), VIP.owner)] } });
  sqlite.prepare("INSERT INTO cloud_phone_sessions (machine_id, owner, source, created_at) VALUES (?, 'admin', 'x', ?)").run(fresh, NOW - 600_000);
  await phone.touchSessions(ADMIN, [fresh], NOW - 300_000);
  const st = await phone.phoneStatus(ADMIN, NOW);
  assert.ok(mock.calls.some((c) => c.key === `POST /v1/machines/${fresh}/stop`), "admin mat nhip tim 5 phut -> tat may");
  assert.ok(!mock.calls.some((c) => c.key === `DELETE /v1/machines/${fresh}`), "may admin khong bao gio tu xoa");
  assert.equal(st.sessions.find((x) => x.sandboxId === fresh)?.kept, true);
  assert.equal(st.keep, true);
  // Lan doc sau: may da tat -> khong goi stop lai
  const n = mock.calls.length;
  await phone.phoneStatus(ADMIN, NOW + 60_000);
  assert.ok(!mock.calls.slice(n).some((c) => c.key.includes("/stop")));
  assert.ok(!mock.calls.some((c) => c.key === `DELETE /v1/machines/${ID("m")}`), "khong co ban ghi nhip tim -> khong dong vao");
  assert.ok(st);
});

test("chat luong hinh: screen smooth -> desktop start 960x600; khong gui / sai -> 1280x800", async () => {
  mock = accounts({ 1: { machines: [], newId: ID("n") }, 2: { machines: [], newId: ID("o") } });
  await phone.launchPhone(ADMIN, { screen: "smooth" }, NOW);
  const start = mock.calls.find((c) => c.key === `POST /v1/machines/${ID("n")}/desktop`);
  assert.deepEqual([start.body.width, start.body.height], [960, 600]);
  await phone.launchPhone(ADMIN, { sandboxId: ID("n"), screen: "nope" }, NOW);
  const again = mock.calls.filter((c) => c.key === `POST /v1/machines/${ID("n")}/desktop`).at(-1);
  assert.deepEqual([again.body.width, again.body.height], [1280, 800]);
});

test("giu may admin: Tat may -> POST stop (khong xoa); Bat lai -> start dung may cu + mo lai phien; wipe -> xoa han", async () => {
  const id = ID("p");
  mock = accounts({ 1: { machines: [phoneOf(id, "admin")] }, 2: { machines: [] } });
  const adminActor = ADMIN;
  const r = await phone.stopPhone(adminActor, id, NOW);
  assert.equal(r.kept, true);
  assert.ok(mock.calls.some((c) => c.key === `DELETE /v1/machines/${id}/desktop/stream`), "thu hoi link xem");
  assert.ok(mock.calls.some((c) => c.key === `POST /v1/machines/${id}/stop`));
  assert.ok(!mock.calls.some((c) => c.key === `DELETE /v1/machines/${id}`));
  const st = await phone.phoneStatus(adminActor, NOW + 1000);
  assert.deepEqual(st.sessions.map((x) => [x.sandboxId, x.state, x.kept]), [[id, "stopped", true]]);
  // Bat lai: start chinh may do, khong tao may moi
  const up = await phone.launchPhone(adminActor, { sandboxId: id }, NOW + 2000);
  assert.ok(up.iframeUrl);
  assert.ok(mock.calls.some((c) => c.key === `POST /v1/machines/${id}/start`));
  assert.ok(!mock.calls.some((c) => c.key === "POST /v1/machines"));
  const row = sqlite.prepare("SELECT stopped_at, last_seen FROM cloud_phone_sessions WHERE machine_id = ?").get(id);
  assert.equal(row.stopped_at, null, "phien mo lai -> nhip tim / detach hoat dong tiep");
  assert.equal(row.last_seen, NOW + 2000);
  // Detach qua han -> chi tat, khong xoa
  await phone.detachSessions(adminActor, [id], NOW + 3000);
  assert.deepEqual(await phone.reapDetached([id], NOW + 3000 + phone.DETACH_GRACE_MS + 1000), [id]);
  assert.equal(mock.calls.filter((c) => c.key === `POST /v1/machines/${id}/stop`).length, 2);
  assert.ok(!mock.calls.some((c) => c.key === `DELETE /v1/machines/${id}`));
  // Xoa han
  await phone.stopPhone(adminActor, id, NOW + 200_000, { wipe: true });
  assert.ok(mock.calls.some((c) => c.key === `DELETE /v1/machines/${id}`));
});

test("giu may admin: INSTABOX_PHONE_ADMIN_KEEP=0 -> Ngat xoa may nhu cu; phien VIP luon xoa", async () => {
  const id = ID("q");
  const v = ID("r");
  mock = accounts({ 1: { machines: [phoneOf(id, "admin")] }, 2: { machines: [phoneOf(v, VIP.owner)] } });
  assert.equal((await phone.stopPhone(VIP, v, NOW)).kept, undefined);
  assert.ok(mock.calls.some((c) => c.key === `DELETE /v1/machines/${v}`), "VIP: van xoa (slot dung chung)");
  process.env.INSTABOX_PHONE_ADMIN_KEEP = "0";
  try {
    await phone.stopPhone(ADMIN, id, NOW);
    assert.ok(mock.calls.some((c) => c.key === `DELETE /v1/machines/${id}`));
  } finally {
    delete process.env.INSTABOX_PHONE_ADMIN_KEEP;
  }
});

test("giu may admin: admin ket noi lai may cua VIP (phien ghi 'admin') -> bo roi van XOA may VIP (tra slot); loi mang -> khong xoa nham may admin", async () => {
  const v = ID("s");
  const a = ID("t");
  mock = accounts({ 1: { machines: [phoneOf(v, VIP.owner)] }, 2: { machines: [phoneOf(a, "admin")] } });
  await phone.launchPhone(ADMIN, { sandboxId: v }, NOW);
  await phone.detachSessions(ADMIN, [v], NOW + 1000);
  assert.deepEqual(await phone.reapDetached([v], NOW + 1000 + phone.DETACH_GRACE_MS + 1000), [v]);
  assert.ok(mock.calls.some((c) => c.key === `DELETE /v1/machines/${v}`), "may VIP -> xoa");
  // May admin: GET may loi 500 -> bo qua, khong xoa
  await phone.launchPhone(ADMIN, { sandboxId: a }, NOW);
  await phone.detachSessions(ADMIN, [a], NOW + 1000);
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => ((init.method || "GET") === "GET" && String(url).endsWith(`/v1/machines/${a}`)
    ? new Response(JSON.stringify({ error: { code: "internal", message: "boom", retryable: false } }), { status: 500, headers: { "content-type": "application/json" } })
    : real(url, init));
  try {
    assert.deepEqual(await phone.reapDetached([a], NOW + 1000 + phone.DETACH_GRACE_MS + 1000), []);
  } finally {
    globalThis.fetch = real;
  }
  assert.ok(!mock.calls.some((c) => c.key === `DELETE /v1/machines/${a}`), "khong bao gio xoa may admin vi loi mang");
});

test("giu may admin: Tat may luc may dang co thao tac (vua khoi dong) -> cho thao tac xong roi moi stop", async () => {
  const id = ID("u");
  const m = { ...phoneOf(id, "admin"), operationId: "op_boot_1" };
  mock = accounts({ 1: { machines: [m] }, 2: { machines: [] } });
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).includes("/v1/operations/op_boot_1")) delete m.operationId; // thao tac xong
    return real(url, init);
  };
  try {
    const r = await phone.stopPhone(ADMIN, id, NOW);
    assert.equal(r.kept, true);
    assert.equal(r.pending, false);
  } finally {
    globalThis.fetch = real;
  }
  const keys = mock.calls.map((c) => c.key);
  assert.ok(keys.indexOf("GET /v1/operations/op_boot_1") < keys.indexOf(`POST /v1/machines/${id}/stop`), "cho thao tac truoc roi moi stop");
  assert.ok(keys.includes(`POST /v1/machines/${id}/stop`));
});
