// Phase 2 (spec v4 §2.1-2.3): registry cong cu = nguon duy nhat. Kiem quy tac noi dung SEO + JSON-LD + sitemap.
import test from "node:test";
import assert from "node:assert/strict";

const { TOOLS, CLUSTERS, relatedLinks, toolWordCount, wordCount, clusterIndexable, toolsInCluster } = await import("../lib/tools/registry.ts");
const { toolLd, clusterLd } = await import("../lib/tools/ld.ts");
const { sitemapEntries, STATIC_PAGES } = await import("../lib/tools/sitemap.ts");

const SUFFIX = " · Website của Trọng Đại"; // title template (app/layout.js)
const len = (s) => [...s].length;

test("moi cong cu: title <= 60 ky tu (ca ten site), description 140-160, h1 chua tu khoa chinh", () => {
  for (const t of TOOLS) {
    assert.ok(len(t.title + SUFFIX) <= 60, `${t.slug}: title ${len(t.title + SUFFIX)}`);
    assert.ok(len(t.description) >= 140 && len(t.description) <= 160, `${t.slug}: description ${len(t.description)}`);
    assert.ok(t.keywords[0].toLowerCase().includes(t.h1.toLowerCase()) || t.h1.toLowerCase().includes(t.keywords[0].toLowerCase()), `${t.slug}: h1 "${t.h1}" vs tu khoa "${t.keywords[0]}"`);
  }
  for (const c of CLUSTERS) {
    assert.ok(len(c.title + SUFFIX) <= 60, `${c.id}: title`);
    assert.ok(len(c.description) >= 140 && len(c.description) <= 160, `${c.id}: description ${len(c.description)}`);
  }
});

test("template noi dung: mo ta 80-120 chu, 3-5 buoc, 5-8 FAQ (40-80 chu), 4-6 lien quan, tong >= 600 chu", () => {
  for (const t of TOOLS) {
    const intro = wordCount(t.intro);
    assert.ok(intro >= 80 && intro <= 120, `${t.slug}: intro ${intro} chu`);
    assert.ok(t.steps.length >= 3 && t.steps.length <= 5, `${t.slug}: ${t.steps.length} buoc`);
    assert.ok(t.faq.length >= 5 && t.faq.length <= 8, `${t.slug}: ${t.faq.length} FAQ`);
    for (const f of t.faq) {
      const n = wordCount(f.a);
      assert.ok(n >= 40 && n <= 80, `${t.slug}: "${f.q}" ${n} chu`);
    }
    const rel = relatedLinks(t);
    assert.ok(rel.length >= 4 && rel.length <= 6, `${t.slug}: ${rel.length} lien ket`);
    assert.ok(!rel.some((l) => l.href === `/${t.slug}`), `${t.slug}: tu lien ket chinh no`);
    assert.ok(toolWordCount(t) >= 600, `${t.slug}: ${toolWordCount(t)} chu`);
  }
});

test("trang cum: ~300 chu mo ta", () => {
  for (const c of CLUSTERS) {
    const n = c.body.reduce((a, p) => a + wordCount(p), 0);
    assert.ok(n >= 290, `${c.id}: ${n} chu`);
  }
});

test("khong trung slug / title / description giua moi trang", () => {
  const titles = [...TOOLS.map((t) => t.title), ...CLUSTERS.map((c) => c.title)];
  const descs = [...TOOLS.map((t) => t.description), ...CLUSTERS.map((c) => c.description)];
  assert.equal(new Set(titles).size, titles.length);
  assert.equal(new Set(descs).size, descs.length);
  assert.equal(new Set(TOOLS.map((t) => t.slug)).size, TOOLS.length);
});

test("khong co gi lien quan module phim (spec 0.3)", () => {
  const blob = JSON.stringify({ TOOLS, CLUSTERS });
  assert.doesNotMatch(blob, /\/phim|nguonc|phimapi|embed12|PHIM_/i);
});

test("JSON-LD cong cu: WebApplication mien phi + FAQPage khop khoi FAQ + BreadcrumbList 3 cap", () => {
  const t = TOOLS[0];
  const c = CLUSTERS.find((x) => x.id === t.cluster);
  const ld = toolLd(t, c, "https://x.vn");
  assert.deepEqual(ld.map((x) => x["@type"]), ["WebApplication", "FAQPage", "BreadcrumbList"]);
  assert.equal(ld[0].url, `https://x.vn/${t.slug}`);
  assert.equal(ld[0].offers.price, "0");
  assert.equal(ld[1].mainEntity.length, t.faq.length);
  assert.deepEqual(ld[1].mainEntity[0], { "@type": "Question", name: t.faq[0].q, acceptedAnswer: { "@type": "Answer", text: t.faq[0].a } });
  assert.deepEqual(ld[2].itemListElement.map((i) => i.item), ["https://x.vn/", `https://x.vn${c.path}`, `https://x.vn/${t.slug}`]);
  for (const x of ld) assert.equal(x["@context"], "https://schema.org");
});

test("JSON-LD trang cum: CollectionPage + ItemList cong cu + BreadcrumbList", () => {
  const c = CLUSTERS[0];
  const ld = clusterLd(c, toolsInCluster(c.id), "https://x.vn");
  assert.equal(ld[0]["@type"], "CollectionPage");
  assert.equal(ld[0].mainEntity.itemListElement.length, toolsInCluster(c.id).length);
  assert.equal(ld[1]["@type"], "BreadcrumbList");
});

test("sitemap = trang tinh + cum co cong cu + moi cong cu, khong trung, cum rong bi loai", () => {
  const paths = sitemapEntries().map((e) => e.path);
  assert.equal(new Set(paths).size, paths.length);
  const clusters = CLUSTERS.filter((c) => clusterIndexable(c.id)).length;
  assert.equal(paths.length, STATIC_PAGES.length + clusters + TOOLS.length);
  for (const t of TOOLS) assert.ok(paths.includes(`/${t.slug}`));
  assert.ok(paths.includes("/tai-chinh"));
  assert.ok(!paths.includes("/anh-pdf"), "cum chua co cong cu khong vao sitemap");
  assert.ok(!paths.some((p) => p.startsWith("/api") || p.startsWith("/admin")));
});
