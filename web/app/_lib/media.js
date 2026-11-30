// Nhan dien link video: YouTube / YouTube Shorts / TikTok / file truc tiep (.mp4, .webm, .m3u8...).
// Chi tao URL nhung CHINH THUC (youtube-nocookie.com, tiktok.com/player) - khong tai noi dung qua server.

const YT_ID = /^[A-Za-z0-9_-]{11}$/;

function toUrl(input) {
  const raw = String(input || "").trim();
  if (!raw) return null;
  try {
    return new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
}

function parseStart(v) {
  if (!v) return 0;
  if (/^\d+$/.test(v)) return Number(v);
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(v);
  return m ? Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0) : 0;
}

export function youtubeId(url) {
  const host = url.hostname.replace(/^(www\.|m\.|music\.)/, "");
  let id = null;
  if (host === "youtu.be") id = url.pathname.slice(1).split("/")[0];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (url.pathname === "/watch") id = url.searchParams.get("v");
    else {
      const m = /^\/(?:shorts|embed|live|v)\/([^/?#]+)/.exec(url.pathname);
      if (m) id = m[1];
    }
  }
  return id && YT_ID.test(id) ? id : null;
}

export function tiktokId(url) {
  const host = url.hostname.replace(/^(www\.|m\.)/, "");
  if (host !== "tiktok.com") return null;
  const m = /\/(?:video|embed\/v2|embed|player\/v1)\/(\d{8,25})/.exec(url.pathname);
  return m ? m[1] : null;
}

export const isTiktokShort = (url) => /^(vm|vt)\.tiktok\.com$/.test(url.hostname) || /^\/t\//.test(url.pathname) && /tiktok\.com$/.test(url.hostname);

/**
 * -> { kind: "youtube"|"tiktok"|"tiktok-short"|"hls"|"file", id?, src, embed?, start?, label, url }
 *    hoac null neu khong nhan dien duoc.
 */
export function parseMedia(input) {
  const url = toUrl(input);
  if (!url || (url.protocol !== "https:" && url.protocol !== "http:")) return null;

  const yt = youtubeId(url);
  if (yt) {
    const start = parseStart(url.searchParams.get("t") || url.searchParams.get("start"));
    const short = url.pathname.startsWith("/shorts/");
    return { kind: "youtube", id: yt, start, short, url: url.href, label: `YouTube${short ? " Shorts" : ""} · ${yt}` };
  }
  const tt = tiktokId(url);
  if (tt) {
    const user = /\/@([^/]+)/.exec(url.pathname)?.[1];
    return { kind: "tiktok", id: tt, url: url.href, label: `TikTok${user ? ` · @${user}` : ""} · ${tt.slice(-6)}` };
  }
  if (isTiktokShort(url)) return { kind: "tiktok-short", url: url.href, label: `TikTok · ${url.pathname.slice(1)}` };

  const path = url.pathname.toLowerCase();
  const name = decodeURIComponent(url.pathname.split("/").pop() || url.hostname);
  if (path.endsWith(".m3u8")) return { kind: "hls", src: url.href, url: url.href, label: `HLS · ${name}` };
  if (/\.(mp4|m4v|webm|ogv|ogg|mov)$/.test(path)) return { kind: "file", src: url.href, url: url.href, label: name };
  return null;
}

/** URL iframe YouTube (ban khong cookie). */
export function youtubeEmbed(id, { autoplay = true, start = 0, loop = false, controls = true, jsapi = false } = {}) {
  const p = new URLSearchParams({
    autoplay: autoplay ? "1" : "0",
    rel: "0",
    playsinline: "1",
    modestbranding: "1",
    controls: controls ? "1" : "0",
  });
  if (start) p.set("start", String(start));
  // IFrame API qua postMessage (khong tai script YouTube): nhan su kien ket thuc video -> tu phat video ke tiep
  if (jsapi && typeof window !== "undefined") {
    p.set("enablejsapi", "1");
    p.set("origin", window.location.origin);
  }
  if (loop) {
    p.set("loop", "1");
    p.set("playlist", id);
  }
  return `https://www.youtube-nocookie.com/embed/${id}?${p}`;
}

/** URL TikTok Embed Player chinh thuc. */
export function tiktokEmbed(id, { autoplay = true, loop = true } = {}) {
  const p = new URLSearchParams({
    autoplay: autoplay ? "1" : "0",
    loop: loop ? "1" : "0",
    music_info: "1",
    description: "1",
    rel: "0",
    controls: "1",
    progress_bar: "1",
    play_button: "1",
    volume_control: "1",
    fullscreen_button: "1",
    timestamp: "1",
  });
  return `https://www.tiktok.com/player/v1/${id}?${p}`;
}

export const youtubeThumb = (id) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;

/** Chuoi trong o tim kiem co phai URL web khong. */
export function looksLikeUrl(input) {
  const s = String(input || "").trim();
  if (!s || /\s/.test(s)) return false;
  if (/^https?:\/\//i.test(s)) return true;
  return /^[\w-]+(\.[\w-]+)+(:\d+)?(\/\S*)?$/.test(s);
}

export function normalizeUrl(input) {
  const s = String(input || "").trim();
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
}
