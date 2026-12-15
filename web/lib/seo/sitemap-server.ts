// Du lieu cho cac route sitemap (server): trang tinh / cong cu tu registry, trang programmatic tu
// lib/registry/programmatic (CHI trang indexable). Trang du lieu: lastmod = gio du lieu that (fetchedAt).
import "server-only";
import { SITE_URL } from "@/lib/seo";
import { staticEntries, toolEntries } from "@/lib/tools/sitemap";
import { programmaticSitemap } from "@/lib/registry/programmatic";
import { loadInputs } from "@/lib/seo/programmatic/server";
import { monidEnabled } from "@/lib/monid/server";
import { indexXml, newest, SITEMAP_FILES, urlsetXml, type SitemapFile, type UrlEntry } from "./sitemap";

/** Lan sua noi dung trang /xu-huong gan nhat (du lieu ben trong doi vai gio / lan). */
const XU_HUONG_UPDATED_AT = "2026-11-28T09:00:00Z";
/** Lan sua noi dung trang /mang-xa-hoi (tien ich TikTok · Instagram) gan nhat. */
const MANG_XA_HOI_UPDATED_AT = "2026-11-28T12:00:00Z";

const DATA_OF_TOOL: Record<string, "gold" | "fx"> = { "gia-vang": "gold", "ty-gia": "fx" };

export async function entriesOf(file: SitemapFile): Promise<UrlEntry[]> {
  if (file === "static") {
    const list: UrlEntry[] = staticEntries().map((e) => ({ path: e.path, lastModified: e.updatedAt, changeFrequency: e.changeFrequency, priority: e.priority }));
    // /xu-huong chi ton tai khi da cau hinh Monid (thieu key -> 404 -> khong dua vao sitemap)
    if (monidEnabled()) {
      list.push({ path: "/xu-huong", lastModified: XU_HUONG_UPDATED_AT, changeFrequency: "daily", priority: 0.6 });
      list.push({ path: "/mang-xa-hoi", lastModified: MANG_XA_HOI_UPDATED_AT, changeFrequency: "monthly", priority: 0.6 });
    }
    return list;
  }
  const inp = await loadInputs();
  if (file === "tools") {
    return toolEntries().map((e) => {
      const res = DATA_OF_TOOL[e.path.slice(1)];
      const at = res ? inp[res]?.fetchedAt : undefined;
      return { path: e.path, lastModified: at ?? e.updatedAt, changeFrequency: e.changeFrequency, priority: e.priority };
    });
  }
  return programmaticSitemap(inp, Date.now())
    .filter((e) => e.group === file && e.indexable)
    .map((e) => ({ path: e.path, lastModified: e.lastModified, changeFrequency: e.changeFrequency, priority: e.path.split("/").length > 3 ? 0.6 : 0.7 }));
}

const HEADERS = { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, s-maxage=600, stale-while-revalidate=3600" };

export async function sitemapFileResponse(file: SitemapFile): Promise<Response> {
  return new Response(urlsetXml(SITE_URL, await entriesOf(file)), { headers: HEADERS });
}

export async function sitemapIndexResponse(): Promise<Response> {
  const files = await Promise.all(SITEMAP_FILES.map(async (file) => ({ file, lastModified: newest(await entriesOf(file)) })));
  return new Response(indexXml(SITE_URL, files), { headers: HEADERS });
}
