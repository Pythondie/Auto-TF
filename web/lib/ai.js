// Lop AI hop nhat phia server - CHI server (import "server-only"; CI quet "leak canary" trong bundle client).
//
// Thu tu:  Gemini KEY1 -> KEY2 -> KEY3 -> KEY4  ->  OpenRouter (OPENROUTER_API_KEY)  ->  [nguoi goi: suy luan co ban]
//  - Moi key Gemini loi 404 (sai duong dan / model), 429 (het quota / gioi han), 401 / 403 (key sai / het han / bi chan),
//    5xx, loi mang hoac qua thoi gian -> chuyen NGAY sang key ke tiep. Model 404 -> key sau dung model du phong ke tiep.
//  - Het key Gemini (hoac khong co key nao) -> OpenRouter (lib/openrouter: chuan hoa endpoint + chuoi model du phong).
//  - Ca hai that bai -> nem AiError { code, hint, attempts }: hint chi gom TEN BIEN + trang thai
//    (vd. "KEY1 lỗi 429 → KEY2 lỗi 401 → OPENROUTER_API_KEY lỗi 404"), KHONG BAO GIO chua gia tri key.
//
// Bien moi truong (server, khong NEXT_PUBLIC_):
//   KEY1..KEY4                Gemini API key (Google AI Studio). Trong -> bo qua.
//   GEMINI_MODEL              model Gemini (mac dinh gemini-flash-lite-latest), GEMINI_FALLBACK_MODELS (tuy chon).
//   GEMINI_API_URL            endpoint khac (tuy chon, vd. proxy / server gia lap).
//   OPENROUTER_API_KEY, OPENROUTER_MODEL, OPENROUTER_FALLBACK_MODELS, OPENROUTER_API_URL - xem lib/openrouter.js.
import "server-only";
import { AiError } from "./ai-core";
import { GEMINI_KEY_NAMES, callGemini, geminiKeys, geminiModelChain } from "./gemini";
import { chatWithInfo, openrouterConfigured, openrouterDiagnostics } from "./openrouter";

export { AiError };
export { parseJsonObject } from "./ai-core";

const GEMINI_ATTEMPT_MS = 9_000; // tran moi lan goi 1 key Gemini
const OPENROUTER_RESERVE_MS = 7_000; // giu lai cho OpenRouter khi Gemini cham
const MIN_ATTEMPT_MS = 2_500;

/** Co it nhat 1 nha cung cap AI (KEY1..KEY4 hoac OPENROUTER_API_KEY). */
export const aiConfigured = () => geminiKeys().length > 0 || openrouterConfigured();

const STATUS_TEXT = {
  ai_timeout: "quá thời gian",
  ai_network: "mạng",
  ai_empty: "rỗng",
  ai_blocked: "bị chặn nội dung",
  ai_not_configured: "chưa cấu hình",
};

/** "KEY1 lỗi 429 → KEY2 lỗi 401 → OPENROUTER_API_KEY OK" - chi ten bien + ma trang thai. */
export function attemptsSummary(attempts) {
  const parts = [];
  for (const a of attempts) {
    const what = a.code === "ok" ? "OK" : `lỗi ${a.status || STATUS_TEXT[a.code] || a.code}`;
    const label = `${a.key} ${what}`;
    // OpenRouter co the thu nhieu model voi cung 1 key -> gom "OPENROUTER_API_KEY lỗi 404, 429"
    const prev = parts[parts.length - 1];
    if (prev && prev.key === a.key) prev.text += `, ${a.code === "ok" ? "OK" : a.status || STATUS_TEXT[a.code] || a.code}`;
    else parts.push({ key: a.key, text: label });
  }
  return parts.map((p) => p.text).join(" → ");
}

function hintFor(attempts, { orHint, gemini, openrouter }) {
  const gIssue = (code) => attempts.some((a) => a.provider === "gemini" && a.code === code);
  const tips = [];
  if (gIssue("ai_auth")) tips.push("key Gemini bị từ chối (401/403) – tạo key mới tại aistudio.google.com/apikey rồi cập nhật secret tương ứng");
  if (gIssue("ai_rate_limited")) tips.push("key Gemini hết quota / giới hạn lượt (429) – thử lại sau hoặc thêm key ở KEY2..KEY4");
  if (gIssue("ai_model_not_found")) tips.push("model Gemini không tồn tại (404) – đặt GEMINI_MODEL, vd. gemini-flash-latest");
  if (gIssue("ai_endpoint_not_found")) tips.push("sai đường dẫn Gemini (404) – kiểm tra GEMINI_API_URL hoặc bỏ trống để dùng mặc định");
  if (!gemini) tips.push("chưa có KEY1..KEY4 (Gemini)");
  if (!openrouter) tips.push("chưa có OPENROUTER_API_KEY (dự phòng)");
  else if (orHint) tips.push(`OpenRouter: ${orHint.charAt(0).toLowerCase()}${orHint.slice(1).replace(/\.$/, "")}`);
  const chain = attemptsSummary(attempts);
  return [chain && `${chain}.`, tips.length ? `Gợi ý: ${tips.join("; ")}.` : ""].filter(Boolean).join(" ");
}

/**
 * Goi AI theo chuoi KEY1..KEY4 (Gemini) -> OPENROUTER_API_KEY. Tra { content, provider, key, model, attempts }.
 * @param {{ messages: object[], model?: string, temperature?: number, maxTokens?: number, json?: boolean,
 *   search?: boolean, timeoutMs?: number, fetchImpl?: typeof fetch }} opts model = model OpenRouter rieng cua tinh nang (vd. AFFILIATE_AI_MODEL);
 *   search = Gemini duoc tra Google Search (grounding); OpenRouter du phong khong co search;
 *   timeoutMs = TONG ngan sach thoi gian cho moi lan thu.
 */
export async function aiChat({ messages, model, temperature = 0.3, maxTokens = 400, json = false, search = false, timeoutMs = 20_000, fetchImpl = fetch }) {
  const started = Date.now();
  const left = () => timeoutMs - (Date.now() - started);
  const keys = geminiKeys();
  const hasOr = openrouterConfigured();
  if (!keys.length && !hasOr) {
    throw new AiError("Chưa cấu hình AI trên server", "ai_not_configured", {
      hint: "Thêm secret KEY1 (Gemini, aistudio.google.com/apikey) – có thể thêm KEY2..KEY4 và OPENROUTER_API_KEY làm dự phòng.",
    });
  }
  const attempts = [];
  let last = null;

  // ---- Gemini: KEY1 -> KEY4
  const { models } = geminiModelChain();
  let mi = 0;
  for (const key of keys) {
    const reserve = hasOr ? OPENROUTER_RESERVE_MS : 0;
    const budget = Math.min(GEMINI_ATTEMPT_MS, left() - reserve);
    if (budget < MIN_ATTEMPT_MS) break; // het ngan sach -> nhuong OpenRouter
    const m = models[Math.min(mi, models.length - 1)];
    try {
      const r = await callGemini({ key, model: m, messages, temperature, maxTokens, json, search, timeoutMs: budget, fetchImpl });
      attempts.push({ provider: "gemini", key: key.name, model: m, status: 200, code: "ok" });
      return { content: r.content, provider: "gemini", key: key.name, model: r.model, attempts };
    } catch (err) {
      const e = err instanceof AiError ? err : new AiError("Gemini lỗi", "ai_error");
      attempts.push({ provider: "gemini", key: key.name, model: m, status: e.status || 0, code: e.code });
      last = e;
      if (e.code === "ai_model_not_found" && mi < models.length - 1) mi += 1; // key sau thu model du phong
      if (err?.nextKey === false) break; // loi khong phu thuoc key (yeu cau sai / bi chan / URL sai) -> sang OpenRouter
    }
  }

  // ---- OpenRouter du phong
  let orHint = "";
  if (hasOr && left() >= MIN_ATTEMPT_MS) {
    try {
      const r = await chatWithInfo({ messages, model, temperature, maxTokens, timeoutMs: left(), fetchImpl });
      attempts.push(...r.attempts);
      return { content: r.content, provider: "openrouter", key: "OPENROUTER_API_KEY", model: r.model, attempts };
    } catch (err) {
      const e = err instanceof AiError ? err : new AiError("OpenRouter lỗi", "ai_error");
      attempts.push(...(e.attempts?.length ? e.attempts : [{ provider: "openrouter", key: "OPENROUTER_API_KEY", model: "", status: e.status || 0, code: e.code }]));
      orHint = e.hint || "";
      last = e;
    }
  }

  const err = new AiError(
    keys.length && hasOr ? "Mọi key AI đều lỗi: Gemini + OpenRouter" : keys.length ? "Mọi key Gemini đều lỗi" : last?.message || "OpenRouter lỗi",
    last?.code || "ai_error",
    { status: last?.status || 0, attempts },
  );
  err.hint = hintFor(attempts, { orHint, gemini: keys.length > 0, openrouter: hasOr });
  throw err;
}

/** Chi tra noi dung text. */
export const aiText = async (opts) => (await aiChat(opts)).content;

/**
 * Chan doan cau hinh AI cho trang admin. CHI ten bien + co / khong - KHONG BAO GIO gia tri key.
 * @param {...string} preferred model OpenRouter rieng cua tinh nang
 */
export function aiDiagnostics(...preferred) {
  const keys = geminiKeys();
  const names = new Set(keys.map((k) => k.name));
  const or = openrouterDiagnostics(...preferred);
  const gm = geminiModelChain();
  const issues = [];
  if (!keys.length && !or.configured) {
    issues.push("Chưa có KEY1..KEY4 (Gemini) lẫn OPENROUTER_API_KEY trên server (GitHub Secrets → deploy) – AI đang tắt, nút chỉ điền từ link / văn bản dán.");
  } else if (!keys.length) {
    issues.push("Chưa có KEY1..KEY4 (Gemini) – đang dùng OPENROUTER_API_KEY trực tiếp.");
  } else if (!or.configured) {
    issues.push("Chưa có OPENROUTER_API_KEY – không có dự phòng khi mọi key Gemini lỗi.");
  }
  for (const n of GEMINI_KEY_NAMES) if (String(process.env[n] || "").trim() && !names.has(n)) issues.push(`${n} trùng giá trị với key trước – bị bỏ qua, hãy dùng key khác (project khác) để tăng quota.`);
  for (const k of keys) if (!/^AIza/.test(k.value)) issues.push(`${k.name} không giống key Gemini (thường bắt đầu bằng AIza) – kiểm tra lại secret.`);
  issues.push(...gm.issues, ...or.issues);
  return {
    configured: keys.length > 0 || or.configured,
    order: [...GEMINI_KEY_NAMES.filter((n) => names.has(n)), ...(or.configured ? ["OPENROUTER_API_KEY"] : [])],
    gemini: { keys: Object.fromEntries(GEMINI_KEY_NAMES.map((n) => [n, names.has(n)])), models: gm.models },
    openrouter: { configured: or.configured, endpoint: or.endpoint, endpointSource: or.endpointSource, models: or.models },
    issues,
  };
}
