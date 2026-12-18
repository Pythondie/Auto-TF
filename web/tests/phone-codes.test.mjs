// Kiem thu ma truy cap Cloud Android do ADMIN TAO TREN WEB (lib/phone-codes + lib/phone-access):
// chi luu hash, hien ma 1 lan, gioi han luot nguyen tu, het han / thu hoi -> mat quyen, cookie khong song lau hon ma,
// va route /api/phone/access: chi admin tao / xem / thu hoi, nguoi dung nhap ma -> cookie.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

delete process.env.PHONE_ACCESS_CODE;
const codes = await import("../lib/phone-codes.js");
const access = await import("../lib/phone-access.js");
const { sqlite } = await import("./mocks/db.mjs");

const DAY = 86_400_000;
const reqWith = (token) => ({ cookies: { get: (n) => (n === access.PHONE_COOKIE && token ? { value: token } : undefined) } });

beforeEach(async () => {
  delete process.env.PHONE_ACCESS_CODE;
  await codes.listPhoneCodes(); // tao bang
  sqlite.exec("DELETE FROM phone_codes;");
});

test("tao ma: dinh dang XXXX-XXXX-XXXX, chi luu HASH (khong co ma that trong DB / danh sach)", async () => {
  const { code, item } = await codes.createPhoneCode({ label: "  Anh Ba <b>  ", days: 3, maxUses: 2 });
  assert.match(code, /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
  assert.equal(item.label, "Anh Ba b", "bo ky tu < > va khoang trang thua");
  assert.equal(item.maxUses, 2);
  assert.equal(item.status, "active");
  const raw = code.replace(/-/g, "");
  const dump = JSON.stringify(sqlite.prepare("SELECT * FROM phone_codes").all());
  assert.equal(dump.includes(raw), false, "DB khong chua ma that");
  const list = await codes.listPhoneCodes();
  assert.equal(list.length, 1);
  assert.equal(JSON.stringify(list).includes(raw), false, "danh sach khong chua ma that");
});

test("tham so bi kep vao gioi han: ngay 1..365, luot 1..100; thieu -> 7 ngay, 1 luot", async () => {
  const now = Date.UTC(2026, 10, 28);
  const a = await codes.createPhoneCode({ days: 9999, maxUses: -5 }, now);
  assert.equal(a.item.expiresAt, now + 365 * DAY);
  assert.equal(a.item.maxUses, 1);
  const b = await codes.createPhoneCode({}, now);
  assert.equal(b.item.expiresAt, now + 7 * DAY);
  const c = await codes.createPhoneCode({ maxUses: 1e9 }, now);
  assert.equal(c.item.maxUses, 100);
});

test("nhap ma: go thuong / co khoang trang van dung; het luot -> tu choi; sai dinh dang -> null", async () => {
  const { code } = await codes.createPhoneCode({ maxUses: 2 });
  const messy = ` ${code.toLowerCase().replace(/-/g, " ")} `;
  assert.ok(await codes.redeemPhoneCode(messy), "lan 1");
  assert.ok(await codes.redeemPhoneCode(code), "lan 2");
  assert.equal(await codes.redeemPhoneCode(code), null, "lan 3: het luot");
  const [item] = await codes.listPhoneCodes();
  assert.equal(item.uses, 2);
  assert.equal(item.status, "used_up");
  assert.equal(await codes.redeemPhoneCode("ABCD-EFGH-JKL0"), null, "co ky tu 0 (khong co trong bang chu)");
  assert.equal(await codes.redeemPhoneCode("ABCD"), null);
  assert.equal(await codes.redeemPhoneCode(null), null);
});

test("nhap dong thoi khong vuot so luot (UPDATE nguyen tu)", async () => {
  const { code } = await codes.createPhoneCode({ maxUses: 3 });
  const results = await Promise.all(Array.from({ length: 10 }, () => codes.redeemPhoneCode(code)));
  assert.equal(results.filter(Boolean).length, 3);
});

test("het han -> khong nhap duoc + cookie cu mat quyen", async () => {
  const t0 = Date.now() - 2 * DAY;
  const { code } = await codes.createPhoneCode({ days: 1 }, t0);
  assert.equal(await codes.redeemPhoneCode(code), null, "da het han");
  const fresh = await codes.createPhoneCode({ days: 1 });
  const dbCode = await codes.redeemPhoneCode(fresh.code);
  assert.ok(await codes.phoneCodeActive(dbCode.id));
  assert.equal(await codes.phoneCodeActive(dbCode.id, Date.now() + 2 * DAY), false, "qua han ma");
});

test("cookie tu ma admin tao: khong song lau hon ma; thu hoi -> mat quyen ngay; ma chung env khong mo duoc cookie nay", async () => {
  const { code } = await codes.createPhoneCode({ days: 3, maxUses: 5 });
  const dbCode = await codes.redeemPhoneCode(code);
  const { gid, token, maxAge } = access.issueGrant(Date.now(), dbCode);
  assert.ok(maxAge <= 3 * 86_400 && maxAge > 3 * 86_400 - 60, `maxAge ${maxAge}`);
  assert.equal(await access.phoneGrantAsync(reqWith(token)), gid);
  assert.equal(access.phoneGrantOf(reqWith(token)), null, "ham dong bo chi nhan cookie ma chung");
  assert.equal(await access.phoneGrantAsync(reqWith(`${token}x`)), null, "gia mao chu ky");
  await codes.revokePhoneCode(dbCode.id);
  assert.equal(await access.phoneGrantAsync(reqWith(token)), null, "thu hoi -> mat quyen");
  assert.equal(await codes.redeemPhoneCode(code), null, "thu hoi -> khong nhap duoc nua");
  const [item] = await codes.listPhoneCodes();
  assert.equal(item.status, "revoked");
});

test("ma chung env van chay nhu cu qua phoneGrantAsync; Turso co -> available ke ca khi chua dat env", async () => {
  assert.equal(access.phoneAccessAvailable(), true, "co Turso -> admin tao ma duoc -> hien o nhap ma");
  process.env.PHONE_ACCESS_CODE = "Bi-Mat-2026";
  const { gid, token } = access.issueGrant();
  assert.equal(await access.phoneGrantAsync(reqWith(token)), gid);
  process.env.PHONE_ACCESS_CODE = "Ma-Moi-2027";
  assert.equal(await access.phoneGrantAsync(reqWith(token)), null, "doi ma chung -> cookie cu het hieu luc");
});

test("thu hoi: id sai dinh dang -> 400, khong ton tai -> 404, thu hoi lai -> ok", async () => {
  await assert.rejects(codes.revokePhoneCode("x"), (e) => e.status === 400);
  await assert.rejects(codes.revokePhoneCode("khongtontai12"), (e) => e.status === 404);
  const { item } = await codes.createPhoneCode({});
  assert.deepEqual(await codes.revokePhoneCode(item.id), { ok: true });
  assert.deepEqual(await codes.revokePhoneCode(item.id), { ok: true });
});

test("tran so luong: don ma het hieu luc cu truoc khi bao day", async () => {
  const now = Date.now();
  const stmt = sqlite.prepare("INSERT INTO phone_codes (id, code_hash, label, created_at, expires_at, max_uses, uses) VALUES (?, ?, '', ?, ?, 1, 0)");
  for (let i = 0; i < codes.MAX_CODES; i++) stmt.run(`id${String(i).padStart(6, "0")}`, `h${i}`, now - 1000 + i, i < 5 ? now - 1 : now + DAY);
  const r = await codes.createPhoneCode({}, now);
  assert.ok(r.code);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM phone_codes").get().n, codes.MAX_CODES - 5 + 1);
  sqlite.exec("UPDATE phone_codes SET expires_at = expires_at + 864000000");
  for (let i = 0; i < 4; i++) await codes.createPhoneCode({}, now);
  await assert.rejects(codes.createPhoneCode({}, now), (e) => e.status === 409 && e.code === "too_many_codes");
});

// ---------------------------------------------------------------------------- route /api/phone/access
const { NextRequest } = await import("next/server");
const route = await import("../app/api/phone/access/route.js");
let ipSeq = 1;
const req = (method, { body, role, query = "", deny } = {}) => new NextRequest(`http://localhost/api/phone/access${query}`, {
  method,
  headers: {
    "content-type": "application/json",
    "x-forwarded-for": `198.18.0.${ipSeq++}`,
    ...(role ? { "x-test-role": role } : {}),
    ...(deny ? { "x-test-deny": "1" } : {}),
  },
  body: body ? JSON.stringify(body) : undefined,
});
const call = async (fn, r) => { const res = await fn(r); return { status: res.status, data: await res.json(), res }; };

test("route: khach KHONG tao / xem / thu hoi duoc ma (403); admin lam duoc", async () => {
  assert.equal((await call(route.GET, req("GET", { query: "?codes=1" }))).status, 403);
  assert.equal((await call(route.POST, req("POST", { body: { action: "create", days: 7 } }))).status, 403);
  assert.equal((await call(route.POST, req("POST", { body: { action: "revoke", id: "abcdefgh" } }))).status, 403);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM phone_codes").get().n, 0);

  const created = await call(route.POST, req("POST", { role: "admin", body: { action: "create", label: "Em Tư", days: 7, maxUses: 1 } }));
  assert.equal(created.status, 200);
  assert.match(created.data.code, /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  const list = await call(route.GET, req("GET", { role: "admin", query: "?codes=1" }));
  assert.equal(list.status, 200);
  assert.equal(list.data.codes.length, 1);
  assert.equal(list.data.codes[0].label, "Em Tư");
  assert.equal(JSON.stringify(list.data).includes(created.data.code.replace(/-/g, "")), false);
  const revoked = await call(route.POST, req("POST", { role: "admin", body: { action: "revoke", id: created.data.item.id } }));
  assert.deepEqual(revoked.data, { ok: true });
});

test("route: nguoi dung nhap ma admin tao -> cookie HttpOnly; nhap lai khi het luot -> 403; thieu chong bot -> 400", async () => {
  const { code } = await codes.createPhoneCode({ days: 2, maxUses: 1 });
  const info = await call(route.GET, req("GET"));
  assert.deepEqual(info.data, { available: true, granted: false, admin: false });
  const bot = await call(route.POST, req("POST", { body: { code } }));
  assert.equal(bot.status, 400, "thieu t (thoi gian dien form) -> nghi bot");
  const ok = await call(route.POST, req("POST", { body: { code, t: 5000, hp: "" } }));
  assert.equal(ok.status, 200);
  const cookie = ok.res.cookies.get(access.PHONE_COOKIE);
  assert.ok(cookie?.value);
  assert.equal(cookie.httpOnly, true);
  assert.ok(cookie.maxAge <= 2 * 86_400);
  const granted = new NextRequest("http://localhost/api/phone/access", { headers: { cookie: `${access.PHONE_COOKIE}=${cookie.value}` } });
  assert.equal((await call(route.GET, granted)).data.granted, true);
  const again = await call(route.POST, req("POST", { body: { code, t: 5000 } }));
  assert.equal(again.status, 403);
  assert.equal(again.data.code, "code_invalid");
  const csrf = await call(route.POST, req("POST", { deny: true, body: { code, t: 5000 } }));
  assert.equal(csrf.status, 403);
});
