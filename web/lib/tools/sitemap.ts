// Danh sach URL cua /sitemap.xml = trang tinh + trang cum co cong cu + trang cong cu (registry). Ham thuan (test duoc).
import { CLUSTERS, TOOLS, clusterIndexable } from "./registry";

export type Freq = "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";
export interface SitemapEntry { path: string; changeFrequency: Freq; priority: number }

// /sitemap.xml = trang tinh + trang cong cu (lib/tools/registry) + trang cum co cong cu.
// Khong gom API, trang tai khoan rieng tu, iframe noi bo. Them cong cu: chi sua registry.
export const STATIC_PAGES: SitemapEntry[] = [
  { path: "/", changeFrequency: "daily", priority: 1 }, // Loi sam doi moi ngay
  { path: "/gioi-thieu", changeFrequency: "monthly", priority: 0.9 }, // gioi thieu Cloud Phone
  { path: "/tu-vi", changeFrequency: "daily", priority: 0.8 }, // lich am + ngay tot hom nay
  { path: "/cinema", changeFrequency: "weekly", priority: 0.7 },
  { path: "/arcade", changeFrequency: "monthly", priority: 0.6 },
  { path: "/quyen-gop", changeFrequency: "monthly", priority: 0.5 },
  { path: "/chinh-sach-bao-mat", changeFrequency: "yearly", priority: 0.3 },
  { path: "/dieu-khoan", changeFrequency: "yearly", priority: 0.3 },
];

export function sitemapEntries(): SitemapEntry[] {
  return [
    ...STATIC_PAGES,
    ...CLUSTERS.filter((c) => clusterIndexable(c.id)).map((c): SitemapEntry => ({ path: c.path, changeFrequency: "weekly", priority: 0.8 })),
    ...TOOLS.map((t): SitemapEntry => ({ path: `/${t.slug}`, changeFrequency: t.changeFrequency, priority: t.priority })),
  ];
}

