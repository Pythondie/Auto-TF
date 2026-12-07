// ============================================================================
// NGUON PHIM - file DUY NHAT biet ve nguon: URL truy van + map JSON tho -> shape chuan (lib/phim/types.ts).
// KHONG co nguon mac dinh: ENV trong / sai dinh dang -> sourceConfig() = null -> module o trang thai BAO TRI
// (khong am tham fallback sang nguon khac -> loi cau hinh ENV luon lo ra).
//
// ENV (chi doc phia server):
//   PHIM_SOURCE_URL   bat buoc. Goc API metadata JSON, https. Vd: https://api.vi-du.com/v1
//   PHIM_EMBED_HOSTS  tuy chon. Danh sach host duoc phep nhung iframe, cach nhau dau phay. Trong = moi host https.
//
// Hop dong goi (sua listRequest / detailRequest neu API that khac path):
//   GET {PHIM_SOURCE_URL}/list?page=&q=&cat=&country=&year=   -> { items[], pagination }
//   GET {PHIM_SOURCE_URL}/detail/{slug}                        -> { slug, title, servers[] ... }
//   GET {PHIM_SOURCE_URL}/filters  (tuy chon)                  -> { categories[], countries[] }
// Doi nguon co shape khac: chi sua cac ham normalize* trong file nay, giu nguyen chu ky ham.
// ============================================================================
import type { FilterOption, PhimDetail, PhimEpisode, PhimFilters, PhimList, PhimListItem, PhimListParams, PhimServer } from "./types";
import { urlHash } from "./hash";

export const PAGE_SIZE = 24;

export interface SourceConfig {
  base: string;
  embedHosts: string[];
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** URL hop le: https, hoac http CHI cho may cuc bo (kiem thu). */
export function safeUrl(raw: unknown): URL | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const u = new URL(raw.trim());
    if (u.username || u.password) return null;
    if (u.protocol === "https:") return u;
    if (u.protocol === "http:" && LOCAL_HOSTS.has(u.hostname)) return u;
    return null;
  } catch {
    return null;
  }
}

/** Cau hinh nguon tu ENV; null = chua cau hinh / sai -> bao tri. */
export function sourceConfig(env: Record<string, string | undefined> = process.env): SourceConfig | null {
  const u = safeUrl(env.PHIM_SOURCE_URL);
  if (!u) return null;
  const embedHosts = String(env.PHIM_EMBED_HOSTS || "").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);
  return { base: `${u.origin}${u.pathname}`.replace(/\/+$/, ""), embedHosts };
}

// ---------------------------------------------------------------------------- URL truy van
export function listRequest(p: PhimListParams, base: string): string {
  const s = new URLSearchParams({ page: String(p.page) });
  if (p.q) s.set("q", p.q);
  if (p.cat) s.set("cat", p.cat);
  if (p.country) s.set("country", p.country);
  if (p.year) s.set("year", String(p.year));
  return `${base}/list?${s}`;
}

export const detailRequest = (slug: string, base: string): string => `${base}/detail/${encodeURIComponent(slug)}`;
export const filtersRequest = (base: string): string => `${base}/filters`;

// ---------------------------------------------------------------------------- tien ich doc JSON tho
type Dict = Record<string, unknown>;
const isDict = (v: unknown): v is Dict => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, max = 300): string => (typeof v === "string" || typeof v === "number" ? String(v).trim().slice(0, max) : "");
const list = (v: unknown, max = 12): string[] => {
  const arr = Array.isArray(v) ? v : typeof v === "string" ? v.split(/\s*[,;]\s*/) : [];
  const out: string[] = [];
  for (const x of arr) {
    const s = isDict(x) ? str(x.name ?? x.label, 80) : str(x, 80);
    if (s && !out.some((o) => o.toLowerCase() === s.toLowerCase())) out.push(s);
    if (out.length >= max) break;
  }
  return out;
};
const intOrNull = (v: unknown, min: number, max: number): number | null => {
  const n = typeof v === "number" ? v : /^\d+$/.test(str(v, 12)) ? Number(str(v, 12)) : NaN;
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};
const yearOf = (v: unknown): number | null => {
  const m = /\b(1[89]\d\d|20\d\d)\b/.exec(str(v, 40));
  return m ? Number(m[1]) : null;
};
const SLUG_RE = /^[A-Za-z0-9][\w.-]{0,99}$/;
const VALUE_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;

/** Anh: chi https (CSP img-src https:) - tai TRUC TIEP tu nguon, khong proxy. */
const imageUrl = (v: unknown): string => safeUrl(v)?.href ?? "";

/** Iframe: https + (neu co PHIM_EMBED_HOSTS) host nam trong danh sach cho phep. */
export function embedAllowed(raw: unknown, hosts: string[]): string {
  const u = safeUrl(raw);
  if (!u) return "";
  if (hosts.length && !hosts.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`))) return "";
  return u.href;
}

// ---------------------------------------------------------------------------- danh sach
function listItem(d: unknown): PhimListItem | null {
  if (!isDict(d)) return null;
  const slug = str(d.slug, 100);
  const title = str(d.title, 200);
  if (!SLUG_RE.test(slug) || !title) return null;
  return {
    slug,
    title,
    originalTitle: str(d.originalTitle, 200),
    poster: imageUrl(d.poster),
    year: yearOf(d.year),
    quality: str(d.quality, 12),
    lang: str(d.lang, 24),
    episodeCount: intOrNull(d.episodeCount, 0, 100000),
  };
}

export function normalizeList(raw: unknown, page: number): PhimList {
  const root = isDict(raw) ? raw : {};
  const items = (Array.isArray(root.items) ? root.items : []).map(listItem).filter((x): x is PhimListItem => x !== null).slice(0, 60);
  const pg = isDict(root.pagination) ? root.pagination : {};
  const totalItems = intOrNull(pg.totalItems, 0, 10_000_000) ?? items.length;
  const totalPages = Math.min(500, Math.max(1, intOrNull(pg.totalPages, 1, 100000) ?? Math.ceil(totalItems / PAGE_SIZE)));
  return { items, pagination: { page, totalPages, totalItems } };
}

// ---------------------------------------------------------------------------- bo loc
const options = (v: unknown): FilterOption[] =>
  (Array.isArray(v) ? v : [])
    .map((o) => (isDict(o) ? { value: str(o.value, 40), label: str(o.label, 60) } : null))
    .filter((o): o is FilterOption => !!o && VALUE_RE.test(o.value) && !!o.label)
    .slice(0, 60);

export function yearOptions(now = new Date()): FilterOption[] {
  const top = now.getFullYear();
  return Array.from({ length: top - 1949 }, (_, i) => ({ value: String(top - i), label: String(top - i) }));
}

export function normalizeFilters(raw: unknown): PhimFilters {
  const root = isDict(raw) ? raw : {};
  return { categories: options(root.categories), countries: options(root.countries), years: yearOptions() };
}

export const EMPTY_FILTERS: PhimFilters = { categories: [], countries: [], years: yearOptions() };

// ---------------------------------------------------------------------------- chi tiet
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: "\"", "#39": "'", apos: "'", nbsp: " " };
/** Mo ta HTML tho -> van ban thuan (khong bao gio render HTML cua nguon). */
export function plainText(html: string, max = 3000): string {
  return html
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li)>/gi, "\n")
    .replace(/<[^>]*>/g, " ")
    .replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (_, e: string) => ENTITIES[e] ?? " ")
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max);
}

/** 95 (phut) / "95" / "01:35:00" / "95 phút" -> "1 giờ 35 phút". Chuoi khong hieu -> giu nguyen (cat 40 ky tu). */
export function durationText(v: unknown): string {
  const r = str(v, 40);
  let total = 0;
  const hms = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(r);
  const min = /^(\d{1,3})\s*(?:m|min|mins|minutes|phút|phut)?$/i.exec(r);
  if (hms) total = hms[3] !== undefined ? Number(hms[1]) * 60 + Number(hms[2]) : Number(hms[1]);
  else if (min) total = Number(min[1]);
  else return r;
  if (!total) return "";
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h ? `${h} giờ${m ? ` ${m} phút` : ""}` : `${m} phút`;
}

function episodes(v: unknown, hosts: string[]): PhimEpisode[] {
  const out: PhimEpisode[] = [];
  for (const e of Array.isArray(v) ? v : []) {
    if (!isDict(e)) continue;
    const embedUrl = embedAllowed(e.embedUrl, hosts);
    if (!embedUrl || out.some((o) => o.embedUrl === embedUrl)) continue;
    out.push({ id: urlHash(embedUrl), name: str(e.name, 40) || `Tập ${out.length + 1}`, embedUrl });
    if (out.length >= 500) break;
  }
  return out;
}

/** JSON chi tiet tho -> PhimDetail; null = khong hop le / sai slug (route tra NOT_FOUND). Server khong co tap hop le bi bo. */
export function normalizeDetail(raw: unknown, slug: string, hosts: string[] = []): PhimDetail | null {
  if (!isDict(raw)) return null;
  const s = str(raw.slug, 100);
  const title = str(raw.title, 200);
  if (s !== slug || !SLUG_RE.test(s) || !title) return null;

  const rawServers = Array.isArray(raw.servers) ? raw.servers : Array.isArray(raw.episodes) ? [{ name: "Server 1", episodes: raw.episodes }] : [];
  const servers: PhimServer[] = [];
  rawServers.forEach((sv, i) => {
    if (!isDict(sv)) return;
    const eps = episodes(sv.episodes, hosts);
    if (eps.length) servers.push({ name: str(sv.name, 40) || `Server ${i + 1}`, episodes: eps });
  });

  return {
    slug: s,
    title,
    originalTitle: str(raw.originalTitle, 200),
    poster: imageUrl(raw.poster),
    backdrop: imageUrl(raw.backdrop) || imageUrl(raw.poster),
    description: plainText(str(raw.description, 20000)),
    year: yearOf(raw.year),
    duration: durationText(raw.duration),
    quality: str(raw.quality, 12),
    cast: list(raw.cast, 12),
    director: list(raw.director, 3).join(", "),
    genres: list(raw.genres, 8),
    countries: list(raw.countries, 4),
    episodes: servers[0]?.episodes ?? [],
    servers: servers.slice(0, 8),
  };
}
