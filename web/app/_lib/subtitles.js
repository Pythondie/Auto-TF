// Phu de cho <VideoPlayer />: doc file .srt / .vtt ngay tren trinh duyet (FileReader), doi SRT -> WebVTT,
// tao blob: URL de nap vao <track>. Khong gui file len server.

const TIME_RE = /(\d{1,2}:)?(\d{1,2}):(\d{1,2})[,.](\d{1,3})/g;

function fixTime(match, h, m, s, ms) {
  const hh = String(h ? parseInt(h, 10) : 0).padStart(2, "0");
  return `${hh}:${m.padStart(2, "0")}:${s.padStart(2, "0")}.${ms.padEnd(3, "0").slice(0, 3)}`;
}

/** Noi dung da la WebVTT? (dong dau "WEBVTT", co the co BOM) */
export const isVtt = (text) => /^\uFEFF?WEBVTT(?:[ \t].*)?(?:\r?\n|$)/.test(String(text || ""));

/**
 * SRT -> WebVTT. Xu ly: BOM, CRLF, so thu tu, dau phay mili-giay, gio 1 chu so, the ASS {\an8},
 * khoi trong / thua dong trang. Giu the <i> <b> <u> (WebVTT ho tro).
 */
export function srtToVtt(srt) {
  const text = String(srt || "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
  const blocks = text.split(/\n{2,}/);
  const cues = [];
  for (const block of blocks) {
    const lines = block.split("\n").filter((l) => l.trim() !== "");
    const at = lines.findIndex((l) => l.includes("-->"));
    if (at < 0) continue;
    const timing = lines[at].replace(TIME_RE, fixTime).replace(/\s*-->\s*/, " --> ");
    if (!/^\d{2}:\d{2}:\d{2}\.\d{3} --> \d{2}:\d{2}:\d{2}\.\d{3}/.test(timing)) continue;
    const body = lines.slice(at + 1)
      .map((l) => l.replace(/\{\\[^}]*\}/g, "").replace(/<\/?font[^>]*>/gi, ""))
      .join("\n")
      .trim();
    if (body) cues.push(`${timing}\n${body}`);
  }
  return `WEBVTT\n\n${cues.join("\n\n")}\n`;
}

/** Bat ky noi dung phu de nao -> WebVTT (VTT giu nguyen, SRT doi sang). */
export function toVtt(text) {
  const t = String(text || "");
  if (isVtt(t)) return t.replace(/^\uFEFF/, "");
  const vtt = srtToVtt(t);
  if (vtt === "WEBVTT\n\n\n") throw new Error("Không đọc được phụ đề (cần định dạng .srt hoặc .vtt)");
  return vtt;
}

/** Giai ma byte phu de: UTF-8 (chuan) -> UTF-16 (co BOM) -> Windows-1258 (phu de tieng Viet cu). */
export function decodeSubtitle(buffer) {
  const bytes = new Uint8Array(buffer);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    try {
      return new TextDecoder("windows-1258").decode(bytes);
    } catch {
      return new TextDecoder("utf-8").decode(bytes);
    }
  }
}

const MAX_SUB_BYTES = 2 * 1024 * 1024;

/** Doc file .srt / .vtt nguoi dung chon bang FileReader -> chuoi WebVTT. */
export function readSubtitleFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error("Chưa chọn file"));
    if (file.size > MAX_SUB_BYTES) return reject(new Error("File phụ đề quá lớn (tối đa 2 MB)"));
    if (!/\.(srt|vtt)$/i.test(file.name)) return reject(new Error("Chỉ nhận file .srt hoặc .vtt"));
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Không đọc được file"));
    reader.onload = () => {
      try {
        resolve(toVtt(decodeSubtitle(reader.result)));
      } catch (err) {
        reject(err);
      }
    };
    reader.readAsArrayBuffer(file);
  });
}

/** Tai phu de tu link https (can CORS) -> WebVTT. Link .srt cung duoc doi ngay tren trinh duyet. */
export async function fetchSubtitle(url) {
  let res;
  try {
    res = await fetch(url, { cache: "force-cache", signal: AbortSignal.timeout(10_000) });
  } catch {
    throw new Error("Không tải được phụ đề (máy chủ chặn CORS hoặc mất mạng) – hãy tải file về rồi chọn từ máy");
  }
  if (!res.ok) throw new Error(`Không tải được phụ đề (HTTP ${res.status})`);
  const buf = await res.arrayBuffer();
  if (buf.byteLength > MAX_SUB_BYTES) throw new Error("File phụ đề quá lớn (tối đa 2 MB)");
  return toVtt(decodeSubtitle(buf));
}

/** WebVTT -> blob: URL cho <track src> (CSP media-src cho phep blob:). Nho goi URL.revokeObjectURL khi bo. */
export const vttBlobUrl = (vtt) => URL.createObjectURL(new Blob([vtt], { type: "text/vtt" }));
