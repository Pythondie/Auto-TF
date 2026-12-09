// Adapter gia vang (spec v5 1.2): 3 nguon theo thu tu, moi nguon 1 ham parse rieng, chuan hoa ve GoldItem.
//   1) PNJ  edge-api.pnj.io (JSON, nghin dong / chi)            - nguon trong nuoc chinh (doc duoc tu may chu nuoc ngoai)
//   2) SJC  sjc.com.vn (JSON, dong / luong)                     - du phong trong nuoc, CHI goi khi PNJ loi.
//      Do tu may chu nuoc ngoai: 403 Cloudflare challenge (docs/data/sources.md) -> khong vuot chan, circuit rieng.
//   3) gold-api.com XAU (JSON, USD / oz)                        - vang the gioi, luon goi (khong phai du phong).
// Moi luot lam moi khi nguon khoe: 2 request (PNJ + XAU).
import { fetchJson, sourceUrl, type FetchImpl } from "../fetcher";
import { withCircuit } from "../circuit";
import { SourceError, type GoldItem, type Snapshot } from "../types";

export const GOLD_SOURCES = {
  pnj: { env: "DATA_GOLD_PNJ_URL", url: "https://edge-api.pnj.io/ecom-frontend/v1/get-gold-price?zone=00", label: "PNJ" },
  sjc: { env: "DATA_GOLD_SJC_URL", url: "https://sjc.com.vn/GoldPrice/Services/PriceService.ashx", label: "SJC" },
  xau: { env: "DATA_GOLD_XAU_URL", url: "https://api.gold-api.com/price/XAU", label: "gold-api.com" },
} as const;

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

/** So duong huu han; chuoi "13,650" / "" / "-" -> null. */
export function positive(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(/[^\d.]/g, "")) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** "09/12/2026 14:58:45" (gio Viet Nam) -> ISO; sai dinh dang -> fallback. */
export function vnDateTime(s: unknown, fallback: string): string {
  const m = typeof s === "string" ? s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/) : null;
  if (!m) return fallback;
  const [, d, mo, y, h, mi, se = "0"] = m;
  const t = Date.UTC(+y, +mo - 1, +d, +h - 7, +mi, +se);
  return Number.isFinite(t) ? new Date(t).toISOString() : fallback;
}

// Ma san pham PNJ -> ten hien thi (cac dong khac cua PNJ khong dua vao bang chinh)
export const PNJ_PICK: Record<string, string> = {
  SJC: "Vàng miếng SJC (PNJ)",
  N24K: "Nhẫn trơn PNJ 999.9",
  "24K": "Vàng nữ trang 999.9",
  "22K": "Vàng 916 (22K)",
  "75": "Vàng 750 (18K)",
  "58.5": "Vàng 585 (14K)",
  "41": "Vàng 416 (10K)",
};

/** PNJ: { data: [{ masp, tensp, giamua, giaban }], updateDate } (nghin dong / chi) -> VND / luong. */
export function parsePnj(json: unknown, fetchedAt: string): GoldItem[] {
  if (!isObj(json) || !Array.isArray(json.data)) throw new SourceError("parse", "PNJ: sai cấu trúc");
  const updatedAt = vnDateTime(json.updateDate, fetchedAt);
  const out: GoldItem[] = [];
  for (const r of json.data) {
    if (!isObj(r)) continue;
    const code = String(r.masp ?? "");
    if (!Object.hasOwn(PNJ_PICK, code)) continue;
    const buy = positive(r.giamua);
    const sell = positive(r.giaban);
    if (!buy || !sell) continue;
    out.push({ id: `pnj:${code}`, brand: "PNJ", name: PNJ_PICK[code], buy: buy * 10_000, sell: sell * 10_000, unit: "VND/lượng", updatedAt });
  }
  if (!out.length) throw new SourceError("empty", "PNJ: không có dòng giá hợp lệ");
  return out;
}

/** SJC: { data: [{ TypeName, BranchName, BuyValue, SellValue }] } (dong / luong), moi loai 1 dong (uu tien HCM). */
export function parseSjc(json: unknown, fetchedAt: string): GoldItem[] {
  if (!isObj(json) || !Array.isArray(json.data)) throw new SourceError("parse", "SJC: sai cấu trúc");
  const seen = new Map<string, GoldItem>();
  for (const r of json.data) {
    if (!isObj(r)) continue;
    const name = String(r.TypeName ?? "").trim();
    const buyK = positive(r.Buy);
    const sellK = positive(r.Sell);
    const buy = positive(r.BuyValue) ?? (buyK ? buyK * 1000 : null);
    const sell = positive(r.SellValue) ?? (sellK ? sellK * 1000 : null);
    if (!name || !buy || !sell) continue;
    const hcm = /hồ chí minh|ho chi minh/i.test(String(r.BranchName ?? ""));
    if (!seen.has(name) || hcm) seen.set(name, { id: `sjc:${name}`, brand: "SJC", name, buy, sell, unit: "VND/lượng", updatedAt: fetchedAt });
  }
  const out = [...seen.values()].slice(0, 8);
  if (!out.length) throw new SourceError("empty", "SJC: không có dòng giá hợp lệ");
  return out;
}

/** gold-api.com: { price, updatedAt } (USD / oz) -> 1 dong "the gioi" (mua = ban = gia giao ngay). */
export function parseXau(json: unknown, fetchedAt: string): GoldItem {
  const price = isObj(json) ? positive(json.price) : null;
  if (!isObj(json) || !price) throw new SourceError("parse", "gold-api: thiếu giá");
  const at = typeof json.updatedAt === "string" && Number.isFinite(Date.parse(json.updatedAt)) ? new Date(json.updatedAt).toISOString() : fetchedAt;
  return { id: "world:XAU", brand: "Thế giới", name: "Vàng thế giới (XAU)", buy: price, sell: price, unit: "USD/oz", updatedAt: at };
}

type Key = keyof typeof GOLD_SOURCES;

async function fromSource<T>(key: Key, parse: (json: unknown, at: string) => T, fetchImpl?: FetchImpl): Promise<T> {
  const src = GOLD_SOURCES[key];
  const url = sourceUrl(src.env, src.url);
  if (!url) throw new SourceError("empty", `${src.label}: đã tắt bằng ENV`);
  return withCircuit(`gold:${key}`, async () => parse(await fetchJson(url, { fetchImpl }), new Date().toISOString()));
}

/**
 * 1 luot lam moi: PNJ -> (loi) SJC, song song voi XAU. Thanh cong CHI KHI co gia trong nuoc (gia the gioi la phu):
 * mat gia trong nuoc ma van "thanh cong" se ghi de ban last-good day du bang ban chi co gia the gioi.
 */
export async function loadGold(fetchImpl?: FetchImpl): Promise<Snapshot<GoldItem[]>> {
  const domestic = (async () => {
    try {
      return { items: await fromSource("pnj", parsePnj, fetchImpl), source: GOLD_SOURCES.pnj.label };
    } catch (pnjErr) {
      console.warn(`[data] gold:pnj lỗi – ${pnjErr instanceof Error ? pnjErr.message : pnjErr}; thử SJC`);
      return { items: await fromSource("sjc", parseSjc, fetchImpl), source: GOLD_SOURCES.sjc.label };
    }
  })();
  const [dom, world] = await Promise.allSettled([domestic, fromSource("xau", parseXau, fetchImpl)]);
  const data: GoldItem[] = [];
  const sources: string[] = [];
  if (dom.status === "rejected") {
    const why = dom.reason instanceof Error ? dom.reason.message : String(dom.reason);
    throw new SourceError(dom.reason instanceof SourceError ? dom.reason.kind : "empty", `gold: không có giá trong nước (${why})`);
  }
  data.push(...dom.value.items);
  sources.push(dom.value.source);
  if (world.status === "fulfilled") {
    data.push(world.value);
    sources.push(GOLD_SOURCES.xau.label);
  } else console.warn(`[data] gold:xau lỗi – ${world.reason instanceof Error ? world.reason.message : world.reason}`);
  return { data, fetchedAt: new Date().toISOString(), sources };
}
