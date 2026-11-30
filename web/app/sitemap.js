import { SITE_URL } from "@/lib/seo";

// /sitemap.xml - cac trang cong khai (khong gom API, trang VIP rieng tu, iframe noi bo).
const PAGES = [
  { path: "/", changeFrequency: "daily", priority: 1 }, // Loi sam doi moi ngay
  { path: "/gioi-thieu", changeFrequency: "monthly", priority: 0.8 },
  { path: "/cinema", changeFrequency: "weekly", priority: 0.7 },
  { path: "/arcade", changeFrequency: "monthly", priority: 0.6 },
  { path: "/pricing", changeFrequency: "monthly", priority: 0.5 },
];

export default function sitemap() {
  const lastModified = new Date();
  return PAGES.map((p) => ({ url: `${SITE_URL}${p.path}`, lastModified, changeFrequency: p.changeFrequency, priority: p.priority }));
}
