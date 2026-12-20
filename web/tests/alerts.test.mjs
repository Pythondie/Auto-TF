// Canh bao gia tra phi (Task 47, lib/alerts/core): cu phap lenh, danh gia nguong, gioi han goi, chong ban trung,
// don Pro (VietQR tai khoan quyen gop) - kich hoat idempotent, cong don, het han -> tam dung. SQLite that trong bo nho.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const A = await import("../lib/alerts/core.ts");
const P = await import("../lib/payment/provider.ts");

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
    get: (sql, ...args) => db.prepare(sql).get(...args),
  };
}

const T0 = Date.parse("2026-12-20T03:00:00Z");
const DAY = 86400_000;
const FX = ["USD", "EUR", "JPY"];
const GOLD = [
  { id: "pnj:SJC", name: "Vàng miếng SJC", buy: 134_500_000, sell: 136_500_000, unit: "VND/lượng", source: "pnj" },
  { id: "pnj:N24K", name: "Nhẫn trơn", buy: 130_000_000, sell: 132_000_000, unit: "VND/lượng", source: "pnj" },
  { id: "world:XAU", name: "XAU", buy: null, sell: 3990.5, unit: "USD/oz", source: "world" },
];
const FXD = [
  { code: "USD", name: "Đô la Mỹ", buy: 25_900, transfer: 25_930, sell: 26_140, source: "vcb" },
  { code: "JPY", name: "Yên", buy: 160, sell: 171.5, source: "vcb" },
  { code: "KRW", name: "Won", buy: null, sell: null, mid: null, source: "x" },
];

test("cu phap /canhbao: vang theo trieu, dau phan cach VN, chieu, % va loi ro rang", () => {
  const ok = (s) => {
    const r = A.parseAlert(s, FX);
    assert.ok(r.ok, `${s}: ${r.error}`);
    return r;
  };
  assert.deepEqual([ok("sjc tren 140").instrument.key, ok("sjc tren 140").kind, ok("sjc tren 140").target], ["sjc", "above", 140_000_000]);
  assert.equal(ok("nhan dưới 130,5").target, 130_500_000);
  assert.equal(ok("Vàng > 141.2").target, 141_200_000);
  assert.equal(ok("usd duoi 25.900").target, 25_900);
  assert.equal(ok("USD <25900").kind, "below");
  assert.equal(ok("xau >= 4000").target, 4000);
  assert.equal(ok("xau tren 4.000,5").target, 4000.5); // tron 2 dau -> dau cuoi la thap phan
  assert.equal(ok("xau tren 4,000.5").target, 4000.5);
  assert.equal(ok("eur tren 30.123").target, 30_123);
  const mv = ok("sjc 1,5%");
  assert.deepEqual([mv.kind, mv.target], ["move", 1.5]);
  for (const bad of ["", "sjc", "btc tren 1", "sjc ngang 140", "sjc tren abc", "sjc 99%", "krw tren 10", "sjc tren -1"]) {
    const r = A.parseAlert(bad, FX);
    assert.equal(r.ok, false, bad);
    assert.ok(r.error.length > 3);
  }
  assert.equal(A.parseNumber("25.900"), 25900);
  assert.equal(A.parseNumber("0.5"), 0.5);
  assert.equal(A.parseNumber("1.234.567"), 1234567);
  assert.equal(A.parseNumber("1.234.567,8"), 1234567.8);
  assert.equal(A.parseNumber("1e9"), null);
});

test("gia hien tai: SJC uu tien pnj, ngoai te gia ban, thieu -> null (khong doan)", () => {
  assert.equal(A.currentValue("sjc", GOLD, FXD), 136_500_000);
  assert.equal(A.currentValue("nhan", GOLD, FXD), 132_000_000);
  assert.equal(A.currentValue("xau", GOLD, FXD), 3990.5);
  assert.equal(A.currentValue("usd", GOLD, FXD), 26_140);
  assert.equal(A.currentValue("jpy", GOLD, FXD), 171.5);
  assert.equal(A.currentValue("krw", GOLD, FXD), null);
  assert.equal(A.currentValue("sjc", [], FXD), null);
  assert.equal(A.currentValue("eur", GOLD, undefined), null);
  assert.equal(A.fmtValue("VND/lượng", 136_500_000), "136,5 triệu/lượng");
  assert.match(A.fmtValue("VND", 26_140), /^26\.140 đ$/);
});

test("dieu kien ban: tren / duoi bao gom bang, % so voi moc", () => {
  assert.ok(A.shouldFire("above", 140, null, 140));
  assert.ok(!A.shouldFire("above", 140, null, 139.99));
  assert.ok(A.shouldFire("below", 25_900, null, 25_900));
  assert.ok(!A.shouldFire("below", 25_900, null, 25_901));
  assert.ok(A.shouldFire("move", 1, 100, 101));
  assert.ok(A.shouldFire("move", 1, 100, 99));
  assert.ok(!A.shouldFire("move", 1, 100, 100.9));
  assert.ok(!A.shouldFire("move", 1, null, 200));
});

test("goi mien phi: 1 canh bao tren/duoi, khong co loai %; xoa chi cua chinh minh", async () => {
  const exec = sqliteExec();
  assert.deepEqual(await A.addAlert(exec, "111", { instrument: "sjc", kind: "move", target: 1 }, 1, T0), { ok: false, reason: "pro-only", limit: 1 });
  const a = await A.addAlert(exec, "111", { instrument: "sjc", kind: "above", target: 140e6 }, 136.5e6, T0);
  assert.ok(a.ok);
  assert.deepEqual(await A.addAlert(exec, "111", { instrument: "usd", kind: "below", target: 25900 }, null, T0), { ok: false, reason: "limit", limit: 1 });
  assert.equal(await A.deleteAlert(exec, "222", a.alert.id), false, "nguoi khac khong xoa duoc");
  assert.equal((await A.listAlerts(exec, "111")).length, 1);
  assert.equal(await A.deleteAlert(exec, "111", a.alert.id), true);
  assert.equal(await A.deleteAlert(exec, "111", a.alert.id), false);
  assert.ok((await A.addAlert(exec, "111", { instrument: "usd", kind: "below", target: 25900 }, null, T0)).ok, "xoa xong duoc dat lai");
});

test("chong ban trung: 2 luot cron chong nhau -> chi 1 lan; % dat lai moc va ban tiep", async () => {
  const exec = sqliteExec();
  const r = await A.addAlert(exec, "111", { instrument: "sjc", kind: "above", target: 136e6 }, 135e6, T0);
  const [x] = await A.activeAlerts(exec);
  const claims = await Promise.all([A.claimFire(exec, x, 136.5e6, T0), A.claimFire(exec, x, 136.5e6, T0)]);
  assert.deepEqual(claims.sort(), [false, true]);
  assert.equal(exec.get("SELECT status FROM price_alert WHERE id = ?", r.alert.id).status, "fired");
  assert.equal((await A.activeAlerts(exec)).length, 0);

  await A.extendPlan(exec, "222", 30, T0);
  const m = await A.addAlert(exec, "222", { instrument: "usd", kind: "move", target: 1 }, 26_000, T0);
  assert.ok(m.ok);
  const [y] = await A.activeAlerts(exec);
  assert.ok(await A.claimFire(exec, y, 26_300, T0));
  assert.equal(await A.claimFire(exec, y, 26_300, T0), false, "moc cu da doi -> luot chong khong ban lai");
  const [y2] = await A.activeAlerts(exec);
  assert.equal(y2.base, 26_300);
  assert.equal(y2.fireCount, 1);
  assert.ok(!A.shouldFire("move", 1, y2.base, 26_400));
});

test("don Pro: ma 8 ky tu khop parseMemo, dung lai don dang cho, kich hoat 1 lan, cong don, thieu tien", async () => {
  const exec = sqliteExec();
  const [m1, y1] = A.plans({});
  assert.deepEqual([m1.amount, y1.amount, m1.days, y1.days], [29_000, 199_000, 30, 365]);
  assert.equal(A.plans({ ALERT_PRICE_MONTH: "39000", ALERT_PRICE_YEAR: "abc" })[0].amount, 39_000);
  assert.equal(A.plans({ ALERT_PRICE_YEAR: "1" })[1].amount, 199_000, "gia vo ly -> mac dinh");

  const o = await A.createOrder(exec, "111", m1, T0);
  assert.match(o.id, A.ORDER_ID_RE);
  assert.equal(P.parseMemo(`ck ${A.memoOf(o.id).toLowerCase()} FT2612`).orderId, o.id, "ngan hang doi chu thuong van nhan");
  assert.equal(P.parseMemo(A.memoOf(o.id).replace(" ", "")).orderId, o.id);
  assert.ok(Buffer.byteLength(`po_paid_${o.id}`) <= 64);
  assert.equal((await A.createOrder(exec, "111", m1, T0 + 1000)).id, o.id, "chua tra -> dung lai ma");
  assert.notEqual((await A.createOrder(exec, "111", m1, T0 + A.ORDER_TTL_MS + 1)).id, o.id, "qua han -> ma moi");

  assert.equal(await A.claimNotify(exec, o.id, T0), true);
  assert.equal(await A.claimNotify(exec, o.id, T0 + 60_000), false, "bam lien tuc khong spam admin");

  assert.deepEqual((await A.fulfillOrder(exec, o.id, "auto:tx1", T0, 20_000)).reason, "underpaid");
  const ok = await A.fulfillOrder(exec, o.id, "auto:tx1", T0, 29_000);
  assert.ok(ok.ok);
  assert.equal(ok.planUntil, T0 + 30 * DAY);
  assert.equal((await A.fulfillOrder(exec, o.id, "admin:1", T0)).reason, "already", "admin bam sau webhook -> khong cong 2 lan");
  assert.equal(await A.planUntil(exec, "111"), T0 + 30 * DAY);

  const o2 = await A.createOrder(exec, "111", y1, T0 + DAY);
  const ok2 = await A.fulfillOrder(exec, o2.id, "admin:1", T0 + DAY);
  assert.equal(ok2.planUntil, T0 + 395 * DAY, "con han -> cong don tu han cu");
  assert.equal((await A.fulfillOrder(exec, "ZZZZZZZZ", "admin:1", T0)).reason, "not-found");
  assert.equal((await A.fulfillOrder(exec, "bad", "admin:1", T0)).reason, "not-found");
  const s = await A.revenueStats(exec, T0 + DAY);
  assert.deepEqual([s.pro, s.paid30, s.amount30, s.amountAll], [1, 2, 228_000, 228_000]);
});

test("Pro: 20 canh bao + %; het han -> nhac 1 lan, giu 1 canh bao tren/duoi, tam dung phan con lai; gia han -> bat lai", async () => {
  const exec = sqliteExec();
  await A.extendPlan(exec, "111", 30, T0);
  for (let i = 0; i < A.PRO_LIMIT; i += 1) {
    const kind = i === 0 ? "move" : i % 2 ? "above" : "below";
    assert.ok((await A.addAlert(exec, "111", { instrument: "usd", kind, target: kind === "move" ? 1 : 26_000 + i }, 26_100, T0)).ok);
  }
  assert.equal((await A.addAlert(exec, "111", { instrument: "usd", kind: "above", target: 1 }, null, T0)).reason, "limit");

  assert.deepEqual(await A.processExpiry(exec, T0 + 26 * DAY), { remind: [], expired: [] });
  const r1 = await A.processExpiry(exec, T0 + 28 * DAY);
  assert.equal(r1.remind.length, 1);
  assert.equal((await A.processExpiry(exec, T0 + 29 * DAY)).remind.length, 0, "chi nhac 1 lan");

  const r2 = await A.processExpiry(exec, T0 + 31 * DAY);
  assert.deepEqual(r2.expired, [{ chatId: "111", paused: A.PRO_LIMIT - 1 }]);
  const act = await A.activeAlerts(exec);
  assert.equal(act.length, 1);
  assert.notEqual(act[0].kind, "move", "giu canh bao tren/duoi, khong giu %");
  assert.equal((await A.processExpiry(exec, T0 + 32 * DAY)).expired.length, 0, "khong xu ly lai");

  await A.extendPlan(exec, "111", 30, T0 + 40 * DAY);
  assert.equal((await A.activeAlerts(exec)).length, A.PRO_LIMIT);
  assert.equal(await A.planUntil(exec, "111"), T0 + 70 * DAY, "het han roi -> tinh tu hom nay");
});

test("webhook thanh toan: giao dich moi co ma don -> goi kich hoat 1 lan; trung / khong ma -> khong goi", async () => {
  const exec = sqliteExec();
  P.resetPaymentSchema();
  const env = { PAYMENT_WEBHOOK_ENABLED: "1", PAYMENT_WEBHOOK_TOKEN: "t".repeat(32) };
  const calls = [];
  const send = (body) => P.handleWebhook(
    { headers: new Headers({ authorization: `Bearer ${"t".repeat(32)}` }), rawBody: JSON.stringify(body) },
    exec, env, T0, async (ev, memo) => { calls.push([memo.orderId, ev.amount]); },
  );
  const tx = { transactionId: "FT1", amount: 29000, description: "ATF ABCDEFGH chuyen tien", timestamp: "2026-12-20T03:00:00Z" };
  assert.equal((await send(tx)).status, 200);
  assert.deepEqual((await send(tx)).body, { ok: true, duplicate: true });
  await send({ ...tx, transactionId: "FT2", description: "ung ho" });
  assert.deepEqual(calls, [["ABCDEFGH", 29000]]);
  const boom = await P.handleWebhook(
    { headers: new Headers({ authorization: `Bearer ${"t".repeat(32)}` }), rawBody: JSON.stringify({ ...tx, transactionId: "FT3" }) },
    exec, env, T0, async () => { throw new Error("tg down"); },
  );
  assert.equal(boom.status, 200, "loi kich hoat khong lam webhook fail");
});

test("noi day: bot, cron moi 10 phut, trang /canh-bao, an trong ban cua hang", () => {
  const bot = readFileSync(new URL("../lib/telegram-bot.js", import.meta.url), "utf8");
  for (const s of ["/canhbao", "ORDER_CB_RE", "alertCommand", "grantCommand", "revenueCommand", 'payload === "pro"']) assert.ok(bot.includes(s), s);
  assert.match(bot, /isAdmin && \/\^\\\/cap/);
  const wf = readFileSync(new URL("../../.github/workflows/alerts.yml", import.meta.url), "utf8");
  assert.match(wf, /cron: "\*\/10 \* \* \* \*"/);
  assert.match(wf, /\/api\/cron\/alerts/);
  assert.match(wf, /permissions:\n {2}contents: read/);
  const route = readFileSync(new URL("../app/api/cron/alerts/route.ts", import.meta.url), "utf8");
  assert.ok(route.indexOf("requireCron(request)") < route.indexOf("runAlerts("), "xac thuc truoc khi doc DB");
  const sc = readFileSync(new URL("../lib/store-channel.js", import.meta.url), "utf8");
  assert.match(sc, /"\/canh-bao"/);
  const sm = readFileSync(new URL("../lib/tools/sitemap.ts", import.meta.url), "utf8");
  assert.match(sm, /path: "\/canh-bao"/);
  const page = readFileSync(new URL("../app/canh-bao/page.js", import.meta.url), "utf8");
  assert.match(page, /donationConfig\(\)/, "dung tai khoan quyen gop san co");
  const srv = readFileSync(new URL("../lib/alerts/server.ts", import.meta.url), "utf8");
  assert.ok(srv.includes("`https://img.vietqr.io/image/${"), "anh VietQR co dinh host");
  assert.match(srv, /addInfo/);
});
