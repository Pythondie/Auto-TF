// Gia vang + ty gia (CHI server, goi tu /api/market). Nhieu nguon, nguon nao loi thi bo qua (khong lam hong ca bang):
//   - SJC (sjc.com.vn, VND / luong) · PNJ (edge-api.pnj.io, nghin VND / chi) · vang the gioi gold-api.com (USD / oz)
//   - Ty gia open.er-api.com (co so USD, cap nhat hang ngay).
// Parser la ham thuan (kiem thu bang du lieu mau); fetchMarket gom tat ca, timeout ngan tung nguon.
import "server-only";

export const SOURCES = {
  sjc: "https://sjc.com.vn/GoldPrice/Services/PriceService.ashx",
  pnj: "https://edge-api.pnj.io/ecom-frontend/v1/get-gold-price?zone=00",
  xau: "https://api.gold-api.com/price/XAU",
  fx: "https://open.er-api.com/v6/latest/USD",
};
export const OZ_PER_LUONG = 37.5 / 31.1034768;
export const FX_CODES = ["USD", "EUR", "JPY", "CNY", "KRW", "GBP", "AUD", "SGD", "THB", "TWD", "HKD", "CAD", "CHF", "MYR", "LAK", "KHR", "RUB", "INR"];

const num = (v) => {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/[^\d.]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** SJC -> [{ id, name, buy, sell }] (VND / luong), moi loai 1 dong (uu tien chi nhanh Ho Chi Minh). */
export function parseSjc(json) {
  const rows = Array.isArray(json?.data) ? json.data : [];
  const seen = new Map();
  for (const r of rows) {
    const name = String(r?.TypeName || "").trim();
    const buy = num(r?.BuyValue) || (num(r?.Buy) && num(r.Buy) * 1000);
    const sell = num(r?.SellValue) || (num(r?.Sell) && num(r.Sell) * 1000);
    if (!name || !buy || !sell) continue;
    const hcm = /hồ chí minh|ho chi minh/i.test(String(r?.BranchName || ""));
    if (!seen.has(name) || hcm) seen.set(name, { id: `sjc:${name}`, name, buy, sell, source: "SJC" });
  }
  return [...seen.values()].slice(0, 8);
}

const PNJ_NAMES = { SJC: "Vàng miếng SJC (PNJ)", N24K: "Nhẫn trơn PNJ 999.9", "24K": "Vàng nữ trang 999.9", "18K": "Vàng 750 (18K)", "14K": "Vàng 585 (14K)", "10K": "Vàng 416 (10K)" };
/** PNJ -> [{ id, name, buy, sell }] (doi nghin VND / chi -> VND / luong). */
export function parsePnj(json) {
  const rows = Array.isArray(json?.data) ? json.data : [];
  return rows
    .filter((r) => Object.hasOwn(PNJ_NAMES, r?.masp) && num(r?.giaban) && num(r?.giamua))
    .map((r) => ({ id: `pnj:${r.masp}`, name: PNJ_NAMES[r.masp], buy: num(r.giamua) * 10_000, sell: num(r.giaban) * 10_000, source: "PNJ" }));
}

export function parseXau(json) {
  const usd = num(json?.price);
  return usd ? { usdPerOz: usd, at: String(json?.updatedAt || "") } : null;
}

/** open.er-api -> { vnd: { USD: 26074, ... } (VND / 1 don vi), at }. */
export function parseFx(json) {
  const r = json?.rates;
  if (json?.result !== "success" || !r || !num(r.VND)) return null;
  const vnd = {};
  for (const c of FX_CODES) if (num(r[c])) vnd[c] = r.VND / r[c];
  return { vnd, at: json.time_last_update_unix ? new Date(json.time_last_update_unix * 1000).toISOString() : "" };
}

async function getJson(url, fetchImpl, timeoutMs) {
  const res = await fetchImpl(url, {
    headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0 (compatible; TocVinhuni/1.0)" },
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** Gom tat ca nguon -> { gold[], world, fx, errors{}, at }. Khong nem loi. */
export async function fetchMarket({ fetchImpl = fetch, timeoutMs = 6000, now = Date.now() } = {}) {
  const jobs = {
    sjc: () => getJson(SOURCES.sjc, fetchImpl, timeoutMs).then(parseSjc),
    pnj: () => getJson(SOURCES.pnj, fetchImpl, timeoutMs).then(parsePnj),
    xau: () => getJson(SOURCES.xau, fetchImpl, timeoutMs).then(parseXau),
    fx: () => getJson(SOURCES.fx, fetchImpl, timeoutMs).then(parseFx),
  };
  const names = Object.keys(jobs);
  const settled = await Promise.allSettled(names.map((n) => jobs[n]()));
  const out = {};
  const errors = {};
  settled.forEach((s, i) => {
    const n = names[i];
    const empty = s.status === "fulfilled" && (!s.value || (Array.isArray(s.value) && !s.value.length));
    if (s.status === "rejected" || empty) errors[n] = s.status === "rejected" ? String(s.reason?.message || s.reason).slice(0, 80) : "trống";
    else out[n] = s.value;
  });
  const gold = [...(out.sjc || []), ...(out.pnj || [])];
  const usd = out.fx?.vnd?.USD;
  const world = out.xau ? { ...out.xau, vndPerLuong: usd ? Math.round(out.xau.usdPerOz * OZ_PER_LUONG * usd) : null } : null;
  return { gold, world, fx: out.fx || null, errors, at: new Date(now).toISOString() };
}
