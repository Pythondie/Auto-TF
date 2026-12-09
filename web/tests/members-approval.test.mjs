// Kiem thu Task 80: bo goi VIP -> dang ky Telegram + ADMIN DUYET (lib/members, lib/registrations),
// ma rieng mo Cloud Android (lib/phone-access) va cau hinh quyen gop (lib/donation).
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

process.env.TELEGRAM_BOT_TOKEN = "123:test-bot";
process.env.ADMIN_CHAT_ID = "999";

const members = await import("../lib/members.js");
const reg = await import("../lib/registrations.js");
const access = await import("../lib/phone-access.js");
const { donationConfig, publicDonation } = await import("../lib/donation.js");
const { sqlite } = await import("./mocks/db.mjs");

const realFetch = globalThis.fetch;
let sent = [];
function mockTelegram(ok = true) {
  sent = [];
  globalThis.fetch = async (url, init) => {
    sent.push({ url: String(url), body: JSON.parse(init.body) });
    return new Response(JSON.stringify(ok ? { ok: true, result: {} } : { ok: false, description: "Bad Request" }), { status: ok ? 200 : 400 });
  };
}

beforeEach(async () => {
  globalThis.fetch = realFetch;
  await members.ensureMemberSchema();
  sqlite.exec("DELETE FROM users;");
});

// ---------------------------------------------------------------------------- dang ky + duyet
test("dang ky: tai khoan moi o trang thai 'pending' -> chua duoc duyet, chua luu Cloud", async () => {
  const u = await members.upsertTelegramUser(4242, "newbie");
  assert.equal(u.status, "pending");
  assert.equal(members.isApproved(u), false);
  const pub = members.publicUser({ ...u, theme_config: { accent: "x" } });
  assert.equal(pub.approved, false);
  assert.equal(pub.themeConfig, null, "chua duyet -> khong tra theme tren Cloud");
  assert.equal(pub.telegram, "…4242");
});

test("tai khoan cu (ke ca VIP) sau khi nang cap schema -> 'pending' (du lieu giu nguyen, cho duyet lai)", async () => {
  sqlite.prepare(`INSERT INTO users (id, telegram_id, username, role, is_vip, vip_expires_at, created_at, updated_at)
    VALUES ('OLDVIP22', '777', 'oldvip', 'vip', 1, ?, 1, 1)`).run(Date.now() + 86_400_000);
  const u = await members.getUser("OLDVIP22");
  assert.equal(u.status, "pending");
  assert.equal(members.isApproved(u), false);
});

test("decideRegistration: duyet / tu choi / bam lai -> changed=false; id la -> null", async () => {
  const u = await members.upsertTelegramUser(5001, "alice");
  const a = await members.decideRegistration(u.id, true, "admin:1");
  assert.equal(a.changed, true);
  assert.equal(a.user.status, "approved");
  assert.equal(members.isApproved(a.user), true);
  const again = await members.decideRegistration(u.id, true);
  assert.equal(again.changed, false, "bam lai cung quyet dinh -> khong nhan tin trung");
  const r = await members.decideRegistration(u.id, false);
  assert.equal(r.changed, true);
  assert.equal(r.user.status, "rejected");
  assert.equal(await members.decideRegistration("ZZZZZZZZ", true), null);
  assert.equal(await members.decideRegistration("bad id", true), null);
  assert.deepEqual(await members.memberStats(), { users: 1, approved: 0, pending: 0 });
});

test("dang nhap lai khong doi trang thai da duyet (upsert chi cap nhat username)", async () => {
  const u = await members.upsertTelegramUser(5002, "bob");
  await members.decideRegistration(u.id, true);
  const again = await members.upsertTelegramUser(5002, "bob_new");
  assert.equal(again.status, "approved");
  assert.equal(again.username, "bob_new");
});

test("thong bao admin: 1 tin / tai khoan / 24 gio, kem nut reg_a_/reg_r_; Telegram loi -> tra quyen de thu lai", async () => {
  const u = await members.upsertTelegramUser(6001, "carol");
  mockTelegram(true);
  assert.equal(await reg.notifyRegistration(u, { device: "Chrome · Windows", ip: "113.161.x.x" }), true);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].body.chat_id, "999");
  const buttons = sent[0].body.reply_markup.inline_keyboard.flat().map((b) => b.callback_data);
  assert.deepEqual(buttons, [`reg_a_${u.id}`, `reg_r_${u.id}`]);
  assert.ok(buttons.every((b) => reg.REG_CALLBACK_RE.test(b)));
  assert.match(sent[0].body.text, /Yêu cầu đăng ký tài khoản[\s\S]*@carol[\s\S]*ĐANG CHỜ DUYỆT/);
  assert.equal(await reg.notifyRegistration(u), false, "da bao trong 24 gio -> khong spam admin");
  assert.equal(sent.length, 1);

  const v = await members.upsertTelegramUser(6002, "dave");
  mockTelegram(false);
  assert.equal(await reg.notifyRegistration(v), false);
  mockTelegram(true);
  assert.equal(await reg.notifyRegistration(v), true, "lan gui truoc that bai -> lan sau gui lai");

  const approved = (await members.decideRegistration(v.id, true)).user;
  assert.equal(await reg.notifyRegistration(approved), false, "da duyet -> khong bao nua");
});

test("nut admin theo trang thai + tin cho thanh vien; callback la bi tu choi", () => {
  const base = { id: "ABCDEFGH", username: "x", telegram_id: "1" };
  assert.deepEqual(reg.registrationKeyboard({ ...base, status: "approved" }).inline_keyboard.flat().map((b) => b.callback_data), ["reg_r_ABCDEFGH"]);
  assert.deepEqual(reg.registrationKeyboard({ ...base, status: "rejected" }).inline_keyboard.flat().map((b) => b.callback_data), ["reg_a_ABCDEFGH"]);
  assert.match(reg.memberDecisionText({ ...base, status: "approved" }), /đã được duyệt[\s\S]*\/tai-khoan/);
  for (const bad of ["reg_a_abc", "reg_x_ABCDEFGH", "approve_ABCDEFGH", "reg_a_ABCDEFGH1"]) assert.equal(reg.REG_CALLBACK_RE.test(bad), false, bad);
});

// ---------------------------------------------------------------------------- ma rieng Cloud Android
const reqWith = (token) => ({ cookies: { get: (n) => (n === access.PHONE_COOKIE && token ? { value: token } : undefined) } });

test("ma Cloud Android: chua dat / qua ngan -> tat; dat >= 8 ky tu -> so khop chinh xac (bo khoang trang dau cuoi)", () => {
  delete process.env.PHONE_ACCESS_CODE;
  assert.equal(access.phoneCodeConfigured(), false);
  assert.equal(access.codeMatches(""), false);
  process.env.PHONE_ACCESS_CODE = "short";
  assert.equal(access.phoneCodeConfigured(), false, "< 8 ky tu -> coi nhu chua dat");
  assert.equal(access.codeMatches("short"), false);
  process.env.PHONE_ACCESS_CODE = "Bi-Mat-2026";
  assert.equal(access.phoneCodeConfigured(), true);
  assert.equal(access.codeMatches("Bi-Mat-2026"), true);
  assert.equal(access.codeMatches("  Bi-Mat-2026 "), true);
  assert.equal(access.codeMatches("bi-mat-2026"), false, "phan biet hoa thuong");
  assert.equal(access.codeMatches("Bi-Mat-2026x"), false);
  assert.equal(access.codeMatches(null), false);
});

test("cookie quyen: hop le -> gid; gia mao / het han / DOI MA -> vo hieu ngay", () => {
  process.env.PHONE_ACCESS_CODE = "Bi-Mat-2026";
  const { gid, token } = access.issueGrant();
  assert.match(gid, /^[A-Za-z0-9_-]{16}$/);
  assert.equal(access.phoneGrantOf(reqWith(token)), gid);
  assert.equal(access.phoneGrantOf(reqWith(null)), null);
  assert.equal(access.phoneGrantOf(reqWith(`${token}x`)), null, "sai chu ky");
  assert.equal(access.phoneGrantOf(reqWith("garbage")), null);
  const old = access.issueGrant(Date.now() - 31 * 86_400_000);
  assert.equal(access.phoneGrantOf(reqWith(old.token)), null, "qua 30 ngay -> het han");
  process.env.PHONE_ACCESS_CODE = "Ma-Moi-2027";
  assert.equal(access.phoneGrantOf(reqWith(token)), null, "admin doi ma -> cookie cu het hieu luc");
  delete process.env.PHONE_ACCESS_CODE;
  assert.equal(access.phoneGrantOf(reqWith(access.issueGrant().token)), null, "xoa ma -> chi admin dung duoc");
});

test("thu ma: toi da 5 lan / 15 phut / IP, IP khac van thu duoc", () => {
  const ip = `203.0.113.${Math.floor(Math.random() * 200) + 1}`;
  for (let i = 0; i < 5; i++) assert.equal(access.codeAttempt(ip).ok, true, `lan ${i + 1}`);
  const blocked = access.codeAttempt(ip);
  assert.equal(blocked.ok, false);
  assert.ok(blocked.retryAfter > 0 && blocked.retryAfter <= 15 * 60);
  assert.equal(access.codeAttempt("198.51.100.7").ok, true);
});

// ---------------------------------------------------------------------------- quyen gop
test("quyen gop: thieu so TK / ten -> configured=false, khong lo gi; du -> BIDV mac dinh, ten IN HOA khong dau", () => {
  const keep = { ...process.env };
  try {
    delete process.env.BANK_ACCOUNT_NO; delete process.env.BANK_ACCOUNT_NAME; delete process.env.BANK_ID; delete process.env.BANK_NAME;
    assert.deepEqual(publicDonation(), { configured: false });
    process.env.BANK_ACCOUNT_NO = " 1234-5678 90 ";
    assert.deepEqual(publicDonation(), { configured: false }, "thieu ten chu TK");
    process.env.BANK_ACCOUNT_NAME = "Nguyễn Trọng Đại";
    const c = donationConfig();
    assert.deepEqual(c, { configured: true, bankId: "BIDV", bankName: "BIDV", accountNo: "1234567890", accountName: "NGUYEN TRONG DAI" });
    process.env.BANK_ID = "970436"; process.env.BANK_NAME = "Vietcombank";
    assert.equal(donationConfig().bankId, "970436");
    assert.equal(donationConfig().bankName, "Vietcombank");
  } finally {
    for (const k of ["BANK_ACCOUNT_NO", "BANK_ACCOUNT_NAME", "BANK_ID", "BANK_NAME"]) {
      if (keep[k] === undefined) delete process.env[k]; else process.env[k] = keep[k];
    }
  }
});
