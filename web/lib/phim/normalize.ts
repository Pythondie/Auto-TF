// ============================================================================
// NGUON PHIM (adapter nguonc) - file DUY NHAT biet ve nguon: URL truy van + map JSON tho -> shape chuan (lib/phim/types.ts).
// KHONG co nguon mac dinh: ENV trong / sai dinh dang -> sourceConfig() = null -> module o trang thai BAO TRI.
//
// ENV (chi doc phia server):
//   PHIM_SOURCE_URL   bat buoc. Goc API, https. Vd: https://phim.nguonc.com/api
//   PHIM_EMBED_HOSTS  tuy chon. Host duoc phep nhung iframe, cach nhau dau phay (gom subdomain). Trong = moi host https.
//
// Path goi (theo uu tien, chi 1 bo loc / lan vi nguon khong ho tro ket hop):
//   q       -> GET {base}/films/search?keyword=&page=
//   cat     -> GET {base}/films/the-loai/{cat}?page=
//   country -> GET {base}/films/quoc-gia/{country}?page=
//   year    -> GET {base}/films/nam-phat-hanh/{year}?page=
//   (khong) -> GET {base}/films/phim-moi-cap-nhat?page=
//   chi tiet-> GET {base}/film/{slug}
//   bo loc  -> nguon khong co endpoint -> chi loc theo nam (khong goi mang).
// Truong m3u8 cua nguon bi BO QUA (chi nhung iframe "embed", khong bao gio dung luong video truc tiep).
// ============================================================================
import type { FilterOption, PhimDetail, PhimEpisode, PhimFilters, PhimList, PhimListItem, PhimListParams, PhimServer } from "./types";
import { urlHash } from "./hash";

export const PAGE_SIZE = 10;

export interface SourceConfig {
  base: string;
  embedHosts: string[];
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** URL hop le: https, hoac http CHI cho may cuc bo (kiem thu). */
export function safeUrl(raw: unknown, relativeTo?: string): URL | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const u = new URL(raw.trim(), relativeTo);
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
  const page = `page=${p.page}`;
  if (p.q) return `${base}/films/search?${new URLSearchParams({ keyword: p.q })}&${page}`;
  if (p.cat) return `${base}/films/the-loai/${encodeURIComponent(p.cat)}?${page}`;
  if (p.country) return `${base}/films/quoc-gia/${encodeURIComponent(p.country)}?${page}`;
  if (p.year) return `${base}/films/nam-phat-hanh/${p.year}?${page}`;
  return `${base}/films/phim-moi-cap-nhat?${page}`;
}

export const detailRequest = (slug: string, base: string): string => `${base}/film/${encodeURIComponent(slug)}`;
/** Nguon khong co endpoint bo loc -> null (data.ts tra EMPTY_FILTERS, khong goi mang). */
export const filtersRequest = (_base: string): string | null => null;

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


/** Anh: chi https (CSP img-src https:) - trinh duyet tai TRUC TIEP tu nguon, khong proxy. Duong dan tuong doi -> theo goc nguon. */
const imageUrl = (v: unknown, base?: string): string => safeUrl(v, base)?.href ?? "";
/** Poster: ban webp (nhe ~10 lan) truoc, png/jpg goc lam du phong. */
const posterOf = (d: Dict, base?: string): string => imageUrl(d.poster_url_webp, base) || imageUrl(d.poster_url, base);

/** Iframe: https + (neu co PHIM_EMBED_HOSTS) host nam trong danh sach cho phep. */
export function embedAllowed(raw: unknown, hosts: string[]): string {
  const u = safeUrl(raw);
  if (!u) return "";
  if (hosts.length && !hosts.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`))) return "";
  return u.href;
}

// nguonc: movie.category = { "1": { group: { name: "Thể loại" }, list: [{ name }] }, ... }
function categoryGroup(cat: unknown, re: RegExp): string[] {
  const groups = isDict(cat) ? Object.values(cat) : Array.isArray(cat) ? cat : [];
  for (const g of groups) {
    if (isDict(g) && isDict(g.group) && re.test(str(g.group.name, 40))) return list(g.list, 12);
  }
  return [];
}
const GROUP_GENRE = /th[eể]\s*lo[aạ]i/i;
const GROUP_COUNTRY = /qu[oố]c\s*gia/i;
const GROUP_YEAR = /^n[aă]m/i;

// ---------------------------------------------------------------------------- danh sach
function listItem(d: unknown, base?: string): PhimListItem | null {
  if (!isDict(d)) return null;
  const slug = str(d.slug, 100);
  const title = str(d.name, 200);
  if (!SLUG_RE.test(slug) || !title) return null;
  return {
    slug,
    title,
    originalTitle: str(d.original_name, 200),
    poster: posterOf(d, base),
    year: yearOf(d.year) ?? yearOf(categoryGroup(d.category, GROUP_YEAR)[0]),
    quality: str(d.quality, 12),
    lang: str(d.language, 24),
    episodeCount: intOrNull(d.total_episodes, 0, 100000),
  };
}

export function normalizeList(raw: unknown, page: number, base?: string): PhimList {
  const root = isDict(raw) ? raw : {};
  const items = (Array.isArray(root.items) ? root.items : []).map((d) => listItem(d, base)).filter((x): x is PhimListItem => x !== null).slice(0, 60);
  const pg = isDict(root.paginate) ? root.paginate : {};
  const perPage = intOrNull(pg.items_per_page, 1, 100) ?? PAGE_SIZE;
  const totalItems = intOrNull(pg.total_items, 0, 10_000_000) ?? items.length;
  const totalPages = Math.min(500, Math.max(1, intOrNull(pg.total_page, 1, 100000) ?? Math.ceil(totalItems / perPage)));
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

// nguonc: movie.episodes[] = { server_name, items: [{ name, slug, embed, m3u8 }] } -> chi lay "embed".
function episodes(v: unknown, hosts: string[]): PhimEpisode[] {
  const out: PhimEpisode[] = [];
  for (const e of Array.isArray(v) ? v : []) {
    if (!isDict(e)) continue;
    const embedUrl = embedAllowed(e.embed, hosts);
    if (!embedUrl || out.some((o) => o.embedUrl === embedUrl)) continue;
    out.push({ id: urlHash(embedUrl), name: str(e.name, 40) || `Tập ${out.length + 1}`, embedUrl });
    if (out.length >= 500) break;
  }
  return out;
}

/** JSON chi tiet tho ({ movie }) -> PhimDetail; null = khong hop le / sai slug (route tra NOT_FOUND). Server khong co tap hop le bi bo. */
export function normalizeDetail(raw: unknown, slug: string, hosts: string[] = [], base?: string): PhimDetail | null {
  const m = isDict(raw) && isDict(raw.movie) ? raw.movie : null;
  if (!m) return null;
  const s = str(m.slug, 100);
  const title = str(m.name, 200);
  if (s !== slug || !SLUG_RE.test(s) || !title) return null;

  const servers: PhimServer[] = [];
  (Array.isArray(m.episodes) ? m.episodes : []).forEach((sv, i) => {
    if (!isDict(sv)) return;
    const eps = episodes(sv.items, hosts);
    if (eps.length) servers.push({ name: str(sv.server_name, 40) || `Server ${i + 1}`, episodes: eps });
  });

  const poster = posterOf(m, base);
  return {
    slug: s,
    title,
    originalTitle: str(m.original_name, 200),
    poster,
    backdrop: poster,
    description: plainText(str(m.description, 20000)),
    year: yearOf(m.year) ?? yearOf(categoryGroup(m.category, GROUP_YEAR)[0]),
    duration: durationText(m.time),
    quality: str(m.quality, 12),
    cast: list(m.casts, 12),
    director: list(m.director, 3).join(", "),
    genres: categoryGroup(m.category, GROUP_GENRE).slice(0, 8),
    countries: categoryGroup(m.category, GROUP_COUNTRY).slice(0, 4),
    episodes: servers[0]?.episodes ?? [],
    servers: servers.slice(0, 8),
  };
}
