// Tokns (api.tokns.in) - cong AI tuong thich OpenAI, goi Free: 600 luot / ngay (tong) cho tai khoan da xac minh,
// khong can the. CHI server. Model mien phi (bang "Gioi han gia" tren tokns.in, 12/2026):
//   kronos/glm-5.3-flash (khong tran rieng) · kronos/step-5-preview (khong tran) · Olympus/Apex (khong tran)
//   kronos/minimax-m3.1-flash (500 / ngay) · kronos/deepseek-v4.1-flash-1017 (150 / ngay)
//
// Bien moi truong (server, khong NEXT_PUBLIC_):
//   TOKNS_API_KEY   key model (tokns.in/dashboard -> Khoa API). Trong -> bo qua Tokns, lop AI chay Gemini / OpenRouter nhu cu.
//   TOKNS_MODEL     (tuy chon) ID model, nhieu ID cach nhau dau phay - dung TRUOC cac model mien phi tu do.
//   TOKNS_API_URL   (tuy chon) mac dinh https://api.tokns.in/v1.
//
// - Chi goi DUNG ID mien phi tren (model khac -> ton credit). GET /v1/models (nho 6 gio) de xac nhan model con ton tai;
//   ID doi hau to (vd. -1017 -> -1203) -> tu khop lai trong CUNG nha cung cap (kronos/ ...).
// - Tung model het luot ngay (429) / khong ton tai (404) / doi tra phi (402) -> bo qua RIENG model do, thu model khac.
//   Key sai (401, 403) / qua nhip theo phut -> tam bo qua ca Tokns; lop AI chuyen ngay sang Gemini -> OpenRouter.
// - Loi / goi y chi co TEN bien, khong bao gio co gia tri key.
import "server-only";
import { AiError, cleanKey, clip, readError } from "./ai-core";
import { classifyError } from "./openrouter";

export const TOKNS_BASE = "https://api.tokns.in/v1";
const CHAT_PATH = "/chat/completions";
const MIN_ATTEMPT_MS = 2_500;
const MAX_MODELS_PER_CALL = 2; // moi lan goi thu toi da 2 model (tiet kiem luot mien phi + thoi gian)

/**
 * Model mien phi, theo thu tu uu tien khi "Tu dong" (model khong tran rieng truoc, model tran thap sau cung).
 * id: ma noi bo (client gui len); model: ID Tokns; match: nhan ra ID moi cung dong (chuoi da bo ky tu khong phai chu / so).
 */
export const FREE_MODELS = Object.freeze([
  { id: "glm", label: "GLM 5.3 Flash", model: "kronos/glm-5.3-flash", match: (s) => s.includes("glm53") && s.includes("flash") },
  { id: "step", label: "Step 5 Preview", model: "kronos/step-5-preview", match: (s) => s.includes("step5") },
  { id: "apex", label: "Olympus Apex", model: "Olympus/Apex", match: (s) => s.includes("apex") },
  { id: "minimax", label: "MiniMax M3.1 Flash", model: "kronos/minimax-m3.1-flash", match: (s) => s.includes("minimax") && s.includes("m31") && s.includes("flash") },
  { id: "deepseek", label: "DeepSeek V4.1 Flash", model: "kronos/deepseek-v4.1-flash-1017", match: (s) => s.includes("deepseek") && s.includes("v41") && s.includes("flash") },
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

const vendor = (id) => String(id).split("/")[0].toLowerCase();

/**
 * Danh sach ID cua /v1/models -> { glm: "<id>", step: …, … } (chi model mien phi con ton tai).
 * ids = null (khong doc duoc catalog) -> dung ID biet truoc. Co catalog: dung ID trung khop (khong phan biet hoa thuong);
 * khong co -> ID cung nha cung cap + cung dong (ngan nhat); van khong co -> bo (model da bi go / doi ten han).
 */
export function resolveFree(ids) {
  const out = {};
  for (const m of FREE_MODELS) {
    if (!Array.isArray(ids)) {
      out[m.id] = m.model;
      continue;
    }
    const valid = ids.filter((id) => typeof id === "string" && MODEL_ID_RE.test(id));
    const exact = valid.find((id) => id.toLowerCase() === m.model.toLowerCase());
    const same = valid.filter((id) => vendor(id) === vendor(m.model) && m.match(flat(id))).sort((a, b) => a.length - b.length || a.localeCompare(b));
    const hit = exact || same[0];
    if (hit) out[m.id] = hit;
  }
  return out;
}

/** Ten than thien cua 1 ID Tokns (khong khop -> chinh ID, cat ngan). */
export function labelOf(id) {
  const raw = String(id || "");
  const s = flat(raw);
  return FREE_MODELS.find((m) => m.model.toLowerCase() === raw.toLowerCase() || m.match(s))?.label || raw.slice(0, 60);
}

/**
 * Thu tu model cho 1 lan goi. prefer: ma trong FREE_IDS | "" (tu dong). TOKNS_MODEL (neu co) dung truoc model mien phi.
 * skip(model) = true -> bo (het luot hom nay / khong ton tai).
 */
export function modelOrder({ prefer = "", configured = [], free = {}, skip = () => false } = {}) {
  const freeIds = FREE_MODELS.map((m) => free[m.id]).filter(Boolean);
  const chosen = FREE_IDS.includes(prefer) && free[prefer] ? [free[prefer]] : [];
  return [...new Set([...chosen, ...configured, ...freeIds])].filter((m) => !skip(m));
}

// ---------------------------------------------------------------------------- catalog (nho trong instance)
const CATALOG_OK_MS = 6 * 3600_000;
const CATALOG_FAIL_MS = 5 * 60_000;
let catalog = { at: 0, ttl: 0, ids: null };

async function catalogIds({ fetchImpl, timeoutMs }) {
  const now = Date.now();
  if (catalog.ids && now - catalog.at < catalog.ttl) return catalog.ids;
  if (!catalog.ids && catalog.at && now - catalog.at < catalog.ttl) return null;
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
    return null;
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
  if (code === "ai_model_not_found") return 6 * 3600_000;
  return 0;
}

// Bo qua RIENG tung model: het luot ngay (toi 0 gio VN), 404 (6 gio), 402 doi tra phi (30 phut)
const skipped = new Map(); // model -> until
const skipModel = (model, code, message) => {
  const ms = pauseFor(code, message);
  if (ms) skipped.set(model.toLowerCase(), Date.now() + ms);
};
const isSkipped = (model, now = Date.now()) => (skipped.get(model.toLowerCase()) || 0) > now;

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
  skipped.clear();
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
  const models = modelOrder({ prefer, configured: configuredModels(), free: resolveFree(ids), skip: (m) => isSkipped(m) });
  if (!models.length) {
    attempts.push({ provider: "tokns", key: "TOKNS_API_KEY", model: "", status: 0, code: "ai_rate_limited" });
    throw new AiError("Mọi model miễn phí của Tokns đã hết lượt hôm nay", "ai_rate_limited", { attempts });
  }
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
      // 403 rieng 1 model (model khong duoc phep voi tai khoan / goi Free) -> bo qua model, KHONG coi la key sai
      if (res.status === 403 && /model/i.test(detail.message) && !/key|token|auth/i.test(detail.message)) {
        code = "ai_model_not_found";
        retry = true;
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
      // het luot ngay / tra phi / khong ton tai: chi rieng model do -> bo qua no mot thoi gian, thu model khac
      if (daily || code === "ai_credit" || code === "ai_model_not_found") {
        skipModel(m, code, detail.message);
        continue;
      }
      if (upstream) continue; // nha cung cap goc qua tai -> thu model khac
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
    freeModels: resolveFree(catalog.ids),
    skipped: [...skipped].filter(([, until]) => until > Date.now()).map(([m]) => m),
    paused: toknsPaused() ? pauseCode : "",
  };
}
