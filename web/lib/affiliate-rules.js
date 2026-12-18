// Goc Deal / Shopee Affiliate - quy tac du lieu THUAN (khong secret, khong Turso): dung chung server + bang admin.
//  - URL: chi https://, khong user:pass@, khong IP / localhost, cong 443, ten mien nam trong danh sach cho phep
//    (khop chinh xac hoac ten mien con: "shopee.vn" nhan "s.shopee.vn" nhung KHONG nhan "shopee.vn.evil.com").
//  - Chu: bo ky tu dieu khien / dau < >, gom khoang trang, cat do dai. React luon escape khi hien thi -> lop phong thu 2.

export const CATEGORIES = Object.freeze([
  { id: "cong-nghe", label: "Công nghệ" },
  { id: "thoi-trang", label: "Thời trang" },
  { id: "lam-dep", label: "Làm đẹp" },
  { id: "nha-cua", label: "Nhà cửa" },
  { id: "an-uong", label: "Ăn uống" },
  { id: "sach", label: "Sách & học tập" },
  { id: "giai-tri", label: "Game & giải trí" },
  { id: "tai-chinh", label: "Tài chính (ngân hàng, thẻ, chứng khoán)" },
  { id: "khac", label: "Khác" },
]);
// Danh muc "tai-chinh": KHONG hien o Goc Deal (Shopee) - hien thanh khoi "Ưu đãi tài chính" tren trang giá vàng,
// tỷ giá, lãi suất (render san tu server, co nhan "Liên kết tiếp thị").
export const FINANCE_CATEGORY = "tai-chinh";
export const CATEGORY_IDS = new Set(CATEGORIES.map((c) => c.id));
export const categoryLabel = (id) => CATEGORIES.find((c) => c.id === id)?.label || "Khác";

/** Che do cho thanh vien da duyet khi admin bat "uu tien thanh vien" (ten VIP_MODES giu tu ban cu): normal = nhu moi nguoi · compact = danh sach gon · hidden = an Goc Deal. */
export const VIP_MODES = Object.freeze(["normal", "compact", "hidden"]);
export const DEFAULT_SETTINGS = Object.freeze({ enabled: true, vipMode: "normal" });

// paste: o "Dan nhanh thong tin" (chi gui len de tu dien, khong luu)
export const LIMITS = Object.freeze({ title: 120, description: 240, price: 40, url: 2048, deals: 200, publicDeals: 60, sort: 9999, paste: 4000 });

// Link rut gon / trang san pham Shopee Viet Nam + link theo doi AccessTrade (go.isclix.com/deep_link/..., shorten.asia/...)
// cho uu dai tai chinh. Mang affiliate khac: bo sung bang env AFFILIATE_LINK_HOSTS tren server.
export const DEFAULT_LINK_HOSTS = Object.freeze(["shopee.vn", "shope.ee", "shp.ee", "isclix.com", "shorten.asia"]);
// CDN anh pho bien (bo sung bang env AFFILIATE_IMAGE_HOSTS). CSP img-src da cho https: (Rap phim / Trinh duyet can),
// danh sach nay gioi han them o tang ung dung: anh deal chi tu CDN quen thuoc, khong phai URL bat ky.
export const DEFAULT_IMAGE_HOSTS = Object.freeze([
  "susercontent.com", "shopee.vn", "shopee.com", // Shopee (down-vn.img.susercontent.com, cf.shopee.vn)
  "slatic.net", "alicdn.com", // Lazada
  "tiktokcdn.com", "ibyteimg.com", // TikTok Shop
  "accesstrade.vn", // AccessTrade (content.accesstrade.vn, static.accesstrade.vn - logo chien dich)
  "googleusercontent.com", "imgur.com", "cloudinary.com", "unsplash.com",
]);

const HOST_RE = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/** "a.com, .b.vn ,c" -> ["a.com","b.vn"] (bo muc sai dinh dang). */
export function parseHosts(raw) {
  return String(raw || "").split(",").map((h) => h.trim().toLowerCase().replace(/^\*?\./, "")).filter((h) => HOST_RE.test(h));
}

export function hostAllowed(hostname, hosts) {
  const h = String(hostname || "").toLowerCase().replace(/\.$/, "");
  return hosts.some((allowed) => h === allowed || h.endsWith(`.${allowed}`));
}

// Ky tu dieu khien (C0/C1), xuong dong, ky tu vo hinh dao chieu (bidi) / zero-width
const CONTROL_RE = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/;

/**
 * Kiem tra 1 URL https. Tra { url } (da chuan hoa) hoac { error } (tieng Viet).
 * Tu choi: javascript:/data:/http:, khoang trang / ky tu dieu khien ben trong, dau \, user:pass@, IP, cong la, host ngoai danh sach.
 */
export function checkHttpsUrl(raw, hosts, { label = "Link" } = {}) {
  if (typeof raw !== "string") return { error: `${label} phải là chuỗi` };
  const s = raw.trim();
  if (!s) return { error: `${label} không được trống` };
  if (s.length > LIMITS.url) return { error: `${label} quá dài (tối đa ${LIMITS.url} ký tự)` };
  if (CONTROL_RE.test(s) || /[\s\\<>"'`]/.test(s)) return { error: `${label} chứa ký tự không hợp lệ` };
  if (!/^https:\/\//i.test(s)) return { error: `${label} phải bắt đầu bằng https://` };
  let u;
  try {
    u = new URL(s);
  } catch {
    return { error: `${label} không phải URL hợp lệ` };
  }
  if (u.protocol !== "https:") return { error: `${label} phải dùng https://` };
  if (u.username || u.password) return { error: `${label} không được chứa tên đăng nhập / mật khẩu` };
  if (u.port && u.port !== "443") return { error: `${label} không được dùng cổng riêng` };
  const host = u.hostname.toLowerCase();
  if (!HOST_RE.test(host) || host === "localhost" || host.endsWith(".localhost")) return { error: `${label}: tên miền không hợp lệ` };
  if (!hostAllowed(host, hosts)) return { error: `${label}: tên miền ${host} chưa được cho phép (${hosts.slice(0, 4).join(", ")}…)` };
  return { url: u.href };
}

/** Chuoi hien thi: bo ky tu dieu khien + < >, gom khoang trang, cat theo do dai. */
export function cleanText(raw, max) {
  if (raw == null) return "";
  return String(raw)
    .replace(new RegExp(CONTROL_RE.source, "g"), " ")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

export class DealError extends Error {
  constructor(message, { field = null, status = 400, code = "invalid" } = {}) {
    super(message);
    this.name = "DealError";
    this.field = field;
    this.status = status;
    this.code = code;
  }
}

const bool = (v) => v === true || v === 1 || v === "1" || v === "true";

/**
 * Chuan hoa + kiem tra du lieu 1 deal tu admin.
 *  partial=false (them moi): title + affiliate_url bat buoc. partial=true (sua): chi kiem cac truong co gui.
 * Nem DealError (kem field) khi sai. Truong la bi bo qua (khong ghi duoc cot ngoai danh sach).
 */
export function cleanDeal(input, { partial = false, linkHosts = DEFAULT_LINK_HOSTS, imageHosts = DEFAULT_IMAGE_HOSTS } = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new DealError("Dữ liệu không hợp lệ");
  const out = {};
  const has = (k) => Object.prototype.hasOwnProperty.call(input, k) && input[k] !== undefined;

  if (!partial || has("title")) {
    const title = cleanText(input.title, LIMITS.title);
    if (!title) throw new DealError("Tên sản phẩm không được trống", { field: "title" });
    out.title = title;
  }
  if (!partial || has("description")) out.description = cleanText(input.description, LIMITS.description);
  if (!partial || has("price_label")) out.price_label = cleanText(input.price_label, LIMITS.price);
  if (!partial || has("affiliate_url")) {
    const r = checkHttpsUrl(input.affiliate_url, linkHosts, { label: "Link affiliate" });
    if (r.error) throw new DealError(r.error, { field: "affiliate_url" });
    out.affiliate_url = r.url;
  }
  if (!partial || has("image_url")) {
    const raw = typeof input.image_url === "string" ? input.image_url.trim() : input.image_url;
    if (raw === "" || raw == null) out.image_url = "";
    else {
      const r = checkHttpsUrl(raw, imageHosts, { label: "Link ảnh" });
      if (r.error) throw new DealError(r.error, { field: "image_url" });
      out.image_url = r.url;
    }
  }
  if (!partial || has("category")) {
    const c = input.category == null || input.category === "" ? "khac" : String(input.category);
    if (!CATEGORY_IDS.has(c)) throw new DealError("Danh mục không hợp lệ", { field: "category" });
    out.category = c;
  }
  if (!partial || has("is_active")) out.is_active = !has("is_active") ? true : bool(input.is_active);
  if (!partial || has("sort_order")) {
    const n = input.sort_order === "" || input.sort_order == null ? 0 : Number(input.sort_order);
    if (!Number.isInteger(n) || Math.abs(n) > LIMITS.sort) throw new DealError(`Thứ tự phải là số nguyên từ -${LIMITS.sort} đến ${LIMITS.sort}`, { field: "sort_order" });
    out.sort_order = n;
  }
  if (partial && Object.keys(out).length === 0) throw new DealError("Không có trường nào để cập nhật");
  return out;
}

/** Cau hinh widget tu admin -> { enabled, vipMode } (truong sai -> giu gia tri cu). */
export function cleanSettings(input, prev = DEFAULT_SETTINGS) {
  const s = { ...DEFAULT_SETTINGS, ...prev };
  if (input && typeof input === "object") {
    if (input.enabled !== undefined) s.enabled = bool(input.enabled);
    if (VIP_MODES.includes(input.vipMode)) s.vipMode = input.vipMode;
  }
  return { enabled: Boolean(s.enabled), vipMode: VIP_MODES.includes(s.vipMode) ? s.vipMode : "normal" };
}

/** Phia trinh duyet: chi gan href khi la https:// (phong du lieu cache cu / bi sua tay trong localStorage). */
export function safeHref(raw) {
  try {
    const u = new URL(String(raw || ""));
    return u.protocol === "https:" && !u.username && !u.password ? u.href : null;
  } catch {
    return null;
  }
}

/** Goc Deal co hien tren Dock / man hinh chinh / bang lenh khong. meta = { enabled, vipMode, count } | null (chua biet). */
export function dealsVisible(meta, vip) {
  if (!meta || !meta.enabled || !(Number(meta.count) > 0)) return false;
  return !(vip && meta.vipMode === "hidden");
}
