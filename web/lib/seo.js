// Thong tin site cho SEO (metadata, Open Graph, sitemap, robots, JSON-LD) - chi dung phia server.
// Ten mien: SITE_URL > VERCEL_PROJECT_PRODUCTION_URL > mac dinh (cung quy tac voi lib/site.js).
import { siteOrigin } from "./site";

export const SITE_URL = siteOrigin();
export const SITE_NAME = "Website của Trọng Đại";
export const SITE_TAGLINE = "Mọi tiện ích trong một trang web";
// Tieu de trang chu theo brief (absolute, bo template layout) - dung chung page.js va Desktop (dong bo tieu de khi dong cua so)
export const HOME_TITLE = `${SITE_NAME} - Mọi tiện ích trong một trang`;
export const SITE_DESCRIPTION =
  "Website của Trọng Đại: trang web đa tiện ích chạy ngay trong trình duyệt – Tử vi, Tarot, Kinh Dịch, xem ngày tốt, hợp tuổi, giải mộng, AI viết caption / tóm tắt / dịch, ghi chú & việc cần làm, Pomodoro, giá vàng, tỷ giá, đổi đơn vị, rạp phim, trạm game, điện thoại Android trên mây và nhiều hơn nữa. Không cần cài đặt.";
export const SITE_KEYWORDS = [
  "Website của Trọng Đại", "web tiện ích", "tiện ích online", "tử vi", "tarot", "kinh dịch", "xem ngày tốt", "lịch vạn niên",
  "hợp tuổi", "giải mộng", "AI viết caption", "dịch thuật AI", "ghi chú", "pomodoro", "giá vàng", "tỷ giá", "đổi đơn vị",
  "rạp phim online", "trạm game cổ điển", "cloud phone", "PWA",
];
export const OG_IMAGE = { url: "/icons/og-1200x630.jpg", width: 1200, height: 630, alt: "Website của Trọng Đại – mọi tiện ích trong một trang web" };

/** Metadata chuan cho 1 trang con: tieu de ngan (template them " · Website của Trọng Đại"), canonical, OG/Twitter. */
// Tien ich co anh chia se rieng 1200x630 (route /og/<tien-ich>, lib/seo/utility-og.tsx)
export const UTILITY_OG_PATHS = Object.freeze(["/gia-vang", "/ngay-tot", "/que-sang", "/tarot", "/ai-viet"]);

export function pageMeta({ title, description, path, index = true, dash = false }) {
  // dash: tieu de day du "<Tên> - Website của Trọng Đại" (trang huong dan tien ich) thay cho template " · "
  const full = dash ? `${title} - ${SITE_NAME}` : `${title} · ${SITE_NAME}`;
  const own = UTILITY_OG_PATHS.includes(path);
  const ogImage = own ? { url: `/og${path}`, width: 1200, height: 630, alt: full } : OG_IMAGE;
  const twImage = own ? `/og${path}` : OG_IMAGE.url;
  return {
    title: dash ? { absolute: full } : title,
    description,
    alternates: { canonical: path },
    openGraph: { title: full, description, url: path, siteName: SITE_NAME, locale: "vi_VN", type: "website", images: [ogImage] },
    twitter: { card: "summary_large_image", title: full, description, images: [twImage] },
    ...(index ? {} : { robots: { index: false, follow: true } }),
  };
}
