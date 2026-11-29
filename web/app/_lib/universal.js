// Phan tich link cho <UniversalPlayer />: "chi can dan link la phat".
// Thuan JS (khong React) -> dung o client lan test Node.

const toUrl = (input) => {
  try {
    return new URL(String(input || "").trim());
  } catch {
    return null;
  }
};

const YT_HOSTS = /^(?:www\.|m\.|music\.)?(?:youtube\.com|youtube-nocookie\.com)$/i;
const YT_ID = /^[\w-]{11}$/;

/** youtube.com/watch?v= · youtu.be/ · /shorts/ · /embed/ · /live/ -> id 11 ky tu */
export function youtubeIdOf(url) {
  const u = url instanceof URL ? url : toUrl(url);
  if (!u) return null;
  const host = u.hostname.toLowerCase();
  let id = null;
  if (host === "youtu.be") id = u.pathname.split("/")[1];
  else if (YT_HOSTS.test(host)) {
    id = u.searchParams.get("v") || /^\/(?:shorts|embed|live|v)\/([\w-]{11})/.exec(u.pathname)?.[1] || null;
  }
  return id && YT_ID.test(id) ? id : null;
}

/** Giay bat dau tu ?t=90 | ?t=1m30s | ?start=90 */
function startOf(u) {
  const raw = u.searchParams.get("t") || u.searchParams.get("start") || "";
  if (/^\d+$/.test(raw)) return Number(raw);
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(raw);
  return m ? Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0) : 0;
}

const DRIVE_ID = /^[\w-]{20,}$/;

/** drive.google.com/file/d/<ID>/view · /open?id=<ID> · /uc?id=<ID> · docs.google.com/file/d/<ID> -> ID */
export function driveIdOf(url) {
  const u = url instanceof URL ? url : toUrl(url);
  if (!u || !/^(drive|docs)\.google\.com$/i.test(u.hostname)) return null;
  const id = /\/file\/d\/([\w-]+)/.exec(u.pathname)?.[1] || (/^\/(open|uc)$/.test(u.pathname) ? u.searchParams.get("id") : null);
  return id && DRIVE_ID.test(id) ? id : null;
}

const FILE_EXT = /\.(mp4|m4v|webm|mkv|mov|ogv|ogg)$/i;
const HLS_EXT = /\.m3u8$/i;

/**
 * Nhan dien link -> { type, label, src?, embed?, id?, reason? }
 *   type: "youtube" | "drive" | "hls" | "file" | "unsupported" | "empty"
 */
export function analyzeUrl(input) {
  const raw = String(input || "").trim();
  if (!raw) return { type: "empty", label: "Chưa có link" };
  const u = toUrl(raw);
  if (!u || !/^https?:$/.test(u.protocol)) {
    return { type: "unsupported", label: "Link không hợp lệ", reason: "Hãy dán một đường dẫn đầy đủ bắt đầu bằng https://" };
  }

  const yt = youtubeIdOf(u);
  if (yt) {
    const start = startOf(u);
    const qs = new URLSearchParams({ autoplay: "1", rel: "0", modestbranding: "1", playsinline: "1", ...(start ? { start: String(start) } : {}) });
    return { type: "youtube", id: yt, label: "YouTube", embed: `https://www.youtube-nocookie.com/embed/${yt}?${qs}` };
  }

  if (/^(drive|docs)\.google\.com$/i.test(u.hostname)) {
    const id = driveIdOf(u);
    if (!id) {
      return {
        type: "unsupported", label: "Google Drive",
        reason: /\/folders\//.test(u.pathname) ? "Đây là link thư mục – hãy mở file video và dùng link “Chia sẻ” của chính file đó." : "Không tìm thấy ID file trong link Google Drive.",
      };
    }
    return { type: "drive", id, label: "Google Drive", embed: `https://drive.google.com/file/d/${id}/preview` };
  }

  // Tu day tro di trinh duyet tai THANG file -> CSP media-src chi cho https
  const path = decodeURIComponent(u.pathname);
  const isHls = HLS_EXT.test(path) || /(^|[?&])(format|type)=(m3u8|hls)/i.test(u.search);
  const isFile = FILE_EXT.test(path);
  const local = /^(localhost|127\.0\.0\.1)$/.test(u.hostname); // dev: http://localhost (CSP 'self')
  if ((isHls || isFile) && u.protocol !== "https:" && !local) {
    return { type: "unsupported", label: "Link http://", reason: "Trang chạy https nên chỉ phát được link video https:// (trình duyệt chặn nội dung http)." };
  }
  const name = path.split("/").pop() || u.hostname;
  if (isHls) return { type: "hls", src: u.href, label: "HLS · m3u8", name };
  if (isFile) {
    const ext = FILE_EXT.exec(path)[1].toLowerCase();
    return { type: "file", src: u.href, label: ext === "mkv" ? "MKV" : ext.toUpperCase(), name, ext };
  }
  return {
    type: "unsupported", label: "Không rõ định dạng",
    reason: "Hỗ trợ: YouTube, Google Drive, HLS (.m3u8) và file trực tiếp .mp4 / .webm / .mkv.",
  };
}

/** Nhan do phan giai tu kich thuoc khung hinh (doc theo canh ngan -> video doc cung dung). */
export function resolutionLabel(width, height) {
  const w = Number(width) || 0;
  const h = Number(height) || 0;
  if (!w || !h) return "";
  const short = Math.min(w, h);
  const long = Math.max(w, h);
  if (short >= 4320 || long >= 7680) return "8K";
  if (short >= 2160 || long >= 3840) return "4K";
  if (short >= 1440 || long >= 2560) return "1440p";
  if (short >= 1080 || long >= 1920) return "1080p";
  if (short >= 720 || long >= 1280) return "720p";
  if (short >= 480 || long >= 854) return "480p";
  if (short >= 360 || long >= 640) return "360p";
  if (short >= 240) return "240p";
  return `${short}p`;
}

/** 0:42 · 12:05 · 1:02:33 */
export function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const s = Math.floor(sec % 60);
  const m = Math.floor((sec / 60) % 60);
  const h = Math.floor(sec / 3600);
  const pad = (n) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
