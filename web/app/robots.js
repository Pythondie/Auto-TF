import { SITE_URL } from "@/lib/seo";

// /robots.txt - cho phep trang cong khai; chan trang nhung noi bo (iframe Tram Game).
// KHONG liet ke /api (robots.txt cong khai = ban do duong dan noi bo); API tra X-Robots-Tag noindex + chan bot o middleware.
export default function robots() {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/arcade/play", "/settings/"] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
