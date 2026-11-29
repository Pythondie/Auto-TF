// Bo gom playlist M3U / M3U8 CONG KHAI (Multi-Playlist Aggregator) - chay 100% tren trinh duyet:
// tai THANG tu GitHub Pages / jsDelivr / raw GitHub (CORS *) -> 0 byte di qua Vercel.
//  - Moi nguon co nhieu mirror: mirror dau loi / qua 8 giay thi thu mirror sau
//  - Chuan hoa metadata: ten sach (bo (1080p), [Geo-blocked], Ⓢ Ⓖ Ⓨ), the loai tieng Viet, logo https, do phan giai, quoc gia
//  - Khu trung lap theo URL + tvg-id + ten/quoc gia -> 1 kenh nhieu nguon du phong
//  - Luong http:// tu nang cap thu https:// (CSP chi cho phat https)
//  - Cache tung nguon 12 gio trong IndexedDB: bat / tat nguon khong phai tai lai, mat mang van co danh sach cu
import { parseMedia } from "./media";
import { idbGet, idbSet } from "./idb";

const IPTV_ORG = (path) => [
  `https://iptv-org.github.io/iptv/${path}`,
  `https://cdn.jsdelivr.net/gh/iptv-org/iptv@gh-pages/${path}`,
  `https://raw.githubusercontent.com/iptv-org/iptv/gh-pages/${path}`,
];
const FREE_TV = (file) => [
  `https://cdn.jsdelivr.net/gh/Free-TV/IPTV@master/playlists/${file}`,
  `https://raw.githubusercontent.com/Free-TV/IPTV/master/playlists/${file}`,
];

/**
 * Danh muc nguon. `group`: the loai mac dinh khi playlist khong ghi (vd. danh sach theo quoc gia cua Free-TV).
 * Thu tu = do uu tien hien thi (kenh Viet Nam len dau).
 */
export const SOURCES = [
  { id: "iptv-vn", provider: "iptv-org", label: "Việt Nam", section: "Việt Nam", mirrors: [...IPTV_ORG("countries/vn.m3u"), "https://cdn.jsdelivr.net/gh/iptv-org/iptv@master/streams/vn.m3u"] },
  { id: "iptv-vie", provider: "iptv-org", label: "Tiếng Việt", section: "Việt Nam", mirrors: IPTV_ORG("languages/vie.m3u") },
  { id: "iptv-movies", provider: "iptv-org", label: "Phim", section: "Thể loại", group: "Phim", mirrors: IPTV_ORG("categories/movies.m3u") },
  { id: "iptv-series", provider: "iptv-org", label: "Phim bộ", section: "Thể loại", group: "Phim bộ", mirrors: IPTV_ORG("categories/series.m3u") },
  { id: "iptv-animation", provider: "iptv-org", label: "Hoạt hình", section: "Thể loại", group: "Hoạt hình", mirrors: IPTV_ORG("categories/animation.m3u") },
  { id: "iptv-kids", provider: "iptv-org", label: "Thiếu nhi", section: "Thể loại", group: "Thiếu nhi", mirrors: IPTV_ORG("categories/kids.m3u") },
  { id: "iptv-classic", provider: "iptv-org", label: "Kinh điển", section: "Thể loại", group: "Kinh điển", mirrors: IPTV_ORG("categories/classic.m3u") },
  { id: "iptv-music", provider: "iptv-org", label: "Âm nhạc", section: "Thể loại", group: "Âm nhạc", mirrors: IPTV_ORG("categories/music.m3u") },
  { id: "iptv-news", provider: "iptv-org", label: "Tin tức", section: "Thể loại", group: "Tin tức", mirrors: IPTV_ORG("categories/news.m3u") },
  { id: "iptv-documentary", provider: "iptv-org", label: "Tài liệu", section: "Thể loại", group: "Tài liệu", mirrors: IPTV_ORG("categories/documentary.m3u") },
  { id: "iptv-sea", provider: "iptv-org", label: "Đông Nam Á", section: "Quốc tế", mirrors: IPTV_ORG("regions/sea.m3u") },
  { id: "iptv-eas", provider: "iptv-org", label: "Đông Á", section: "Quốc tế", mirrors: IPTV_ORG("regions/eas.m3u") },
  { id: "ftv-movies", provider: "Free-TV", label: "Phim (VOD)", section: "Free-TV", group: "Phim", mirrors: FREE_TV("playlist_zz_movies.m3u8") },
  { id: "ftv-docs", provider: "Free-TV", label: "Tài liệu", section: "Free-TV", group: "Tài liệu", mirrors: FREE_TV("playlist_zz_documentaries_en.m3u8") },
  { id: "ftv-music", provider: "Free-TV", label: "Âm nhạc", section: "Free-TV", group: "Âm nhạc", mirrors: FREE_TV("playlist_zz_music_en.m3u8") },
  { id: "ftv-news", provider: "Free-TV", label: "Tin tức", section: "Free-TV", group: "Tin tức", mirrors: FREE_TV("playlist_zz_news_en.m3u8") },
  { id: "ftv-korea", provider: "Free-TV", label: "Hàn Quốc", section: "Free-TV", mirrors: FREE_TV("playlist_korea.m3u8") },
  { id: "ftv-japan", provider: "Free-TV", label: "Nhật Bản", section: "Free-TV", mirrors: FREE_TV("playlist_japan.m3u8") },
  { id: "ftv-china", provider: "Free-TV", label: "Trung Quốc", section: "Free-TV", mirrors: FREE_TV("playlist_china.m3u8") },
  { id: "ftv-taiwan", provider: "Free-TV", label: "Đài Loan", section: "Free-TV", mirrors: FREE_TV("playlist_taiwan.m3u8") },
  { id: "ftv-hk", provider: "Free-TV", label: "Hồng Kông", section: "Free-TV", mirrors: FREE_TV("playlist_hong_kong.m3u8") },
  { id: "ftv-india", provider: "Free-TV", label: "Ấn Độ", section: "Free-TV", mirrors: FREE_TV("playlist_india.m3u8") },
];
export const DEFAULT_SOURCES = SOURCES.map((s) => s.id);

/** Phim mo / public domain (Blender Foundation...) - moi phim nhieu nguon: HLS -> MP4 -> YouTube. */
export const OPEN_MOVIES = [
  {
    id: "open-bbb", title: "Big Buck Bunny", year: 2008, note: "Blender · hoạt hình ngắn",
    sources: [
      "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
      "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
      "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
    ],
  },
  {
    id: "open-sintel", title: "Sintel", year: 2010, note: "Blender · phiêu lưu giả tưởng",
    sources: [
      "https://bitdash-a.akamaihd.net/content/sintel/hls/playlist.m3u8",
      "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4",
      "https://www.youtube.com/watch?v=eRsGyueVLvQ",
    ],
  },
  {
    id: "open-tos", title: "Tears of Steel", year: 2012, note: "Blender · khoa học viễn tưởng",
    sources: [
      "https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8",
      "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4",
      "https://www.youtube.com/watch?v=R6MlUcmOul8",
    ],
  },
  {
    id: "open-ed", title: "Elephants Dream", year: 2006, note: "Blender · phim mở đầu tiên",
    sources: ["https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4"],
  },
  { id: "open-spring", title: "Spring", year: 2019, note: "Blender · YouTube", sources: ["https://www.youtube.com/watch?v=WhWc3b3KhnY"] },
  { id: "open-cosmos", title: "Cosmos Laundromat", year: 2015, note: "Blender · YouTube", sources: ["https://www.youtube.com/watch?v=Y-rmzh0PI3c"] },
  { id: "open-agent", title: "Agent 327: Operation Barbershop", year: 2017, note: "Blender · YouTube", sources: ["https://www.youtube.com/watch?v=mN0zPOpADL4"] },
  { id: "open-sprite", title: "Sprite Fright", year: 2021, note: "Blender · YouTube", sources: ["https://www.youtube.com/watch?v=_cMxraX_5RE"] },
  {
    id: "open-bipbop", title: "Apple HLS (thử chất lượng)", year: 2017, note: "Luồng thử đa bitrate",
    sources: ["https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8"],
  },
];

const CACHE_PREFIX = "iptv.src.v2:";
const CACHE_TTL = 12 * 60 * 60 * 1000;
const FETCH_TIMEOUT = 8000;
const MAX_SOURCES_PER_CHANNEL = 8;

/** fetch co timeout bang AbortController (khong treo). */
export async function fetchWithTimeout(url, ms, init = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  const outer = init.signal;
  const onAbort = () => controller.abort();
  outer?.addEventListener("abort", onAbort);
  try {
    return await fetch(url, { ...init, signal: controller.signal, credentials: "omit", referrerPolicy: "no-referrer" });
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener("abort", onAbort);
  }
}

// ---------------------------------------------------------------------------- chuan hoa
const GROUPS = {
  movies: "Phim", movie: "Phim", film: "Phim", films: "Phim", cinema: "Phim", series: "Phim bộ",
  animation: "Hoạt hình", kids: "Thiếu nhi", music: "Âm nhạc", news: "Tin tức", documentary: "Tài liệu",
  classic: "Kinh điển", sports: "Thể thao", entertainment: "Giải trí", general: "Tổng hợp", education: "Giáo dục",
  religious: "Tôn giáo", culture: "Văn hóa", lifestyle: "Đời sống", cooking: "Ẩm thực", comedy: "Hài",
  family: "Gia đình", travel: "Du lịch", science: "Khoa học", business: "Kinh tế", shop: "Mua sắm",
  weather: "Thời tiết", legislative: "Chính luận", outdoor: "Ngoài trời", auto: "Xe cộ", relax: "Thư giãn",
  public: "Công cộng", interactive: "Tương tác",
};
const GROUP_PATTERNS = [
  [/movie|film|cine|vod/i, "Phim"], [/series|drama/i, "Phim bộ"], [/anim|cartoon/i, "Hoạt hình"], [/kid|child/i, "Thiếu nhi"],
  [/music|radio/i, "Âm nhạc"], [/news|info/i, "Tin tức"], [/docu/i, "Tài liệu"], [/sport/i, "Thể thao"],
];

/** "Movies;Series" / "VOD Movies (EN)" -> ["Phim", "Phim bộ"] */
export function normalizeGroups(raw, fallback = "") {
  const out = [];
  for (const part of String(raw || "").split(";")) {
    const p = part.trim();
    if (!p || /^undefined$/i.test(p)) continue;
    const g = GROUPS[p.toLowerCase()] || GROUP_PATTERNS.find(([re]) => re.test(p))?.[1];
    if (g && !out.includes(g)) out.push(g);
  }
  if (!out.length && fallback) out.push(fallback);
  return out;
}

const SYMBOL_TAGS = { "Ⓖ": "Chặn vùng", "Ⓨ": "YouTube", "Ⓢ": "SD" };

/** Ten kenh sach + the / do phan giai tach rieng. */
export function cleanName(raw) {
  let name = String(raw || "");
  const tags = [];
  for (const m of name.matchAll(/\[([^\]]+)\]/g)) tags.push(/geo/i.test(m[1]) ? "Chặn vùng" : /24\/7/.test(m[1]) ? "Không 24/7" : m[1]);
  for (const [sym, tag] of Object.entries(SYMBOL_TAGS)) if (name.includes(sym)) tags.push(tag);
  const quality = /\((\d{3,4}p)\)/.exec(name)?.[1] || (name.includes("Ⓢ") ? "SD" : "");
  name = name
    .replace(/\[[^\]]+\]/g, "")
    .replace(/\(\d{3,4}p\)/g, "")
    .replace(/[\u24B6-\u24E9]/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  return { name: name || "Không tên", quality, tags: [...new Set(tags)] };
}

/**
 * Chuan hoa URL luong:
 *  - YouTube: chi giu link video cu the (embed duoc); link kenh /live khong embed duoc -> bo
 *  - http -> thu https (CSP chi cho https; nhieu CDN ho tro ca hai)
 * @returns {{ url: string, upgraded: boolean } | null}
 */
export function normalizeStreamUrl(raw) {
  let u;
  try {
    u = new URL(String(raw).trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (/(^|\.)youtube\.com$|(^|\.)youtu\.be$/.test(u.hostname)) {
    const m = parseMedia(u.href);
    return m?.kind === "youtube" ? { url: `https://www.youtube.com/watch?v=${m.id}`, upgraded: false } : null;
  }
  let upgraded = false;
  if (u.protocol === "http:") {
    if (u.port && u.port !== "80") return null; // cong la + http: gan nhu chac chan khong co https
    u.protocol = "https:";
    upgraded = true;
  }
  u.hash = "";
  return { url: u.href, upgraded };
}

const ATTR_RE = /([\w-]+)="([^"]*)"/g;

/**
 * Doc M3U / M3U8 (#EXTINF ... ,Ten \n URL). Nhan ca #EXTGRP. Bo qua dong khong phai link.
 * @returns {{ name, tvgId, logo, groups: string[], country, quality, tags, url, upgraded }[]}
 */
export function parseM3U(text, { group = "" } = {}) {
  const lines = String(text).replace(/^\uFEFF/, "").split(/\r?\n/);
  if (!/^#EXTM3U/.test(lines[0] || "")) throw new Error("Không phải playlist M3U");
  const out = [];
  let info = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("#EXTINF")) {
      // Dau phay ngan cach ten = dau phay dau tien NGOAI cap ngoac kep
      let comma = -1;
      let quoted = false;
      for (let i = 0; i < line.length; i += 1) {
        if (line[i] === '"') quoted = !quoted;
        else if (line[i] === "," && !quoted) { comma = i; break; }
      }
      const attrs = {};
      for (const m of line.slice(0, comma > 0 ? comma : line.length).matchAll(ATTR_RE)) attrs[m[1].toLowerCase()] = m[2];
      const { name, quality, tags } = cleanName(comma > 0 ? line.slice(comma + 1) : attrs["tvg-name"]);
      const tvgId = attrs["tvg-id"] || "";
      const country = (attrs["tvg-country"] || /\.([a-z]{2})(@|$)/i.exec(tvgId)?.[1] || "").slice(0, 2).toUpperCase();
      info = {
        name, quality, tags, tvgId, country,
        logo: /^https:\/\//.test(attrs["tvg-logo"] || "") ? attrs["tvg-logo"] : "",
        groups: normalizeGroups(attrs["group-title"], group),
      };
    } else if (line.startsWith("#EXTGRP:") && info && !info.groups.length) {
      info.groups = normalizeGroups(line.slice(8), group);
    } else if (!line.startsWith("#") && info) {
      const n = normalizeStreamUrl(line);
      if (n) out.push({ ...info, url: n.url, upgraded: n.upgraded });
      info = null;
    }
  }
  return out;
}

export const fold = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();
const slug = (s) => fold(s).replace(/[^a-z0-9]+/g, "");

/**
 * Gop kenh tu nhieu nguon: khu trung theo URL (1 URL chi thuoc 1 kenh), tvg-id, roi ten + quoc gia.
 * @param {{ id: string, entries: object[] }[]} results  - theo thu tu uu tien
 */
export function mergeChannels(results) {
  const byKey = new Map();
  const byName = new Map();
  const byUrl = new Map();
  const channels = [];
  let duplicates = 0;

  results.forEach(({ id: sourceId, entries }, rank) => {
    for (const e of entries) {
      const idKey = e.tvgId ? e.tvgId.split("@")[0].toLowerCase() : "";
      const nameKey = `${slug(e.name)}|${e.country}`;
      let ch = byUrl.get(e.url) || (idKey && byKey.get(idKey)) || byName.get(nameKey);
      if (!ch) {
        ch = {
          id: `ch-${(idKey || nameKey).replace(/[^a-z0-9]+/g, "-").slice(0, 56)}`,
          name: e.name, logo: e.logo, groups: [...e.groups], country: e.country, quality: e.quality,
          tags: [...e.tags], sources: [], origins: [sourceId], rank, upgraded: 0, up: new Set(),
        };
        channels.push(ch);
      } else {
        if (!ch.logo && e.logo) ch.logo = e.logo;
        if (!ch.country && e.country) ch.country = e.country;
        if (!ch.quality && e.quality) ch.quality = e.quality;
        for (const g of e.groups) if (!ch.groups.includes(g)) ch.groups.push(g);
        for (const t of e.tags) if (!ch.tags.includes(t)) ch.tags.push(t);
        if (!ch.origins.includes(sourceId)) ch.origins.push(sourceId);
      }
      if (idKey && !byKey.has(idKey)) byKey.set(idKey, ch);
      if (!byName.has(nameKey)) byName.set(nameKey, ch);
      if (byUrl.has(e.url)) { duplicates += 1; continue; }
      byUrl.set(e.url, ch);
      if (ch.sources.length < MAX_SOURCES_PER_CHANNEL) {
        ch.sources.push(e.url);
        if (e.upgraded) ch.up.add(e.url);
      }
    }
  });

  const ids = new Set();
  const usable = channels.filter((ch) => ch.sources.length > 0);
  for (const ch of usable) {
    // id duy nhat (ten rut gon co the trung sau khi cat 56 ky tu)
    let id = ch.id;
    for (let n = 2; ids.has(id); n += 1) id = `${ch.id}-${n}`;
    ids.add(id);
    ch.id = id;
    // Nguon goc https truoc, nguon "tu nang cap" sau; tim kiem khong dau
    ch.sources.sort((a, b) => Number(ch.up.has(a)) - Number(ch.up.has(b)));
    ch.upgraded = ch.up.size;
    delete ch.up;
    ch.group = ch.groups[0] || "Khác";
    ch.search = fold(`${ch.name} ${ch.groups.join(" ")} ${ch.country}`);
  }
  usable.sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name, "vi"));
  return { channels: usable, duplicates };
}

// ---------------------------------------------------------------------------- tai nguon
async function fetchSource(src, signal) {
  const tried = [];
  for (const url of src.mirrors) {
    if (signal?.aborted) break;
    try {
      const res = await fetchWithTimeout(url, FETCH_TIMEOUT, { cache: "no-cache", signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const entries = parseM3U(await res.text(), { group: src.group });
      return { ok: true, mirror: new URL(url).hostname, tried, entries, at: Date.now() };
    } catch (err) {
      tried.push(`${new URL(url).hostname}: ${err.name === "AbortError" ? "quá 8 giây" : err.message}`);
    }
  }
  return { ok: false, mirror: "", tried, entries: [], at: Date.now() };
}

/**
 * Tai 1 nguon (dung cache IndexedDB 12 gio; loi mang -> dung ban cu neu co).
 * @returns {{ id, label, ok, mirror, count, tried, entries, at, fromCache, stale }}
 */
export async function loadSource(src, { force = false, signal } = {}) {
  const key = CACHE_PREFIX + src.id;
  const cached = await idbGet(key);
  if (!force && cached?.entries?.length && Date.now() - cached.at < CACHE_TTL) {
    return { id: src.id, label: src.label, ...cached, count: cached.entries.length, tried: [], fromCache: true };
  }
  const r = await fetchSource(src, signal);
  if (r.ok) {
    await idbSet(key, { ok: true, mirror: r.mirror, entries: r.entries, at: r.at });
    return { id: src.id, label: src.label, ...r, count: r.entries.length, fromCache: false };
  }
  if (cached?.entries?.length) {
    return { id: src.id, label: src.label, ...cached, ok: true, count: cached.entries.length, tried: r.tried, fromCache: true, stale: true };
  }
  return { id: src.id, label: src.label, ...r, count: 0 };
}

/**
 * Tai nhieu nguon song song (toi da 4 cung luc), bao tien do tung nguon qua onSource.
 * @param {object[]} sources - SOURCES da bat + playlist ca nhan { id, label, mirrors }
 */
export async function loadSources(sources, { force = false, signal, onSource } = {}) {
  const results = new Array(sources.length);
  let next = 0;
  const worker = async () => {
    while (next < sources.length && !signal?.aborted) {
      const i = next;
      next += 1;
      results[i] = await loadSource(sources[i], { force, signal });
      onSource?.(results[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, sources.length) }, worker));
  return results.filter(Boolean);
}

/** Xoa cache cu (v1, localStorage) cua ban truoc de giai phong dung luong. */
export function dropLegacyCache() {
  try {
    window.localStorage.removeItem("tocvinhuni:iptv.cache.v1");
  } catch { /* bo qua */ }
}

/** Playlist ca nhan: { id, label, url } -> nguon tai duoc (1 mirror). */
export function customSource(p) {
  return { id: p.id, provider: "Cá nhân", label: p.label, section: "Cá nhân", mirrors: [p.url], custom: true };
}
