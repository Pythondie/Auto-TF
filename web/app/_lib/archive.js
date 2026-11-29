// Kho phim & tu lieu MO tu Internet Archive - goi THANG tu trinh duyet (API archive.org co CORS *),
// khong qua Vercel. Chi lay muc video co file phat duoc tren trinh duyet (MP4 h.264 / WebM / Ogg).
import { fetchWithTimeout } from "./iptv";

const TIMEOUT = 8000;
const PAGE_SIZE = 30;
const CACHE_TTL = 15 * 60 * 1000;
const searchCache = new Map(); // key -> { at, data } (toi da 40 truy van gan nhat)

/** Bo suu tap goi y. `q`: dieu kien them vao truy van. */
export const COLLECTIONS = [
  { id: "all", label: "Tất cả", q: "collection:(feature_films OR animationandcartoons OR classic_tv OR prelinger OR silent_films OR film_noir OR scifi_horror OR short_films)" },
  { id: "feature_films", label: "Phim truyện", q: "collection:(feature_films)" },
  { id: "animationandcartoons", label: "Hoạt hình", q: "collection:(animationandcartoons)" },
  { id: "prelinger", label: "Tư liệu", q: "collection:(prelinger)" },
  { id: "classic_tv", label: "TV cổ điển", q: "collection:(classic_tv)" },
  { id: "silent_films", label: "Phim câm", q: "collection:(silent_films)" },
  { id: "film_noir", label: "Film noir", q: "collection:(film_noir)" },
];

export const SORTS = [
  { id: "downloads desc", label: "Xem nhiều" },
  { id: "year asc", label: "Cũ nhất" },
  { id: "year desc", label: "Mới nhất" },
  { id: "titleSorter asc", label: "A → Z" },
];

const PLAYABLE_FORMATS = ["h.264", "h.264 IA", "MPEG4", "512Kb MPEG4", "h.264 HD", "WebM", "Ogg Video"];

// Chi giu ky tu an toan trong truy van Lucene (nguoi dung go tu do)
const sanitize = (q) => String(q || "").replace(/[^\p{L}\p{N}\s'-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 100);

export const thumbOf = (id) => `https://archive.org/services/img/${encodeURIComponent(id)}`;
export const detailsOf = (id) => `https://archive.org/details/${encodeURIComponent(id)}`;

/**
 * Tim muc video cong khai. Tra { items: [{ id, title, year, downloads, creator }], total }.
 */
export async function searchArchive({ query = "", collection = "all", sort = "downloads desc", page = 1, signal } = {}) {
  const col = COLLECTIONS.find((c) => c.id === collection) || COLLECTIONS[0];
  const words = sanitize(query);
  // Chi muc co ban MP4 h.264 / WebM / Ogg (trinh duyet phat thang, khong can plugin)
  const formats = PLAYABLE_FORMATS.map((f) => `"${f}"`).join(" OR ");
  const parts = ["mediatype:(movies)", col.q, `format:(${formats})`, "-access-restricted-item:(true)"];
  if (words) parts.unshift(`(title:(${words}) OR subject:(${words}) OR description:(${words}))`);
  const params = new URLSearchParams({ q: parts.join(" AND "), rows: String(PAGE_SIZE), page: String(page), output: "json" });
  for (const f of ["identifier", "title", "year", "downloads", "creator"]) params.append("fl[]", f);
  params.append("sort[]", sort);
  const url = `https://archive.org/advancedsearch.php?${params}`;
  const hit = searchCache.get(url);
  if (hit && Date.now() - hit.at < CACHE_TTL) return hit.data;
  const res = await fetchWithTimeout(url, TIMEOUT, { signal });
  if (!res.ok) throw new Error(`Internet Archive HTTP ${res.status}`);
  const data = await res.json();
  const docs = data?.response?.docs || [];
  const out = {
    total: Number(data?.response?.numFound) || 0,
    pageSize: PAGE_SIZE,
    items: docs
      .filter((d) => typeof d.identifier === "string" && /^[\w.-]{1,100}$/.test(d.identifier))
      .map((d) => ({
        id: d.identifier,
        title: String(Array.isArray(d.title) ? d.title[0] : d.title || d.identifier).slice(0, 200),
        year: Number(d.year) || null,
        downloads: Number(d.downloads) || 0,
        creator: String(Array.isArray(d.creator) ? d.creator[0] : d.creator || "").slice(0, 80),
      })),
  };
  searchCache.set(url, { at: Date.now(), data: out });
  if (searchCache.size > 40) searchCache.delete(searchCache.keys().next().value);
  return out;
}

const resolved = new Map();

function rankFile(f) {
  const name = f.name.toLowerCase();
  if (f.format === "h.264" || f.format === "h.264 HD" || f.format === "h.264 IA") return 0;
  if (f.format === "MPEG4" || f.format === "512Kb MPEG4" || name.endsWith(".mp4")) return 1;
  if (f.format === "WebM" || name.endsWith(".webm")) return 2;
  return 3; // ogv
}

/**
 * Lay danh sach file phat duoc cua 1 muc (metadata API). Muc nhieu phan (tap phim) -> nhieu `parts`,
 * moi phan co 1-4 nguon du phong (cac dinh dang khac nhau cua cung file goc).
 * @returns {{ id, title, parts: [{ title, sources: string[], length }] }}
 */
export async function resolveArchive(id, { signal } = {}) {
  if (resolved.has(id)) return resolved.get(id);
  const res = await fetchWithTimeout(`https://archive.org/metadata/${encodeURIComponent(id)}`, TIMEOUT, { signal });
  if (!res.ok) throw new Error(`Internet Archive HTTP ${res.status}`);
  const meta = await res.json();
  if (meta?.is_dark || meta?.metadata?.["access-restricted-item"] === "true") throw new Error("Mục này bị giới hạn truy cập");
  const files = (meta?.files || []).filter((f) => typeof f?.name === "string"
    && (PLAYABLE_FORMATS.includes(f.format) || /\.(mp4|webm|ogv)$/i.test(f.name)));
  // Nhom theo file goc: ban h.264 / mp4 / ogv cua cung 1 video la cac nguon du phong cua nhau
  const groups = new Map();
  for (const f of files) {
    const base = (f.original || f.name).replace(/\.[^.]+$/, "").replace(/[._](512kb|ia|h264)$/i, "");
    if (!groups.has(base)) groups.set(base, []);
    groups.get(base).push(f);
  }
  const host = "https://archive.org/download/";
  const parts = [...groups.entries()]
    .map(([base, list]) => ({
      title: base.split("/").pop().replace(/[_]+/g, " ").slice(0, 120),
      length: Number(list.find((f) => f.length)?.length) || 0,
      sources: list
        .sort((a, b) => rankFile(a) - rankFile(b) || Number(a.size || 0) - Number(b.size || 0))
        .slice(0, 4)
        .map((f) => `${host}${encodeURIComponent(id)}/${f.name.split("/").map(encodeURIComponent).join("/")}`),
    }))
    .filter((p) => p.sources.length)
    .sort((a, b) => a.title.localeCompare(b.title, "en", { numeric: true }))
    .slice(0, 60);
  if (!parts.length) throw new Error("Mục này không có file video phát được trên trình duyệt");
  const out = { id, title: String(meta?.metadata?.title || id).slice(0, 200), parts };
  resolved.set(id, out);
  return out;
}

export function formatLength(sec) {
  if (!sec) return "";
  const s = Math.round(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}g${String(m).padStart(2, "0")}` : `${m} phút`;
}
