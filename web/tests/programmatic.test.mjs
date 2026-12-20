// Phase 3 (spec v5 3.2-3.6): trang programmatic chi sinh khi co du lieu that; du 9 khoi + nguong chong doorway;
// metadata / JSON-LD / sitemap. Du lieu = ban last-good commit san (data/last-good/*.json) -> khong can mang.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { programmaticRefs, programmaticSitemap, PATTERNS } = await import("../lib/registry/programmatic.ts");
const { pageMetrics, pageText, wordCount, numbersIn, MIN_WORDS, MIN_NUMBERS } = await import("../lib/seo/programmatic/common.ts");
const { GUIDES } = await import("../lib/seo/programmatic/guides.ts");
const { progLd } = await import("../lib/seo/programmatic/ld.ts");
const { shingles, jaccard, maxSimilarity } = await import("../lib/seo/similarity.ts");
const { urlsetXml, indexXml, newest, SITEMAP_FILES, MAX_URLS } = await import("../lib/seo/sitemap.ts");
const { TOOL_ENTRIES } = await import("../lib/registry/tools.ts");
const { CURRENCIES, GOLD_TYPES } = await import("../lib/registry/dimensions.ts");

const seed = (r) => {
  const j = JSON.parse(readFileSync(new URL(`../data/last-good/${r}.json`, import.meta.url), "utf8"));
  return { data: j.data, fetchedAt: j.fetchedAt, source: "last-good", stale: false };
};
const INPUTS = { gold: seed("gold"), fx: seed("fx"), fxbank: seed("fxbank"), interest: seed("interest") };
const NOW = Date.parse("2026-12-09T15:00:00Z");
const len = (s) => [...s].length;

/** Chuoi gia lap n ngay that truoc NOW (chi de kiem bieu do / gioi han chu - khong phai du lieu hien thi). */
const fakeSeries = (n, base) => Array.from({ length: n }, (_, i) => ({ date: new Date(NOW + 7 * 3600e3 - (n - i) * 86400e3).toISOString().slice(0, 10), value: base * (1 + ((i % 5) - 2) / 300) }));

const refs = programmaticRefs(INPUTS);
const pages = refs.map((r) => ({ ref: r, m: r.build([], NOW) }));

test("chi sinh trang co du lieu that: 8 loai vang, ngoai te co ngan hang niem yet, ky han co dong DUNG", () => {
  assert.equal(refs.filter((r) => r.group === "gia-vang").length, GOLD_TYPES.length);
  assert.ok(!refs.some((r) => r.path === "/ty-gia/khr"), "KHR chi co trung binh open.er-api -> khong co trang");
  assert.ok(refs.some((r) => r.path === "/ty-gia/aed") && refs.some((r) => r.path === "/ty-gia/aed/bidv"), "AED chi BIDV co -> van co trang");
  assert.ok(!refs.some((r) => r.path === "/ty-gia/aed/vietcombank"), "Vietcombank khong niem yet AED -> khong co trang");
  assert.equal(refs.filter((r) => r.group === "lai-suat").length, 2 + 12);
  for (const p of pages) assert.ok(p.m, `${p.ref.path}: co ref nhung khong dung duoc trang`);
  assert.equal(new Set(refs.map((r) => r.path)).size, refs.length, "trung duong dan");
  // Mat nguon -> mat trang (khong render trang rong)
  const noBank = programmaticRefs({ ...INPUTS, fxbank: null });
  assert.ok(!noBank.some((r) => /\/(bidv|techcombank|vietinbank)$/.test(r.path) && r.path.startsWith("/ty-gia/")));
  assert.ok(noBank.some((r) => r.path === "/ty-gia/usd/vietcombank"));
  assert.equal(programmaticRefs({ gold: null, fx: null, fxbank: null, interest: null }).length, 0);
  assert.equal(programmaticRefs({ ...INPUTS, gold: { ...INPUTS.gold, data: INPUTS.gold.data.filter((g) => g.id !== "pnj:SJC") } }).filter((r) => r.group === "gia-vang").length, GOLD_TYPES.length - 1);
  assert.ok(PATTERNS.length === 5 && CURRENCIES.length >= 20);
});

test("9 khoi + nguong spec 3.3: tra loi 40-60 chu, phan tich 150-250 (>= 2 cau co so), huong dan 300-500, FAQ 5-8, >= 5 lien ket", () => {
  for (const { ref, m } of pages) {
    const id = ref.path;
    assert.ok(m.h1.includes("09/12/2026"), `${id}: h1 thieu ngay`);
    const ans = wordCount(m.answer);
    assert.ok(ans >= 40 && ans <= 60, `${id}: tra loi ${ans} chu`);
    assert.ok(m.table.rows.length >= 1 && m.table.rows.every((r) => r.length === m.table.head.length), `${id}: bang`);
    assert.ok(!/NaN|undefined|Infinity/.test(pageText(m)), `${id}: co NaN/undefined`);
    const an = wordCount(m.analysis.join(" "));
    assert.ok(an >= 150 && an <= 250, `${id}: phan tich ${an} chu`);
    assert.ok(m.analysis.filter((s) => numbersIn(s).length > 0).length >= 2, `${id}: < 2 cau phan tich co so`);
    const g = wordCount(m.guide.paragraphs.join(" "));
    assert.ok(g >= 300 && g <= 500, `${id}: huong dan ${g} chu`);
    assert.ok(m.faq.length >= 5 && m.faq.length <= 8, `${id}: ${m.faq.length} FAQ`);
    assert.ok(m.links.same.length >= 3 && m.links.tools.length >= 2, `${id}: lien ket ${m.links.same.length}+${m.links.tools.length}`);
    assert.ok(![...m.links.same, ...m.links.tools].some((l) => l.href === m.path), `${id}: tu lien ket`);
    assert.ok(m.source.names.length > 0 && Number.isFinite(Date.parse(m.source.fetchedAt)), `${id}: nguon / gio`);
  }
});

test("chong doorway: >= 450 chu, >= 6 so rieng, trung lap 5-gram < 60% voi moi trang khac", () => {
  const sets = pages.map((p) => shingles(pageText(p.m)));
  const sims = maxSimilarity(sets);
  pages.forEach(({ ref, m }, i) => {
    const pm = pageMetrics(m);
    assert.ok(pm.words >= MIN_WORDS && pm.numbers >= MIN_NUMBERS && pm.indexable, `${ref.path}: ${pm.words} chu / ${pm.numbers} so`);
    assert.ok(sims[i].max < 0.6, `${ref.path}: trung ${(sims[i].max * 100).toFixed(1)}% voi ${pages[sims[i].with].ref.path}`);
  });
});

test("huong dan khac nhau giua cac loai trang (tai dung theo LOAI, khong trung giua loai)", () => {
  const kinds = Object.keys(GUIDES);
  assert.equal(kinds.length, 8);
  const sets = kinds.map((k) => shingles(GUIDES[k].paragraphs.join(" ")));
  for (let i = 0; i < sets.length; i++) for (let j = i + 1; j < sets.length; j++) assert.ok(jaccard(sets[i], sets[j]) < 0.1, `${kinds[i]} ~ ${kinds[j]}`);
});

test("bieu do chi khi >= 7 diem that; chuoi dai khong lam vuot 250 chu phan tich", () => {
  for (const { ref, m } of pages) {
    assert.equal(m.chart, null, `${ref.path}: khong co lich su ma van co bieu do`);
    const base = Number(String(m.table.rows[0][1]).replace(/\./g, "").replace(",", ".")) || 100;
    assert.equal(ref.build(fakeSeries(6, base), NOW).chart, null, `${ref.path}: 6 diem -> khong ve`);
    const full = ref.build(fakeSeries(30, base), NOW);
    assert.ok(full.chart && full.chart.points.length >= 7, `${ref.path}: 30 diem -> co bieu do`);
    const an = wordCount(full.analysis.join(" "));
    assert.ok(an >= 150 && an <= 250, `${ref.path}: phan tich (co lich su) ${an} chu`);
  }
});

test("metadata: title <= 60 (tuyet doi), description 140-160 co so lieu, canonical = path", () => {
  for (const { ref, m } of pages) {
    assert.ok(len(m.title) <= 60, `${ref.path}: title ${len(m.title)}`);
    assert.ok(len(m.description) >= 140 && len(m.description) <= 160, `${ref.path}: description ${len(m.description)} "${m.description}"`);
    assert.ok(/\d/.test(m.description), `${ref.path}: description khong co so`);
    assert.equal(m.path, ref.path);
  }
});

test("JSON-LD: BreadcrumbList + WebPage + FAQPage (khop FAQ hien thi) + Dataset, URL tuyet doi", () => {
  const { m } = pages.find((p) => p.ref.path === "/ty-gia/usd/bidv");
  const ld = progLd(m, "https://x.test", "Site");
  assert.deepEqual(ld.map((j) => j["@type"]), ["BreadcrumbList", "WebPage", "FAQPage", "Dataset"]);
  assert.equal(ld[0].itemListElement.at(-1).item, "https://x.test/ty-gia/usd/bidv");
  assert.equal(ld[2].mainEntity.length, m.faq.length);
  assert.ok(ld[3].description.length >= 50 && ld[3].variableMeasured.length > 0);
  assert.doesNotThrow(() => JSON.parse(JSON.stringify(ld)));
});

test("sitemap: index -> 6 file (them lich-su), moi file <= 5000 URL, lastmod = gio du lieu that (khong now), chi trang indexable", () => {
  const sm = programmaticSitemap(INPUTS, NOW);
  assert.equal(sm.length, refs.length);
  for (const e of sm) {
    assert.ok(e.indexable, e.path);
    assert.ok([INPUTS.gold.fetchedAt, INPUTS.fx.fetchedAt, INPUTS.fxbank.fetchedAt, INPUTS.interest.fetchedAt].includes(e.lastModified), `${e.path}: ${e.lastModified}`);
    assert.equal(e.changeFrequency, e.group === "lai-suat" ? "daily" : "hourly");
  }
  const xml = urlsetXml("https://x.test", sm.map((e) => ({ path: e.path, lastModified: e.lastModified, changeFrequency: e.changeFrequency })));
  assert.equal((xml.match(/<url>/g) || []).length, sm.length);
  assert.ok(sm.length <= MAX_URLS);
  const idx = indexXml("https://x.test", SITEMAP_FILES.map((file) => ({ file, lastModified: newest([{ path: "/", lastModified: INPUTS.gold.fetchedAt, changeFrequency: "hourly" }]) })));
  assert.equal((idx.match(/<sitemap>/g) || []).length, 6);
  assert.ok(idx.includes("https://x.test/sitemap-lich-su.xml"));
  assert.ok(idx.includes("https://x.test/sitemap-lai-suat.xml") && idx.includes(`<lastmod>${new Date(INPUTS.gold.fetchedAt).toISOString()}</lastmod>`));
  assert.ok(urlsetXml("https://x.test", [{ path: "/a&b", lastModified: INPUTS.gold.fetchedAt, changeFrequency: "daily" }]).includes("/a&amp;b"));
});

test("registry cong cu dang spec 3.1: description 140-160, >= 5 FAQ, >= 3 lien quan, kind data cho gia vang / ty gia", () => {
  assert.ok(TOOL_ENTRIES.length >= 2);
  for (const t of TOOL_ENTRIES) {
    assert.ok(len(t.description) >= 140 && len(t.description) <= 160, t.slug);
    assert.ok(t.faq.length >= 5 && t.related.length >= 3 && t.keywords.length >= 3, t.slug);
    assert.ok(!t.related.includes(t.slug), t.slug);
  }
  assert.equal(TOOL_ENTRIES.find((t) => t.slug === "gia-vang").kind, "data");
});
