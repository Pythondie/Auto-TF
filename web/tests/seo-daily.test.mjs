// SEO Task 47 phan 2: trang luu tru gia vang / ty gia THEO NGAY (lib/seo/programmatic/daily) + doc kho lich su
// (daily-server) + sitemap lich-su + AdSense (lib/ads, TAT mac dinh) + IndexNow. Du lieu that: data/last-good.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const D = await import("../lib/seo/programmatic/daily.ts");
const { pageMetrics, wordCount } = await import("../lib/seo/programmatic/common.ts");
const S = await import("../lib/data/snapshot.ts");
const R = await import("../lib/seo/programmatic/daily-db.ts");
const { SITEMAP_FILES } = await import("../lib/seo/sitemap.ts");
const ADS = await import("../lib/ads.js");

const json = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const GOLD = json("../data/last-good/gold.json");
const FX = json("../data/last-good/fx.json");
const FXBANK = json("../data/last-good/fxbank.json");
const NOW = Date.parse("2026-12-20T05:00:00Z");
const DAY = "2026-12-18";
const PREV = "2026-12-17";

const bump = (items, k) => items.map((g) => ({ ...g, buy: g.buy && g.buy * k, sell: g.sell && g.sell * k, transfer: g.transfer && g.transfer * k }));
const series = (n, base, end = DAY) => Array.from({ length: n }, (_, i) => ({ date: new Date(Date.parse(`${end}T00:00:00Z`) - (n - 1 - i) * 86400_000).toISOString().slice(0, 10), value: base * (1 + i / 1000) }));
const snap = (day, items) => ({ day, items, capturedAt: `${day}T16:17:00.000Z` });

test("slug ngay: dd-mm-yyyy <-> YYYY-MM-DD, tu choi ngay sai / ngoai khoang", () => {
  assert.equal(D.dayFromSlug("18-12-2026"), "2026-12-18");
  assert.equal(D.slugOfDay("2026-02-03"), "03-02-2026");
  for (const bad of ["31-02-2026", "2026-12-18", "18-12-1999", "1-1-2026", "aa-bb-cccc", "", "18-12-2026x"]) assert.equal(D.dayFromSlug(bad), null, bad);
  assert.equal(D.goldDayPath(DAY), "/gia-vang/ngay/18-12-2026");
  assert.equal(D.fxDayPath(DAY), "/ty-gia/ngay/18-12-2026");
  assert.equal(D.weekday("2026-12-20"), "Chủ nhật");
  assert.equal(D.weekday(DAY), "Thứ Sáu");
});

test("trang gia vang theo ngay: du 9 khoi, dat nguong index, so lieu that, so sanh ngay truoc", () => {
  const usd = FX.data.find((f) => f.code === "USD" && f.source === "Vietcombank");
  const m = D.buildGoldDayPage({ cur: snap(DAY, GOLD.data), prev: snap(PREV, bump(GOLD.data, 0.99)), nextDay: "2026-12-19", series: series(30, 130e6), usd }, NOW);
  assert.ok(m);
  const pm = pageMetrics(m);
  assert.ok(pm.indexable, `${pm.words} chu / ${pm.numbers} so`);
  assert.ok([...m.title].length <= 60, m.title);
  assert.ok([...m.description].length >= 120 && [...m.description].length <= 160, `${[...m.description].length}: ${m.description}`);
  assert.equal(m.h1, "Giá vàng ngày 18/12/2026");
  const sjc = GOLD.data.find((g) => g.id === "pnj:SJC");
  assert.ok(m.answer.includes("Thứ Sáu") && m.answer.includes(`${(sjc.sell / 1e6).toLocaleString("vi-VN")}`.replace(/\.\d+$/, "")));
  assert.match(m.answer, /So với ngày 17\/12, giá bán SJC tăng/);
  assert.ok(m.table.rows.length >= 3 && m.table.rows.every((r) => r.length === 4));
  assert.ok(m.table.rows.some((r) => r[3].startsWith("+")), "cot so sanh co dau");
  assert.ok(m.chart && m.chart.points.length === 30);
  const aw = wordCount(m.analysis.join(" "));
  assert.ok(aw >= 60 && aw <= 250, `phan tich ${aw} chu`);
  assert.equal(m.analysisHeading, "Phân tích ngày 18/12/2026");
  assert.ok(m.faq.length >= 5 && m.faq.length <= 8);
  const hrefs = m.links.same.map((l) => l.href);
  assert.deepEqual(hrefs, ["/gia-vang/ngay/17-12-2026", "/gia-vang/ngay/19-12-2026", "/ty-gia/ngay/18-12-2026", "/gia-vang/ngay"]);
  assert.ok(m.links.tools.some((l) => l.href === "/canh-bao"));
  assert.equal(m.source.fetchedAt, `${DAY}T16:17:00.000Z`);
  assert.equal(m.dataset.temporalCoverage, DAY);
  assert.equal(m.revalidate, 86400, "ngay da qua -> cache dai");
});

test("trang gia vang: khong ngay truoc / it diem -> van dung, khong bieu do; thieu SJC -> null (khong bia)", () => {
  const m = D.buildGoldDayPage({ cur: snap(DAY, GOLD.data), prev: null, nextDay: null, series: series(3, 1) }, NOW);
  assert.ok(m && m.chart === null);
  assert.equal(m.table.head[3], "Chênh mua bán");
  assert.deepEqual(m.links.same.map((l) => l.href), ["/ty-gia/ngay/18-12-2026", "/gia-vang/ngay"]);
  assert.equal(D.buildGoldDayPage({ cur: snap(DAY, GOLD.data.filter((g) => g.id !== "pnj:SJC")), prev: null, nextDay: null, series: [] }, NOW), null);
  assert.equal(D.buildGoldDayPage({ cur: snap(DAY, GOLD.data.slice(0, 1)), prev: null, nextDay: null, series: [] }, NOW), null);
});

test("trang ty gia theo ngay: bang Vietcombank, USD cac ngan hang, dat nguong index", () => {
  const m = D.buildFxDayPage({ cur: snap(DAY, FX.data), prev: snap(PREV, bump(FX.data, 1.002)), nextDay: null, series: series(30, 25900), fxbank: FXBANK.data }, NOW);
  assert.ok(m);
  const pm = pageMetrics(m);
  assert.ok(pm.indexable, `${pm.words} chu / ${pm.numbers} so`);
  assert.ok([...m.title].length <= 60, m.title);
  assert.equal(m.table.rows[0][0].slice(0, 3), "USD", "USD dung dau");
  assert.ok(m.table.rows.every((r) => !r[0].includes("open.er-api")));
  assert.equal(m.table.rows.length, FX.data.filter((f) => f.source === "Vietcombank").length);
  assert.match(m.answer, /giảm/);
  assert.ok(m.analysis.some((s) => /rẻ nhất thuộc về/.test(s)), "so sanh USD giua ngan hang");
  assert.ok(m.source.names.includes("BIDV"));
  assert.equal(D.buildFxDayPage({ cur: snap(DAY, FX.data.filter((f) => f.code !== "USD")), prev: null, nextDay: null, series: [] }, NOW), null);
});

test("trang theo ngay khac nhau du nhieu giua 2 ngay (chong trung lap)", () => {
  const a = D.buildGoldDayPage({ cur: snap(DAY, GOLD.data), prev: snap(PREV, bump(GOLD.data, 0.99)), nextDay: null, series: [] }, NOW);
  const b = D.buildGoldDayPage({ cur: snap(PREV, bump(GOLD.data, 0.99)), prev: snap("2026-12-16", bump(GOLD.data, 1.01)), nextDay: DAY, series: [] }, NOW);
  assert.notEqual(a.title, b.title);
  assert.notEqual(a.description, b.description);
  assert.notEqual(a.answer, b.answer);
  assert.notDeepEqual(a.table.rows, b.table.rows);
});

test("muc luc + sitemap: nhom theo thang, chi ngay da qua, file sitemap-lich-su", () => {
  const g = D.groupByMonth(["2026-11-30", "2026-12-01", "2026-12-18"]);
  assert.deepEqual(g.map((m) => [m.label, m.days]), [["Tháng 12/2026", ["2026-12-18", "2026-12-01"]], ["Tháng 11/2026", ["2026-11-30"]]]);
  assert.deepEqual(D.archiveDays(["2026-12-20", "2026-12-19", "2026-12-18"], NOW), ["2026-12-19", "2026-12-18"]);
  assert.ok(SITEMAP_FILES.includes("lich-su"));
  assert.ok(existsSync(new URL("../app/sitemap-lich-su.xml/route.ts", import.meta.url)));
  const srv = readFileSync(new URL("../lib/seo/sitemap-server.ts", import.meta.url), "utf8");
  assert.match(srv, /archiveDays\(g, now\)/);
  for (const p of ["../app/gia-vang/ngay/page.js", "../app/ty-gia/ngay/page.js", "../app/gia-vang/ngay/[ngay]/page.js", "../app/ty-gia/ngay/[ngay]/page.js"]) assert.ok(existsSync(new URL(p, import.meta.url)), p);
});

function sqliteExec() {
  const db = new DatabaseSync(":memory:");
  const run = ({ sql, args = [] }) => {
    const p = db.prepare(sql);
    if (/^\s*select/i.test(sql)) return { rows: p.all(...args), rowsAffected: 0 };
    return { rows: [], rowsAffected: Number(p.run(...args).changes) };
  };
  return { db, execute: async (s) => run(s), batch: async (stmts) => stmts.map(run) };
}

test("doc kho lich su: 1 ngay, ngay ke can, chuoi, danh sach ngay - dung chi muc (resource, captured_day)", async () => {
  const exec = sqliteExec();
  for (const [day, k] of [["2026-12-15", 0.98], [PREV, 0.99], [DAY, 1]]) {
    await S.writeSnapshot(exec, "gold", { data: bump(GOLD.data, k), fetchedAt: `${day}T10:00:00.000Z`, sources: ["PNJ"] }, "update");
  }
  const d = await R.readDay(exec, "gold", DAY);
  assert.equal(d.items.length, new Set(GOLD.data.map((g) => S.itemKey("gold", g))).size);
  assert.equal(d.capturedAt, `${DAY}T10:00:00.000Z`);
  assert.equal(await R.readDay(exec, "gold", "2026-12-16"), null);
  assert.deepEqual(await R.neighborDays(exec, "gold", PREV), { prev: "2026-12-15", next: DAY });
  assert.deepEqual(await R.neighborDays(exec, "gold", "2026-12-15"), { prev: null, next: PREV });
  const s = await R.readRange(exec, "gold", "pnj-sjc", "2026-12-01", DAY);
  assert.deepEqual(s.map((p) => p.date), ["2026-12-15", PREV, DAY]);
  assert.deepEqual(await R.listDays(exec, "gold"), [DAY, PREV, "2026-12-15"]);
  const plan = exec.db.prepare("EXPLAIN QUERY PLAN SELECT payload FROM data_snapshot WHERE resource = ? AND captured_day = ?").all("gold", DAY);
  assert.ok(plan.some((r) => /data_snapshot_(day_idx|day_uidx)/.test(r.detail)), JSON.stringify(plan));
});

test("AdSense: TAT mac dinh, chi nhan ca-pub hop le, ads.txt dung dinh dang IAB, loader bo qua kenh app", () => {
  assert.equal(ADS.adsenseClient({}), null);
  assert.equal(ADS.adsTxt({}), null);
  assert.equal(ADS.adsenseClient({ ADSENSE_CLIENT: "ca-pub-123\"};alert(1)//" }), null);
  assert.equal(ADS.adsenseSlot({ ADSENSE_SLOT: "1234567890" }), null, "slot can client");
  const env = { ADSENSE_CLIENT: " ca-pub-1234567890123456 ", ADSENSE_SLOT: "9876543210" };
  assert.equal(ADS.adsenseClient(env), "ca-pub-1234567890123456");
  assert.equal(ADS.adsenseSlot(env), "9876543210");
  assert.equal(ADS.adsTxt(env), "google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n");
  const js = ADS.ADS_LOADER;
  assert.ok(js.includes('getAttribute("data-ch")'), "khong nap trong app cua hang");
  assert.ok(js.includes('getAttribute("data-client")') && !js.includes("ca-pub-1"), "noi dung co dinh, khong ghep ma");
  assert.ok(js.includes('"https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client="+encodeURIComponent(c)'));
  // chay that trong vm: kenh web -> chen script; kenh app / ma sai -> khong
  const run = (client, ch) => {
    const added = [];
    const doc = { documentElement: { getAttribute: () => ch }, currentScript: { getAttribute: () => client }, getElementById: () => null, createElement: () => ({}), head: { appendChild: (x) => added.push(x) } };
    new Function("document", js)(doc);
    return added;
  };
  assert.equal(run("ca-pub-1234567890123456", null)[0].src, "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1234567890123456");
  assert.equal(run("ca-pub-1234567890123456", "store").length, 0);
  assert.equal(run("ca-pub-1\"x", null).length, 0);
  const loader = readFileSync(new URL("../app/_components/ads/AdLoader.js", import.meta.url), "utf8");
  assert.match(loader, /data-client=\{client\}/);
  const slot = readFileSync(new URL("../app/_components/ads/AdSlot.js", import.meta.url), "utf8");
  assert.ok(!/style=\{/.test(slot), "khong style inline (CSP)");
  assert.match(slot, /data-store-hide/);
  const privacy = readFileSync(new URL("../app/chinh-sach-bao-mat/page.js", import.meta.url), "utf8");
  assert.match(privacy, /adsEnabled\(\)/);
  const hosts = (txt) => (txt.match(/https:\/\/[^\s"'<>]+/g) ?? []).map((u) => new URL(u).hostname);
  assert.ok(hosts(privacy).some((h) => h === "adssettings.google.com"), "link tat quang cao ca nhan hoa");
});

test("IndexNow: file khoa o goc public khop workflow, chay sau khi ngay VN ket thuc", () => {
  const wf = readFileSync(new URL("../../.github/workflows/indexnow.yml", import.meta.url), "utf8");
  const key = /INDEXNOW_KEY: ([0-9a-f]{32})/.exec(wf)?.[1];
  assert.ok(key);
  assert.equal(readFileSync(new URL(`../public/${key}.txt`, import.meta.url), "utf8"), key);
  assert.match(wf, /cron: "40 17 \* \* \*"/);
  assert.match(wf, /permissions:\n {2}contents: read/);
  const ep = (wf.match(/https:\/\/[^\s"'<>]+/g) ?? []).map((u) => new URL(u)).find((u) => u.pathname === "/indexnow");
  assert.equal(ep?.hostname, "api.indexnow.org");
});
