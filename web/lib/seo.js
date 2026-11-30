// Thong tin site cho SEO (metadata, Open Graph, sitemap, robots, JSON-LD) - chi dung phia server.
// Ten mien: SITE_URL > VERCEL_PROJECT_PRODUCTION_URL > mac dinh (cung quy tac voi lib/site.js).
import { siteOrigin } from "./site";

export const SITE_URL = siteOrigin();
export const SITE_NAME = "Tộc vinhuni";
export const SITE_TAGLINE = "WebOS dark-fantasy";
export const SITE_DESCRIPTION =
  "Tộc vinhuni là một WebOS dark-fantasy chạy ngay trong trình duyệt: Lời sấm mỗi ngày của Hầu Tước Tro Tàn, Rạp phim, Trình duyệt, Short Feed, Kho dữ liệu, Trạm Game và 4 giao diện đổi tức thì.";
export const SITE_KEYWORDS = [
  "Tộc vinhuni", "WebOS", "hệ điều hành web", "dark fantasy", "Lời sấm", "Hầu Tước Tro Tàn",
  "rạp phim online", "trình duyệt chế độ đọc", "short feed", "trạm game cổ điển", "PWA",
];
export const OG_IMAGE = { url: "/icons/og-1200x630.jpg", width: 1200, height: 630, alt: "Tộc vinhuni – WebOS dark-fantasy: Lời sấm của Hầu Tước Tro Tàn và 4 giao diện" };

/** Metadata chuan cho 1 trang con: tieu de ngan (template them " · Tộc vinhuni"), canonical, OG/Twitter. */
export function pageMeta({ title, description, path, index = true }) {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title: `${title} · ${SITE_NAME}`, description, url: path, siteName: SITE_NAME, locale: "vi_VN", type: "website", images: [OG_IMAGE] },
    twitter: { card: "summary_large_image", title: `${title} · ${SITE_NAME}`, description, images: [OG_IMAGE.url] },
    ...(index ? {} : { robots: { index: false, follow: true } }),
  };
}
