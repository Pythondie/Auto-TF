// Nguon kenh / phim MIEN PHI, tai THANG tu trinh duyet (CORS) -> 0 byte di qua Vercel.
// Moi playlist co nhieu mirror (GitHub Pages -> jsDelivr CDN -> raw GitHub): mirror dau loi thi thu mirror sau.
import { readStore, writeStore } from "./storage";

export const PLAYLISTS = [
  {
    id: "iptv-vn",
    label: "iptv-org · Việt Nam",
    mirrors: [
      "https://iptv-org.github.io/iptv/countries/vn.m3u",
      "https://cdn.jsdelivr.net/gh/iptv-org/iptv@gh-pages/countries/vn.m3u",
      "https://raw.githubusercontent.com/iptv-org/iptv/gh-pages/countries/vn.m3u",
      "https://cdn.jsdelivr.net/gh/iptv-org/iptv@master/streams/vn.m3u",
    ],
  },
  {
    id: "iptv-vie",
    label: "iptv-org · tiếng Việt",
    mirrors: [
      "https://iptv-org.github.io/iptv/languages/vie.m3u",
      "https://cdn.jsdelivr.net/gh/iptv-org/iptv@gh-pages/languages/vie.m3u",
      "https://raw.githubusercontent.com/iptv-org/iptv/gh-pages/languages/vie.m3u",
    ],
  },
];

/** Phim mo / public domain (Blender Foundation...) - moi phim co nhieu nguon CDN du phong. */
export const OPEN_MOVIES = [
  {
    id: "open-bbb", title: "Big Buck Bunny", year: 2008, note: "Blender · hoạt hình ngắn",
    sources: [
      "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
      "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    ],
  },
  {
    id: "open-sintel", title: "Sintel", year: 2010, note: "Blender · phiêu lưu giả tưởng",
    sources: [
      "https://bitdash-a.akamaihd.net/content/sintel/hls/playlist.m3u8",
      "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4",
    ],
  },
  {
    id: "open-tos", title: "Tears of Steel", year: 2012, note: "Blender · khoa học viễn tưởng",
    sources: [
      "https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8",
      "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4",
    ],
  },
  {
    id: "open-ed", title: "Elephants Dream", year: 2006, note: "Blender · phim mở đầu tiên",
    sources: ["https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4"],
  },
  {
    id: "open-bipbop", title: "Apple HLS (thử chất lượng)", year: 2017, note: "Luồng thử đa bitrate",
    sources: ["https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8"],
  },
];

const CACHE_KEY = "iptv.cache.v1";
const CACHE_TTL = 12 * 60 * 60 * 1000;
const FETCH_TIMEOUT = 6000;

/** fetch co timeout bang AbortController (khong treo). */
export async function fetchWithTimeout(url, ms, init = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: controller.signal, credentials: "omit", referrerPolicy: "no-referrer" });
  } finally {
    clearTimeout(timer);
  }
}

const ATTR_RE = /([\w-]+)="([^"]*)"/g;

/** Doc M3U (#EXTINF ... ,Ten \n URL). Bo qua dong khong phai http(s). */
export function parseM3U(text) {
  const lines = String(text).replace(/^\uFEFF/, "").split(/\r?\n/);
  if (!/^#EXTM3U/.test(lines[0] || "")) throw new Error("Không phải playlist M3U");
  const out = [];
  let info = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("#EXTINF")) {
      const comma = line.lastIndexOf(",");
      const attrs = {};
      for (const m of line.slice(0, comma > 0 ? comma : line.length).matchAll(ATTR_RE)) attrs[m[1]] = m[2];
      let name = comma > 0 ? line.slice(comma + 1).trim() : "Không tên";
      const tags = [...name.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1]);
      name = name.replace(/\[[^\]]+\]/g, "").trim();
      const quality = /\((\d{3,4}p)\)/.exec(name)?.[1] || "";
      name = name.replace(/\(\d{3,4}p\)/, "").trim();
      info = {
        name: name || "Không tên",
        tvgId: attrs["tvg-id"] || "",
        logo: /^https:\/\//.test(attrs["tvg-logo"] || "") ? attrs["tvg-logo"] : "",
        group: (attrs["group-title"] || "").split(";").filter((g) => g && g !== "Undefined")[0] || "",
        quality,
        tags,
      };
    } else if (!line.startsWith("#") && info) {
      if (/^https?:\/\//i.test(line)) out.push({ ...info, url: line });
      info = null;
    }
  }
  return out;
}

const fold = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();
const keyOf = (e) => (e.tvgId ? e.tvgId.split("@")[0].toLowerCase() : fold(e.name).replace(/[^a-z0-9]+/g, ""));

/** Gop kenh trung nhau (cung tvg-id / ten) tu nhieu playlist -> 1 kenh nhieu nguon (multi-fallback). */
export function mergeChannels(lists) {
  const map = new Map();
  for (const list of lists) {
    for (const e of list) {
      const key = keyOf(e);
      if (!key) continue;
      let ch = map.get(key);
      if (!ch) {
        ch = { id: `ch-${key.replace(/[^a-z0-9]+/g, "-").slice(0, 48)}`, name: e.name, logo: "", group: "", quality: "", tags: [], sources: [] };
        map.set(key, ch);
      }
      if (!ch.logo && e.logo) ch.logo = e.logo;
      if (!ch.group && e.group) ch.group = e.group;
      if (!ch.quality && e.quality) ch.quality = e.quality;
      for (const t of e.tags) if (!ch.tags.includes(t)) ch.tags.push(t);
      if (!ch.sources.includes(e.url)) ch.sources.push(e.url);
    }
  }
  // https truoc (trang https chan noi dung http), ten A-Z
  return [...map.values()]
    .map((ch) => ({ ...ch, sources: [...ch.sources.filter((u) => u.startsWith("https:")), ...ch.sources.filter((u) => !u.startsWith("https:"))].slice(0, 8) }))
    .sort((a, b) => a.name.localeCompare(b.name, "vi"));
}

async function loadPlaylist(pl) {
  const tried = [];
  for (const url of pl.mirrors) {
    try {
      const res = await fetchWithTimeout(url, FETCH_TIMEOUT, { cache: "no-cache" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const entries = parseM3U(await res.text());
      return { id: pl.id, label: pl.label, ok: true, mirror: new URL(url).hostname, count: entries.length, tried, entries };
    } catch (err) {
      tried.push(`${new URL(url).hostname}: ${err.name === "AbortError" ? "quá 6 giây" : err.message}`);
    }
  }
  return { id: pl.id, label: pl.label, ok: false, mirror: "", count: 0, tried, entries: [] };
}

/**
 * Tai + gop moi playlist (song song). Cache localStorage 12 gio -> mo lai tuc thi, chay ca khi mat mang.
 * @returns {{ channels, report, at, fromCache }}
 */
export async function loadChannels({ force = false } = {}) {
  const cached = readStore(CACHE_KEY, null);
  if (!force && cached?.channels?.length && Date.now() - cached.at < CACHE_TTL) return { ...cached, fromCache: true };

  const results = await Promise.all(PLAYLISTS.map(loadPlaylist));
  const report = results.map(({ entries: _e, ...r }) => r);
  if (results.every((r) => !r.ok)) {
    // Moi mirror deu loi -> dung ban cache cu (neu co) thay vi man hinh trong
    if (cached?.channels?.length) return { ...cached, report, fromCache: true, stale: true };
    return { channels: [], report, at: Date.now(), fromCache: false };
  }
  const channels = mergeChannels(results.map((r) => r.entries));
  const data = { channels, report, at: Date.now() };
  writeStore(CACHE_KEY, data);
  return { ...data, fromCache: false };
}
