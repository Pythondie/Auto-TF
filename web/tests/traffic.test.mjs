// Task 52 (traffic & chuyen doi, 0 dong): tieu de / mo ta theo y dinh tim kiem, lien ket noi bo theo ngu canh,
// CTA tren Sanh, do luong bam waitlist + ung ho (bo dem gop, khong du lieu ca nhan) va hien tren /thong-ke (admin).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const len = (s) => [...s].length;
const { PAGE_SEO, fullTitle, pageSeoFor } = await import("../lib/page-seo.js");
const { TOOLS, relatedLinks: toolRelated } = await import("../lib/tools/registry.ts");
const { relatedLinks, GUIDES, TOOL_LINKS } = await import("../lib/guides.js");
const M = await import("../lib/metrics.js");

test("PAGE_SEO: tieu de day du <= 60 ky tu, mo ta 120-160, khong trung, khong nhoi tu khoa", () => {
  const titles = new Set();
  const descs = new Set();
  for (const [path, s] of Object.entries(PAGE_SEO)) {
    const t = fullTitle(path);
    assert.ok(len(t) <= 60, `${path}: title ${len(t)} "${t}"`);
    assert.ok(len(s.description) >= 120 && len(s.description) <= 160, `${path}: description ${len(s.description)}`);
    assert.ok(!titles.has(t) && !descs.has(s.description), `${path}: trung`);
    titles.add(t);
    descs.add(s.description);
    // Nhoi tu khoa: 1 cum 2 tu lap > 2 lan trong mo ta
    const words = s.description.toLowerCase().split(/[\s,.:;–()/]+/).filter(Boolean);
    const pairs = {};
    for (let i = 0; i < words.length - 1; i += 1) { const k = `${words[i]} ${words[i + 1]}`; pairs[k] = (pairs[k] || 0) + 1; }
    assert.ok(Object.values(pairs).every((n) => n <= 2), `${path}: lap cum tu ${JSON.stringify(Object.entries(pairs).filter(([, n]) => n > 2))}`);
    // Khong hua sai: khong "tot nhat", "chinh xac 100%", "dam bao"
    assert.doesNotMatch(s.description, /tốt nhất|chính xác 100|đảm bảo|cam kết/i, path);
  }
  assert.equal(fullTitle("/"), PAGE_SEO["/"].title, "trang chu: tieu de tuyet doi");
  assert.equal(pageSeoFor("/khong-co"), null);
});

test("PAGE_SEO /gia-vang, /ty-gia trung khop registry cong cu (nguon goc)", () => {
  for (const slug of ["gia-vang", "ty-gia"]) {
    const t = TOOLS.find((x) => x.slug === slug);
    assert.equal(PAGE_SEO[`/${slug}`].title, t.title, slug);
    assert.equal(PAGE_SEO[`/${slug}`].description, t.description, slug);
  }
});

test("trang chinh lay metadata tu PAGE_SEO, khong con tieu de kieu dash / qua dai", () => {
  for (const slug of ["ai-viet", "ngay-tot", "que-sang", "ghi-chu", "tarot", "tu-vi", "an-danh", "gioi-thieu", "canh-bao", "nhan-tin"]) {
    const src = read(`app/${slug}/page.js`);
    assert.match(src, /PAGE_SEO\[/, slug);
    assert.doesNotMatch(src, /dash: true/, slug);
  }
  // Desktop dong bo tieu de bang CHINH chuoi server (khong ghi de bang ten ung dung)
  const desk = read("app/_desktop/Desktop.js");
  assert.match(desk, /pageSeoFor\(url\.pathname\)/);
  assert.match(desk, /pageSeoFor\(topPath\)/);
});

test("lien ket noi bo theo ngu canh: Tarot / Ngay tot / Gia vang / AI Viet noi voi nhau, khong spam", () => {
  const all = new Set([...GUIDES, ...TOOL_LINKS].map((x) => x.path));
  // /tarot -> huyen hoc cung nhom (an trong app Tarot Ơi)
  const tarot = read("app/tarot/page.js");
  assert.match(tarot, /<RelatedLinks paths=\{\["\/que-sang", "\/ngay-tot", "\/tu-vi"\]\}[^>]*data-ch-hide="tarot"/);
  // /ngay-tot -> tarot + gia vang
  assert.match(read("app/ngay-tot/page.js"), /related=\{\["\/que-sang", "\/tarot", "\/tu-vi", "\/gia-vang", "\/ghi-chu"\]\}/);
  // /tu-vi -> trang rieng (crawl duoc) thay vi deep link
  const tuvi = read("app/tu-vi/page.js");
  for (const p of ["/tarot", "/ngay-tot", "/que-sang"]) assert.match(tuvi, new RegExp(`href: "${p}"`));
  // /gia-vang, /ty-gia: canh bao gia (+ ngay tot cho gia vang), van 4-6 lien ket
  const gv = toolRelated(TOOLS.find((t) => t.slug === "gia-vang")).map((l) => l.href);
  const tg = toolRelated(TOOLS.find((t) => t.slug === "ty-gia")).map((l) => l.href);
  assert.ok(gv.includes("/canh-bao") && gv.includes("/ngay-tot") && gv.length <= 6, gv.join());
  assert.ok(tg.includes("/canh-bao") && tg.includes("/gia-vang") && tg.length <= 6, tg.join());
  // moi lien ket tro toi trang co that, khong lap chinh no
  assert.deepEqual(relatedLinks(["/tarot", "/khong-co", "/ngay-tot"], "/ngay-tot").map((l) => l.path), ["/tarot"]);
  for (const p of ["/que-sang", "/ngay-tot", "/tu-vi", "/tarot", "/gia-vang"]) assert.ok(all.has(p), p);
});

test("Sanh: loi vao ro rang toi AI Viet, Tarot, Ngay tot, Gia vang (khong them nut thua)", () => {
  // Task 55: du lieu Sanh tach sang app/_desktop/home/content.js (HomeScreen chi con bo cuc)
  const home = read("app/_desktop/home/content.js");
  const block = (name) => {
    const i = home.indexOf(`export const ${name} = [`);
    assert.ok(i >= 0, name);
    return home.slice(i, home.indexOf("];", i));
  };
  const ctas = block("CTAS");
  const top = block("TOP");
  assert.match(ctas, /app: "aiwrite"/);
  assert.match(ctas, /tab: "vang"/);
  assert.match(top, /tab: "ngaytot"/);
  assert.match(top, /tab: "tarot"/);
  assert.equal((ctas.match(/label:/g) || []).length, 3, "hero van 3 nut");
  assert.ok((top.match(/label:/g) || []).length <= 4, "toi da 4 the chinh");
  assert.doesNotMatch(home, /Tử vi · Tarot/, "Tarot khong con bi gop vao Tu vi");
  assert.match(read("app/_desktop/HomeScreen.js"), /testId=\{`home-quick-\$\{q\.tab \|\| q\.app\}`\}/);
  assert.match(block("GUIDE_LINKS"), /href: "\/tarot"/);
});

test("do luong: CTA ung ho moi trong allowlist, khong so tien / du lieu ca nhan", () => {
  for (const id of ["donate", "donate-copy", "donate-amount"]) {
    assert.ok(M.CTA_IDS.includes(id), id);
    assert.ok(M.CTA_LABEL[id], id);
    assert.deepEqual(M.sanitizeEvent({ n: "cta", d: id }), { name: "cta", dim: id });
  }
  assert.equal(M.sanitizeEvent({ n: "cta", d: "donate-amount:50000" }), null, "khong gui so tien");
  assert.equal(M.sanitizeEvent({ n: "wl", d: "aiviet-premium" }), null, "wl chi server ghi");
  const view = read("app/quyen-gop/_ui/DonateView.js");
  assert.match(view, /trackOnce\("cta", "donate-copy"\)/);
  assert.match(view, /trackOnce\("cta", "donate-amount"\)/);
  assert.doesNotMatch(view, /track(Once)?\([^)]*amount\)/, "khong gui gia tri so tien");
  assert.match(read("app/_components/DonateCta.js"), /trackOnce\("cta", "donate-copy"\)/);
  assert.match(read("app/_lib/track.js"), /export function trackOnce/);
});

test("conversionRows: pheu waitlist (bam -> dang ky) + ung ho trong khoang ngay", () => {
  const report = { by: {
    cta: [{ dim: "aiviet-premium", n: 10 }, { dim: "gold-alert", n: 4 }, { dim: "donate", n: 3 }, { dim: "donate-copy", n: 2 }, { dim: "donate-amount", n: 1 }],
    wl: [{ dim: "aiviet-premium", n: 2 }, { dim: "gold-alert", n: 1 }],
    pv: [{ dim: "/quyen-gop", n: 7 }, { dim: "/", n: 100 }],
  } };
  const c = M.conversionRows(report);
  const ai = c.waitlist.find((w) => w.source === "aiviet-premium");
  assert.deepEqual([ai.open, ai.submit, ai.rate], [10, 2, 20]);
  assert.equal(c.waitlist.find((w) => w.source === "tarot-report").rate, null, "chua bam -> khong chia 0");
  assert.deepEqual(c.waitlistTotal, { open: 14, submit: 3, rate: 21.4 });
  assert.deepEqual(c.donate, { page: 7, open: 3, amount: 1, copy: 2 });
  assert.deepEqual(M.conversionRows(null).donate, { page: 0, open: 0, amount: 0, copy: 0 });
});

test("/thong-ke: van chi admin, co the pheu waitlist + ung ho; /thongke Telegram co dong tuong ung", () => {
  const page = read("app/thong-ke/page.js");
  assert.match(page, /if \(!\(await isAdmin\(await adminRequest\(\)\)\)\)/);
  assert.match(page, /robots: \{ index: false, follow: false \}/);
  assert.match(page, /conversionRows\(data\)/);
  assert.match(page, /data-testid="conv-waitlist"/);
  assert.match(page, /data-testid="conv-donate"/);
  assert.doesNotMatch(page, /\.email\b/, "khong render email nguoi dang ky");
  const tg = read("lib/metrics-server.js");
  assert.match(tg, /conversionRows\(r\)/);
  assert.match(tg, /Ủng hộ \$\{r\.days\} ngày/);
});
