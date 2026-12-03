// Thanh phan dung chung cua lop AI phia server (Gemini + OpenRouter). CHI server.
import "server-only";

export class AiError extends Error {
  /**
   * @param {string} message thong bao ngan (tieng Viet, khong chua key)
   * @param {string} code ai_not_configured | ai_auth | ai_credit | ai_rate_limited | ai_model_not_found |
   *   ai_endpoint_not_found | ai_upstream | ai_timeout | ai_network | ai_empty | ai_blocked | ai_bad_request | ai_http
   * @param {{ hint?: string, status?: number, attempts?: object[] }} extra
   */
  constructor(message, code = "ai_error", { hint = "", status = 0, attempts = [] } = {}) {
    super(message);
    this.name = "AiError";
    this.code = code;
    this.hint = hint; // goi y cau hinh cho admin - chi ten bien / trang thai, KHONG BAO GIO gia tri key
    this.status = status;
    this.attempts = attempts; // [{ provider, key (ten bien), model, status, code }]
  }
}

/** Bo khoang trang / dau nhay / tien to "Bearer" thua trong gia tri key dan tu dashboard. */
export const cleanKey = (raw) => String(raw ?? "").replace(/\s+/g, "").replace(/^["']+|["']+$/g, "").replace(/^Bearer/i, "");

export const clip = (s, n) => String(s || "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);

// Moi chuoi trong giong key (Gemini AIza..., OpenRouter sk-or-..., sk-...) -> *** (phong khi nha cung cap phan hoi lai key)
const KEYISH = /\b(?:AIza[\w-]{10,}|sk-or-[\w-]{6,}|sk-[\w-]{16,})/g;
export function redact(text, keys = []) {
  let s = String(text || "");
  for (const k of keys) if (k && k.length >= 8) s = s.split(k).join("***");
  return s.replace(KEYISH, "***");
}

/** Doc body loi (<= 2KB): { message, status (vd. RESOURCE_EXHAUSTED), reason (vd. API_KEY_INVALID), json }. Da che key. */
export async function readError(res, keys = []) {
  let text = "";
  try {
    text = (await res.text()).slice(0, 2_000);
  } catch { /* bo qua */ }
  let message = "";
  let status = "";
  let reason = "";
  let json = false;
  try {
    const d = JSON.parse(text);
    json = true;
    const e = Array.isArray(d) ? d[0]?.error : d?.error;
    message = typeof e === "string" ? e : e?.message || d?.message || "";
    status = typeof e?.status === "string" ? e.status : "";
    reason = [].concat(e?.details || []).map((x) => x?.reason).find((r) => typeof r === "string") || "";
  } catch { /* khong phai JSON (trang HTML 404 cua proxy / sai duong dan) */ }
  return { message: clip(redact(message, keys), 160), status: clip(status, 40), reason: clip(reason, 40), json };
}

/** Lay doi tuong JSON dau tien trong noi dung model (hay boc trong ```json``` / them loi dan). null neu khong co. */
export function parseJsonObject(content) {
  const text = String(content || "");
  const start = text.indexOf("{");
  if (start < 0) return null;
  // Quet can bang ngoac (bo qua ngoac trong chuoi) -> lay dung doi tuong dau tien
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === "\"") inStr = false;
    } else if (ch === "\"") inStr = true;
    else if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        try {
          const v = JSON.parse(text.slice(start, i + 1));
          return v && typeof v === "object" && !Array.isArray(v) ? v : null;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}
