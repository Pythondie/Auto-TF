// Nguon RSS YouTube cho Goc luot video ngan. Chi server (tai qua safeFetch: chong SSRF, gioi han thoi gian / dung luong).
//   https://www.youtube.com/feeds/videos.xml?channel_id=UC...   (kenh)
//   https://www.youtube.com/feeds/videos.xml?playlist_id=PL...  (danh sach phat)
// Nhan: UC..., PL..., @handle, hoac link youtube.com/channel/UC... | /@handle | /playlist?list=...
import "server-only";
import { safeFetch } from "./fetcher";

const CHANNEL_RE = /^UC[\w-]{22}$/;
const PLAYLIST_RE = /^(?:PL|UU|FL|OL|LL)[\w-]{10,64}$/;
const HANDLE_RE = /^@[\w.-]{3,30}$/;
const MAX_ENTRIES = 15;

export class RssError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

/** Chuan hoa dau vao -> { type: "channel" | "playlist" | "handle", id } hoac null. */
export function parseSource(input) {
  const raw = String(input || "").trim();
  if (CHANNEL_RE.test(raw)) return { type: "channel", id: raw };
  if (PLAYLIST_RE.test(raw)) return { type: "playlist", id: raw };
  if (HANDLE_RE.test(raw)) return { type: "handle", id: raw };
  let url;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  if (!/(^|\.)youtube\.com$/i.test(url.hostname)) return null;
  const list = url.searchParams.get("list");
  if (list && PLAYLIST_RE.test(list)) return { type: "playlist", id: list };
  const chan = url.searchParams.get("channel_id") || url.pathname.match(/^\/channel\/(UC[\w-]{22})/)?.[1];
  if (chan && CHANNEL_RE.test(chan)) return { type: "channel", id: chan };
  const handle = decodeURIComponent(url.pathname.split("/")[1] || "");
  if (HANDLE_RE.test(handle)) return { type: "handle", id: handle };
  return null;
}

const decode = (s) => String(s || "")
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&amp;/g, "&")
  .trim();

/** Phan tich Atom feed cua YouTube (regex - cau truc co dinh, khong can thu vien XML). */
export function parseFeed(xml) {
  const text = String(xml || "");
  const title = decode(text.match(/<feed[\s\S]*?<title>([\s\S]*?)<\/title>/)?.[1]);
  const entries = [];
  for (const m of text.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const e = m[1];
    const id = e.match(/<yt:videoId>([\w-]{11})<\/yt:videoId>/)?.[1];
    if (!id) continue;
    entries.push({
      id,
      title: decode(e.match(/<title>([\s\S]*?)<\/title>/)?.[1]).slice(0, 200) || id,
      published: e.match(/<published>([^<]+)<\/published>/)?.[1] || null,
      author: decode(e.match(/<author>\s*<name>([\s\S]*?)<\/name>/)?.[1]).slice(0, 80),
      // /shorts/ trong link = video ngan (feed kenh tra ca video dai)
      short: /youtube\.com\/shorts\//.test(e.match(/<link[^>]*href="([^"]+)"/)?.[1] || ""),
    });
    if (entries.length >= MAX_ENTRIES) break;
  }
  return { title, entries };
}

async function resolveHandle(handle) {
  const page = await safeFetch(`https://www.youtube.com/${encodeURIComponent(handle)}`, { timeoutMs: 6000, maxBytes: 1.5 * 1024 * 1024 });
  if (page.status >= 400) throw new RssError("Không tìm thấy kênh", 404);
  const id = page.text.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/)?.[1]
    || page.text.match(/"(?:channelId|externalId)":"(UC[\w-]{22})"/)?.[1];
  if (!id) throw new RssError("Không đọc được ID kênh từ @handle", 404);
  return id;
}

/** Tai + phan tich 1 nguon. Tra { source: { type, id }, title, entries }. */
export async function loadYoutubeFeed(input) {
  const src = parseSource(input);
  if (!src) throw new RssError("Nguồn không hợp lệ – dùng ID kênh UC…, @handle hoặc link danh sách phát");
  const channelId = src.type === "handle" ? await resolveHandle(src.id) : src.type === "channel" ? src.id : null;
  const q = channelId ? `channel_id=${channelId}` : `playlist_id=${src.id}`;
  const res = await safeFetch(`https://www.youtube.com/feeds/videos.xml?${q}`, { timeoutMs: 6000, maxBytes: 512 * 1024 });
  if (res.status === 404) throw new RssError("Kênh / danh sách phát không tồn tại hoặc đang ẩn", 404);
  if (res.status >= 400) throw new RssError(`YouTube trả lỗi HTTP ${res.status}`, 502);
  const feed = parseFeed(res.text);
  return { source: channelId ? { type: "channel", id: channelId } : { type: "playlist", id: src.id }, ...feed };
}
