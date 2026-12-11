// TMDB (The Movie Database) - CHI metadata chinh thuc: ten, poster, mo ta, nam, mua / tap, trailer YouTube.
// KHONG cao / tim link phim. Chay phia server: TMDB_API_KEY khong bao gio xuong trinh duyet.
//   - TMDB_API_KEY: "API Key (v3)" hoac "API Read Access Token (v4, bat dau bang eyJ...)" - deu duoc.
//   - Anh poster tai THANG tu image.tmdb.org (khong qua Vercel).
import "server-only";
import { TMDB_ID_RE } from "./vault-schema";

const API = (process.env.TMDB_API_URL || "https://api.themoviedb.org/3").replace(/\/+$/, "");
const IMG = "https://image.tmdb.org/t/p";
const TIMEOUT_MS = 6000;
const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX = 300;

/**
 * Chuan hoa TMDB_API_KEY: bo khoang trang / xuong dong, dau nhay, tien to "Bearer" hoac "api_key=" dan nham.
 *   v3 = 32 ky tu hex · v4 = Read Access Token (JWT 3 phan, bat dau "eyJ") -> gui qua header Authorization.
 */
const apiKey = () => String(process.env.TMDB_API_KEY || "")
  .replace(/\s+/g, "")
  .replace(/^["']+|["']+$/g, "")
  .replace(/^Bearer/i, "")
  .replace(/^api_key=/i, "");
const V3_RE = /^[a-f0-9]{32}$/i;
const V4_RE = /^eyJ[\w-]+\.[\w-]+\.[\w-]+$/;
export const tmdbConfigured = () => Boolean(apiKey());

/** Mo ta dinh dang key (KHONG lo key): { configured, kind: "v3"|"v4"|"unknown", length, cleaned } */
export function tmdbKeyInfo() {
  const raw = String(process.env.TMDB_API_KEY || "");
  const key = apiKey();
  if (!key) return { configured: false, kind: null, length: 0, cleaned: false };
  const kind = V4_RE.test(key) ? "v4" : V3_RE.test(key) ? "v3" : "unknown";
  return { configured: true, kind, length: key.length, cleaned: key !== raw };
}

export class TmdbError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Cache theo instance (LRU don gian): cung truy van trong 10 phut -> khong goi lai TMDB
const cache = new Map();

async function tmdb(path, params = {}, { revalidate = 0 } = {}) {
  const key = apiKey();
  if (!key) throw new TmdbError(503, "Chưa cấu hình TMDB_API_KEY trên server");
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ""));
  const bearer = V4_RE.test(key) || key.startsWith("eyJ"); // v4 Read Access Token
  if (!bearer) qs.set("api_key", key);
  const url = `${API}${path}?${qs}`;
  const cacheKey = `${path}?${new URLSearchParams(Object.entries(params))}`;
  const hit = cache.get(cacheKey);
  if (hit && hit.exp > Date.now()) return hit.data;

  let res;
  try {
    res = await fetch(url, {
      headers: { Accept: "application/json", ...(bearer ? { Authorization: `Bearer ${key}` } : {}) },
      // revalidate > 0: Vercel Data Cache dung chung MOI instance / vung (trending doi theo tuan) -> SSR /cinema
      // gan nhu khong phai goi TMDB; con lai no-store + cache bo nho instance phia duoi.
      ...(revalidate > 0 ? { next: { revalidate } } : { cache: "no-store" }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    throw new TmdbError(504, err?.name === "TimeoutError" ? "TMDB không phản hồi (6s)" : "Không kết nối được TMDB");
  }
  if (res.status === 401) {
    const { kind } = tmdbKeyInfo();
    const hint = kind === "unknown"
      ? " (sai định dạng: cần API Key v3 – 32 ký tự – hoặc Read Access Token v4 bắt đầu bằng eyJ)"
      : ` (TMDB từ chối ${kind === "v4" ? "Read Access Token v4" : "API Key v3"} – kiểm tra lại trên themoviedb.org/settings/api)`;
    throw new TmdbError(503, `TMDB_API_KEY không hợp lệ${hint}`);
  }
  if (res.status === 404) throw new TmdbError(404, "Không tìm thấy phim trên TMDB");
  if (res.status === 429) throw new TmdbError(429, "TMDB đang giới hạn tần suất – thử lại sau ít giây");
  if (!res.ok) throw new TmdbError(502, `TMDB lỗi HTTP ${res.status}`);
  const data = await res.json();
  cache.delete(cacheKey);
  cache.set(cacheKey, { data, exp: Date.now() + CACHE_TTL_MS });
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
  return data;
}

const img = (path, size) => (path ? `${IMG}/${size}${path}` : null);
const year = (date) => (/^\d{4}/.test(date || "") ? Number(date.slice(0, 4)) : null);
const clip = (s, n) => {
  const t = String(s || "").trim();
  return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t;
};

function card(r, typeHint) {
  const type = r.media_type === "tv" || r.media_type === "movie" ? r.media_type : typeHint;
  if (type !== "movie" && type !== "tv") return null;
  return {
    id: `${type}-${r.id}`,
    type,
    title: r.title || r.name || r.original_title || r.original_name || "Không tên",
    originalTitle: r.original_title || r.original_name || "",
    year: year(r.release_date || r.first_air_date),
    overview: clip(r.overview, 320),
    poster: img(r.poster_path, "w342"),
    backdrop: img(r.backdrop_path, "w780"),
    rating: r.vote_average ? Math.round(r.vote_average * 10) / 10 : null,
    votes: r.vote_count || 0,
  };
}

/**
 * Mo ta tieng Viet thuong trong tren TMDB -> bu bang ban tieng Anh (cung truy van, cache rieng), danh dau
 * overviewLang = "en" de giao dien ghi "Chưa có mô tả tiếng Việt." (khong trinh bay ban tieng Anh nhu mo ta chinh).
 */
async function withEnglishOverview(viResults, fetchEn) {
  const marked = viResults.map((r) => ({ ...r, overviewLang: r.overview ? "vi" : null }));
  if (!marked.some((r) => !r.overview)) return marked;
  try {
    const en = new Map((await fetchEn()).map((r) => [r.id, r.overview]));
    return marked.map((r) => {
      if (r.overview) return r;
      const text = clip(en.get(r.id), 320);
      return text ? { ...r, overview: text, overviewLang: "en" } : r;
    });
  } catch {
    return marked;
  }
}

// Thinh hanh: TMDB xep theo luot quan tam, ke ca tua bi cham thap -> loc truoc khi hien.
export const TRENDING_MIN_RATING = 6;
export const TRENDING_MIN_VOTES = 20;
const TRENDING_MIN_KEEP = 6;
/**
 * Bo tua diem thap khoi "Thịnh hành tuần này": giu tua co >= 20 luot cham va diem >= 6/10.
 * Tua moi chua du luot cham bi bo (khong biet chat luong). Neu loc xong con qua it (< 6) -> noi long con >= 5/10
 * (van bo tua duoi 5 va tua khong co diem), khong bao gio tra ve tua < 5.
 */
export function filterTrending(results) {
  const strict = results.filter((r) => Number.isFinite(r.rating) && r.rating >= TRENDING_MIN_RATING && r.votes >= TRENDING_MIN_VOTES);
  if (strict.length >= TRENDING_MIN_KEEP) return strict;
  return results.filter((r) => Number.isFinite(r.rating) && r.rating >= 5 && r.votes >= TRENDING_MIN_VOTES);
}

export const parseTitleId = (id) => {
  const s = String(id || "");
  if (!TMDB_ID_RE.test(s)) throw new TmdbError(400, "Mã phim không hợp lệ (dạng movie-123 / tv-456)");
  const [type, num] = s.split("-");
  return { type, tmdbId: Number(num) };
};

/** Tim phim / phim bo. type: all | movie | tv */
export async function searchTitles(q, { type = "all", page = 1 } = {}) {
  const query = String(q || "").trim().slice(0, 100);
  if (query.length < 2) throw new TmdbError(400, "Nhập ít nhất 2 ký tự");
  const path = type === "movie" ? "/search/movie" : type === "tv" ? "/search/tv" : "/search/multi";
  const hint = type === "all" ? null : type;
  const params = { query, page: Math.min(Math.max(1, Number(page) || 1), 20), include_adult: "false" };
  const vi = await tmdb(path, { ...params, language: "vi-VN" });
  const results = (vi.results || []).map((r) => card(r, hint)).filter(Boolean);
  const merged = await withEnglishOverview(results, async () => ((await tmdb(path, { ...params, language: "en-US" })).results || []).map((r) => card(r, hint)).filter(Boolean));
  return { query, page: vi.page || 1, totalPages: Math.min(vi.total_pages || 1, 20), total: vi.total_results || merged.length, results: merged };
}

/** Thinh hanh tuan nay (trang chu /cinema khi chua tim). */
export async function trendingTitles({ type = "all" } = {}) {
  const t = type === "movie" || type === "tv" ? type : "all";
  const vi = await tmdb(`/trending/${t}/week`, { language: "vi-VN" }, { revalidate: 3600 });
  const results = (vi.results || []).map((r) => card(r, t === "all" ? null : t)).filter(Boolean);
  const kept = filterTrending(results);
  const merged = await withEnglishOverview(kept, async () => ((await tmdb(`/trending/${t}/week`, { language: "en-US" }, { revalidate: 3600 })).results || []).map((r) => card(r, t === "all" ? null : t)).filter(Boolean));
  return { query: "", page: 1, totalPages: 1, total: merged.length, results: merged };
}

function trailerOf(videos) {
  const list = (videos?.results || []).filter((v) => v.site === "YouTube" && /^[\w-]{11}$/.test(v.key || ""));
  const best = list.find((v) => v.type === "Trailer" && v.official) || list.find((v) => v.type === "Trailer") || list.find((v) => v.type === "Teaser");
  return best ? { key: best.key, name: clip(best.name, 80) } : null;
}

/** Chi tiet 1 tua: phim le (+ cac phan cung bo suu tap, vd. Harry Potter) hoac phim bo (+ danh sach mua). */
export async function titleDetail(id) {
  const { type, tmdbId } = parseTitleId(id);
  const append = { append_to_response: "videos", include_video_language: "vi,en,null" };
  const [vi, en] = await Promise.all([
    tmdb(`/${type}/${tmdbId}`, { language: "vi-VN", ...append }),
    tmdb(`/${type}/${tmdbId}`, { language: "en-US" }).catch(() => null),
  ]);
  const base = card({ ...vi, media_type: type }, type);
  const detail = {
    ...base,
    overview: clip(vi.overview || en?.overview, 1200),
    overviewLang: vi.overview ? "vi" : en?.overview ? "en" : null,
    tagline: clip(vi.tagline || en?.tagline, 160),
    genres: (vi.genres || []).map((g) => g.name).slice(0, 6),
    runtime: vi.runtime || (vi.episode_run_time || [])[0] || null,
    status: vi.status || "",
    poster: img(vi.poster_path, "w500"),
    backdrop: img(vi.backdrop_path, "w1280"),
    trailer: trailerOf(vi.videos),
    tmdbUrl: `https://www.themoviedb.org/${type}/${tmdbId}`,
    collection: null,
    seasons: [],
  };
  if (type === "tv") {
    detail.seasons = (vi.seasons || [])
      .filter((s) => s.episode_count > 0)
      .map((s) => ({ number: s.season_number, name: s.name || `Mùa ${s.season_number}`, episodes: s.episode_count, year: year(s.air_date), poster: img(s.poster_path, "w185") }));
  } else if (vi.belongs_to_collection?.id) {
    // Cac phan cung bo (vd. 8 phan Harry Potter) - theo thu tu phat hanh
    try {
      const col = await tmdb(`/collection/${vi.belongs_to_collection.id}`, { language: "vi-VN" });
      const parts = (col.parts || []).map((p) => card({ ...p, media_type: "movie" }, "movie")).filter(Boolean)
        .sort((a, b) => (a.year || 9999) - (b.year || 9999));
      detail.collection = { id: col.id, name: col.name || vi.belongs_to_collection.name, parts };
    } catch { /* bo suu tap loi -> van tra chi tiet phim */ }
  }
  return detail;
}

/** Danh sach tap cua 1 mua (phim bo). */
export async function seasonDetail(id, number) {
  const { type, tmdbId } = parseTitleId(id);
  if (type !== "tv") throw new TmdbError(400, "Chỉ phim bộ mới có mùa / tập");
  const n = Number(number);
  if (!Number.isInteger(n) || n < 0 || n > 200) throw new TmdbError(400, "Số mùa không hợp lệ");
  const [vi, en] = await Promise.all([
    tmdb(`/tv/${tmdbId}/season/${n}`, { language: "vi-VN" }),
    tmdb(`/tv/${tmdbId}/season/${n}`, { language: "en-US" }).catch(() => null),
  ]);
  const enMap = new Map((en?.episodes || []).map((e) => [e.episode_number, e]));
  return {
    id, season: n, name: vi.name || `Mùa ${n}`,
    episodes: (vi.episodes || []).map((e) => {
      const fallback = enMap.get(e.episode_number);
      const viName = e.name && !/^(Tập|Episode) \d+$/i.test(e.name) ? e.name : "";
      return {
        number: e.episode_number,
        name: viName || fallback?.name || `Tập ${e.episode_number}`,
        overview: clip(e.overview || fallback?.overview, 400),
        airDate: e.air_date || null,
        runtime: e.runtime || null,
        still: img(e.still_path, "w300"),
      };
    }),
  };
}

/** Kiem tra ket noi TMDB cho /api/health (admin): dinh dang key + goi /configuration (khong cache). */
export async function checkTmdb() {
  const info = tmdbKeyInfo();
  if (!info.configured) return { ...info, ok: false, error: "Chưa có TMDB_API_KEY" };
  const key = apiKey();
  const bearer = info.kind === "v4";
  const started = Date.now();
  try {
    const res = await fetch(`${API}/configuration${bearer ? "" : `?api_key=${encodeURIComponent(key)}`}`, {
      headers: { Accept: "application/json", ...(bearer ? { Authorization: `Bearer ${key}` } : {}) },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const latencyMs = Date.now() - started;
    if (res.ok) return { ...info, ok: true, latencyMs };
    const body = await res.json().catch(() => ({}));
    return { ...info, ok: false, latencyMs, code: res.status, error: `TMDB HTTP ${res.status}${body.status_message ? ` – ${String(body.status_message).slice(0, 120)}` : ""}` };
  } catch (err) {
    return { ...info, ok: false, error: err?.name === "TimeoutError" ? "TMDB không phản hồi (6s)" : "Không kết nối được TMDB" };
  }
}

/**
 * Thinh hanh cho lan render dau cua /cinema (server): poster LCP co san trong HTML, khong phai cho JS + fetch.
 * Toi da waitMs (cache instance 10 phut -> thuong tuc thi); cham / loi / chua co key -> null, client tu tai nhu cu
 * (request TMDB van chay tiep va lam nong cache cho luot sau).
 */
export async function peekTrending(waitMs = 500) {
  if (!tmdbConfigured()) return null;
  let timer;
  const work = trendingTitles({ type: "all" });
  try {
    const hit = await Promise.race([work, new Promise((r) => { timer = setTimeout(() => r(null), waitMs); })]);
    // Qua han: giu function song toi khi TMDB tra loi (after = waitUntil) -> Data Cache / cache instance duoc lam nong,
    // luot sau co san. Khong co after (test, ngoai request) -> bo qua.
    if (!hit) await keepAlive(work);
    return hit;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function keepAlive(promise) {
  try {
    const { after } = await import("next/server");
    after(() => promise.catch(() => {}));
  } catch {
    promise.catch(() => {});
  }
}
