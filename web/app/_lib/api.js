// API client phia trinh duyet: custom header chong bot + CSRF token (chi giu trong bo nho).
import { CLIENT_HEADER, CLIENT_HEADER_VALUE, CSRF_HEADER } from "@/lib/site";
import { SIG_ERROR_CODE, signRequest } from "@/lib/api-sig";
import { STORE_VALUE } from "@/lib/store-channel";

let csrfToken = null;
// Lech gio may so voi server (ms, tu header Date). Chi dung khi lech > 30 giay (Date chi chinh xac toi giay).
let clockOffset = 0;
function noteServerTime(res) {
  const server = Date.parse(res?.headers?.get?.("date") || "");
  if (!Number.isFinite(server)) return;
  const diff = server + 500 - Date.now();
  clockOffset = Math.abs(diff) > 30_000 ? diff : 0;
}

/** fetch that bai (mat mang / chan boi extension) -> loi tieng Viet thay vi "Failed to fetch"; huy chu dong giu nguyen. */
async function send(path, init) {
  try {
    return await fetch(path, init);
  } catch (err) {
    if (err?.name === "AbortError" || init.signal?.aborted) throw err;
    const offline = new Error("Mất kết nối – kiểm tra mạng rồi thử lại.");
    offline.status = 0;
    offline.code = "network";
    throw offline;
  }
}

async function request(path, options) {
  const method = (options.method || "GET").toUpperCase();
  // Ky request thay doi du lieu (HMAC bang token CSRF, nonce + timestamp) - server dang o che do chi ghi nhan
  let sig = {};
  if (csrfToken && method !== "GET" && method !== "HEAD") {
    try { sig = await signRequest(csrfToken, method, path, clockOffset); } catch { /* Web Crypto loi -> gui khong chu ky */ }
  }
  const res = await send(path, {
    ...options,
    credentials: "same-origin",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      [CLIENT_HEADER]: CLIENT_HEADER_VALUE,
      ...(csrfToken ? { [CSRF_HEADER]: csrfToken } : {}),
      ...sig,
      ...(options.headers || {}),
    },
  });
  noteServerTime(res);
  let data = {};
  try {
    data = await res.json();
  } catch { /* bo qua */ }
  return { res, data };
}

// Ban cua hang (app Microsoft Store / Google Play): chua co nut bao cao noi dung AI ma cua hang bat buoc -> chua goi AI.
// Nut AI da an bang CSS (data-store-hide); day la chot chan cuoi cho moi duong goi con lai.
const STORE_AI_NOTE = "Tính năng AI chỉ có trên website, chưa có trong ứng dụng.";
function storeBlocksAi(path, options) {
  return typeof document !== "undefined" && document.documentElement.getAttribute("data-ch") === STORE_VALUE
    && String(options.method || "GET").toUpperCase() === "POST" && String(path).split("?")[0] === "/api/tarot";
}

export async function api(path, options = {}) {
  if (storeBlocksAi(path, options)) {
    const err = new Error(STORE_AI_NOTE);
    err.status = 403;
    err.code = "store_ai";
    throw err;
  }
  let { res, data } = await request(path, options);
  // Token CSRF het han / chua co -> lay token moi roi thu lai 1 lan
  // Chu ky bi tu choi (API_SIG_ENFORCE=1: lech gio / token cu) -> cung lam moi phien (cap nhat gio server) roi ky lai 1 lan
  if (res.status === 403 && (String(data.error || "").includes("CSRF") || data.code === SIG_ERROR_CODE) && path !== "/api/session") {
    const fresh = await request("/api/session", {});
    if (fresh.res.ok) csrfToken = fresh.data.csrfToken || null;
    ({ res, data } = await request(path, options));
  }
  if (!res.ok) {
    // 429 tu middleware (rate limit, khong co `code`) -> cau chung; 429 co `code` tu route (vd. het han ngach InstaBox) -> giu thong bao rieng
    const err = new Error(
      res.status === 429 && !data.code ? "Quá nhiều yêu cầu – đợi một chút rồi thử lại." : data.error || `HTTP ${res.status}`,
    );
    err.status = res.status;
    err.code = data.code;
    err.data = data; // vd. sandboxId khi khoi dong Trinh gia lap loi giua chung -> van ngat ket noi duoc
    throw err;
  }
  if (path === "/api/session") csrfToken = data.csrfToken || null;
  return data;
}

// GET co dieu kien (ETag): gui If-None-Match voi ETag lan truoc -> server tra 304 rong khi du lieu khong doi.
// Tra null khi 304 (giu du lieu cu, khong ve lai giao dien), nguoc lai tra JSON moi. Moi path 1 ETag.
const etags = new Map();
export async function apiFresh(path) {
  const prev = etags.get(path);
  const res = await send(path, {
    credentials: "same-origin",
    cache: "no-store",
    headers: { [CLIENT_HEADER]: CLIENT_HEADER_VALUE, ...(prev ? { "If-None-Match": prev } : {}) },
  });
  noteServerTime(res);
  if (res.status === 304 && prev) return null;
  let data = {};
  try {
    data = await res.json();
  } catch { /* bo qua */ }
  if (!res.ok) {
    const err = new Error(res.status === 429 && !data.code ? "Quá nhiều yêu cầu – đợi một chút rồi thử lại." : data.error || `HTTP ${res.status}`);
    err.status = res.status;
    err.code = data.code;
    throw err;
  }
  const tag = res.headers.get("etag");
  if (tag) etags.set(path, tag);
  else etags.delete(path);
  return data;
}

/** Quen ETag (vd. sau khi dang xuat / sau thao tac ghi muon chac chan tai lai day du). */
export function forgetEtag(path) {
  etags.delete(path);
}
