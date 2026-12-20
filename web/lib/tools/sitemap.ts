// Danh sach URL cua /sitemap.xml = trang tinh + trang cum co cong cu + trang cong cu (registry). Ham thuan (test duoc).
import { CLUSTERS, TOOLS, clusterIndexable } from "./registry";

export type Freq = "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";
export interface SitemapEntry {
  path: string;
  changeFrequency: Freq;
  priority: number;
  /** lastModified THAT (spec v5 3.5, khong dung now()): lan sua noi dung gan nhat (commit). Trang du lieu: sitemap ghi de bang gio du lieu. */
  updatedAt: string;
}

/** Lan sua gan nhat cua noi dung registry cong cu / trang cum (lib/tools/registry.ts). */
export const REGISTRY_UPDATED_AT = "2026-12-09T13:47:32Z";

// /sitemap.xml = trang tinh + trang cong cu (lib/tools/registry) + trang cum co cong cu.
// Khong gom API, trang tai khoan rieng tu, iframe noi bo. Them cong cu: chi sua registry.
export const STATIC_PAGES: SitemapEntry[] = [
  { path: "/", changeFrequency: "daily", priority: 1, updatedAt: "2026-12-06T11:25:15Z" }, // Loi sam doi moi ngay
  { path: "/gioi-thieu", changeFrequency: "monthly", priority: 0.9, updatedAt: "2026-12-09T13:15:27Z" }, // gioi thieu Cloud Phone
  { path: "/tu-vi", changeFrequency: "daily", priority: 0.8, updatedAt: "2026-12-07T06:59:34Z" }, // lich am + ngay tot hom nay
  { path: "/tarot", changeFrequency: "monthly", priority: 0.8, updatedAt: "2026-12-19T11:00:00Z" }, // boi bai Tarot + y nghia 78 la (= app Tarot Oi)
  // Trang huong dan tien ich (noi dung that render tu may chu; nut mo /?app=...) - que / ngay tot doi moi ngay
  { path: "/que-sang", changeFrequency: "daily", priority: 0.8, updatedAt: "2026-12-11T06:45:00Z" },
  { path: "/ngay-tot", changeFrequency: "daily", priority: 0.8, updatedAt: "2026-12-11T06:45:00Z" },
  { path: "/ai-viet", changeFrequency: "monthly", priority: 0.7, updatedAt: "2026-12-11T06:45:00Z" },
  { path: "/ghi-chu", changeFrequency: "monthly", priority: 0.7, updatedAt: "2026-12-11T06:45:00Z" },
  { path: "/an-danh", changeFrequency: "monthly", priority: 0.6, updatedAt: "2026-12-16T10:00:00Z" }, // tai tien ich Ẩn danh + huong dan
  { path: "/cinema", changeFrequency: "weekly", priority: 0.7, updatedAt: "2026-12-09T13:15:27Z" },
  { path: "/arcade", changeFrequency: "monthly", priority: 0.6, updatedAt: "2026-12-09T13:15:27Z" },
  { path: "/nhan-tin", changeFrequency: "monthly", priority: 0.5, updatedAt: "2026-12-10T16:50:00Z" }, // ban tin sang (v5 Phase 4)
  { path: "/canh-bao", changeFrequency: "weekly", priority: 0.6, updatedAt: "2026-12-20T12:00:00Z" }, // canh bao gia Telegram (Task 47)
  { path: "/quyen-gop", changeFrequency: "monthly", priority: 0.5, updatedAt: "2026-12-09T13:15:27Z" },
  { path: "/chinh-sach-bao-mat", changeFrequency: "yearly", priority: 0.3, updatedAt: "2026-12-09T05:54:46Z" },
  { path: "/dieu-khoan", changeFrequency: "yearly", priority: 0.3, updatedAt: "2026-12-09T05:54:46Z" },
];

export function sitemapEntries(): SitemapEntry[] {
  return [
    ...STATIC_PAGES,
    ...CLUSTERS.filter((c) => clusterIndexable(c.id)).map((c): SitemapEntry => ({ path: c.path, changeFrequency: "weekly", priority: 0.8, updatedAt: REGISTRY_UPDATED_AT })),
    ...toolEntries(),
  ];
}

/** Trang cong cu (registry) - /sitemap-tools.xml. */
export function toolEntries(): SitemapEntry[] {
  return TOOLS.map((t): SitemapEntry => ({ path: `/${t.slug}`, changeFrequency: t.changeFrequency, priority: t.priority, updatedAt: REGISTRY_UPDATED_AT }));
}

/** Trang tinh + trang cum - /sitemap-static.xml. */
export function staticEntries(): SitemapEntry[] {
  const tools = new Set(toolEntries().map((e) => e.path));
  return sitemapEntries().filter((e) => !tools.has(e.path));
}

