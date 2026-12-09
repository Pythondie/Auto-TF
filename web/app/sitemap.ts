import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";
import { sitemapEntries } from "@/lib/tools/sitemap";

// /sitemap.xml - sinh tu lib/tools/sitemap (trang tinh + registry cong cu). Them cong cu: chi sua registry.
export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return sitemapEntries().map((p) => ({ url: `${SITE_URL}${p.path}`, lastModified, changeFrequency: p.changeFrequency, priority: p.priority }));
}
