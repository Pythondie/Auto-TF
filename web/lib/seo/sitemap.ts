// Sitemap chia nho (spec v5 3.5): /sitemap.xml = sitemap index -> 6 file con (lich-su: trang luu tru theo ngay), moi file <= 5.000 URL. Ham thuan (test duoc):
// lastmod = thoi diem THAT (commit noi dung / gio du lieu), khong dung now(). Chi muc indexable moi duoc dua vao.
export const SITEMAP_FILES = ["static", "tools", "gia-vang", "ty-gia", "lai-suat", "lich-su"] as const;
export type SitemapFile = (typeof SITEMAP_FILES)[number];
export const MAX_URLS = 5000;

export interface UrlEntry {
  path: string;
  lastModified: string;
  changeFrequency: "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";
  priority?: number;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
const iso = (s: string) => new Date(s).toISOString();

export const fileUrl = (siteUrl: string, f: SitemapFile) => `${siteUrl}/sitemap-${f}.xml`;

/** Moc moi nhat trong file (lastmod cua file trong index); file rong -> null. */
export function newest(entries: UrlEntry[]): string | null {
  let best: number | null = null;
  for (const e of entries) {
    const t = Date.parse(e.lastModified);
    if (Number.isFinite(t) && (best === null || t > best)) best = t;
  }
  return best === null ? null : new Date(best).toISOString();
}

export function urlsetXml(siteUrl: string, entries: UrlEntry[]): string {
  const rows = entries.slice(0, MAX_URLS).map((e) =>
    `<url><loc>${esc(`${siteUrl}${e.path}`)}</loc><lastmod>${iso(e.lastModified)}</lastmod><changefreq>${e.changeFrequency}</changefreq>${e.priority === undefined ? "" : `<priority>${e.priority}</priority>`}</url>`,
  );
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join("\n")}\n</urlset>\n`;
}

export function indexXml(siteUrl: string, files: { file: SitemapFile; lastModified: string | null }[]): string {
  const rows = files.map((f) => `<sitemap><loc>${esc(fileUrl(siteUrl, f.file))}</loc>${f.lastModified ? `<lastmod>${iso(f.lastModified)}</lastmod>` : ""}</sitemap>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join("\n")}\n</sitemapindex>\n`;
}
