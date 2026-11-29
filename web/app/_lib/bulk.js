// Nhap hang loat link (moi dong 1 link .m3u8 / .mp4 / YouTube...) hoac dan ca noi dung M3U.
// Chi phan tich tren trinh duyet; luu Turso chi khi nguoi dung bam "Luu".
import { parseMedia } from "./media";
import { normalizeStreamUrl, parseM3U } from "./iptv";

export const BULK_MAX_LINES = 1000;

const KIND_LABEL = { youtube: "YouTube", hls: "HLS", file: "Video", tiktok: "TikTok", "tiktok-short": "TikTok" };

function labelFor(url) {
  const m = parseMedia(url);
  if (m?.label) return m.label;
  try {
    const u = new URL(url);
    const file = decodeURIComponent(u.pathname.split("/").filter(Boolean).pop() || "");
    return (file && !/^(index|playlist|master|chunklist)\.m3u8?$/i.test(file) ? file.replace(/\.[a-z0-9]{2,5}$/i, "") : u.hostname).slice(0, 120);
  } catch {
    return url.slice(0, 120);
  }
}

/**
 * @param {string} text
 * @param {Set<string>} existing - URL da luu
 * @returns {{ items: {title, url, kind, kindLabel}[], invalid: string[], duplicates: number, truncated: boolean }}
 */
export function parseBulk(text, existing = new Set()) {
  const items = [];
  const invalid = [];
  const seen = new Set();
  let duplicates = 0;
  const push = (title, rawUrl, line) => {
    const n = normalizeStreamUrl(rawUrl);
    if (!n) return invalid.push(line.slice(0, 160));
    if (n.url.startsWith("http:")) return invalid.push(line.slice(0, 160));
    if (seen.has(n.url) || existing.has(n.url)) { duplicates += 1; return undefined; }
    seen.add(n.url);
    const m = parseMedia(n.url);
    const kind = m?.kind || "hls";
    items.push({ title: (title || labelFor(n.url)).slice(0, 200), url: n.url, kind, kindLabel: KIND_LABEL[kind] || "Link", upgraded: n.upgraded });
    return undefined;
  };

  const src = String(text || "");
  if (/^\s*#EXTM3U/.test(src)) {
    // Dan ca file M3U: lay ten tu #EXTINF
    try {
      for (const e of parseM3U(src.trim())) push(e.name, e.url, e.url);
    } catch { /* roi xuong che do tung dong */ }
    return { items, invalid, duplicates, truncated: false };
  }

  const lines = src.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  for (const line of lines.slice(0, BULK_MAX_LINES)) {
    // "Ten phim | https://..." hoac "Ten phim https://..." hoac chi link
    const at = line.search(/https?:\/\//i);
    if (at < 0) {
      if (/^(www\.)?(youtube\.com|youtu\.be)\//i.test(line)) push("", `https://${line}`, line);
      else invalid.push(line.slice(0, 160));
      continue;
    }
    const title = line.slice(0, at).replace(/[|,;\-–:\s]+$/, "").trim();
    const url = line.slice(at).split(/\s+/)[0];
    push(title, url, line);
  }
  return { items, invalid, duplicates, truncated: lines.length > BULK_MAX_LINES };
}
