// Hang so DUY NHAT cho tang du lieu (spec v5 muc 1.3) - cam hard-code TTL / timeout rai rac o noi khac.
// Don vi: giay (TTL) va mili giay (circuit, fetch).

/** Bang TTL v5 1.3: cache = Data Cache (unstable_cache), revalidate = ISR / s-maxage, lastGoodMaxAge = tuoi toi da cua ban du phong. */
export const TTL = {
  gold: { cache: 600, revalidate: 600, lastGoodMaxAge: 48 * 3600 },
  fx: { cache: 900, revalidate: 900, lastGoodMaxAge: 7 * 86400 }, // nguon VCB: ~1 request / 5 phut -> BAT BUOC >= 15 phut
  interest: { cache: 21600, revalidate: 21600, lastGoodMaxAge: 30 * 86400 },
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

/** Single-flight giu ket qua thanh cong them 3 giay: gom "duoi" dot request dong thoi trong luc Data Cache dang ghi. */
export const SINGLE_FLIGHT_GRACE_MS = 3000;

/** Cua so de coi 1 ket qua la "live" (vua lay tu nguon trong chinh request nay) thay vi "cache". */
export const LIVE_WINDOW_MS = 5000;
