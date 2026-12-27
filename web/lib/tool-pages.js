// Trang SEO rieng cho cong cu dang cua so (/tu-vi, /gia-vang): ham thuan dung chung (ngay VN, JSON-LD, chon dong gia).
// Chay phia server (page) + test. Khong phu thuoc mui gio may chu: ngay luon tinh theo gio Viet Nam.

import { UTILITY_OG_PATHS } from "./seo.js";

export const VN_TZ = "Asia/Ho_Chi_Minh";

/** Ngay hom nay theo gio Viet Nam -> { y, m, d } (may chu Vercel chay UTC: 0h-7h VN van la ngay moi). */
export function vnToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: VN_TZ, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(now);
  const get = (type) => Number(parts.find((p) => p.type === type)?.value);
  return { y: get("year"), m: get("month"), d: get("day") };
}

/** JSON-LD cho 1 trang cong cu: WebPage + WebApplication (mien phi) + BreadcrumbList (Sanh -> trang). */
export function toolPageLd({ siteUrl, siteName, path, name, description, appPath, category = "UtilitiesApplication", features = [] }) {
  const url = `${siteUrl}${path}`;
  // Tien ich co anh chia se rieng (/og/<tien-ich>, Monetization buoc 5) -> khai bao cho rich result
  const image = UTILITY_OG_PATHS.includes(path) ? { image: `${siteUrl}/og${path}` } : {};
  return [
    {
      "@context": "https://schema.org", "@type": "WebPage", name: `${name} · ${siteName}`, url, inLanguage: "vi", description, ...image,
      isPartOf: { "@type": "WebSite", name: siteName, url: siteUrl },
    },
    {
      "@context": "https://schema.org", "@type": "WebApplication", name, url: `${siteUrl}${appPath}`, inLanguage: "vi",
      applicationCategory: category, operatingSystem: "Mọi trình duyệt hiện đại", browserRequirements: "Cần JavaScript",
      description, ...image, offers: { "@type": "Offer", price: "0", priceCurrency: "VND" },
      ...(features.length ? { featureList: features } : {}),
    },
    {
      "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "Sảnh", item: siteUrl },
        { "@type": "ListItem", position: 2, name, item: url },
      ],
    },
  ];
}

/** Dong vang mieng chinh (giong ung dung Gia vang): ten co "miếng" / "1L" / "1 lượng", khong co thi dong dau. */
export const mainGold = (gold = []) => gold.find((g) => /miếng|1L|1 lượng/i.test(g.name)) || gold[0] || null;

/** Du lieu thi truong dung duoc de hien (co gia vang hoac ty gia). */
export const marketUsable = (d) => Boolean(d && (d.gold?.length || d.fx));

/** 123456789 -> "123,46 tr" (trieu dong, toi da 2 so le) · khong phai so -> "–". */
export const million = (n) => (Number.isFinite(n) ? `${(n / 1e6).toLocaleString("vi-VN", { maximumFractionDigits: 2 })} tr` : "–");
/** 26074.4 -> "26.074" · khong phai so -> "–". */
export const vnd = (n) => (Number.isFinite(n) ? Math.round(n).toLocaleString("vi-VN") : "–");
