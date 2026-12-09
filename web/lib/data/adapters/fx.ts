// Adapter ty gia (spec v5 1.2):
//   1) Vietcombank XML (portal.vietcombank.com.vn pXML.aspx) - boc <Exrate CurrencyCode Buy Transfer Sell> bang regex,
//      khong can thu vien XML. Chinh file ghi "Only one request every 5 minutes!" -> TTL 15 phut (lib/data/ttl.ts).
//   2) open.er-api.com (JSON, co so USD) - ty gia trung binh thi truong: gan `mid` cho moi ma + bo sung ma VCB khong co
//      (TWD, LAK, KHR...). Thanh cong khi co it nhat 1 nguon. Moi luot: 2 request.
import { fetchJson, fetchXml, sourceUrl, type FetchImpl } from "../fetcher";
import { withCircuit } from "../circuit";
import { SourceError, type FxItem, type Snapshot } from "../types";

export const FX_SOURCES = {
  vcb: { env: "DATA_FX_VCB_URL", url: "https://portal.vietcombank.com.vn/Usercontrols/TVPortal.TyGia/pXML.aspx", label: "Vietcombank" },
  er: { env: "DATA_FX_ER_URL", url: "https://open.er-api.com/v6/latest/USD", label: "open.er-api" },
} as const;

/** Ma lay tu open.er-api (giu dung danh sach cong cu Ty gia dang hien, lib/market.js FX_CODES). */
export const ER_CODES = ["USD", "EUR", "JPY", "CNY", "KRW", "GBP", "AUD", "SGD", "THB", "TWD", "HKD", "CAD", "CHF", "MYR", "LAK", "KHR", "RUB", "INR"] as const;

export const FX_NAMES: Record<string, string> = {
  USD: "Đô la Mỹ", EUR: "Euro", JPY: "Yên Nhật", CNY: "Nhân dân tệ", KRW: "Won Hàn", GBP: "Bảng Anh", AUD: "Đô Úc",
  SGD: "Đô Singapore", THB: "Baht Thái", TWD: "Đài tệ", HKD: "Đô Hồng Kông", CAD: "Đô Canada", CHF: "Franc Thụy Sĩ",
  MYR: "Ringgit", LAK: "Kíp Lào", KHR: "Riel", RUB: "Rúp Nga", INR: "Rupee Ấn", DKK: "Krone Đan Mạch", KWD: "Dinar Kuwait",
  NOK: "Krone Na Uy", SAR: "Riyal Ả Rập Xê Út", SEK: "Krona Thụy Điển",
};

/** "25,730.00" -> 25730 · "-" / "" -> null. */
export function vcbNumber(s: string | undefined): number | null {
  if (!s) return null;
  const n = Number(s.replace(/,/g, "").trim());
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** "12/9/2026 8:54:15 PM" (thang/ngay/nam, gio Viet Nam) -> ISO. */
export function vcbDateTime(s: string | undefined, fallback: string): string {
  const m = s?.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?/i);
  if (!m) return fallback;
  const [, mo, d, y, hRaw, mi, se = "0", ap] = m;
  let h = +hRaw % 12;
  if (!ap) h = +hRaw;
  else if (ap.toUpperCase() === "PM") h += 12;
  const t = Date.UTC(+y, +mo - 1, +d, h - 7, +mi, +se);
  return Number.isFinite(t) ? new Date(t).toISOString() : fallback;
}

function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/(\w+)\s*=\s*"([^"]*)"/g)) out[m[1]] = m[2];
  return out;
}

/** VCB XML -> FxItem[] (dong khong co gia nao -> bo). */
export function parseVcb(xml: string, fetchedAt: string): FxItem[] {
  if (!/<ExrateList[\s>]/i.test(xml)) throw new SourceError("parse", "Vietcombank: không phải ExrateList");
  const updatedAt = vcbDateTime(xml.match(/<DateTime>([^<]+)<\/DateTime>/i)?.[1], fetchedAt);
  const out: FxItem[] = [];
  for (const m of xml.matchAll(/<Exrate\b([^>]*?)\/?>/gi)) {
    const a = attrs(m[1]);
    const code = (a.CurrencyCode || "").trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(code)) continue;
    const buy = vcbNumber(a.Buy);
    const transfer = vcbNumber(a.Transfer);
    const sell = vcbNumber(a.Sell);
    if (!buy && !transfer && !sell) continue;
    out.push({ code, name: FX_NAMES[code] || (a.CurrencyName || code).trim(), buy, transfer, sell, mid: null, source: FX_SOURCES.vcb.label, updatedAt });
  }
  if (!out.length) throw new SourceError("empty", "Vietcombank: không có tỷ giá");
  return out;
}

/** open.er-api -> { code: VND / 1 don vi } + gio cap nhat. */
export function parseEr(json: unknown, fetchedAt: string): { mid: Record<string, number>; updatedAt: string } {
  const j = (typeof json === "object" && json !== null ? json : {}) as { result?: unknown; rates?: Record<string, unknown>; time_last_update_unix?: unknown };
  const vnd = typeof j.rates?.VND === "number" ? j.rates.VND : NaN;
  if (j.result !== "success" || !j.rates || !(vnd > 0)) throw new SourceError("parse", "open.er-api: thiếu VND");
  const mid: Record<string, number> = {};
  for (const [code, r] of Object.entries(j.rates)) if (typeof r === "number" && r > 0 && code !== "VND") mid[code] = vnd / r;
  const unix = typeof j.time_last_update_unix === "number" ? j.time_last_update_unix : 0;
  return { mid, updatedAt: unix ? new Date(unix * 1000).toISOString() : fetchedAt };
}

/** Ghep VCB + mid open.er-api (ham thuan, kiem thu duoc). */
export function mergeFx(vcb: FxItem[] | null, er: { mid: Record<string, number>; updatedAt: string } | null): FxItem[] {
  const out = (vcb || []).map((x) => ({ ...x, mid: er?.mid[x.code] ?? null }));
  if (er) {
    const have = new Set(out.map((x) => x.code));
    for (const code of ER_CODES) {
      const mid = er.mid[code];
      if (have.has(code) || !mid) continue;
      out.push({ code, name: FX_NAMES[code] || code, buy: null, transfer: null, sell: null, mid, source: FX_SOURCES.er.label, updatedAt: er.updatedAt });
    }
  }
  return out;
}

export async function loadFx(fetchImpl?: FetchImpl): Promise<Snapshot<FxItem[]>> {
  const vcbUrl = sourceUrl(FX_SOURCES.vcb.env, FX_SOURCES.vcb.url);
  const erUrl = sourceUrl(FX_SOURCES.er.env, FX_SOURCES.er.url);
  const [vcb, er] = await Promise.allSettled([
    vcbUrl ? withCircuit("fx:vcb", async () => parseVcb(await fetchXml(vcbUrl, { fetchImpl }), new Date().toISOString())) : Promise.reject(new SourceError("empty", "Vietcombank: đã tắt bằng ENV")),
    erUrl ? withCircuit("fx:er", async () => parseEr(await fetchJson(erUrl, { fetchImpl }), new Date().toISOString())) : Promise.reject(new SourceError("empty", "open.er-api: đã tắt bằng ENV")),
  ]);
  const sources: string[] = [];
  if (vcb.status === "fulfilled") sources.push(FX_SOURCES.vcb.label);
  else console.warn(`[data] fx:vcb lỗi – ${vcb.reason instanceof Error ? vcb.reason.message : vcb.reason}`);
  if (er.status === "fulfilled") sources.push(FX_SOURCES.er.label);
  else console.warn(`[data] fx:er lỗi – ${er.reason instanceof Error ? er.reason.message : er.reason}`);
  const data = mergeFx(vcb.status === "fulfilled" ? vcb.value : null, er.status === "fulfilled" ? er.value : null);
  if (!data.length) throw new SourceError("empty", "fx: mọi nguồn đều lỗi");
  return { data, fetchedAt: new Date().toISOString(), sources };
}
