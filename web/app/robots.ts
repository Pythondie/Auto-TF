import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

// /robots.txt - cho index trang cong khai; chan /api, /admin (spec v4 §2.3) + trang nhung noi bo (iframe Tram Game)
// + trang cai dat. API con tra X-Robots-Tag noindex + chan bot o middleware.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/admin", "/arcade/play", "/settings/", "/thong-ke"] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
