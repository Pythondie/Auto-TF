// API client phia trinh duyet: custom header chong bot + CSRF token (chi giu trong bo nho).
import { CLIENT_HEADER, CLIENT_HEADER_VALUE, CSRF_HEADER } from "@/lib/site";

let csrfToken = null;

async function request(path, options) {
  const res = await fetch(path, {
    ...options,
    credentials: "same-origin",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      [CLIENT_HEADER]: CLIENT_HEADER_VALUE,
      ...(csrfToken ? { [CSRF_HEADER]: csrfToken } : {}),
      ...(options.headers || {}),
    },
  });
  let data = {};
  try {
    data = await res.json();
  } catch { /* bo qua */ }
  return { res, data };
}

export async function api(path, options = {}) {
  let { res, data } = await request(path, options);
  // Token CSRF het han / chua co -> lay token moi roi thu lai 1 lan
  if (res.status === 403 && String(data.error || "").includes("CSRF") && path !== "/api/session") {
    const fresh = await request("/api/session", {});
    if (fresh.res.ok) csrfToken = fresh.data.csrfToken || null;
    ({ res, data } = await request(path, options));
  }
  if (!res.ok) {
    const err = new Error(
      res.status === 429 ? "Quá nhiều yêu cầu – đợi một chút rồi thử lại." : data.error || `HTTP ${res.status}`,
    );
    err.status = res.status;
    throw err;
  }
  if (path === "/api/session") csrfToken = data.csrfToken || null;
  return data;
}
