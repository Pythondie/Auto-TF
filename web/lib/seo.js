// Thong tin site cho SEO (metadata, Open Graph, sitemap, robots, JSON-LD) - chi dung phia server.
// Ten mien: SITE_URL > VERCEL_PROJECT_PRODUCTION_URL > mac dinh (cung quy tac voi lib/site.js).
import { siteOrigin } from "./site";

export const SITE_URL = siteOrigin();
export const SITE_NAME = "Tộc vinhuni";
export const SITE_TAGLINE = "Cloud Phone Android ngay trong trình duyệt";
export const SITE_DESCRIPTION =
  "Tộc vinhuni Cloud Phone: điện thoại Android 14 thật trên đám mây, mở ngay trong trình duyệt trên máy tính hay iPhone – không cài đặt, dùng xong tự xoá. Kèm Rạp phim, Máy tính, Kho dữ liệu, Trạm Game trong một WebOS dark-fantasy.";
export const SITE_KEYWORDS = [
  "Tộc vinhuni", "cloud phone", "điện thoại ảo Android", "Android online", "Android trên trình duyệt", "cloud Android",
  "máy ảo Android", "Android 14", "WebOS", "rạp phim online", "trạm game cổ điển", "PWA",
];
export const OG_IMAGE = { url: "/icons/og-1200x630.jpg", width: 1200, height: 630, alt: "Tộc vinhuni – Cloud Phone Android ngay trong trình duyệt, trong một WebOS dark-fantasy" };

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
