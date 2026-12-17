// Tokns (api.tokns.in) - cong AI tuong thich OpenAI, goi Free: 600 luot / ngay cho tai khoan da xac minh, 4 model mien phi
// (DeepSeek V4.1 Flash · GLM 5.3 Flash · GPT-6 Luna · Claude Haiku 5.5), khong can the. CHI server.
//
// Bien moi truong (server, khong NEXT_PUBLIC_):
//   TOKNS_API_KEY   key model (tokns.in/dashboard -> Khoa API). Trong -> bo qua Tokns, lop AI chay Gemini / OpenRouter nhu cu.
//   TOKNS_MODEL     (tuy chon) ID model, nhieu ID cach nhau dau phay - dung TRUOC cac model mien phi tu do.
//   TOKNS_API_URL   (tuy chon) mac dinh https://api.tokns.in/v1.
//
// - ID model that duoc DO qua GET /v1/models (nho 6 gio) roi khop ten 4 model mien phi -> khong phai doan ID.
// - Het luot ngay (429) / key sai (401, 403) / het credit (402) -> tam bo qua Tokns mot luc (moi instance) de khong ton
//   thoi gian, lop AI chuyen ngay sang Gemini -> OpenRouter.
// - Loi / goi y chi co TEN bien, khong bao gio co gia tri key.
import "server-only";
import { AiError, cleanKey, clip, readError } from "./ai-core";
import { classifyError } from "./openrouter";

export const TOKNS_BASE = "https://api.tokns.in/v1";
const CHAT_PATH = "/chat/completions";
const MIN_ATTEMPT_MS = 2_500;
const MAX_MODELS_PER_CALL = 2; // moi lan goi thu toi da 2 model (tiet kiem luot mien phi + thoi gian)

/** 4 model mien phi. match: chuoi da bo ky tu khong phai chu / so ("gpt-6-luna" -> "gpt6luna"). */
export const FREE_MODELS = Object.freeze([
  { id: "gpt", label: "GPT-6 Luna", match: (s) => s.includes("gpt6") && s.includes("luna"), guess: "gpt-6-luna" },
  { id: "claude", label: "Claude Haiku 5.5", match: (s) => s.includes("claude") && s.includes("haiku") && /55/.test(s), guess: "claude-haiku-5.5" },
  { id: "deepseek", label: "DeepSeek V4.1 Flash", match: (s) => s.includes("deepseek") && s.includes("41") && s.includes("flash"), guess: "deepseek-v4.1-flash" },
  { id: "glm", label: "GLM 5.3 Flash", match: (s) => s.includes("glm") && s.includes("53") && s.includes("flash"), guess: "glm-5.3-flash" },
]);
export const FREE_IDS = FREE_MODELS.map((m) => m.id);

const flat = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const MODEL_ID_RE = /^[\w.:/@~-]{2,120}$/;

const apiKey = (env = process.env) => cleanKey(env.TOKNS_API_KEY);
export const toknsConfigured = (env = process.env) => Boolean(apiKey(env));

/** Base URL (…/v1). Sai dinh dang / khong https -> mac dinh. */
export function toknsBase(raw = process.env.TOKNS_API_URL) {
  const input = String(raw ?? "").trim().replace(/^["']+|["']+$/g, "");
  if (!input) return TOKNS_BASE;
  let u;
  try {
    u = new URL(input);
  } catch {
    return TOKNS_BASE;
  }
  if (u.protocol !== "https:" || u.username || u.password) return TOKNS_BASE;
  let path = u.pathname.replace(/\/{2,}/g, "/").replace(/\/+$/, "").replace(/\/chat\/completions$/, "").replace(/\/models$/, "");
  if (!/\/v1$/.test(path)) path += "/v1";
  return `${u.protocol}//${u.host}${path}`;
}

/** TOKNS_MODEL -> danh sach ID hop le (bo trung, bo rac). */
export function configuredModels(raw = process.env.TOKNS_MODEL) {
  return [...new Set(String(raw || "").split(/[,;\n]+/).map((s) => s.trim().replace(/^["']+|["']+$/g, "")).filter((s) => MODEL_ID_RE.test(s)))];
}

/**
 * Tu danh sach ID cua /v1/models -> { gpt: "<id that>", claude: …, deepseek: …, glm: … } (thieu = khong co trong catalog).
 * Uu tien ID ngan nhat khi nhieu ID cung khop (vd. ban "-thinking" dai hon).
 */
export function resolveFree(ids) {
  const out = {};
  for (const m of FREE_MODELS) {
    const hits = (ids || []).filter((id) => typeof id === "string" && MODEL_ID_RE.test(id) && m.match(flat(id)));
    if (hits.length) out[m.id] = hits.sort((a, b) => a.length - b.length || a.localeCompare(b))[0];
  }
  return out;
}

/**
 * Thu tu model cho 1 lan goi. prefer: "gpt" | "claude" | "deepseek" | "glm" | ID cu the | "" (tu dong).
 * TOKNS_MODEL (neu co) dung dau khi tu dong; model nguoi dung chon dung dau khi co.
 */
export function modelOrder({ prefer = "", configured = [], free = {} } = {}) {
  const freeIds = FREE_MODELS.map((m) => free[m.id] || m.guess);
  const chosen = FREE_IDS.includes(prefer) ? [free[prefer] || FREE_MODELS.find((m) => m.id === prefer).guess]
    : MODEL_ID_RE.test(String(prefer || "")) ? [prefer] : [];
  return [...new Set([...chosen, ...configured, ...freeIds])];
}

// ---------------------------------------------------------------------------- catalog (nho trong instance)
const CATALOG_OK_MS = 6 * 3600_000;
const CATALOG_FAIL_MS = 5 * 60_000;
let catalog = { at: 0, ttl: 0, ids: null };

async function catalogIds({ fetchImpl, timeoutMs }) {
  const now = Date.now();
  if (catalog.ids && now - catalog.at < catalog.ttl) return catalog.ids;
  if (!catalog.ids && catalog.at && now - catalog.at < catalog.ttl) return [];
  try {
    const res = await fetchImpl(`${toknsBase()}/models`, {
      headers: { Authorization: `Bearer ${apiKey()}` },
      signal: AbortSignal.timeout(Math.max(1_000, Math.min(timeoutMs, 4_000))),
      redirect: "error",
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`http ${res.status}`);
    const data = await res.json();
    const ids = (Array.isArray(data?.data) ? data.data : []).map((m) => m?.id).filter((id) => typeof id === "string").slice(0, 500);
    catalog = { at: now, ttl: CATALOG_OK_MS, ids };
    return ids;
  } catch {
    catalog = { at: now, ttl: CATALOG_FAIL_MS, ids: null };
    return [];
  }
}

// ---------------------------------------------------------------------------- tam nghi khi het luot / key loi
let pausedUntil = 0;
let pauseCode = "";
const VN_OFFSET_MS = 7 * 3600_000;
const untilVnMidnight = (now) => now + (86_400_000 - ((now + VN_OFFSET_MS) % 86_400_000));
const DAILY_RE = /daily|per day|\bday\b|today|quota|allowance|ngày/i;

/** Sau loi -> nghi bao lau (ms, 0 = khong nghi). Thuan - co kiem thu. */
export function pauseFor(code, message = "", now = Date.now()) {
  if (code === "ai_auth" || code === "ai_credit") return 30 * 60_000;
  if (code === "ai_rate_limited") return DAILY_RE.test(message) ? Math.max(60_000, untilVnMidnight(now) - now) : 60_000;
  return 0;
}

const UPSTREAM_RE = /upstream|provider|overload|capacity/i;

/** Retry-After (giay hoac ngay HTTP) -> ms, tran 10 phut; khong hop le -> 0. */
export function retryAfterMs(v, now = Date.now()) {
  const s = String(v ?? "").trim();
  if (!s) return 0;
  const ms = /^\d+$/.test(s) ? Number(s) * 1000 : Date.parse(s) - now;
  return Number.isFinite(ms) && ms > 0 ? Math.min(ms, 10 * 60_000) : 0;
}

function pause(code, message, override = 0) {
  const ms = override || pauseFor(code, message);
  if (!ms) return;
  pausedUntil = Date.now() + ms;
  pauseCode = code;
}

export const toknsPaused = (now = Date.now()) => now < pausedUntil;
export function resetToknsState() {
  pausedUntil = 0;
  pauseCode = "";
  catalog = { at: 0, ttl: 0, ids: null };
}

// ---------------------------------------------------------------------------- goi
/**
 * Chat completions qua Tokns. Tra { content, model, attempts }. Nem AiError { code, attempts } khi that bai.
 * @param {{ messages: object[], prefer?: string, temperature?: number, maxTokens?: number, json?: boolean,
 *   timeoutMs?: number, fetchImpl?: typeof fetch }} opts
 */
export async function toknsChat({ messages, prefer = "", temperature = 0.3, maxTokens = 400, json = false, timeoutMs = 12_000, fetchImpl = fetch }) {
  const key = apiKey();
  if (!key) throw new AiError("Chưa cấu hình TOKNS_API_KEY", "ai_not_configured");
  const attempts = [];
  if (toknsPaused()) {
    attempts.push({ provider: "tokns", key: "TOKNS_API_KEY", model: "", status: 0, code: pauseCode || "ai_rate_limited" });
    throw new AiError("Tokns đang tạm nghỉ (hết lượt / key lỗi)", pauseCode || "ai_rate_limited", { attempts });
  }
  const started = Date.now();
  const left = () => timeoutMs - (Date.now() - started);
  const ids = await catalogIds({ fetchImpl, timeoutMs: left() });
  const models = modelOrder({ prefer, configured: configuredModels(), free: resolveFree(ids) });
  let last = null;
  let tried = 0;
  for (const m of models) {
    if (tried >= MAX_MODELS_PER_CALL || (left() < MIN_ATTEMPT_MS && attempts.length)) break;
    tried += 1;
    let res;
    try {
      res = await fetchImpl(`${toknsBase()}${CHAT_PATH}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: m, messages, temperature, max_tokens: maxTokens,
          ...(json ? { response_format: { type: "json_object" } } : {}),
        }),
        signal: AbortSignal.timeout(Math.max(left(), MIN_ATTEMPT_MS)),
        redirect: "error",
        cache: "no-store",
      });
    } catch (err) {
      const timeout = err?.name === "TimeoutError" || err?.name === "AbortError";
      attempts.push({ provider: "tokns", key: "TOKNS_API_KEY", model: m, status: 0, code: timeout ? "ai_timeout" : "ai_network" });
      last = new AiError(timeout ? "Tokns phản hồi quá lâu" : "Không kết nối được Tokns", timeout ? "ai_timeout" : "ai_network", { attempts });
      break; // mang / qua gio -> nhuong Gemini ngay
    }
    if (!res.ok) {
      const detail = await readError(res, [key]);
      let { code, retry } = classifyError(res.status, detail);
      // Model khong ho tro json mode -> thu model sau khong kem response_format
      if (res.status === 400 && /response_format|json_object/i.test(detail.message)) {
        code = "ai_bad_request";
        retry = true;
        json = false;
      }
      const daily = code === "ai_rate_limited" && DAILY_RE.test(detail.message);
      attempts.push({ provider: "tokns", key: "TOKNS_API_KEY", model: m, status: res.status, code, daily });
      last = new AiError(`Tokns lỗi HTTP ${res.status}`, code, { status: res.status, attempts });
      const upstream = code === "ai_rate_limited" && !daily && UPSTREAM_RE.test(detail.message);
      if (code === "ai_auth" || (code === "ai_rate_limited" && !daily && !upstream)) {
        // key sai / gioi han theo phut cua CA tai khoan -> nghi (ton trong Retry-After), nhuong Gemini
        pause(code, detail.message, retryAfterMs(res.headers.get("retry-after")));
        break;
      }
      // het luot ngay / credit co the chi rieng model (nhom model) do; nha cung cap goc qua tai -> thu model khac
      if (code === "ai_credit" || daily || upstream) continue;
      if (!retry) break;
      continue;
    }
    const data = await res.json().catch(() => null);
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content === "string" && content.trim()) {
      attempts.push({ provider: "tokns", key: "TOKNS_API_KEY", model: m, status: res.status, code: "ok" });
      return { content, model: typeof data?.model === "string" ? clip(data.model, 120) : m, attempts };
    }
    attempts.push({ provider: "tokns", key: "TOKNS_API_KEY", model: m, status: res.status, code: "ai_empty" });
    last = new AiError("Tokns trả nội dung rỗng", "ai_empty", { status: res.status, attempts });
  }
  // Moi model da thu deu het luot ngay / het credit -> nghi (toi 0 gio VN / 30 phut) thay vi lan nao cung goi thu
  const spent = attempts.filter((a) => a.code !== "ok");
  if (spent.length && spent.every((a) => a.daily || a.code === "ai_credit")) {
    const d = spent.find((a) => a.daily);
    pause(d ? "ai_rate_limited" : "ai_credit", d ? "daily" : "");
  }
  for (const a of attempts) delete a.daily;
  const err = last || new AiError("Không gọi được Tokns", "ai_error", { attempts });
  err.attempts = attempts;
  throw err;
}

/** Chan doan cho admin: chi ten bien + co / khong, model da do duoc (ID cong khai, khong phai bi mat). */
export function toknsDiagnostics() {
  return {
    configured: toknsConfigured(),
    endpoint: toknsBase(),
    configuredModels: configuredModels(),
    freeModels: resolveFree(catalog.ids || []),
    paused: toknsPaused() ? pauseCode : "",
  };
}
