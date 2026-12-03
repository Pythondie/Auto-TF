// Goi OpenRouter (chat completions) - CHI server. OPENROUTER_API_KEY khong bao gio roi khoi server
// (import "server-only" -> build loi neu file nay bi keo vao bundle client; CI con kiem "leak canary").
import "server-only";
import { siteOrigin } from "./site";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
export const DEFAULT_MODEL = "meta-llama/llama-3-8b-instruct:free";

export class AiError extends Error {
  constructor(message, code = "ai_error") {
    super(message);
    this.name = "AiError";
    this.code = code;
  }
}

const apiKey = () => String(process.env.OPENROUTER_API_KEY || "").replace(/\s+/g, "").replace(/^["']+|["']+$/g, "").replace(/^Bearer/i, "");

export const aiConfigured = () => Boolean(apiKey());

// Cho phep tro toi server gia lap khi chay thu cuc bo (khong ap dung tren production)
function endpoint() {
  const custom = String(process.env.OPENROUTER_API_URL || "").trim();
  if (custom && process.env.VERCEL_ENV !== "production") return custom;
  return OPENROUTER_URL;
}

/** Model: tham so > env rieng (vd. AFFILIATE_AI_MODEL) > OPENROUTER_MODEL > mac dinh. */
export function pickModel(...candidates) {
  for (const c of [...candidates, process.env.OPENROUTER_MODEL]) {
    const v = String(c || "").trim();
    if (v) return v;
  }
  return DEFAULT_MODEL;
}

/** Tra noi dung text cua model. Nem AiError (khong kem key / body nhay cam) khi that bai. */
export async function chat({ messages, model, temperature = 0.3, maxTokens = 400, timeoutMs = 15_000 }) {
  const key = apiKey();
  if (!key) throw new AiError("Chưa cấu hình OPENROUTER_API_KEY trên server", "ai_not_configured");
  let res;
  try {
    res = await fetch(endpoint(), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "HTTP-Referer": siteOrigin(),
        "X-Title": "Toc vinhuni WebOS",
      },
      body: JSON.stringify({ model: pickModel(model), messages, temperature, max_tokens: maxTokens }),
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
  } catch (err) {
    const timeout = err?.name === "TimeoutError" || err?.name === "AbortError";
    throw new AiError(timeout ? "AI phản hồi quá lâu" : "Không kết nối được dịch vụ AI", timeout ? "ai_timeout" : "ai_network");
  }
  if (!res.ok) {
    const code = res.status === 429 ? "ai_rate_limited" : res.status === 401 || res.status === 403 ? "ai_auth" : "ai_http";
    throw new AiError(res.status === 429 ? "AI đang quá tải (429)" : `Dịch vụ AI lỗi HTTP ${res.status}`, code);
  }
  const data = await res.json().catch(() => null);
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) throw new AiError("AI trả về nội dung rỗng", "ai_empty");
  return content;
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
