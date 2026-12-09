import { SITE_URL } from "@/lib/seo";

// /sitemap.xml - cac trang cong khai (khong gom API, trang tai khoan rieng tu, iframe noi bo).
const PAGES = [
  { path: "/", changeFrequency: "daily", priority: 1 }, // Loi sam doi moi ngay
  { path: "/gioi-thieu", changeFrequency: "monthly", priority: 0.9 }, // gioi thieu Cloud Phone
  { path: "/tu-vi", changeFrequency: "daily", priority: 0.8 }, // lich am + ngay tot hom nay
  { path: "/gia-vang", changeFrequency: "hourly", priority: 0.8 }, // bang gia vang + ty gia
  { path: "/cinema", changeFrequency: "weekly", priority: 0.7 },
  { path: "/phim", changeFrequency: "daily", priority: 0.7 },
  { path: "/arcade", changeFrequency: "monthly", priority: 0.6 },
  { path: "/quyen-gop", changeFrequency: "monthly", priority: 0.5 },
  { path: "/chinh-sach-bao-mat", changeFrequency: "yearly", priority: 0.3 },
  { path: "/dieu-khoan", changeFrequency: "yearly", priority: 0.3 },
];

export default function sitemap() {
  const lastModified = new Date();
  return PAGES.map((p) => ({ url: `${SITE_URL}${p.path}`, lastModified, changeFrequency: p.changeFrequency, priority: p.priority }));
}
