// Cau hinh ten mien chinh thuc + ten header bao mat.
// Dung chung cho middleware.ts va API routes. File nay KHONG chua bi mat nao.

const DEFAULT_SITE_URL = "https://tndie34.vercel.app";

export const CLIENT_HEADER = "x-requested-with";
export const CLIENT_HEADER_VALUE = "AutoTF-Dashboard";
export const CSRF_HEADER = "x-csrf-token";
export const CSRF_COOKIE = "atf_csrf";

function toOrigin(value) {
  if (!value) return null;
  const raw = String(value).trim();
  if (!raw) return null;
  try {
    return new URL(raw.includes("://") ? raw : `https://${raw}`).origin;
  } catch {
    return null;
  }
}

// Ten mien chinh thuc: SITE_URL > VERCEL_PROJECT_PRODUCTION_URL (bien he thong Vercel) > mac dinh
export function siteOrigin() {
  return (
    toOrigin(process.env.SITE_URL) ||
    toOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL) ||
    DEFAULT_SITE_URL
  );
}

export function allowedOrigins() {
  const list = [siteOrigin(), ...(process.env.ALLOWED_ORIGINS || "").split(",").map(toOrigin)];
  // Ban preview cua Vercel duoc goi API cua chinh no
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") {
    list.push(toOrigin(process.env.VERCEL_URL), toOrigin(process.env.VERCEL_BRANCH_URL));
  }
  if (process.env.NODE_ENV === "development") {
    list.push("http://localhost:3000", "http://127.0.0.1:3000");
  }
  return new Set(list.filter(Boolean));
}

export function isAllowedOrigin(origin) {
  return Boolean(origin) && allowedOrigins().has(origin);
}

/**
 * Request co den tu chinh trang web khong?
 *  - Co header Origin  -> phai nam trong danh sach ten mien chinh thuc.
 *  - Khong co Origin   -> bat buoc Sec-Fetch-Site: same-origin (Fetch Metadata).
 *    Trinh duyet moi (vd. Chrome 158) KHONG gui Origin cho request cung origin, ke ca POST;
 *    Sec-Fetch-Site do trinh duyet tu dat, JavaScript cua trang khong gia mao duoc.
 */
export function isTrustedSource(headers) {
  const origin = headers.get("origin");
  if (origin) return isAllowedOrigin(origin);
  return headers.get("sec-fetch-site") === "same-origin";
}

/**
 * URL chuyen huong ve ten mien chinh thuc. Gan pathname qua thuoc tinh (KHONG ghep chuoi kieu new URL(path, base)):
 * ghep chuoi voi "//evil.com" hay "/\\evil.com" se ra URL tuyet doi toi evil.com (open redirect).
 * @param {URL} official @param {string} pathname @param {string} search
 */
export function officialRedirectUrl(official, pathname, search = "") {
  const target = new URL(official.origin);
  target.pathname = String(pathname || "/").replace(/^[/\\]+/, "/");
  target.search = search;
  return target;
}
