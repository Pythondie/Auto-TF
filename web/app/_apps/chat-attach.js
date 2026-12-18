// Dinh kem cho Chat AI (CHI trinh duyet, 0 thu vien): anh -> nen JPEG (canh dai toi da 1600 px) bang canvas,
// PDF -> base64 (toi da ~2 MB), tep chu (txt / md / csv / json / code…) -> doc chu (toi da 30.000 ky tu).
// Word / Excel / PowerPoint chua doc duoc -> bao nguoi dung luu thanh PDF.

export const MAX_IMAGES = 4;
export const MAX_TEXTS = 3;
const MAX_IMAGE_CHARS = 1_350_000; // khop ATTACH_LIMITS.imageChars phia server (chua le)
const MAX_PDF_BYTES = 2_000_000;
const MAX_TEXT_BYTES = 1_000_000;
const MAX_TEXT_CHARS = 30_000;
/** Tong ky tu cac tep chu / tin nhan (khop ATTACH_LIMITS.textChars phia server). */
export const MAX_TEXT_TOTAL = MAX_TEXT_CHARS;
const MAX_IMAGE_BYTES = 40_000_000; // tep anh goc > 40 MB -> tu choi truoc khi giai ma (tranh treo / tran bo nho tab)
const MAX_PIXELS = 60_000_000; // anh > 60 MP (vd. anh "bom giai nen") -> tu choi
const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|jsonl|xml|html?|css|scss|js|jsx|mjs|cjs|ts|tsx|py|java|kt|c|h|cc|cpp|hpp|cs|go|rs|rb|php|swift|dart|lua|sql|sh|bash|ps1|bat|ya?ml|toml|ini|env|log|srt|vtt|tex|r)$/i;
const OFFICE_EXT = /\.(docx?|xlsx?|pptx?|odt|ods|odp|rtf|pages|numbers|key)$/i;

/** Chap nhan cho <input type=file accept> */
export const ACCEPT = "image/*,application/pdf,.pdf,text/*,.md,.csv,.tsv,.json,.jsonl,.xml,.html,.css,.js,.jsx,.mjs,.ts,.tsx,.py,.java,.kt,.c,.h,.cpp,.cs,.go,.rs,.rb,.php,.swift,.dart,.sql,.sh,.yml,.yaml,.toml,.ini,.log,.srt,.vtt";

const readAs = (file, how) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = () => reject(new Error("Không đọc được tệp"));
  if (how === "url") r.readAsDataURL(file);
  else r.readAsText(file);
});

async function loadBitmap(file) {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file);
    } catch { /* trinh duyet khong giai ma duoc (vd. HEIC tren Chrome) -> thu <img> */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Anh -> { mime: "image/jpeg", data (base64), preview (data URL) }. Nen dan neu van qua lon. */
async function compressImage(file) {
  if (file.size > MAX_IMAGE_BYTES) throw new Error(`Ảnh "${file.name}" lớn quá – tối đa 40 MB`);
  let bmp;
  try {
    bmp = await loadBitmap(file);
  } catch {
    throw new Error(`Không mở được ảnh "${file.name}" – thử ảnh JPG / PNG khác`);
  }
  const w0 = bmp.width || bmp.naturalWidth;
  const h0 = bmp.height || bmp.naturalHeight;
  if (!w0 || !h0) throw new Error(`Ảnh "${file.name}" bị lỗi`);
  if (w0 * h0 > MAX_PIXELS) {
    bmp.close?.();
    throw new Error(`Ảnh "${file.name}" có độ phân giải quá lớn`);
  }
  for (const [side, q] of [[1600, 0.82], [1280, 0.75], [1024, 0.7], [800, 0.65]]) {
    const scale = Math.min(1, side / Math.max(w0, h0));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w0 * scale));
    canvas.height = Math.max(1, Math.round(h0 * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) continue; // het bo nho canvas -> thu kich thuoc nho hon
    ctx.fillStyle = "#fff"; // anh PNG trong suot -> nen trang (JPEG khong co kenh alpha)
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL("image/jpeg", q);
    const data = url.slice(url.indexOf(",") + 1);
    if (data.length <= MAX_IMAGE_CHARS) {
      bmp.close?.();
      return { mime: "image/jpeg", data, preview: url };
    }
  }
  bmp.close?.();
  throw new Error(`Ảnh "${file.name}" quá lớn`);
}

/**
 * File -> dinh kem: { kind: "image", name, mime, data, preview } | { kind: "pdf", name, data } | { kind: "text", name, text }.
 * Nem Error (thong bao tieng Viet) khi khong ho tro / qua lon.
 */
export async function readAttachment(file) {
  const name = String(file?.name || "tep").slice(0, 80);
  const type = String(file?.type || "");
  if (type.startsWith("image/")) return { kind: "image", name, ...(await compressImage(file)) };
  if (type === "application/pdf" || /\.pdf$/i.test(name)) {
    if (file.size > MAX_PDF_BYTES) throw new Error(`PDF "${name}" lớn quá – tối đa 2 MB`);
    const url = String(await readAs(file, "url"));
    return { kind: "pdf", name, data: url.slice(url.indexOf(",") + 1) };
  }
  if (OFFICE_EXT.test(name)) throw new Error(`Chưa đọc được tệp Word / Excel / PowerPoint – lưu "${name}" thành PDF rồi gửi lại`);
  if (type.startsWith("text/") || type === "application/json" || type === "application/xml" || TEXT_EXT.test(name)) {
    if (file.size > MAX_TEXT_BYTES) throw new Error(`Tệp "${name}" lớn quá – tối đa 1 MB`);
    const text = String(await readAs(file, "text"));
    if (/\u0000/.test(text.slice(0, 2000))) throw new Error(`"${name}" không phải tệp chữ`);
    return { kind: "text", name, text: text.slice(0, MAX_TEXT_CHARS), cut: text.length > MAX_TEXT_CHARS };
  }
  throw new Error(`Chưa hỗ trợ loại tệp "${name}" – gửi ảnh, PDF hoặc tệp chữ (txt, csv, code…)`);
}

/** Danh sach dinh kem -> body.attachments gui server. */
export function toPayload(list) {
  const images = list.filter((a) => a.kind === "image").map(({ mime, data }) => ({ mime, data }));
  const pdf = list.find((a) => a.kind === "pdf");
  const texts = list.filter((a) => a.kind === "text").map(({ name, text }) => ({ name, text }));
  return { images, ...(pdf ? { pdf: { name: pdf.name, data: pdf.data } } : {}), texts };
}
