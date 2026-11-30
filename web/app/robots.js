import { SITE_URL } from "@/lib/seo";

// /robots.txt - cho phep trang cong khai; chan API va trang nhung noi bo (iframe Tram Game).
export default function robots() {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/arcade/play", "/settings/"] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
