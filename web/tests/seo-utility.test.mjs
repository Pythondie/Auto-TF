// SEO tung tien ich (Monetization buoc 5): anh chia se rieng 1200x630, tieu de / mo ta / canonical rieng, co trong sitemap.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const PAGES = ["gia-vang", "ngay-tot", "que-sang", "tarot", "ai-viet", "ty-gia", "tu-vi", "ghi-chu"];
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("moi tien ich co anh chia se rieng /og/<tien-ich> 1200x630, pageMeta tro toi anh do", async () => {
  const og = read("lib/seo/utility-og.tsx");
  for (const d of PAGES) assert.match(og, new RegExp(`"/${d}": \\{ kicker`), `UTILITY_OG co /${d}`);
  assert.match(og, /width: 1200, height: 630/);
  assert.doesNotMatch(og, /\d{2,3}\.\d{3}\.\d{3}|triệu|nghìn đồng/, "khong hard-code gia vang / ty gia");
  assert.match(read("app/og/[tien-ich]/route.js"), /dynamicParams = false/);
  const { pageMeta, UTILITY_OG_PATHS } = await import("../lib/seo.js");
  assert.deepEqual([...UTILITY_OG_PATHS], PAGES.map((d) => `/${d}`));
  const m = pageMeta({ title: "AI Viết", description: "x", path: "/ai-viet", dash: true });
  assert.equal(m.openGraph.images[0].url, "/og/ai-viet");
  assert.equal(m.twitter.images[0], "/og/ai-viet");
  assert.equal(pageMeta({ title: "Khác", description: "x", path: "/khac" }).openGraph.images[0].url, "/icons/og-1200x630.jpg");
});

test("moi tien ich co metadata rieng (title + description + canonical qua pageMeta / toolMeta)", () => {
  for (const d of PAGES) {
    const src = read(`app/${d}/page.js`);
    assert.match(src, /export const metadata = (\{\s*\.\.\.)?(pageMeta|toolMeta)\(/, d);
  }
  const seo = read("lib/seo.js");
  assert.match(seo, /alternates: \{ canonical: path \}/);
});

test("trang chu /?app=: canonical ve duong dan dep cua tien ich (khong trung noi dung)", () => {
  const src = read("app/page.js");
  assert.match(src, /routeFor\(/);
  assert.match(src, /alternates: \{ canonical \}/);
});

test("sitemap co du 5 tien ich", async () => {
  const { sitemapEntries } = await import("../lib/tools/sitemap.ts");
  const paths = new Set(sitemapEntries().map((e) => e.path));
  for (const d of PAGES) assert.ok(paths.has(`/${d}`), `/${d} trong sitemap`);
});

test("JSON-LD trang tien ich khai bao anh chia se rieng", async () => {
  const { toolPageLd } = await import("../lib/tool-pages.js");
  const ld = toolPageLd({ siteUrl: "https://x.vn", siteName: "S", path: "/tarot", name: "Tarot", description: "d", appPath: "/tarot" });
  assert.equal(ld[0].image, "https://x.vn/og/tarot");
  assert.equal(ld[1].image, "https://x.vn/og/tarot");
  const other = toolPageLd({ siteUrl: "https://x.vn", siteName: "S", path: "/an-danh", name: "Ẩn danh", description: "d", appPath: "/an-danh" });
  assert.equal(other[0].image, undefined);
});
