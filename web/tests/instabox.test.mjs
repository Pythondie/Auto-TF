// Kiem thu lib/instabox.js: fetch gia (khong goi mang that), kiem tra header bi mat, han ngach, loi, timeout.
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";

process.env.INSTABOX_API_KEY = "ibk_test_secret_key";
const ib = await import("../lib/instabox.js");

const realFetch = globalThis.fetch;
let calls = [];
/** routes: { "METHOD /path": (req) => [status, body, headers?] | Promise<never> } */
function mockFetch(routes) {
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(url);
    const method = (init.method || "GET").toUpperCase();
    const key = `${method} ${u.pathname}`;
    calls.push({ key, url: String(url), headers: init.headers || {}, body: init.body ? JSON.parse(init.body) : undefined, signal: init.signal });
    const h = routes[key] || routes[`${method} *`];
    if (!h) return new Response(JSON.stringify({ error: { code: "not_found", message: "no route", retryable: false } }), { status: 404 });
    const out = await h(init);
    const [status, body, headers = {}] = out;
    return new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
  };
}

beforeEach(() => { calls = []; });
afterEach(() => { globalThis.fetch = realFetch; });

const NOW = Date.UTC(2026, 10, 30, 22, 30); // 22:30 UTC -> reset sau 1 gio 30 phut

test("instabox: gui X-API-Key + Idempotency-Key, khong lo khoa trong ket qua", async () => {
  mockFetch({
    "GET /v1/usage": () => [200, { org: { tier: "free", name: "me" }, machines: 1, snapshots: 2, limits: { maxMachines: 1, maxSnapshots: 5 }, cost: { starts: { enforced: true, windows: [
      { window: "day", included: 100, used: 85, max: 100, charge: false, calendar: true },
      { window: "hour", included: 50, used: 3, max: 50, charge: false },
      { window: "minute", included: 3, used: 0, max: 3, charge: false },
    ] } } }],
    "GET /v1/machines": () => [200, { machines: [{ id: "m_1", name: "box", state: "running", runtime: { ready: true }, template: { id: "agent-browser" }, spec: { vcpus: 4, memMiB: 8192, persistentDiskGiB: 20 }, metadata: { app: "tocvinhuni" }, createdAt: "2026-11-30T20:00:00Z" }], nextCursor: null }],
    "GET /v1/snapshots": () => [200, { snapshots: [{ id: "sn_1", name: "base", status: "ready", exclusiveBytes: 1 << 30, createdAt: "2026-11-29T00:00:00Z" }] }],
    "GET /v1/machines/m_1/ports": () => [200, { ports: [{ port: 3000, name: "Web", url: "https://3000-m_1.instabox.dev", access: "public" }] }],
  });
  const s = await ib.instaboxStatus(NOW);
  assert.equal(s.configured, true);
  assert.equal(s.connected, true);
  assert.equal(s.machines[0].ours, true);
  assert.equal(s.machines[0].ports[0].url, "https://3000-m_1.instabox.dev");
  assert.equal(s.snapshots[0].bytes, 1 << 30);
  assert.equal(s.quota.source, "api");
  assert.deepEqual(s.quota.windows.map((w) => w.window), ["minute", "hour", "day"]);
  const day = s.quota.windows.find((w) => w.window === "day");
  assert.equal(day.level, "warn"); // 85/100 >= 80%
  assert.equal(day.remaining, 15);
  assert.equal(s.quota.resetAt, "2026-12-01T00:00:00.000Z");
  assert.equal(s.quota.slots.machines.level, "full");
  for (const c of calls) {
    assert.equal(c.headers["X-API-Key"], "ibk_test_secret_key");
    assert.ok(c.url.startsWith("https://api.instabox.sh/v1/"));
    assert.ok(c.signal, "moi request phai co timeout (AbortSignal)");
  }
  assert.ok(!JSON.stringify(s).includes("ibk_test_secret_key"), "khoa khong duoc nam trong du lieu tra client");
});

test("instabox: chua cau hinh -> configured=false, khong goi mang", async () => {
  const saved = process.env.INSTABOX_API_KEY;
  process.env.INSTABOX_API_KEY = "";
  mockFetch({});
  try {
    assert.deepEqual(await ib.instaboxStatus(NOW), { configured: false });
    assert.equal(calls.length, 0);
    await assert.rejects(ib.ib("/v1/usage"), (e) => e.code === "not_configured");
  } finally {
    process.env.INSTABOX_API_KEY = saved;
  }
});

test("instabox: INSTABOX_API_URL chi nhan https origin (chong tro khoa sang may chu la)", () => {
  const saved = process.env.INSTABOX_API_URL;
  try {
    process.env.INSTABOX_API_URL = "http://evil.example";
    assert.equal(ib.apiBase(), "https://api.instabox.sh");
    process.env.INSTABOX_API_URL = "https://user:pw@evil.example";
    assert.equal(ib.apiBase(), "https://api.instabox.sh");
    process.env.INSTABOX_API_URL = "https://api.staging.instabox.sh/v1/x";
    assert.equal(ib.apiBase(), "https://api.staging.instabox.sh");
  } finally {
    if (saved === undefined) delete process.env.INSTABOX_API_URL;
    else process.env.INSTABOX_API_URL = saved;
  }
});

test("instabox: han ngach uoc tinh khi API chua tra cost.starts + cong tao may", () => {
  const machines = [
    { createdAt: new Date(NOW - 30_000).toISOString() },
    { createdAt: new Date(NOW - 20 * 60_000).toISOString() },
    { createdAt: "2026-11-29T23:00:00Z" }, // hom qua (UTC) -> khong tinh vao ngay
  ];
  const q = ib.computeQuota({ org: { tier: "free" }, machines: 3, limits: { maxMachines: 5, maxSnapshots: 5 } }, machines, NOW);
  assert.equal(q.source, "estimate");
  assert.deepEqual(q.windows.map((w) => [w.window, w.used, w.max]), [["minute", 1, 3], ["hour", 2, 50], ["day", 2, 100]]);
  const gate = ib.createGate(q);
  assert.equal(gate.blocked, undefined);
  assert.ok(gate.warnings.some((w) => w.includes("ước tính")));

  const full = ib.computeQuota({ org: { tier: "free" }, machines: 1, limits: { maxMachines: 1 } }, [], NOW);
  assert.match(ib.createGate(full).blocked, /Đã đủ 1\/1 máy/);

  const dayFull = ib.computeQuota({ org: { tier: "free" }, machines: 0, limits: { maxMachines: 1 }, cost: { starts: { windows: [{ window: "day", included: 100, used: 100, max: 100, charge: false }] } } }, [], NOW);
  assert.match(ib.createGate(dayFull).blocked, /Hết lượt tạo máy hôm nay.*00:00 UTC/);
});

test("instabox: 429 rate_limited -> thong bao tieng Viet + Retry-After", async () => {
  mockFetch({
    "POST /v1/machines": () => [429, { error: { code: "rate_limited", reason: "starts_per_hour", message: "starts per hour limit reached", retryable: true, retryAfterSeconds: 1200 } }, { "retry-after": "1200" }],
  });
  await assert.rejects(ib.createSandbox({ name: "Thử Nghiệm Rạp Phim!" }), (e) => {
    assert.equal(e.code, "rate_limited");
    assert.equal(e.retryAfter, 1200);
    assert.equal(ib.describeError(e), "Vượt hạn ngạch: đã dùng hết lượt tạo máy trong 60 phút qua – thử lại sau 20 phút");
    return true;
  });
  const c = calls[0];
  assert.ok(c.headers["Idempotency-Key"], "tao may can Idempotency-Key");
  assert.equal(c.body.name, "thu-nghiem-rap-phim");
  assert.equal(c.body.templateId, "agent-browser");
  assert.equal(c.body.failFast, true);
  assert.equal(c.body.metadata.app, "tocvinhuni");
});

test("instabox: xoa may gui X-Confirm-Delete; ID la bi tu choi truoc khi goi mang", async () => {
  mockFetch({ "DELETE /v1/machines/m_9": () => [202, { id: "op_1", machineId: "m_9", type: "delete", state: "queued", error: null }] });
  const op = await ib.machineAction("m_9", "delete");
  assert.equal(op.state, "queued");
  assert.equal(calls[0].headers["X-Confirm-Delete"], "m_9");
  await assert.rejects(ib.machineAction("../../v1/keys", "delete"), (e) => e.code === "bad_request");
  await assert.rejects(ib.machineAction("m_9", "rm -rf"), (e) => e.code === "bad_request");
  assert.equal(calls.length, 1);
});

test("instabox: timeout ro rang -> InstaBoxError code=timeout", async () => {
  globalThis.fetch = (url, init) => new Promise((_, reject) => {
    init.signal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "TimeoutError" })));
  });
  const t0 = Date.now();
  const keepAlive = setTimeout(() => {}, 5000); // AbortSignal.timeout dung timer unref -> giu event loop trong luc cho
  await assert.rejects(ib.ib("/v1/usage", { timeoutMs: 150 }), (e) => {
    assert.equal(e.code, "timeout");
    assert.match(ib.describeError(e), /không phản hồi/);
    return true;
  });
  clearTimeout(keepAlive);
  assert.ok(Date.now() - t0 < 2000);
  globalThis.fetch = () => Promise.reject(new TypeError("fetch failed"));
  await assert.rejects(ib.ib("/v1/usage"), (e) => e.code === "network" && ib.describeError(e) === "Mất kết nối tới InstaBox");
});

test("instabox: chay kich ban -> timeoutSeconds gioi han, cat dau ra, tom tat Telegram", async () => {
  mockFetch({ "POST /v1/machines/m_1/exec": () => [200, { stdout: "PASS / -> 200\n".repeat(1000), stderr: "", exitCode: 0, timedOut: false, truncated: false }] });
  const run = await ib.runInSandbox("m_1", { preset: "site", timeoutSeconds: 999 });
  assert.equal(calls[0].body.timeoutSeconds, ib.EXEC_MAX_SECONDS);
  assert.match(calls[0].body.cmd, /\/cinema\/abc/);
  assert.equal(calls[0].headers["Idempotency-Key"], undefined, "exec khong dung Idempotency-Key");
  assert.equal(run.exitCode, 0);
  assert.match(run.stdout, /cắt bớt/);
  const text = ib.formatRunSummary("box", run);
  assert.match(text, /^✅ InstaBox · Kiểm thử website từ sandbox trên box/);
  await assert.rejects(ib.runInSandbox("m_1", { preset: "nope" }), (e) => e.code === "bad_request");
  await assert.rejects(ib.runInSandbox("m_1", { cmd: "x".repeat(2001) }), (e) => e.code === "bad_request");
});

test("instabox: bao cao bao tri co dong InstaBox khi da cau hinh", async () => {
  const { formatReport } = await import("../lib/maintenance.js");
  const base = { at: NOW, otp: { deleted: 0 }, streams: { skipped: "x" }, autopilot: { schedules: [], retries: [] }, workflows: { success: 1, failure: 0, per: {} } };
  assert.ok(!formatReport({ ...base, instabox: { skipped: "chưa cấu hình" } }).includes("InstaBox"));
  const t = formatReport({ ...base, instabox: { machines: 1, running: 1, snapshots: 2, dayUsed: 4, dayMax: 100 } });
  assert.match(t, /🧪 InstaBox: 1 máy \(1 đang chạy\) · 2 snapshot · lượt tạo hôm nay 4\/100 · nhớ dọn dẹp/);
});

test("instabox: may dang co thao tac khac (409 operation_conflict) -> tra thao tac dang chay de theo doi, khong bao loi", async () => {
  mockFetch({
    "POST /v1/machines/m_7/start": () => [409, { error: { code: "operation_conflict", message: "machine has an operation in progress", retryable: false } }],
    "GET /v1/machines/m_7": () => [200, { id: "m_7", name: "phone", state: "stopped", operationId: "op_busy", desiredState: "running" }],
    "GET /v1/operations/op_busy": () => [200, { id: "op_busy", machineId: "m_7", type: "start", state: "running", phase: "booting", error: null }],
  });
  const op = await ib.machineAction("m_7", "start");
  assert.equal(op.id, "op_busy");
  assert.equal(op.conflict, true);
  assert.equal(op.requested, "start");
  assert.equal(op.type, "start");
  // Khong co operationId -> van bao loi conflict nhu cu (thong diep ro rang)
  mockFetch({
    "POST /v1/machines/m_7/start": () => [409, { error: { code: "operation_conflict", message: "busy", retryable: false } }],
    "GET /v1/machines/m_7": () => [200, { id: "m_7", name: "phone", state: "stopped", operationId: null }],
  });
  await assert.rejects(ib.machineAction("m_7", "start"), (e) => e.code === "operation_conflict" && /thao tác khác chạy dở/.test(ib.describeError(e)));
});
