// Kenh push v5 Phase 4 (lib/newsletter): double opt-in, toi da 1 tin / ngay / nguoi, huy, token sai, soan ban tin.
// SQLite that trong bo nho (node:sqlite) qua executor kieu @libsql/client.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const S = await import("../lib/newsletter/subscriber.ts");
const { runPush } = await import("../lib/newsletter/run.ts");
const D = await import("../lib/newsletter/digest.ts");

function sqliteExec() {
  const db = new DatabaseSync(":memory:");
  const run = ({ sql, args = [] }) => {
    const p = db.prepare(sql);
    if (/^\s*select/i.test(sql)) return { rows: p.all(...args), rowsAffected: 0 };
    return { rows: [], rowsAffected: Number(p.run(...args).changes) };
  };
  return {
    execute: async (stmt) => run(stmt),
    batch: async (stmts) => {
      db.exec("BEGIN");
      try {
        const out = stmts.map(run);
        db.exec("COMMIT");
        return out;
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    },
    row: (id) => db.prepare("SELECT * FROM subscriber WHERE id = ?").get(id),
  };
}

const T0 = Date.parse("2026-12-10T00:30:00Z"); // 07:30 gio VN
const DAY = "2026-12-10";
const noSleep = async () => {};

async function activeTg(exec, chatId) {
  const r = await S.requestSubscription(exec, "tg", chatId, T0);
  await S.confirmSubscription(exec, r.token, T0);
  return S.findByTarget(exec, "tg", chatId);
}

test("chuan hoa dia chi + token 256 bit vua callback_data Telegram (<= 64 byte)", () => {
  assert.equal(S.normalizeEmail("  An.Nguyen+tin@Gmail.COM "), "an.nguyen+tin@gmail.com");
  for (const bad of ["", "a@b", "khong-phai-email", "x@y.c", "a b@c.vn", null]) assert.equal(S.normalizeEmail(bad), null);
  assert.equal(S.normalizeChatId(123456789), "123456789");
  assert.equal(S.normalizeChatId("-1001234567890"), "-1001234567890");
  assert.equal(S.normalizeChatId("@kenh_trongdai"), "@kenh_trongdai");
  assert.equal(S.normalizeChatId("1; DROP TABLE"), null);
  const t = S.newToken();
  assert.match(t, S.TOKEN_RE);
  assert.notEqual(t, S.newToken());
  assert.ok(Buffer.byteLength(`sb_${t}`) <= 64);
});

test("double opt-in: dang ky -> pending (khong nhan tin) -> xac nhan -> active", async () => {
  const exec = sqliteExec();
  const r = await S.requestSubscription(exec, "email", "ban@vidu.com", T0);
  assert.equal(r.kind, "created");
  let sub = await S.findByTarget(exec, "email", "ban@vidu.com");
  assert.equal(sub.status, "pending");
  assert.deepEqual(await S.listDue(exec, DAY), [], "pending KHONG nam trong danh sach gui");

  // Dang ky lai ngay -> khong gui lai thu xac nhan (chong spam dia chi nguoi khac)
  const again = await S.requestSubscription(exec, "email", "ban@vidu.com", T0 + 60_000);
  assert.equal(again.kind, "throttled");
  assert.ok(again.retryAfterSec > 0 && again.retryAfterSec <= 600);
  // Sau 10 phut -> token MOI, token cu mat hieu luc
  const resent = await S.requestSubscription(exec, "email", "ban@vidu.com", T0 + S.CONFIRM_RESEND_MS + 1);
  assert.equal(resent.kind, "resent");
  assert.notEqual(resent.token, r.token);
  assert.equal(await S.confirmSubscription(exec, r.token, T0 + S.CONFIRM_RESEND_MS + 2), null);

  const ok = await S.confirmSubscription(exec, resent.token, T0 + S.CONFIRM_RESEND_MS + 2);
  assert.equal(ok.status, "active");
  sub = await S.findByTarget(exec, "email", "ban@vidu.com");
  assert.equal(sub.status, "active");
  assert.ok(sub.confirmedAt > 0);
  assert.equal((await S.requestSubscription(exec, "email", "ban@vidu.com", T0)).kind, "already-active");
  // Bam lai link xac nhan -> van active, khong loi
  assert.equal((await S.confirmSubscription(exec, resent.token)).status, "active");
});

test("token sai / gia / het han -> null (route 404), khong doi trang thai", async () => {
  const exec = sqliteExec();
  const r = await S.requestSubscription(exec, "tg", "42", T0);
  for (const bad of ["", "abc", "' OR 1=1 --", "x".repeat(43), S.newToken(), `${r.token}x`]) {
    assert.equal(await S.confirmSubscription(exec, bad, T0), null, bad);
    assert.equal(await S.unsubscribe(exec, { token: bad }), null, bad);
  }
  assert.equal((await S.findByTarget(exec, "tg", "42")).status, "pending");
  // Het han sau 7 ngay
  assert.equal(await S.confirmSubscription(exec, r.token, T0 + S.CONFIRM_TTL_MS + 1), null);
  assert.equal((await S.findByTarget(exec, "tg", "42")).status, "pending");
});

test("cron 2 lan / ngay -> lan 2 'skip: already sent'; ngay moi gui lai; huy -> khong gui", async () => {
  const exec = sqliteExec();
  const a = await activeTg(exec, "1001");
  const b = await activeTg(exec, "1002");
  await S.requestSubscription(exec, "tg", "1003", T0); // pending -> khong nhan
  const sent = [];
  const senders = { tg: async (s) => (sent.push(s.externalId), "ok") };

  const r1 = await runPush({ exec, day: DAY, now: T0, senders, sleep: noSleep });
  assert.deepEqual(sent.sort(), ["1001", "1002"]);
  assert.equal(r1.sent, 2);
  assert.equal(exec.row(a.id).last_sent_day, DAY);
  assert.equal(exec.row(a.id).last_sent_at, T0);

  const r2 = await runPush({ exec, day: DAY, now: T0 + 3600_000, senders, sleep: noSleep });
  assert.equal(r2.sent, 0);
  assert.equal(r2.alreadySent, true);
  assert.match(r2.log[0], /^skip: already sent/);
  assert.equal(sent.length, 2, "khong gui trung trong ngay");

  // /huy -> unsubscribed -> cron hom sau khong gui
  const u = await S.unsubscribe(exec, { channel: "tg", externalId: "1002" });
  assert.equal(u.status, "unsubscribed");
  assert.equal(exec.row(b.id).status, "unsubscribed");
  const r3 = await runPush({ exec, day: "2026-12-11", now: T0 + 86400_000, senders, sleep: noSleep });
  assert.equal(r3.sent, 1);
  assert.deepEqual(sent.slice(2), ["1001"]);

  // Dang ky lai sau khi huy -> phai xac nhan lai
  const again = await S.requestSubscription(exec, "tg", "1002", T0 + 86400_000);
  assert.equal(again.kind, "resent");
  assert.equal(exec.row(b.id).status, "pending");
});

test("2 lan cron chay chong nhau -> moi nguoi van chi 1 tin (giu cho truoc khi gui)", async () => {
  const exec = sqliteExec();
  for (let i = 0; i < 30; i++) await activeTg(exec, String(2000 + i));
  const sent = [];
  const senders = { tg: async (s) => (sent.push(s.externalId), "ok") };
  // Ca 2 doc danh sach truoc khi ben nao ghi
  const [r1, r2] = await Promise.all([
    runPush({ exec, day: DAY, now: T0, senders, sleep: noSleep }),
    runPush({ exec, day: DAY, now: T0, senders, sleep: noSleep }),
  ]);
  assert.equal(sent.length, 30);
  assert.equal(new Set(sent).size, 30);
  assert.equal(r1.sent + r2.sent, 30);
  assert.equal(r1.skipped + r2.skipped, 30);
});

test("batch 25 + nghi 1 giay; bot bi chan -> unsubscribed; loi tam -> khong gui lai trong ngay; tran email", async () => {
  const exec = sqliteExec();
  for (let i = 0; i < 60; i++) await activeTg(exec, String(3000 + i));
  for (let i = 0; i < 5; i++) {
    const r = await S.requestSubscription(exec, "email", `u${i}@vidu.com`, T0);
    await S.confirmSubscription(exec, r.token, T0);
  }
  const sleeps = [];
  const senders = {
    tg: async (s) => (s.externalId === "3007" ? "gone" : s.externalId === "3008" ? "error" : s.externalId === "3009" ? Promise.reject(new Error("mang")) : "ok"),
    email: async () => "ok",
  };
  const r = await runPush({ exec, day: DAY, now: T0, senders, caps: { email: 3 }, sleep: async (ms) => void sleeps.push(ms) });
  assert.equal(r.due, 65);
  assert.deepEqual(sleeps, [1000, 1000], "65 nguoi = 3 batch -> 2 lan nghi 1 giay");
  assert.equal(r.gone, 1);
  assert.equal(r.failed, 2);
  assert.equal(r.sent, 57 + 3);
  assert.equal(r.skipped, 2, "vuot tran email");
  assert.equal((await S.findByTarget(exec, "tg", "3007")).status, "unsubscribed");
  // Loi tam thoi: hom nay khong thu lai (thieu 1 tin con hon gui trung)
  const due = (await S.listDue(exec, DAY)).map((s) => s.externalId);
  assert.ok(!due.includes("3008") && !due.includes("3009"));
  assert.equal(due.length, 2, "con 2 email vuot tran -> lan sau trong ngay gui tiep");
});

test("khong co kenh gui (chua cau hinh) -> khong danh dau da gui", async () => {
  const exec = sqliteExec();
  await activeTg(exec, "4001");
  const r = await runPush({ exec, day: DAY, now: T0, senders: {}, sleep: noSleep });
  assert.equal(r.sent, 0);
  assert.equal(r.skipped, 1);
  assert.equal((await S.listDue(exec, DAY)).length, 1);
});

test("kenh chu site (TELEGRAM_CHANNEL_ID) -> active ngay, idempotent, ton trong da huy", async () => {
  const exec = sqliteExec();
  await S.ensureOwnerChannel(exec, "-1001", T0);
  await S.ensureOwnerChannel(exec, "-1001", T0);
  assert.equal((await S.listDue(exec, DAY)).length, 1);
  assert.deepEqual(await S.countActive(exec, DAY), { active: 1, sentToday: 0 });
  await S.unsubscribe(exec, { channel: "tg", externalId: "-1001" });
  await S.ensureOwnerChannel(exec, "-1001", T0);
  assert.equal((await S.findByTarget(exec, "tg", "-1001")).status, "unsubscribed");
});

// ---------------------------------------------------------------- Ban tin
const seed = (r) => JSON.parse(readFileSync(new URL(`../data/last-good/${r}.json`, import.meta.url), "utf8"));
const res = (r, stale = false) => {
  const s = seed(r);
  return { data: s.data, fetchedAt: s.fetchedAt, source: stale ? "last-good" : "cache", stale };
};
const NOW = Date.parse("2026-12-10T00:30:00Z");

test("ban tin: 5-8 dong, so that tu cache, chenh so voi hom truoc, link chi tiet + huy", () => {
  const d = D.buildDigest({ gold: res("gold"), fx: res("fx"), interest: res("interest"), sjcPrevSell: { day: "2026-12-09", value: 136_000_000 }, now: NOW, siteUrl: "https://diejj.vercel.app/" });
  assert.equal(d.title, "Bản tin sáng 10/12/2026");
  assert.equal(d.lines.length, 3);
  const gold = seed("gold").data.find((g) => g.id === "pnj:SJC");
  assert.match(d.lines[0], /^Vàng miếng SJC \(PNJ\): mua 132,5 triệu · bán 136,5 triệu đ\/lượng \(bán tăng 500\.000 đ so với 09\/12\)$/);
  assert.equal(gold.sell, 136_500_000);
  const usd = seed("fx").data.find((f) => f.code === "USD");
  assert.ok(d.lines[1].startsWith("USD/VND (Vietcombank): mua chuyển khoản "));
  assert.ok(d.lines[1].includes(new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(usd.sell)));
  const top = D.topInterest(seed("interest").data);
  assert.ok(d.lines[2].includes(top.bankName) && d.lines[2].includes(`${top.termMonths} tháng`));
  assert.ok(seed("interest").data.every((i) => i.termMonths === 0 || i.rate <= top.rate));
  assert.equal(d.staleNote, null);
  assert.equal(d.link, "https://diejj.vercel.app/gia-vang/vang-mieng-sjc");

  const tg = D.telegramText(d, "https://diejj.vercel.app/api/subscribe/huy?token=abc");
  const n = tg.split("\n").length;
  assert.ok(n >= 5 && n <= 8, `${n} dong`);
  assert.match(tg, /Huỷ nhận tin: gõ \/huy hoặc mở https:\/\/diejj\.vercel\.app\/api\/subscribe\/huy\?token=abc/);
  assert.ok(!/quảng cáo|khuyến mãi|giảm giá/i.test(tg));
  assert.ok(!D.telegramText(d, null, false).includes("/huy"));

  const mail = D.emailContent(d, "https://diejj.vercel.app/api/subscribe/huy?token=abc", "Website của Trọng Đại");
  assert.ok(mail.text.includes("Huỷ nhận tin: https://diejj.vercel.app/api/subscribe/huy?token=abc"));
  assert.ok(mail.html.includes('<a href="https://diejj.vercel.app/api/subscribe/huy?token=abc">Huỷ nhận tin</a>'));
});

test("ban tin: thieu nguon -> bo dong do (khong dien 0); khong co gi -> null; nguon cu -> ghi chu gio", () => {
  const only = D.buildDigest({ gold: null, fx: res("fx", true), interest: null, sjcPrevSell: null, now: NOW, siteUrl: "https://x.vn" });
  assert.equal(only.lines.length, 1);
  assert.ok(only.lines[0].startsWith("USD/VND"));
  assert.match(only.staleNote, /^Một số nguồn đang cập nhật lại – số liệu lúc \d{2}:\d{2} \d{2}\/\d{2}\/\d{4}\.$/);
  assert.ok(!only.lines.join(" ").includes(" 0 "));
  assert.equal(D.buildDigest({ gold: null, fx: null, interest: null, sjcPrevSell: null, now: NOW, siteUrl: "https://x.vn" }), null);
  // Gia 0 / am / NaN -> khong dung
  const bad = { data: [{ id: "pnj:SJC", brand: "PNJ", name: "SJC", buy: 0, sell: Number.NaN, unit: "VND/lượng" }], fetchedAt: "2026-12-10T00:00:00Z", source: "cache", stale: false };
  assert.equal(D.buildDigest({ gold: bad, fx: null, interest: null, sjcPrevSell: null, now: NOW, siteUrl: "https://x.vn" }), null);
  // Khong co gia hom truoc -> khong ghi chenh lech
  const g = D.buildDigest({ gold: res("gold"), fx: null, interest: null, sjcPrevSell: null, now: NOW, siteUrl: "https://x.vn" });
  assert.ok(!g.lines[0].includes("so với"));
  const same = D.buildDigest({ gold: res("gold"), fx: null, interest: null, sjcPrevSell: { day: "2026-12-09", value: 136_500_000 }, now: NOW, siteUrl: "https://x.vn" });
  assert.ok(same.lines[0].endsWith("(bán không đổi so với 09/12)"));
});

test("ban tin: escape HTML Telegram / email", () => {
  const d = { day: "10/12/2026", title: "Bản tin <b>", lines: ["A & B <script>"], staleNote: null, link: "https://x.vn/?a=1&b=2" };
  const t = D.telegramText(d, null);
  assert.ok(!t.includes("<script>") && t.includes("A &amp; B &lt;script&gt;"));
  assert.ok(D.emailContent(d, "https://x.vn/h?t=1&u=2", "S").html.includes("https://x.vn/h?t=1&amp;u=2"));
});
