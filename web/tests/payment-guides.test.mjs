// Brief "improve": khung webhook thanh toan (TAT mac dinh, idempotent), noi dung CK -> userId / orderId,
// kenh ho tro tu ENV, trang huong dan tien ich (deep link giu dinh dang cu, lien ket lien quan), sitemap co trang moi.
import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { DatabaseSync } from "node:sqlite";

const P = await import("../lib/payment/provider.ts");
const G = await import("../lib/guides.js");
const { supportEmail, supportUrl } = await import("../lib/support.js");
const { sitemapEntries } = await import("../lib/tools/sitemap.ts");

function sqliteExec() {
  const db = new DatabaseSync(":memory:");
  const run = ({ sql, args = [] }) => {
    const p = db.prepare(sql);
    if (/^\s*select/i.test(sql)) return { rows: p.all(...args), rowsAffected: 0 };
    return { rows: [], rowsAffected: Number(p.run(...args).changes) };
  };
  return {
    execute: async (stmt) => run(stmt),
    batch: async (stmts) => stmts.map(run),
    all: () => db.prepare("SELECT * FROM payment_log ORDER BY id").all(),
  };
}

const TOKEN = "t".repeat(32);
const SECRET = "s".repeat(40);
const headers = (h) => ({ get: (k) => h[k.toLowerCase()] ?? null });
const BODY = JSON.stringify({ transactionId: "FT2634500001", amount: 50000, description: "ATF K7M2QX9A ung ho", timestamp: "2026-12-11T01:00:00Z" });

test("payment: mac dinh TAT -> 404, khong doc DB", async () => {
  let touched = false;
  const exec = { execute: async () => { touched = true; return { rows: [] }; }, batch: async () => { touched = true; return []; } };
  for (const env of [{}, { PAYMENT_WEBHOOK_ENABLED: "0", PAYMENT_WEBHOOK_TOKEN: TOKEN }, { PAYMENT_WEBHOOK_ENABLED: "1" }, { PAYMENT_WEBHOOK_ENABLED: "1", PAYMENT_WEBHOOK_TOKEN: "ngan" }]) {
    assert.equal(P.paymentEnabled(env), false);
    const r = await P.handleWebhook({ headers: headers({ authorization: `Bearer ${TOKEN}` }), rawBody: BODY }, exec, env);
    assert.equal(r.status, 404);
  }
  assert.equal(touched, false);
});

test("payment: token sai / thieu -> 401; HMAC sai -> 401; dung ca hai -> 200", async () => {
  const env = { PAYMENT_WEBHOOK_ENABLED: "1", PAYMENT_WEBHOOK_TOKEN: TOKEN, PAYMENT_WEBHOOK_SECRET: SECRET };
  const exec = sqliteExec();
  P.resetPaymentSchema();
  const sig = createHmac("sha256", SECRET).update(BODY).digest("hex");
  assert.equal((await P.handleWebhook({ headers: headers({}), rawBody: BODY }, exec, env)).status, 401);
  assert.equal((await P.handleWebhook({ headers: headers({ authorization: "Bearer sai", "x-signature": sig }), rawBody: BODY }, exec, env)).status, 401);
  assert.equal((await P.handleWebhook({ headers: headers({ authorization: `Bearer ${TOKEN}`, "x-signature": "0".repeat(64) }), rawBody: BODY }, exec, env)).status, 401);
  const ok = await P.handleWebhook({ headers: headers({ authorization: `Bearer ${TOKEN}`, "x-signature": `sha256=${sig}` }), rawBody: BODY }, exec, env);
  assert.deepEqual([ok.status, ok.body], [200, { ok: true, duplicate: false }]);
});

test("payment: idempotent - gui lai cung transactionId chi ghi 1 dong, memo -> orderId", async () => {
  const env = { PAYMENT_WEBHOOK_ENABLED: "1", PAYMENT_WEBHOOK_TOKEN: TOKEN };
  const exec = sqliteExec();
  P.resetPaymentSchema();
  const req = { headers: headers({ "x-webhook-token": TOKEN }), rawBody: BODY };
  const a = await P.handleWebhook(req, exec, env, 1);
  const b = await P.handleWebhook(req, exec, env, 2);
  assert.deepEqual([a.body.duplicate, b.body.duplicate], [false, true]);
  const rows = exec.all();
  assert.equal(rows.length, 1);
  assert.deepEqual([rows[0].transaction_id, rows[0].amount, rows[0].order_id, rows[0].user_id, rows[0].paid_at], ["FT2634500001", 50000, "K7M2QX9A", null, "2026-12-11T01:00:00.000Z"]);
});

test("payment: body sai -> 400; chua co DB -> 503", async () => {
  const env = { PAYMENT_WEBHOOK_ENABLED: "1", PAYMENT_WEBHOOK_TOKEN: TOKEN };
  const h = headers({ authorization: `Bearer ${TOKEN}` });
  assert.equal((await P.handleWebhook({ headers: h, rawBody: "{khong phai json" }, sqliteExec(), env)).status, 400);
  for (const bad of [{ amount: 1000, timestamp: "2026-12-11" }, { transactionId: "x", amount: -5, timestamp: "2026-12-11" }, { transactionId: "x", amount: 1.5, timestamp: "2026-12-11" }, { transactionId: "x", amount: 100, timestamp: "khong" }]) {
    assert.equal((await P.handleWebhook({ headers: h, rawBody: JSON.stringify(bad) }, sqliteExec(), env)).status, 400);
  }
  assert.equal((await P.handleWebhook({ headers: h, rawBody: BODY }, null, env)).status, 503);
});

test("payment: parseMemo - ATF<orderId> [userId], dinh dang cu NAPVIP_<userId>, ngan hang doi hoa / bo dau _", () => {
  assert.deepEqual(P.parseMemo("ATF K7M2QX9A"), { orderId: "K7M2QX9A", userId: null });
  assert.deepEqual(P.parseMemo("chuyen tien atf-k7m2qx9a uabcdefgh"), { orderId: "K7M2QX9A", userId: "ABCDEFGH" });
  assert.deepEqual(P.parseMemo("NAPVIP_ABCD2345"), { orderId: null, userId: "ABCD2345" });
  assert.deepEqual(P.parseMemo("napvip abcd2345 FT123"), { orderId: null, userId: "ABCD2345" });
  assert.deepEqual(P.parseMemo("ung ho website"), { orderId: null, userId: null });
  assert.equal(P.normalizeEvent({ id: "A1", transferAmount: "20000", content: "x", transactionDate: 1765414800 }).amount, 20000);
});

test("support: email / url tu ENV duoc kiem tra, rac -> null", () => {
  assert.equal(supportEmail({ SUPPORT_EMAIL: "hotro@example.com" }), "hotro@example.com");
  assert.equal(supportEmail({ SUPPORT_EMAIL: "khong-phai-email" }), null);
  assert.equal(supportEmail({}), null);
  assert.equal(supportUrl({ SUPPORT_URL: "https://example.com/ho-tro" }), "https://example.com/ho-tro");
  for (const v of ["http://example.com", "javascript:alert(1)", "https://u:p@example.com", "rac"]) assert.equal(supportUrl({ SUPPORT_URL: v }), null);
});

test("guides: deep link giu dinh dang cu, lien ket lien quan bo trang hien tai, sitemap co 4 trang moi", () => {
  assert.deepEqual(G.GUIDES.map((g) => [g.path, G.appHref(g)]), [
    ["/que-sang", "/?app=huyenhoc&tab=quesang"],
    ["/ngay-tot", "/?app=huyenhoc&tab=ngaytot"],
    ["/ai-viet", "/?app=aiwrite"],
    ["/ghi-chu", "/?app=notes"],
  ]);
  const rel = G.relatedLinks(["/ngay-tot", "/que-sang", "/khong-co", "/gia-vang"], "/que-sang");
  assert.deepEqual(rel.map((r) => r.path), ["/ngay-tot", "/gia-vang"]);
  const paths = new Set(sitemapEntries().map((e) => e.path));
  for (const p of ["/que-sang", "/ngay-tot", "/ai-viet", "/ghi-chu", "/gia-vang", "/cinema"]) assert.ok(paths.has(p), p);
  assert.ok(!paths.has("/ho-tro") && !paths.has("/rap-phim"));
});

test("cinema: Thinh hanh bo tua diem thap / chua du luot cham; it qua thi noi long >= 5, khong bao gio < 5", async () => {
  const { filterTrending } = await import("../lib/tmdb.js");
  const mk = (id, rating, votes) => ({ id: `movie-${id}`, rating, votes });
  const many = [mk(1, 8, 500), mk(2, 7.1, 90), mk(3, 6, 20), mk(4, 6.5, 40), mk(5, 7, 30), mk(6, 9, 25), mk(7, 4.2, 900), mk(8, 8.8, 3), mk(9, null, 0), mk(10, 5.5, 300)];
  assert.deepEqual(filterTrending(many).map((r) => r.id.slice(6)), ["1", "2", "3", "4", "5", "6"]);
  const few = [mk(1, 7, 100), mk(2, 5.4, 60), mk(3, 4.9, 999), mk(4, 8, 2)];
  assert.deepEqual(filterTrending(few).map((r) => r.id.slice(6)), ["1", "2"]);
});
