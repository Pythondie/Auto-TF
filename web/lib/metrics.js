// Do luong noi bo 0 dong (Monetization buoc 1) - ham THUAN, dung chung server (API /api/ev, bao cao) va kiem thu.
// Nguyen tac quyen rieng tu: KHONG cookie, KHONG IP, KHONG ma nguoi dung, KHONG URL day du. Chi luu BO DEM GOP theo
// ngay (gio VN) x loai su kien x nhan (vd. "use" x "tienich:vang" = 42) -> khong the truy nguoc ve 1 nguoi.
//
// Loai su kien (client gui, server kiem lai bang allowlist / regex):
//   visit : 1 lan / phien tab (sessionStorage) - nhan = nguon truy cap da phan loai (google, facebook, zalo, truc-tiep...)
//   pv    : xem trang - nhan = doan dau cua duong dan (/gia-vang, /cinema, / ...)
//   use   : mo / chuyen sang 1 tien ich - nhan = "app" hoac "app:tab" (tienich:vang, huyenhoc:tarot, aiwrite...)
//   cta   : bam nut kiem tien - nhan thuoc CTA_IDS
//   wl    : gui form waitlist thanh cong (server tu ghi, client khong gui duoc) - nhan = nguon waitlist
import { appFromLocation } from "./app-routes";
import { WAITLIST_SOURCES } from "./waitlist";

/** Nut kiem tien duoc do (them nut moi -> them id vao day, server bo qua id la). */
export const CTA_IDS = Object.freeze([
  "aiviet-premium", // mo form "AI Viết Premium – sắp ra mắt"
  "tarot-report", // mo form "Báo cáo chuyên sâu cá nhân hóa" o Tarot
  "ngaytot-report", // ... o Ngày tốt
  "gold-alert", // mo form dang ky canh bao gia vang
  "donate", // bam nut "Ủng hộ" trong tien ich (mo QR)
  "donate-copy", // bam sao chep STK / noi dung chuyen khoan (nut Ủng hộ trong tien ich hoac trang /quyen-gop)
  "donate-amount", // chon / nhap so tien tren /quyen-gop (chi dem lan bam, KHONG luu so tien)
]);

/** Nhan hien thi cho /thong-ke + lenh /thongke (id la -> hien nguyen id). */
export const CTA_LABEL = Object.freeze({
  "aiviet-premium": "AI Viết Premium (mở form)",
  "tarot-report": "Báo cáo Tarot (mở form)",
  "ngaytot-report": "Báo cáo Ngày tốt (mở form)",
  "gold-alert": "Cảnh báo giá vàng (mở form)",
  donate: "Ủng hộ: mở QR trong tiện ích",
  "donate-copy": "Ủng hộ: sao chép STK / nội dung",
  "donate-amount": "Ủng hộ: chọn số tiền (/quyen-gop)",
});

/** Tien ich chinh can bao cao rieng (nhan "use" -> ten hien thi). Nhan khac van dem, hien o muc "Khác". */
export const UTILITIES = Object.freeze({
  "tienich:vang": "Giá vàng",
  "tienich:tygia": "Tỷ giá",
  "huyenhoc:ngaytot": "Ngày tốt",
  "huyenhoc:quesang": "Quẻ sáng",
  "huyenhoc:tarot": "Tarot",
  aiwrite: "AI Viết",
  cinema: "Rạp phim",
  notes: "Ghi chú",
});

const EVENT_NAMES = new Set(["visit", "pv", "use", "cta"]);
const USE_RE = /^[a-z]{2,16}(:[a-z]{2,12})?$/;
const PV_RE = /^\/[a-z0-9-]{0,40}$/;
const SRC_RE = /^[a-z0-9.-]{1,40}$/;
export const MAX_BATCH = 20;

/** Doan dau duong dan, chuan hoa: "/gia-vang/ngay/01-12-2026" -> "/gia-vang"; la / qua dai -> null. */
export function pvPath(pathname) {
  const seg = String(pathname || "/").split(/[?#]/)[0].split("/").filter(Boolean)[0] || "";
  const p = `/${seg.toLowerCase()}`;
  return PV_RE.test(p) ? p : null;
}

/** Tien ich dang dung theo URL (Desktop dong bo URL khi mo / doi tab cua so) -> "app" | "app:tab" | null. */
export function utilityOf(pathname, search = "") {
  const path = String(pathname || "/");
  if (path === "/cinema" || path.startsWith("/cinema/")) return "cinema";
  if (path.startsWith("/gia-vang/")) return "tienich:vang";
  if (path.startsWith("/ty-gia/")) return "tienich:tygia";
  const a = appFromLocation(path, search);
  if (!a) return null;
  const key = a.tab && (a.app === "tienich" || a.app === "huyenhoc") ? `${a.app}:${a.tab}` : a.app;
  return USE_RE.test(key) ? key : null;
}

// Nguon truy cap: host -> nhom de doc. utm_source (neu co) uu tien hon referrer.
const SOURCE_HOSTS = [
  [/(^|\.)google\./, "google"],
  [/(^|\.)bing\.com$/, "bing"],
  [/(^|\.)coccoc\.com$/, "coccoc"],
  [/(^|\.)duckduckgo\.com$/, "duckduckgo"],
  [/(^|\.)yahoo\./, "yahoo"],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/, "facebook"],
  [/(^|\.)zalo\.(me|vn)$/, "zalo"],
  [/(^|\.)tiktok\.com$/, "tiktok"],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "youtube"],
  [/(^|\.)instagram\.com$/, "instagram"],
  [/(^|\.)threads\.(net|com)$/, "threads"],
  [/(^|\.)(t\.co|x\.com|twitter\.com)$/, "x"],
  [/(^|\.)(t\.me|telegram\.org)$/, "telegram"],
  [/(^|\.)github\.(com|io)$/, "github"],
  [/(^|\.)reddit\.com$/, "reddit"],
  [/(^|\.)(chatgpt\.com|openai\.com|perplexity\.ai|gemini\.google\.com|copilot\.microsoft\.com)$/, "ai-chat"],
];

/**
 * Phan loai nguon cho su kien "visit". `ref` = host cua document.referrer (client chi gui host, khong gui URL),
 * `utm` = utm_source tren URL, `self` = host cua site (truy cap noi bo -> "noi-bo").
 */
export function classifySource({ ref, utm, self } = {}) {
  const u = String(utm || "").toLowerCase().trim().replace(/[^a-z0-9.-]/g, "").slice(0, 30);
  if (u) return `utm:${u}`;
  const host = String(ref || "").toLowerCase().trim().replace(/^www\./, "");
  if (!host) return "truc-tiep";
  if (!SRC_RE.test(host)) return "khac";
  const me = String(self || "").toLowerCase().replace(/^www\./, "");
  if (me && host === me) return "noi-bo";
  for (const [re, name] of SOURCE_HOSTS) if (re.test(host)) return name;
  return host.endsWith(".vercel.app") ? "noi-bo" : host;
}

/** Kiem 1 su kien tu client -> { name, dim } hop le, hoac null (bo qua im lang). */
export function sanitizeEvent(raw, ctx = {}) {
  if (!raw || typeof raw !== "object") return null;
  const name = String(raw.n || "");
  if (!EVENT_NAMES.has(name)) return null;
  if (name === "visit") return { name, dim: classifySource({ ref: raw.ref, utm: raw.utm, self: ctx.self }) };
  const d = String(raw.d || "").slice(0, 60);
  if (name === "pv") return PV_RE.test(d) ? { name, dim: d } : null;
  if (name === "use") return USE_RE.test(d) ? { name, dim: d } : null;
  if (name === "cta") return CTA_IDS.includes(d) ? { name, dim: d } : null;
  return null;
}

/** Gop lo su kien (toi da MAX_BATCH) -> Map "name\u0000dim" -> so lan. */
export function aggregate(rawEvents, ctx) {
  const out = new Map();
  for (const raw of (Array.isArray(rawEvents) ? rawEvents : []).slice(0, MAX_BATCH)) {
    const e = sanitizeEvent(raw, ctx);
    if (!e) continue;
    const k = `${e.name}\u0000${e.dim}`;
    out.set(k, (out.get(k) || 0) + 1);
  }
  return out;
}

const pct = (a, b) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);

/**
 * Pheu chuyen doi trong khoang ngay cua bao cao (Task 52) - tu bo dem gop, khong du lieu ca nhan:
 *  waitlist: moi nguon = bam mo form (cta:<nguon>) -> dang ky thanh cong (wl:<nguon>, server ghi, bo email kiem thu).
 *  donate  : xem /quyen-gop (pv) + mo QR trong tien ich + chon so tien + sao chep STK / noi dung.
 * @param {{ by?: Record<string, { dim: string, n: number }[]> } | null} report ket qua metricsReport
 */
export function conversionRows(report) {
  const get = (name, dim) => report?.by?.[name]?.find((x) => x.dim === dim)?.n || 0;
  const waitlist = Object.entries(WAITLIST_SOURCES).map(([source, def]) => {
    const open = get("cta", source);
    const submit = get("wl", source);
    return { source, label: def.label, open, submit, rate: pct(submit, open) };
  });
  const sum = (k) => waitlist.reduce((a, r) => a + r[k], 0);
  const total = { open: sum("open"), submit: sum("submit") };
  return {
    waitlist,
    waitlistTotal: { ...total, rate: pct(total.submit, total.open) },
    donate: { page: get("pv", "/quyen-gop"), open: get("cta", "donate"), amount: get("cta", "donate-amount"), copy: get("cta", "donate-copy") },
  };
}
