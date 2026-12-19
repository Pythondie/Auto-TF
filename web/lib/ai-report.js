// Bao cao noi dung do AI tao (Google Play - chinh sach "AI-Generated Content": app co noi dung AI phai cho nguoi dung
// bao cao / gan co noi dung xuc pham NGAY TRONG APP). Dung chung route /api/tarot (kind: "report") - khong ton them
// Serverless Function (Vercel Hobby toi da 12).
// Khong luu tren may chu: gui tin Telegram cho admin (TELEGRAM_BOT_TOKEN + ADMIN_CHAT_ID) + ghi log; khong kem IP / cookie.

export const REPORT_REASONS = Object.freeze({
  wrong: "Sai lệch / vô nghĩa",
  offensive: "Phản cảm / xúc phạm",
  harmful: "Nguy hiểm / có hại",
  other: "Khác",
});

// Loai noi dung AI duoc bao cao (khop reading-kind)
const SOURCES = new Set(["tarot", "iching", "dream", "match", "day", "write", "chat"]);
const CHANNELS = new Set(["web", "store", "tarot"]);

/** Bo ky tu dieu khien, gop khoang trang, cat do dai. */
function clean(v, max) {
  return String(v ?? "")
    .replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/** { kind: "report", reason, source?, note?, excerpt?, channel? } -> du lieu sach | null (khong hop le). */
export function parseReport(body) {
  if (!body || typeof body !== "object") return null;
  const reason = String(body.reason || "");
  if (!Object.hasOwn(REPORT_REASONS, reason)) return null;
  const source = SOURCES.has(body.source) ? body.source : "tarot";
  const channel = CHANNELS.has(body.channel) ? body.channel : "web";
  const note = clean(body.note, 300);
  const excerpt = clean(body.excerpt, 600);
  if (!excerpt) return null; // phai kem noi dung bi bao cao
  return { reason, source, channel, note, excerpt };
}

/** Tin Telegram (HTML) cho admin. esc = ham escape HTML (lib/telegram html). */
export function reportMessage(r, esc) {
  return [
    `🚩 <b>Báo cáo nội dung AI</b> · ${esc(r.source)} · kênh ${esc(r.channel)}`,
    `Lý do: <b>${esc(REPORT_REASONS[r.reason])}</b>`,
    r.note ? `Ghi chú: ${esc(r.note)}` : "",
    `Nội dung: <i>${esc(r.excerpt)}</i>`,
  ].filter(Boolean).join("\n");
}
