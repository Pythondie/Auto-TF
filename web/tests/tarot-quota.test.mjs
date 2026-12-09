import test from "node:test";
import assert from "node:assert/strict";

delete process.env.TURSO_DATABASE_URL;
delete process.env.TURSO_AUTH_TOKEN;
const q = await import("../lib/tarot-quota.js");
const { FREE_PER_DAY, IP_PER_DAY, memory, quotaKeys, quotaStatus, reserve, secondsToReset, unlimited, validDeviceId, newDeviceId, vnDay } = q;

const guest = { role: "guest", approved: false, user: null };
const member = { role: "user", approved: false, user: { id: "abc123", status: "pending" } }; // chua duoc admin duyet
const vip = { role: "user", approved: true, user: { id: "v1", status: "approved" } }; // thanh vien da duyet (ten bien giu tu ban cu)
const admin = { role: "admin", approved: true, user: null };

test("vnDay: doi ngay luc 00:00 gio Viet Nam (17:00 UTC)", () => {
  assert.equal(vnDay(Date.parse("2026-11-28T16:59:59Z")), "2026-11-28");
  assert.equal(vnDay(Date.parse("2026-11-28T17:00:00Z")), "2026-11-29");
  assert.equal(secondsToReset(Date.parse("2026-11-28T16:59:00Z")), 60);
});

test("quotaKeys: thanh vien da duyet / admin khong gioi han; chua duyet theo tai khoan; khach theo thiet bi + tran IP", () => {
  assert.ok(unlimited(vip) && unlimited(admin) && !unlimited(member) && !unlimited(guest));
  assert.ok(!unlimited({ role: "vip", vip: true, user: { id: "old" } }), "VIP cu chua duoc duyet lai -> co han muc");
  assert.deepEqual(quotaKeys(vip, { deviceId: newDeviceId(), ip: "1.2.3.4" }), []);
  assert.deepEqual(quotaKeys(admin, { ip: "1.2.3.4" }), []);
  assert.deepEqual(quotaKeys(member, { deviceId: newDeviceId(), ip: "1.2.3.4" }), [{ key: "u:abc123", limit: FREE_PER_DAY }]);
  const id = newDeviceId();
  assert.ok(validDeviceId(id) && !validDeviceId("x") && !validDeviceId("a b".repeat(8)));
  const g = quotaKeys(guest, { deviceId: id, ip: "1.2.3.4" });
  assert.equal(g.length, 2);
  assert.deepEqual(g[0], { key: `d:${id}`, limit: FREE_PER_DAY });
  assert.match(g[1].key, /^ip:[A-Za-z0-9_-]{22}$/);
  assert.ok(!g[1].key.includes("1.2.3.4"));
  assert.equal(g[1].limit, IP_PER_DAY);
  // khong co cookie hop le -> chi con IP, gioi han 3
  assert.equal(quotaKeys(guest, { deviceId: "bad", ip: "1.2.3.4" })[0].limit, FREE_PER_DAY);
});

test("reserve: khach 3 luot / ngay, luot thu 4 bi chan, sang ngay moi duoc lai", async () => {
  memory.clear();
  const keys = quotaKeys(guest, { deviceId: newDeviceId(), ip: "5.6.7.8" });
  const day1 = Date.parse("2026-11-28T03:00:00Z");
  for (let i = FREE_PER_DAY - 1; i >= 0; i -= 1) {
    const r = await reserve(keys, day1);
    assert.equal(r.ok, true);
    assert.equal(r.quota.remaining, i);
  }
  const blocked = await reserve(keys, day1);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.quota.remaining, 0);
  assert.ok(blocked.retryAfter > 0);
  assert.deepEqual(await quotaStatus(keys, day1), { unlimited: false, limit: FREE_PER_DAY, remaining: 0 });
  const day2 = Date.parse("2026-11-28T18:00:00Z"); // 01:00 ngay 29 gio VN
  assert.equal((await reserve(keys, day2)).ok, true);
});

test("reserve: AI loi -> hoan luot; release chi tinh 1 lan", async () => {
  memory.clear();
  const keys = quotaKeys(member, {});
  const now = Date.parse("2026-11-28T03:00:00Z");
  const r = await reserve(keys, now);
  await r.release();
  await r.release();
  assert.equal((await quotaStatus(keys, now)).remaining, FREE_PER_DAY);
});

test("reserve: doi cookie khong lach duoc tran IP", async () => {
  memory.clear();
  const now = Date.parse("2026-11-28T03:00:00Z");
  let ok = 0;
  for (let i = 0; i < 30; i += 1) {
    const r = await reserve(quotaKeys(guest, { deviceId: newDeviceId(), ip: "9.9.9.9" }), now);
    if (r.ok) ok += 1;
  }
  assert.equal(ok, IP_PER_DAY);
});

test("reserve: thanh vien da duyet khong gioi han", async () => {
  const r = await reserve(quotaKeys(vip, { ip: "1.1.1.1" }));
  assert.deepEqual(r.quota, { unlimited: true });
  assert.deepEqual(await quotaStatus([]), { unlimited: true });
});

test("Tarot va Kinh Dich dem luot RIENG (moi loai 3 / ngay)", async () => {
  memory.clear();
  const now = Date.parse("2026-11-28T03:00:00Z");
  const dev = newDeviceId();
  const tarot = quotaKeys(guest, { deviceId: dev, ip: "7.7.7.7" });
  const iching = quotaKeys(guest, { deviceId: dev, ip: "7.7.7.7" }, "iching");
  assert.notEqual(tarot[0].key, iching[0].key);
  assert.match(iching[0].key, /^kd:d:/);
  assert.match(quotaKeys(member, {}, "iching")[0].key, /^kd:u:abc123$/);
  assert.equal(quotaKeys(member, {}, "khac")[0].key, "u:abc123"); // loai la -> tarot
  assert.deepEqual(quotaKeys(vip, { ip: "1.1.1.1" }, "iching"), []);
  for (let i = 0; i < FREE_PER_DAY; i += 1) assert.equal((await reserve(tarot, now)).ok, true);
  assert.equal((await reserve(tarot, now)).ok, false);
  // Het luot Tarot van con du luot Kinh Dich
  assert.deepEqual(await quotaStatus(iching, now), { unlimited: false, limit: FREE_PER_DAY, remaining: FREE_PER_DAY });
  for (let i = FREE_PER_DAY - 1; i >= 0; i -= 1) assert.equal((await reserve(iching, now)).quota.remaining, i);
  assert.equal((await reserve(iching, now)).ok, false);
});

test("Giai mong / Hop tuoi / Xem ngay / AI viet: moi loai 1 quy rieng; AI viet 10 / ngay", async () => {
  memory.clear();
  const { QUOTA_KINDS, kindLimit } = q;
  const now = Date.parse("2026-11-28T03:00:00Z");
  const dev = newDeviceId();
  const prefixes = Object.values(QUOTA_KINDS);
  assert.equal(new Set(prefixes).size, prefixes.length);
  assert.equal(kindLimit("write"), 10);
  assert.equal(kindLimit("dream"), FREE_PER_DAY);
  assert.equal(kindLimit("la"), FREE_PER_DAY);
  const write = quotaKeys(guest, { deviceId: dev, ip: "8.8.8.8" }, "write");
  assert.match(write[0].key, /^vt:d:/);
  assert.equal(write[0].limit, 10);
  assert.equal(quotaKeys(member, {}, "write")[0].limit, 10);
  for (let i = 0; i < 10; i += 1) assert.equal((await reserve(write, now)).ok, true);
  assert.equal((await reserve(write, now)).ok, false);
  const dream = quotaKeys(guest, { deviceId: dev, ip: "8.8.8.8" }, "dream");
  assert.equal((await quotaStatus(dream, now)).remaining, FREE_PER_DAY);
});
