// Hang so DUY NHAT cho tang du lieu (spec v5 muc 1.3) - cam hard-code TTL / timeout rai rac o noi khac.
// Don vi: giay (TTL) va mili giay (circuit, fetch).

/** Bang TTL v5 1.3: cache = Data Cache (unstable_cache), revalidate = ISR / s-maxage, lastGoodMaxAge = tuoi toi da cua ban du phong. */
export const TTL = {
  gold: { cache: 600, revalidate: 600, lastGoodMaxAge: 48 * 3600 },
  fx: { cache: 900, revalidate: 900, lastGoodMaxAge: 7 * 86400 }, // nguon VCB: ~1 request / 5 phut -> BAT BUOC >= 15 phut
  interest: { cache: 21600, revalidate: 21600, lastGoodMaxAge: 30 * 86400 },
  fxbank: { cache: 900, revalidate: 900, lastGoodMaxAge: 7 * 86400 }, // ty gia theo ngan hang (Phase 3): cung nhip voi fx
  tv: { cache: null, revalidate: null, lastGoodMaxAge: null }, // danh sach kenh tinh (lib/tv/channels.ts), khong cache dong
  tuVi: { cache: 86400, revalidate: 86400, lastGoodMaxAge: null }, // tinh theo ngay, khong co nguon ngoai
} as const;

/** Circuit breaker: 3 loi lien tiep -> mo 10 phut -> 1 request thu (half-open). */
export const CIRCUIT = { failThreshold: 3, openMs: 10 * 60_000 } as const;

/** Adapter nguon: timeout 5 giay / lan, thu lai 1 lan (chi loi mang / 5xx). UA ro rang, KHONG Referer gia, KHONG xoay UA. */
export const FETCH = { timeoutMs: 5000, retries: 1, userAgent: "diejj-bot/1.0 (+https://diejj.vercel.app)" } as const;

/** Phan hoi dang dung ban du phong (stale): CDN chi giu ngan de nguon song lai la cap nhat ngay. */
export const STALE_S_MAXAGE = 60;

/** Trang render tu may chu cho du lieu toi da bay nhieu ms, qua thi dung ban du phong / de client tu tai. */
export const SSR_WAIT_MS = 1200;

/**
 * GET /api/data/* cho toi da bay nhieu ms (< maxDuration 15 s cua route). Qua -> tra last-good ngay (stale) va giu
 * function lay tiep (after) cho luot sau; khong co last-good -> 503 bao tri. Khong bao gio treo toi khi bi giet.
 */
export const API_WAIT_MS = 8000;

/** Single-flight giu ket qua thanh cong them 3 giay: gom "duoi" dot request dong thoi trong luc Data Cache dang ghi. */
export const SINGLE_FLIGHT_GRACE_MS = 3000;

/** Cua so de coi 1 ket qua la "live" (vua lay tu nguon trong chinh request nay) thay vi "cache". */
export const LIVE_WINDOW_MS = 5000;

/**
 * Lich su (spec v5 Phase 2.6): API doc lich su cache 1 gio (CDN + Data Cache); chi cho phep cac range nay
 * (khong keo ca bang). Data Cache giu chuoi 365 ngay / item roi cat theo range -> 1 truy van DB / item / gio.
 */
export const HISTORY = { cacheS: 3600, ranges: { "7d": 7, "30d": 30, "90d": 90, "365d": 365 }, maxDays: 365 } as const;

/**
 * Last-good tu DB (Phase 2): doc lai DB toi da 10 phut / lan / resource / instance. Chua co ban du phong nao -> cho
 * toi da 2 giay; da co (bo nho / file) -> chi cho 300 ms, phan con lai chay nen.
 */
export const DB_LAST_GOOD = { recheckMs: 10 * 60_000, timeoutMs: 2000, quickMs: 300 } as const;

/** Backfill (Phase 2.5): nghi giua 2 request toi CUNG 1 nguon lich su; so ngay toi da 1 lan chay. */
export const BACKFILL = { delayMs: 1000, maxDays: 730 } as const;
