// Trang SEO cong cu (lib/tool-pages): ngay theo gio VN, JSON-LD, chon dong vang chinh, dinh dang so.
import test from "node:test";
import assert from "node:assert/strict";

const { vnToday, toolPageLd, mainGold, marketUsable, million, vnd } = await import("../lib/tool-pages.js");

test("vnToday: 17h UTC = 0h hom sau o Viet Nam, 16h59 UTC van la hom nay", () => {
  assert.deepEqual(vnToday(new Date("2026-11-28T16:59:00Z")), { y: 2026, m: 11, d: 28 });
  assert.deepEqual(vnToday(new Date("2026-11-28T17:00:00Z")), { y: 2026, m: 11, d: 29 });
  assert.deepEqual(vnToday(new Date("2026-12-31T18:30:00Z")), { y: 2027, m: 1, d: 1 });
});

test("toolPageLd: WebPage + WebApplication mien phi + BreadcrumbList 2 cap, URL tuyet doi", () => {
  const ld = toolPageLd({ siteUrl: "https://x.vn", siteName: "Site", path: "/tu-vi", name: "Tử vi", description: "mô tả", appPath: "/?app=huyenhoc&tab=tuvi", category: "LifestyleApplication", features: ["a"] });
  assert.deepEqual(ld.map((x) => x["@type"]), ["WebPage", "WebApplication", "BreadcrumbList"]);
  assert.equal(ld[0].url, "https://x.vn/tu-vi");
  assert.equal(ld[1].url, "https://x.vn/?app=huyenhoc&tab=tuvi");
  assert.equal(ld[1].offers.price, "0");
  assert.deepEqual(ld[1].featureList, ["a"]);
  assert.deepEqual(ld[2].itemListElement.map((i) => [i.position, i.item]), [[1, "https://x.vn"], [2, "https://x.vn/tu-vi"]]);
  // khong co featureList khi rong
  assert.equal("featureList" in toolPageLd({ siteUrl: "", siteName: "", path: "/", name: "", description: "", appPath: "/" })[1], false);
});

test("mainGold: uu tien vang mieng, khong co thi dong dau, rong -> null", () => {
  const gold = [{ id: "pnj:N24K", name: "Nhẫn trơn PNJ 999.9" }, { id: "sjc:1L", name: "Vàng SJC 1L, 10L, 1KG" }];
  assert.equal(mainGold(gold).id, "sjc:1L");
  assert.equal(mainGold([gold[0]]).id, "pnj:N24K");
  assert.equal(mainGold([]), null);
  assert.equal(mainGold(), null);
});

test("marketUsable + dinh dang so", () => {
  assert.equal(marketUsable(null), false);
  assert.equal(marketUsable({ gold: [], fx: null }), false);
  assert.equal(marketUsable({ gold: [{}], fx: null }), true);
  assert.equal(marketUsable({ gold: [], fx: { vnd: {} } }), true);
  assert.equal(million(138_000_000), "138 tr");
  assert.equal(million(NaN), "–");
  assert.equal(vnd(26074.4), "26.074");
  assert.equal(vnd(undefined), "–");
});
