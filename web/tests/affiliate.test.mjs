// Kiem thu Goc Deal / Shopee Affiliate: quy tac URL (XSS, user:pass@, IP, cong, ten mien gia mao, ky tu dieu khien),
// chuan hoa du lieu, CRUD + cau hinh tren Turso gia (SQLite), ban cong khai (deal tat / widget tat khong lo ra ngoai),
// migration an toan (chay lai khong mat du lieu) va dieu kien hien tren Sanh.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

delete process.env.AFFILIATE_LINK_HOSTS;
delete process.env.AFFILIATE_IMAGE_HOSTS;
const rules = await import("../lib/affiliate-rules.js");
const aff = await import("../lib/affiliate.js");
const { sqlite } = await import("./mocks/db.mjs");

const { checkHttpsUrl, cleanDeal, cleanSettings, cleanText, safeHref, dealsVisible, hostAllowed, parseHosts, DealError } = rules;
const LINK = rules.DEFAULT_LINK_HOSTS;
const IMG = rules.DEFAULT_IMAGE_HOSTS;
const GOOD_LINK = "https://s.shopee.vn/AbC123xyz";
const GOOD_IMG = "https://down-vn.img.susercontent.com/file/vn-11134207-abc";
const deal = (over = {}) => ({ title: "Tai nghe chống ồn", price_label: "199.000đ", image_url: GOOD_IMG, affiliate_url: GOOD_LINK, category: "cong-nghe", ...over });

beforeEach(async () => {
  await aff.ensureAffiliateSchema();
  sqlite.exec("DELETE FROM affiliate_deals; DELETE FROM affiliate_settings;");
  aff.invalidate();
});

// ---------------------------------------------------------------------------- quy tac URL
test("URL: nhan https Shopee hop le (ke ca ten mien con, link rut gon)", () => {
  for (const u of [GOOD_LINK, "https://shopee.vn/product/1/2", "https://shope.ee/9zXy", "https://SHOPEE.VN/x?smtt=0.0.9", "https://shopee.vn:443/a"]) {
    assert.ok(checkHttpsUrl(u, LINK).url, u);
  }
  assert.equal(checkHttpsUrl("  https://shopee.vn/a  ", LINK).url, "https://shopee.vn/a");
});

test("URL: chan javascript: / data: / http: / giao thuc la (chong XSS)", () => {
  for (const u of [
    "javascript:alert(1)", "JaVaScRiPt:alert(document.cookie)", "javascript://shopee.vn/%0aalert(1)",
    "data:text/html,<script>alert(1)</script>", "vbscript:msgbox(1)", "http://shopee.vn/a", "//shopee.vn/a",
    "ftp://shopee.vn/a", "shopee.vn/a", "https:/shopee.vn", "file:///etc/passwd",
  ]) {
    assert.ok(checkHttpsUrl(u, LINK).error, u);
  }
});

test("URL: chan user:pass@, IP, localhost, cong rieng, ten mien gia mao", () => {
  for (const u of [
    "https://user:pw@shopee.vn/a", "https://shopee.vn@evil.com/a", "https://127.0.0.1/a", "https://[::1]/a", "https://10.0.0.1/a",
    "https://localhost/a", "https://shopee.vn:8443/a", "https://shopee.vn.evil.com/a", "https://evilshopee.vn/a",
    "https://shopee.vn%2eevil.com/a", "https://evil.com/?u=https://shopee.vn", "https://xn--shope-9ua.vn/a",
  ]) {
    assert.ok(checkHttpsUrl(u, LINK).error, u);
  }
});

test("URL: chan ky tu dieu khien / bidi / zero-width / khoang trang / dau nhay va do dai", () => {
  for (const u of [
    "https://shopee.vn/a\nb", "https://shopee.vn/\u0000", "https://shopee.vn/\u202eexe", "https://shopee.vn/\u200b",
    "https://shopee.vn/a b", "https://shopee.vn/\"onerror=alert(1)", "https://shopee.vn/<x>", "https://shopee.vn\\@evil.com",
    `https://shopee.vn/${"a".repeat(2100)}`, "", "   ",
  ]) {
    assert.ok(checkHttpsUrl(u, LINK).error, JSON.stringify(u).slice(0, 60));
  }
  assert.ok(checkHttpsUrl(42, LINK).error);
  assert.ok(checkHttpsUrl(null, LINK).error);
});

test("hostAllowed / parseHosts: khop chinh xac hoac ten mien con, bo muc sai", () => {
  assert.ok(hostAllowed("s.shopee.vn", ["shopee.vn"]));
  assert.ok(hostAllowed("shopee.vn.", ["shopee.vn"]));
  assert.ok(!hostAllowed("shopee.vn.evil.com", ["shopee.vn"]));
  assert.ok(!hostAllowed("notshopee.vn", ["shopee.vn"]));
  assert.deepEqual(parseHosts(" a.com, *.b.vn ,c, http://x.com, .d.io,,"), ["a.com", "b.vn", "d.io"]);
});

test("anh: chi CDN quen thuoc qua https", () => {
  assert.ok(checkHttpsUrl(GOOD_IMG, IMG).url);
  assert.ok(checkHttpsUrl("https://img.lazcdn.slatic.net/a.jpg", IMG).url);
  assert.ok(checkHttpsUrl("https://evil.com/a.jpg", IMG).error);
  assert.ok(checkHttpsUrl("http://down-vn.img.susercontent.com/a.jpg", IMG).error);
  assert.ok(checkHttpsUrl("data:image/svg+xml,<svg onload=alert(1)>", IMG).error);
});

// ---------------------------------------------------------------------------- chuan hoa du lieu
test("cleanDeal: chuan hoa, bat buoc ten + link, cat do dai, bo truong la", () => {
  const d = cleanDeal({ ...deal({ title: "  <b>Tai\u202e nghe</b>\n\tx  " }), evil: "DROP TABLE", id: "x" });
  assert.equal(d.title, "bTai nghe/b x");
  assert.equal(d.is_active, true);
  assert.equal(d.sort_order, 0);
  assert.equal(d.category, "cong-nghe");
  assert.ok(!("evil" in d) && !("id" in d));
  assert.equal(cleanDeal(deal({ title: "x".repeat(500) })).title.length, rules.LIMITS.title);
  assert.equal(cleanDeal(deal({ image_url: "" })).image_url, "");
  assert.equal(cleanDeal(deal({ category: "" })).category, "khac");

  const err = (input, field, opts) => assert.throws(() => cleanDeal(input, opts), (e) => e instanceof DealError && e.field === field && e.status === 400);
  err(deal({ title: "   " }), "title");
  err(deal({ affiliate_url: "javascript:alert(1)" }), "affiliate_url");
  err(deal({ affiliate_url: undefined }), "affiliate_url");
  err(deal({ image_url: "https://evil.com/x.png" }), "image_url");
  err(deal({ category: "hack" }), "category");
  err(deal({ sort_order: 1.5 }), "sort_order");
  err(deal({ sort_order: 100000 }), "sort_order");
  assert.throws(() => cleanDeal(null), DealError);
  assert.throws(() => cleanDeal([1]), DealError);
});

test("cleanDeal partial: chi kiem truong co gui, rong -> loi", () => {
  assert.deepEqual(cleanDeal({ is_active: false }, { partial: true }), { is_active: false });
  assert.deepEqual(cleanDeal({ is_active: "true", sort_order: "3" }, { partial: true }), { is_active: true, sort_order: 3 });
  assert.throws(() => cleanDeal({}, { partial: true }), DealError);
  assert.throws(() => cleanDeal({ affiliate_url: "http://shopee.vn" }, { partial: true }), (e) => e.field === "affiliate_url");
});

test("cleanText / cleanSettings / safeHref", () => {
  assert.equal(cleanText("a\u0000b<script>", 50), "a bscript");
  assert.equal(cleanText(null, 5), "");
  assert.deepEqual(cleanSettings({ enabled: false, vipMode: "compact" }), { enabled: false, vipMode: "compact" });
  assert.deepEqual(cleanSettings({ vipMode: "root" }, { enabled: false, vipMode: "hidden" }), { enabled: false, vipMode: "hidden" });
  assert.deepEqual(cleanSettings("x"), { enabled: true, vipMode: "normal" });
  assert.equal(safeHref("javascript:alert(1)"), null);
  assert.equal(safeHref("data:text/html,x"), null);
  assert.equal(safeHref("http://shopee.vn"), null);
  assert.equal(safeHref("https://u:p@shopee.vn"), null);
  assert.equal(safeHref(undefined), null);
  assert.equal(safeHref(GOOD_LINK), GOOD_LINK);
});

test("dealsVisible: tat / 0 deal / thanh vien da duyet + hidden -> an khoi man hinh chinh", () => {
  assert.equal(dealsVisible(null, false), false);
  assert.equal(dealsVisible({ enabled: true, vipMode: "normal", count: 0 }, false), false);
  assert.equal(dealsVisible({ enabled: false, vipMode: "normal", count: 3 }, false), false);
  assert.equal(dealsVisible({ enabled: true, vipMode: "normal", count: 3 }, false), true);
  assert.equal(dealsVisible({ enabled: true, vipMode: "hidden", count: 3 }, false), true);
  assert.equal(dealsVisible({ enabled: true, vipMode: "hidden", count: 3 }, true), false);
  assert.equal(dealsVisible({ enabled: true, vipMode: "compact", count: 3 }, true), true);
});

// ---------------------------------------------------------------------------- Turso (SQLite gia)
test("migration: chay lai khong mat du lieu, khong dung bang khac", async () => {
  sqlite.exec("CREATE TABLE IF NOT EXISTS media_items (id TEXT PRIMARY KEY, kind TEXT, title TEXT, url TEXT, meta TEXT, created_at INTEGER, updated_at INTEGER)");
  sqlite.exec("INSERT OR REPLACE INTO media_items VALUES ('m1','video','x','https://a',' {}',1,1)");
  const d = await aff.createDeal(deal());
  await aff.ensureAffiliateSchema();
  const tables = sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'affiliate_%' ORDER BY name").all().map((r) => r.name);
  assert.deepEqual(tables, ["affiliate_deals", "affiliate_settings"]);
  assert.equal((await aff.listAllDeals()).deals[0].id, d.id);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM media_items WHERE id='m1'").get().n, 1);
  const cols = sqlite.prepare("PRAGMA table_info(affiliate_deals)").all().map((c) => c.name);
  for (const c of ["id", "title", "description", "price_label", "image_url", "affiliate_url", "category", "is_active", "sort_order", "created_at"]) assert.ok(cols.includes(c), c);
});

test("CRUD: them / sua / tat / xoa, sap xep theo sort_order", async () => {
  const a = await aff.createDeal(deal({ title: "A", sort_order: 5 }), 1000);
  const b = await aff.createDeal(deal({ title: "B", sort_order: 1, is_active: false }), 2000);
  assert.match(a.id, aff.DEAL_ID_RE);
  assert.equal(a.is_active, true);
  assert.equal(b.is_active, false);
  assert.deepEqual((await aff.listAllDeals()).deals.map((d) => d.title), ["B", "A"]);

  const a2 = await aff.updateDeal(a.id, { title: "A mới", price_label: "-50%" }, 3000);
  assert.equal(a2.title, "A mới");
  assert.equal(a2.price_label, "-50%");
  assert.equal(a2.affiliate_url, GOOD_LINK);
  assert.equal(a2.updated_at, 3000);
  assert.equal(a2.created_at, 1000);

  await assert.rejects(aff.updateDeal(a.id, { affiliate_url: "javascript:alert(1)" }), (e) => e.field === "affiliate_url");
  assert.equal((await aff.listAllDeals()).deals.find((d) => d.id === a.id).affiliate_url, GOOD_LINK);
  await assert.rejects(aff.updateDeal("d_doesnotexist00", { title: "x" }), (e) => e.status === 404 && e.code === "not_found");
  await assert.rejects(aff.updateDeal("'; DROP TABLE affiliate_deals;--", { title: "x" }), (e) => e.field === "id");
  await assert.rejects(aff.deleteDeal("../../x"), (e) => e.field === "id");

  assert.deepEqual(await aff.deleteDeal(b.id), { deleted: true });
  assert.deepEqual(await aff.deleteDeal(b.id), { deleted: false });
  assert.equal((await aff.listAllDeals()).deals.length, 1);
});

test("CRUD: toi da 200 deal -> 409 too_many", async () => {
  const stmt = sqlite.prepare("INSERT INTO affiliate_deals (id, title, affiliate_url, created_at, updated_at) VALUES (?, 't', ?, 1, 1)");
  for (let i = 0; i < rules.LIMITS.deals; i++) stmt.run(`d_bulk${String(i).padStart(8, "0")}`, GOOD_LINK);
  await assert.rejects(aff.createDeal(deal()), (e) => e.status === 409 && e.code === "too_many");
});

test("ban cong khai: chi deal dang bat, khong lo truong noi bo; widget tat -> rong", async () => {
  assert.deepEqual(await aff.publicDeals(), { enabled: true, vipMode: "normal", deals: [] });
  await aff.createDeal(deal({ title: "Hiện" }));
  await aff.createDeal(deal({ title: "Ẩn", is_active: false }));
  const pub = await aff.publicDeals();
  assert.deepEqual(pub.deals.map((d) => d.title), ["Hiện"]);
  assert.deepEqual(Object.keys(pub.deals[0]).sort(), ["affiliate_url", "category", "description", "id", "image_url", "price_label", "title"]);

  const s = await aff.saveSettings({ enabled: false, vipMode: "compact" });
  assert.deepEqual(s, { enabled: false, vipMode: "compact" });
  assert.deepEqual(await aff.getSettings(), s);
  assert.deepEqual(await aff.publicDeals(), { enabled: false, vipMode: "compact", deals: [] });
  assert.deepEqual(await aff.peekAffiliateMeta(500), { enabled: false, vipMode: "compact", count: 0 });

  await aff.saveSettings({ enabled: true });
  assert.deepEqual(await aff.peekAffiliateMeta(500), { enabled: true, vipMode: "compact", count: 1 });
});

test("ban cong khai: ghi nho 30 giay, admin ghi -> xoa ghi nho ngay", async () => {
  await aff.createDeal(deal({ title: "Một" }));
  const first = await aff.publicDeals();
  sqlite.exec("UPDATE affiliate_deals SET title = 'sửa ngầm'");
  assert.equal(await aff.publicDeals(), first, "trong 30s dung ban ghi nho");
  await aff.createDeal(deal({ title: "Hai" }));
  assert.equal((await aff.publicDeals()).deals.length, 2);
});

test("trang chu: ghi nho het han (<10 phut) -> tra ban cu NGAY, doc Turso chay nen", async () => {
  await aff.createDeal(deal({ title: "Một" }));
  assert.equal((await aff.peekAffiliateMeta(500)).count, 1);
  sqlite.prepare("INSERT INTO affiliate_deals (id, title, affiliate_url, created_at, updated_at) VALUES ('d_ngam0000001', 'ngầm', ?, 1, 1)").run(GOOD_LINK);
  const realNow = Date.now;
  const base = realNow();
  try {
    Date.now = () => base + 60_000; // qua 30 giay ghi nho
    assert.equal((await aff.peekAffiliateMeta(500)).count, 1, "tra ban cu, khong cho DB");
    for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
    assert.equal((await aff.peekAffiliateMeta(500)).count, 2, "lan sau da co ban moi tu nen");
    Date.now = () => base + 60_000 + 11 * 60_000; // qua 10 phut: khong dung ban cu nua -> doc DB (cho toi waitMs)
    sqlite.exec("UPDATE affiliate_deals SET is_active = 0 WHERE id = 'd_ngam0000001'");
    assert.equal((await aff.peekAffiliateMeta(500)).count, 1);
  } finally {
    Date.now = realNow;
  }
});

test("cau hinh hong trong DB -> mac dinh an toan", async () => {
  sqlite.prepare("INSERT INTO affiliate_settings (key, value, updated_at) VALUES ('widget', '{not json', 1)").run();
  assert.deepEqual(await aff.getSettings(), { enabled: true, vipMode: "normal" });
});

test("allowedHosts: them ten mien qua env, khong trung, bo muc sai", () => {
  process.env.AFFILIATE_LINK_HOSTS = "shopee.vn, shopee.co.id, javascript:alert(1)";
  process.env.AFFILIATE_IMAGE_HOSTS = "cdn.example.com";
  try {
    const h = aff.allowedHosts();
    assert.deepEqual(h.link, ["shopee.vn", "shope.ee", "shp.ee", "isclix.com", "shorten.asia", "shopee.co.id"]);
    assert.ok(h.image.includes("cdn.example.com") && h.image.includes("susercontent.com"));
  } finally {
    delete process.env.AFFILIATE_LINK_HOSTS;
    delete process.env.AFFILIATE_IMAGE_HOSTS;
  }
});

// ---------------------------------------------------------------------------- uu dai tai chinh (AccessTrade)
const AT_LINK = "https://go.isclix.com/deep_link/6019537891464095047/4751584435713464237?url=https%3A%2F%2Fbank.example";
test("tai chinh: nhan link AccessTrade (go.isclix.com, shorten.asia) + anh accesstrade.vn; ten mien gia mao bi chan", () => {
  for (const u of [AT_LINK, "https://shorten.asia/AbCd1234"]) assert.ok(checkHttpsUrl(u, LINK).url, u);
  for (const u of ["https://isclix.com.evil.vn/x", "https://shorten.asia.evil.com/a", "http://shorten.asia/a"]) assert.ok(checkHttpsUrl(u, LINK).error, u);
  assert.ok(checkHttpsUrl("https://content.accesstrade.vn/logo.png", IMG).url);
  const d = cleanDeal(deal({ category: "tai-chinh", affiliate_url: AT_LINK, image_url: "" }));
  assert.equal(d.category, "tai-chinh");
  assert.equal(rules.categoryLabel("tai-chinh").startsWith("Tài chính"), true);
});

test("tai chinh: peekFinanceOffers chi lay danh muc tai-chinh (toi da 3), Goc Deal khong dem uu dai tai chinh", async () => {
  assert.deepEqual(await aff.peekFinanceOffers(500), [], "chua co uu dai -> rong (khong bia)");
  await aff.createDeal(deal({ title: "Tai nghe" }));
  for (const t of ["Mở tài khoản A", "Thẻ tín dụng B", "Chứng khoán C", "Ngân hàng D"]) {
    await aff.createDeal(deal({ title: t, category: "tai-chinh", affiliate_url: AT_LINK, image_url: "" }));
  }
  await aff.createDeal(deal({ title: "Tắt", category: "tai-chinh", affiliate_url: AT_LINK, is_active: false }));
  const offers = await aff.peekFinanceOffers(500);
  assert.equal(offers.length, 3);
  assert.ok(offers.every((o) => o.category === "tai-chinh" && o.title !== "Tắt"));
  assert.equal((await aff.peekAffiliateMeta(500)).count, 1, "Goc Deal chi dem deal Shopee");
  await aff.saveSettings({ enabled: false });
  assert.deepEqual(await aff.peekFinanceOffers(500), [], "admin tat widget -> an ca uu dai tai chinh");
});
