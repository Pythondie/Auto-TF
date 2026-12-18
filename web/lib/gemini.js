// Gemini API (Google AI Studio) - nhanh AI chinh, CHI server. Key: KEY1..KEY4 (xoay vong / du phong trong lib/ai.js).
//
//  - Endpoint chuan: POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent
//    Key gui qua header x-goog-api-key (KHONG dat trong query ?key= -> khong lot vao log URL / thong bao loi).
//  - Model mac dinh dung alias "-latest" cua Google (hot-swap moi ban phat hanh, bao truoc 2 tuan) -> khong 404 khi
//    model co dinh bi tat (vd. gemini-2.0-flash da shut down). Ghi de: GEMINI_MODEL (+ GEMINI_FALLBACK_MODELS).
//  - GEMINI_API_URL (tuy chon): nhan base ".../v1beta", ".../v1beta/models" hoac ca URL ...:generateContent.
import "server-only";
import { AiError, cleanKey, clip, readError } from "./ai-core";

export const GEMINI_KEY_NAMES = Object.freeze(["KEY1", "KEY2", "KEY3", "KEY4"]);
export const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";
export const GEMINI_DEFAULT_MODELS = Object.freeze(["gemini-flash-lite-latest", "gemini-flash-latest"]);
// Model Google da tat (goi -> 404): cau hinh cu tro toi -> bo qua, khong ton luot goi
export const GEMINI_RETIRED = Object.freeze(["gemini-2.0-flash", "gemini-2.0-flash-lite", "gemini-1.5-flash", "gemini-1.5-pro", "gemini-pro", "gemini-3.1-flash-lite-preview", "gemini-3-pro-preview"]);

/** Key Gemini da cau hinh theo thu tu KEY1 -> KEY4: [{ name, value }] (bo trong, bo key trung gia tri). */
export function geminiKeys(env = process.env) {
  const seen = new Set();
  const out = [];
  for (const name of GEMINI_KEY_NAMES) {
    const value = cleanKey(env[name]);
    if (!value || seen.has(value)) continue;
    seen.add(value);
    out.push({ name, value });
  }
  return out;
}

// ---------------------------------------------------------------------------- endpoint + model
const LOOPBACK = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/i;

/**
 * Chuan hoa model Gemini: "models/gemini-x", "  'gemini-x' ", URL AI Studio "...?model=gemini-x" -> "gemini-x".
 * Sai dinh dang -> "".
 */
export function normalizeGeminiModel(raw) {
  let s = String(raw ?? "").trim().replace(/^["']+|["']+$/g, "");
  const fromQuery = /[?&]model=([\w.-]+)/.exec(s);
  if (fromQuery) s = fromQuery[1];
  s = s.replace(/^https?:\/\/[^/]+\/.*?models\//i, "").replace(/^models\//i, "").replace(/:(generateContent|streamGenerateContent)$/i, "").replace(/[/?#].*$/, "");
  return /^[a-z0-9][\w.-]{2,80}$/i.test(s) ? s : "";
}

/**
 * URL generateContent cho 1 model. raw (GEMINI_API_URL) rong -> mac dinh v1beta.
 * Nhan base ".../v1beta" | ".../v1beta/" | ".../v1beta/models" | ".../models/{x}:generateContent" (thay {x} = model).
 * Tra { url, error }.
 */
export function geminiEndpoint(model, raw = "", { production = process.env.VERCEL_ENV === "production" } = {}) {
  const m = normalizeGeminiModel(model);
  if (!m) return { url: null, error: "model sai định dạng" };
  const input = String(raw ?? "").trim().replace(/^["']+|["']+$/g, "") || GEMINI_BASE;
  let u;
  try {
    u = new URL(input);
  } catch {
    return { url: null, error: "không phải URL hợp lệ" };
  }
  const loopback = LOOPBACK.test(u.hostname);
  if (u.protocol !== "https:" && !(u.protocol === "http:" && loopback && !production)) return { url: null, error: "phải dùng https://" };
  if (u.username || u.password) return { url: null, error: "không được chứa tài khoản / mật khẩu" };
  if (loopback && production) return { url: null, error: "không dùng địa chỉ nội bộ trên production" };
  let path = u.pathname.replace(/\/{2,}/g, "/").replace(/\/+$/, "");
  path = path.replace(/\/models\/[^/]*$/, "").replace(/\/models$/, ""); // bo phan model / :generateContent co san
  if (!/\/v1(beta|alpha)?\d*$/.test(path)) path += "/v1beta";
  return { url: `${u.protocol}//${u.host}${path}/models/${encodeURIComponent(m)}:generateContent`, error: null };
}

const split = (v) => String(v || "").split(/[,\n;]+/).map((x) => x.trim()).filter(Boolean);

/** Chuoi model Gemini: GEMINI_MODEL > GEMINI_FALLBACK_MODELS > alias -latest mac dinh. { models, issues } */
export function geminiModelChain(env = process.env) {
  const issues = [];
  const out = [];
  for (const [name, raw] of [["GEMINI_MODEL", env.GEMINI_MODEL], ...split(env.GEMINI_FALLBACK_MODELS).map((v) => ["GEMINI_FALLBACK_MODELS", v]), ...GEMINI_DEFAULT_MODELS.map((v) => ["", v])]) {
    if (!String(raw ?? "").trim()) continue;
    const m = normalizeGeminiModel(raw);
    if (!m) {
      issues.push(`${name} sai định dạng (vd. gemini-flash-latest) – bị bỏ qua.`);
      continue;
    }
    if (GEMINI_RETIRED.includes(m)) {
      issues.push(`${name} = ${m} đã bị Google tắt (gọi sẽ 404) – bị bỏ qua, dùng ${GEMINI_DEFAULT_MODELS[0]}.`);
      continue;
    }
    if (!out.includes(m)) out.push(m);
  }
  return { models: out, issues };
}

// ---------------------------------------------------------------------------- loi
const MODEL_MSG = /model|not found for api version|is not supported for generatecontent/i;
const KEY_MSG = /api key|api_key|credential|permission|unregistered callers/i;

/**
 * Phan loai loi Gemini -> { code, nextKey }. nextKey = thu key ke tiep co the giup (404 / 429 / 401 / 403 / 5xx /
 * key sai dang 400 API_KEY_INVALID). Loi 400 khac (yeu cau sai, bi chan) -> sang OpenRouter luon.
 */
export function classifyGeminiError(status, { message = "", status: gStatus = "", reason = "", json = false } = {}) {
  if (status === 401 || status === 403 || (status === 400 && (reason === "API_KEY_INVALID" || KEY_MSG.test(message)))) {
    return { code: "ai_auth", nextKey: true };
  }
  if (status === 429 || gStatus === "RESOURCE_EXHAUSTED") return { code: "ai_rate_limited", nextKey: true };
  if (status === 404) return { code: json && MODEL_MSG.test(message) ? "ai_model_not_found" : "ai_endpoint_not_found", nextKey: true };
  if (status >= 500) return { code: "ai_upstream", nextKey: true };
  return { code: "ai_bad_request", nextKey: false };
}

// ---------------------------------------------------------------------------- goi
const DATA_URL_RE = /^data:([\w.+-]+\/[\w.+-]+);base64,([A-Za-z0-9+/=]+)$/;

/**
 * content kieu OpenAI -> parts Gemini. Chuoi -> 1 phan text; mang (da phuong tien) -> text / image_url (data URL) /
 * file (file_data data URL, vd. PDF) -> inline_data. Phan khong hop le bi bo.
 */
export function toGeminiParts(content) {
  if (!Array.isArray(content)) return [{ text: String(content ?? "") }];
  const parts = [];
  for (const c of content) {
    if (c?.type === "text" && typeof c.text === "string") parts.push({ text: c.text });
    const url = c?.type === "image_url" ? c.image_url?.url : c?.type === "file" ? c.file?.file_data : null;
    const m = typeof url === "string" ? DATA_URL_RE.exec(url) : null;
    if (m) parts.push({ inline_data: { mime_type: m[1], data: m[2] } });
  }
  return parts.length ? parts : [{ text: "" }];
}

/** messages kieu OpenAI ({role, content}) -> systemInstruction + contents cua Gemini. */
export function toGeminiBody(messages, { temperature, maxTokens, json, search = false }) {
  const system = messages.filter((m) => m.role === "system").map((m) => String(m.content)).join("\n\n");
  const contents = messages.filter((m) => m.role !== "system").map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: toGeminiParts(m.content) }));
  return {
    ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
    contents,
    generationConfig: {
      temperature,
      // Model Gemini moi co "suy nghi" tinh vao gioi han dau ra -> chua du cho JSON
      maxOutputTokens: Math.max(maxTokens, 2_048),
      // Google Search grounding khong dung chung voi responseMimeType JSON -> bo JSON mode khi search
      ...(json && !search ? { responseMimeType: "application/json" } : {}),
    },
    // search: Gemini tu tra Google (grounding) -> thong tin thoi gian thuc (vd. trend / tu long moi)
    ...(search ? { tools: [{ google_search: {} }] } : {}),
  };
}

/**
 * 1 lan goi Gemini voi 1 key + 1 model. Tra { content, model }. Nem AiError { code, status, nextKey }.
 * @param {{ key: {name, value}, model: string, messages: object[], temperature?: number, maxTokens?: number,
 *   json?: boolean, timeoutMs: number, fetchImpl?: typeof fetch }} opts
 */
export async function callGemini({ key, model, messages, temperature = 0.3, maxTokens = 400, json = false, search = false, timeoutMs, fetchImpl = fetch }) {
  const ep = geminiEndpoint(model, process.env.GEMINI_API_URL);
  if (ep.error) throw Object.assign(new AiError(`GEMINI_API_URL ${ep.error}`, "ai_endpoint_not_found"), { nextKey: false });
  let res;
  try {
    res = await fetchImpl(ep.url, {
      method: "POST",
      headers: { "x-goog-api-key": key.value, "Content-Type": "application/json" },
      body: JSON.stringify(toGeminiBody(messages, { temperature, maxTokens, json, search })),
      signal: AbortSignal.timeout(timeoutMs),
      redirect: "error",
      cache: "no-store",
    });
  } catch (err) {
    const timeout = err?.name === "TimeoutError" || err?.name === "AbortError";
    throw Object.assign(new AiError(timeout ? "Gemini phản hồi quá lâu" : "Không kết nối được Gemini", timeout ? "ai_timeout" : "ai_network"), { nextKey: true });
  }
  if (!res.ok) {
    const detail = await readError(res, [key.value]);
    const { code, nextKey } = classifyGeminiError(res.status, detail);
    throw Object.assign(new AiError(`Gemini HTTP ${res.status}${detail.status ? ` ${detail.status}` : ""}`, code, { status: res.status }), { nextKey });
  }
  const data = await res.json().catch(() => null);
  if (data?.promptFeedback?.blockReason) {
    throw Object.assign(new AiError(`Gemini chặn nội dung (${clip(data.promptFeedback.blockReason, 40)})`, "ai_blocked", { status: res.status }), { nextKey: false });
  }
  const parts = data?.candidates?.[0]?.content?.parts || [];
  const content = parts.filter((p) => !p?.thought && typeof p?.text === "string").map((p) => p.text).join("");
  if (!content.trim()) throw Object.assign(new AiError("Gemini trả về nội dung rỗng", "ai_empty", { status: res.status }), { nextKey: true });
  return { content, model: typeof data?.modelVersion === "string" ? clip(data.modelVersion, 80) : normalizeGeminiModel(model) };
}
