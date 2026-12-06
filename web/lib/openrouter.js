// OpenRouter (chat completions, API tuong thich OpenAI) - nhanh AI DU PHONG sau Gemini KEY1..KEY4 (xem lib/ai.js). CHI server. OPENROUTER_API_KEY khong bao gio roi khoi server
// (import "server-only" -> build loi neu file nay bi keo vao bundle client; CI con kiem "leak canary").
//
// Bien moi truong (deu tuy chon tru key):
//   OPENROUTER_API_KEY         key (GitHub Secrets -> deploy). Thieu -> tinh nang AI tu tat, dung goi y co ban.
//   OPENROUTER_MODEL           model chinh (GitHub var). Rieng tung tinh nang: AFFILIATE_AI_MODEL (truyen qua `model`).
//   OPENROUTER_FALLBACK_MODELS danh sach model du phong, ngan cach dau phay.
//   OPENROUTER_API_URL         endpoint khac (vd. proxy / server gia lap). Nhan ca base ".../api/v1" lan ".../chat/completions".
//
// Chuoi model: tham so `model` > OPENROUTER_MODEL > OPENROUTER_FALLBACK_MODELS > "openrouter/free" (router cua OpenRouter
// tu chon 1 model mien phi DANG HOAT DONG -> khong "chet" khi 1 model free bi go nhu meta-llama/llama-3-8b-instruct:free).
// Model tra 404 / 410 / "not a valid model" (hoac 429 / 5xx / noi dung rong) -> thu model ke tiep trong cung ngan sach
// thoi gian. Sai duong dan API (404 khong phai loi model) / sai key -> dung ngay, tra goi y cau hinh cho admin.
import "server-only";
import { AiError, cleanKey, clip, parseJsonObject, readError } from "./ai-core";
import { siteOrigin } from "./site";

export { AiError, parseJsonObject };

export const DEFAULT_BASE = "https://openrouter.ai/api/v1";
const CHAT_PATH = "/chat/completions";
export const DEFAULT_MODEL = "openrouter/free";
// Model mien phi da bi OpenRouter go (endpoints = []) - cau hinh cu tro toi -> bo qua thang, khong ton 1 luot goi
export const RETIRED_MODELS = Object.freeze(["meta-llama/llama-3-8b-instruct:free"]);
const MAX_ATTEMPTS = 4;
const MIN_ATTEMPT_MS = 2_500;

const apiKey = () => cleanKey(process.env.OPENROUTER_API_KEY);

export const openrouterConfigured = () => Boolean(apiKey());

// ---------------------------------------------------------------------------- endpoint
const isProd = () => process.env.VERCEL_ENV === "production";
const LOOPBACK = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/i;

/**
 * Chuan hoa URL endpoint chat completions. Nhan:
 *   ""                                         -> https://openrouter.ai/api/v1/chat/completions
 *   https://openrouter.ai | .../api | .../api/v1 | .../api/v1/ -> them phan con thieu
 *   .../v1/chat/completions(/chat/completions)  -> giu 1 lan; ".../v1/v1" -> gop
 *   host khac khong co /v1 (proxy OpenAI-compatible)  -> them /v1/chat/completions
 * Tra { url, error }: error khi khong phai URL / khong https (http chi cho loopback ngoai production) / co user:pass.
 */
export function normalizeEndpoint(raw, { production = isProd() } = {}) {
  const input = String(raw ?? "").trim().replace(/^["']+|["']+$/g, "");
  if (!input) return { url: `${DEFAULT_BASE}${CHAT_PATH}`, error: null };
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
  while (path.endsWith(`${CHAT_PATH}${CHAT_PATH}`)) path = path.slice(0, -CHAT_PATH.length);
  path = path.replace(/(\/v1)+(?=\/|$)/g, "/v1").replace(/\/completions\/completions$/, "/completions");
  if (!path.endsWith(CHAT_PATH)) {
    if (/\/chat$/.test(path)) path += "/completions";
    else if (/\/v1$/.test(path)) path += CHAT_PATH;
    else if (u.hostname === "openrouter.ai") path = `/api/v1${CHAT_PATH}`;
    else path += `/v1${CHAT_PATH}`;
  }
  if (u.hostname === "openrouter.ai" && !path.startsWith("/api/")) path = `/api${path}`;
  return { url: `${u.protocol}//${u.host}${path}`, error: null };
}

function endpointInfo() {
  const raw = String(process.env.OPENROUTER_API_URL || "").trim();
  if (!raw) return { url: normalizeEndpoint("").url, source: "default", issue: null };
  const r = normalizeEndpoint(raw);
  if (r.error) return { url: normalizeEndpoint("").url, source: "default", issue: `OPENROUTER_API_URL ${r.error} – đang dùng mặc định ${DEFAULT_BASE}.` };
  return { url: r.url, source: "OPENROUTER_API_URL", issue: null };
}

// ---------------------------------------------------------------------------- model
const MODEL_RE = /^[a-z0-9~][\w.~-]*\/[\w.:~-]+$/i;
/** "  'https://openrouter.ai/meta-llama/x:free' " -> "meta-llama/x:free"; sai dinh dang -> "". */
export function normalizeModel(raw) {
  const s = String(raw ?? "").trim().replace(/^["']+|["']+$/g, "")
    .replace(/^https?:\/\/(?:www\.)?openrouter\.ai\/(?:models\/)?/i, "")
    .replace(/[?#].*$/, "").replace(/\/+$/, "");
  return s.length <= 120 && MODEL_RE.test(s) ? s : "";
}

const splitModels = (v) => String(v || "").split(/[,\n;]+/).map((x) => x.trim()).filter(Boolean);

/**
 * Chuoi model se thu (khong trung, bo model da bi go, toi da MAX_ATTEMPTS) + van de cau hinh (tieng Viet).
 * @param {...string} preferred model rieng cua tinh nang (vd. AFFILIATE_AI_MODEL)
 */
export function modelChain(...preferred) {
  const issues = [];
  const out = [];
  const sources = [
    ...preferred.flat().map((v) => ["model", v]),
    ["OPENROUTER_MODEL", process.env.OPENROUTER_MODEL],
    ...splitModels(process.env.OPENROUTER_FALLBACK_MODELS).map((v) => ["OPENROUTER_FALLBACK_MODELS", v]),
  ];
  for (const [name, raw] of sources) {
    if (!String(raw ?? "").trim()) continue;
    const m = normalizeModel(raw);
    if (!m) {
      issues.push(`${name === "model" ? "Model riêng (AFFILIATE_AI_MODEL)" : name} sai định dạng (cần dạng nhà-cung-cấp/tên-model) – bị bỏ qua.`);
      continue;
    }
    if (RETIRED_MODELS.includes(m)) {
      issues.push(`${name === "model" ? "AFFILIATE_AI_MODEL" : name} = ${m} đã bị OpenRouter gỡ – bị bỏ qua, hãy đổi sang model khác (vd. ${DEFAULT_MODEL}).`);
      continue;
    }
    if (!out.includes(m)) out.push(m);
  }
  if (!out.includes(DEFAULT_MODEL)) out.push(DEFAULT_MODEL);
  return { models: out.slice(0, MAX_ATTEMPTS), issues };
}

/** Model dau tien se dung (giu tuong thich). */
export const pickModel = (...candidates) => modelChain(...candidates).models[0];

/** Chan doan cau hinh OpenRouter - KHONG BAO GIO chua key (chi co / khong, dung dinh dang hay khong). */
export function openrouterDiagnostics(...preferred) {
  const key = apiKey();
  const ep = endpointInfo();
  const { models, issues } = modelChain(...preferred);
  const all = [];
  if (key && !/^sk-or-/i.test(key) && ep.source === "default") all.push("OPENROUTER_API_KEY không giống key OpenRouter (thường bắt đầu bằng sk-or-) – kiểm tra lại secret.");
  if (ep.issue) all.push(ep.issue);
  all.push(...issues);
  const u = new URL(ep.url);
  return { configured: Boolean(key), endpoint: `${u.host}${u.pathname}`, endpointSource: ep.source, models, issues: all };
}

// ---------------------------------------------------------------------------- loi
const MODEL_MSG = /model|no endpoints|not a valid|does not exist|deprecated|unavailable|not found for/i;

/**
 * Phan loai phan hoi loi: { code, retry } - retry = thu model ke tiep co the giup.
 * 404/410 cua OpenRouter cho model bi go tra JSON {"error":{"message":"No endpoints found for X."}}; 404 khac (HTML,
 * "Not Found") = sai DUONG DAN -> doi model khong giup.
 */
export function classifyError(status, { message = "", json = false } = {}) {
  if (status === 401 || status === 403) return { code: "ai_auth", retry: false };
  if (status === 402) return { code: "ai_credit", retry: false };
  if (status === 404 || status === 410) {
    return json && MODEL_MSG.test(message) ? { code: "ai_model_not_found", retry: true } : { code: "ai_endpoint_not_found", retry: false };
  }
  if (status === 400 && MODEL_MSG.test(message) && /model/i.test(message)) return { code: "ai_model_not_found", retry: true };
  if (status === 429) return { code: "ai_rate_limited", retry: true };
  if (status >= 500) return { code: "ai_upstream", retry: true };
  return { code: "ai_http", retry: false };
}

function hintFor(code, { attempts, endpoint, endpointSource }) {
  const tried = [...new Set(attempts.map((a) => a.model))].join(", ");
  switch (code) {
    case "ai_not_configured":
      return "Thêm secret OPENROUTER_API_KEY (GitHub Secrets → workflow deploy) – key miễn phí tại openrouter.ai/keys.";
    case "ai_auth":
      return "OPENROUTER_API_KEY sai / hết hạn / bị thu hồi – tạo key mới tại openrouter.ai/keys và cập nhật secret.";
    case "ai_credit":
      return "Tài khoản OpenRouter hết credit (HTTP 402) – nạp thêm hoặc dùng model miễn phí (OPENROUTER_MODEL=openrouter/free).";
    case "ai_endpoint_not_found":
      return endpointSource === "OPENROUTER_API_URL"
        ? `Sai đường dẫn API: OPENROUTER_API_URL đang trỏ tới ${endpoint} – dùng dạng https://openrouter.ai/api/v1 (hoặc …/v1/chat/completions), hoặc bỏ trống để dùng mặc định.`
        : `Endpoint ${endpoint} trả 404 – kiểm tra kết nối tới OpenRouter.`;
    case "ai_model_not_found":
      return `Model không tồn tại / đã ngừng trên OpenRouter (đã thử: ${tried}). Đặt OPENROUTER_MODEL (hoặc AFFILIATE_AI_MODEL) thành model còn hoạt động, ví dụ ${DEFAULT_MODEL}; có thể thêm OPENROUTER_FALLBACK_MODELS.`;
    case "ai_rate_limited":
      return `Các model đều đang quá tải / giới hạn lượt (đã thử: ${tried}) – thử lại sau ít phút hoặc thêm OPENROUTER_FALLBACK_MODELS.`;
    default:
      return "";
  }
}

const MESSAGES = {
  ai_auth: (s) => `AI từ chối key (HTTP ${s})`,
  ai_credit: () => "AI hết credit (HTTP 402)",
  ai_endpoint_not_found: () => "Sai đường dẫn API AI (HTTP 404)",
  ai_model_not_found: (s) => `Model AI không tồn tại / đã ngừng (HTTP ${s})`,
  ai_rate_limited: () => "AI đang quá tải (429)",
  ai_upstream: (s) => `Dịch vụ AI lỗi tạm thời (HTTP ${s})`,
  ai_http: (s) => `Dịch vụ AI lỗi HTTP ${s}`,
};

// ---------------------------------------------------------------------------- goi
/**
 * Goi chat completions, tu thu model du phong. Tra { content, model, attempts }.
 * Nem AiError { code, hint, attempts } (khong kem key / body nhay cam) khi that bai.
 * @param {{ messages: object[], model?: string|string[], temperature?: number, maxTokens?: number, timeoutMs?: number,
 *   fetchImpl?: typeof fetch }} opts timeoutMs = TONG thoi gian cho moi lan thu
 */
export async function chatWithInfo({ messages, model, temperature = 0.3, maxTokens = 400, timeoutMs = 15_000, fetchImpl = fetch }) {
  const key = apiKey();
  const ep = endpointInfo();
  const ctx = { attempts: [], endpoint: (() => { const u = new URL(ep.url); return `${u.host}${u.pathname}`; })(), endpointSource: ep.source };
  if (!key) throw new AiError("Chưa cấu hình OPENROUTER_API_KEY trên server", "ai_not_configured", { hint: hintFor("ai_not_configured", ctx) });

  const { models } = modelChain(...[].concat(model || []));
  const started = Date.now();
  let last = null;
  for (const m of models) {
    const left = timeoutMs - (Date.now() - started);
    if (left < MIN_ATTEMPT_MS && ctx.attempts.length) break;
    let res;
    try {
      res = await fetchImpl(ep.url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
          "HTTP-Referer": siteOrigin(),
          "X-Title": "Nguyen Trong Dai WebOS",
        },
        body: JSON.stringify({
          model: m,
          messages,
          temperature,
          max_tokens: maxTokens,
          // Router / model free co the la model suy luan: giam + an phan suy luan de khong an het max_tokens
          reasoning: { effort: "low", exclude: true },
        }),
        signal: AbortSignal.timeout(Math.max(left, MIN_ATTEMPT_MS)),
        redirect: "error",
        cache: "no-store",
      });
    } catch (err) {
      const timeout = err?.name === "TimeoutError" || err?.name === "AbortError";
      ctx.attempts.push({ provider: "openrouter", key: "OPENROUTER_API_KEY", model: m, status: 0, code: timeout ? "ai_timeout" : "ai_network" });
      last = new AiError(timeout ? "AI phản hồi quá lâu" : "Không kết nối được dịch vụ AI", timeout ? "ai_timeout" : "ai_network", { attempts: ctx.attempts });
      if (timeout) break; // het ngan sach thoi gian
      continue;
    }
    if (!res.ok) {
      const detail = await readError(res, [key]);
      const { code, retry } = classifyError(res.status, detail);
      ctx.attempts.push({ provider: "openrouter", key: "OPENROUTER_API_KEY", model: m, status: res.status, code });
      last = new AiError(MESSAGES[code](res.status), code, { status: res.status, attempts: ctx.attempts });
      if (!retry) break;
      continue;
    }
    const data = await res.json().catch(() => null);
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content === "string" && content.trim()) {
      ctx.attempts.push({ provider: "openrouter", key: "OPENROUTER_API_KEY", model: m, status: res.status, code: "ok" });
      return { content, model: typeof data?.model === "string" ? clip(data.model, 120) : m, attempts: ctx.attempts };
    }
    ctx.attempts.push({ provider: "openrouter", key: "OPENROUTER_API_KEY", model: m, status: res.status, code: "ai_empty" });
    last = new AiError("AI trả về nội dung rỗng", "ai_empty", { status: res.status, attempts: ctx.attempts });
  }
  // Moi model deu "khong ton tai" -> bao loi model (khong phai loi chung chung HTTP 404)
  const allMissing = ctx.attempts.length > 0 && ctx.attempts.every((a) => a.code === "ai_model_not_found");
  const err = last || new AiError("Không gọi được dịch vụ AI", "ai_error");
  if (allMissing) err.code = "ai_model_not_found";
  err.attempts = ctx.attempts;
  err.hint = hintFor(err.code, ctx);
  throw err;
}

/** Tra noi dung text cua model (giu tuong thich). */
export const chat = async (opts) => (await chatWithInfo(opts)).content;

