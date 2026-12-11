// Adapter ty gia theo ngan hang (spec v5 Phase 3.2: /ty-gia/[ngoai-te]/[ngan-hang] CHI ngan hang co du lieu that).
// Vietcombank da co o adapter fx (XML, gioi han 1 request / 5 phut) -> KHONG goi lai o day; trang lay VCB tu resource fx.
// 3 nguon doc duoc tu may chu nuoc ngoai (khao sat: docs/data/samples/phase3/report.tsv), moi nguon 1 ham parse rieng:
//   1) BIDV        bidv.com.vn/ServicesBIDV/ExchangeDetailServlet  - POST {"data":"dd/mm/yyyy"} -> JSON
//   2) Techcombank techcombank.com/…/_jcr_content.exchange-rates.integration.json - JSON
//   3) VietinBank  vietinbank.vn/ca-nhan/ty-gia-khcn               - bang HTML render san o may chu
// Thanh cong khi co it nhat 1 ngan hang (ngan hang loi -> bo qua, KHONG bia so). Moi luot: 3 request.
import { fetchHtml, fetchJson, sourceUrl, type FetchImpl } from "../fetcher";
import { withCircuit } from "../circuit";
import { vnDateTime } from "./gold";
import { SourceError, type FxBankId, type FxBankItem, type Snapshot } from "../types";

export const FXBANK_SOURCES = {
  bidv: { env: "DATA_FXBANK_BIDV_URL", url: "https://bidv.com.vn/ServicesBIDV/ExchangeDetailServlet", name: "BIDV" },
  techcombank: {
    env: "DATA_FXBANK_TCB_URL",
    url: "https://techcombank.com/content/techcombank/web/vn/vi/cong-cu-tien-ich/ty-gia/_jcr_content.exchange-rates.integration.json",
    name: "Techcombank",
  },
  vietinbank: { env: "DATA_FXBANK_VIETINBANK_URL", url: "https://www.vietinbank.vn/ca-nhan/ty-gia-khcn", name: "VietinBank" },
} as const satisfies Record<FxBankId, { env: string; url: string; name: string }>;

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const CODE = /^[A-Z]{3}$/;

/** So kieu Anh "25,793" / "157.24" -> so · "-" / "" / 0 -> null. */
export function enNumber(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(/,/g, "").trim()) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** So kieu Viet "25.605" / "155,60" / "81.121,00" (co the kem "#", "&") -> so · "-" -> null. */
export function viNumber(s: string): number | null {
  const t = s.replace(/[^\d.,]/g, "");
  if (!t) return null;
  const n = Number(t.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
}

function item(bank: FxBankId, code: string, buyCash: number | null, buyTransfer: number | null, sell: number | null, updatedAt: string): FxBankItem | null {
  if (!CODE.test(code) || (!buyCash && !buyTransfer && !sell)) return null;
  return { bank, bankName: FXBANK_SOURCES[bank].name, code, buyCash, buyTransfer, sell, updatedAt };
}

/** BIDV: { day_vi: "09/12/2026", hour: "11:07", data: [{ currency, muaTm, muaCk, ban }] }. Bo dong menh gia "USD(1-2-5)". */
export function parseBidv(json: unknown, fetchedAt: string): FxBankItem[] {
  if (!isObj(json) || !Array.isArray(json.data)) throw new SourceError("parse", "BIDV: sai cấu trúc");
  const updatedAt = vnDateTime(`${String(json.day_vi ?? "")} ${String(json.hour ?? "")}`, fetchedAt);
  const out: FxBankItem[] = [];
  for (const r of json.data) {
    if (!isObj(r)) continue;
    const it = item("bidv", String(r.currency ?? "").trim(), enNumber(r.muaTm), enNumber(r.muaCk), enNumber(r.ban), updatedAt);
    if (it) out.push(it);
  }
  if (!out.length) throw new SourceError("empty", "BIDV: không có tỷ giá");
  return out;
}

/**
 * Techcombank: { exchangeRate: { data: [{ sourceCurrency, label, bidRateTM, bidRateCK, askRate, askRateTM, inputDate }] } }.
 * USD co 3 dong theo menh gia -> lay dong "USD (50,100)" (dong duy nhat co gia chuyen khoan). Ban ra = askRate (chuyen khoan),
 * khong co thi askRateTM (tien mat).
 */
/**
 * inputDate cua Techcombank ghi gio Viet Nam nhung gan hau to "Z" ("2026-12-09T18:00:23.928Z" = 18:00 gio VN, khop
 * updatedTimes "18:00:23") -> tru 7 gio. Ket qua sau gio lay (sai lech dong ho nguon) -> dung gio lay.
 */
export function tcbTime(v: unknown, fetchedAt: string): string {
  const t = typeof v === "string" ? Date.parse(v) : NaN;
  if (!Number.isFinite(t)) return fetchedAt;
  const utc = t - 7 * 3600_000;
  return utc > Date.parse(fetchedAt) ? fetchedAt : new Date(utc).toISOString();
}

export function parseTechcombank(json: unknown, fetchedAt: string): FxBankItem[] {
  const rows = isObj(json) && isObj(json.exchangeRate) && Array.isArray(json.exchangeRate.data) ? json.exchangeRate.data : null;
  if (!rows) throw new SourceError("parse", "Techcombank: sai cấu trúc");
  const best = new Map<string, FxBankItem>();
  for (const r of rows) {
    if (!isObj(r)) continue;
    const code = String(r.sourceCurrency ?? "").trim();
    const label = String(r.label ?? "");
    if (code === "USD" && label.replace(/\s/g, "") !== "USD" && !/50\s*,\s*100/.test(label)) continue;
    const at = tcbTime(r.inputDate, fetchedAt);
    const it = item("techcombank", code, enNumber(r.bidRateTM), enNumber(r.bidRateCK), enNumber(r.askRate) ?? enNumber(r.askRateTM), at);
    if (it && !best.has(code)) best.set(code, it);
  }
  const out = [...best.values()];
  if (!out.length) throw new SourceError("empty", "Techcombank: không có tỷ giá");
  return out;
}

const text = (html: string) => html.replace(/<!--.*?-->/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

/**
 * VietinBank: bang dau tien "Ngoai te | Mua tien mat & Sec | Mua chuyen khoan | Ban". Dong phu "& 24.865" (gia mua
 * menh gia nho) khong co ma tien -> bo. Trang khong ghi gio cap nhat -> updatedAt = gio lay.
 */
export function parseVietinbank(html: string, fetchedAt: string): FxBankItem[] {
  const start = html.search(/<table[\s>]/i);
  const end = start >= 0 ? html.indexOf("</table>", start) : -1;
  if (start < 0 || end < 0) throw new SourceError("parse", "VietinBank: không thấy bảng tỷ giá");
  const table = html.slice(start, end);
  if (!/Chuyển khoản|Transfer/i.test(table)) throw new SourceError("parse", "VietinBank: bảng không phải tỷ giá");
  const out: FxBankItem[] = [];
  for (const tr of table.split(/<tr[\s>]/i).slice(1)) {
    const cells = [...tr.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => text(m[1]));
    if (cells.length < 4) continue;
    const it = item("vietinbank", cells[0], viNumber(cells[1]), viNumber(cells[2]), viNumber(cells[3]), fetchedAt);
    if (it) out.push(it);
  }
  if (!out.length) throw new SourceError("empty", "VietinBank: không có tỷ giá");
  return out;
}

/** "dd/mm/yyyy" theo gio Viet Nam (tham so POST cua BIDV). */
export function vnDmy(now: number = Date.now()): string {
  const d = new Date(now + 7 * 3600_000);
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;
}

async function fromBank(bank: FxBankId, fetchImpl?: FetchImpl): Promise<FxBankItem[]> {
  const src = FXBANK_SOURCES[bank];
  const url = sourceUrl(src.env, src.url);
  if (!url) throw new SourceError("empty", `${src.name}: đã tắt bằng ENV`);
  return withCircuit(`fxbank:${bank}`, async () => {
    const at = new Date().toISOString();
    if (bank === "bidv") return parseBidv(await fetchJson(url, { fetchImpl, postJson: JSON.stringify({ data: vnDmy() }) }), at);
    if (bank === "techcombank") return parseTechcombank(await fetchJson(url, { fetchImpl }), at);
    return parseVietinbank(await fetchHtml(url, { fetchImpl }), at);
  });
}

export const FXBANK_IDS = Object.keys(FXBANK_SOURCES) as FxBankId[];

/** 1 luot lam moi: 3 ngan hang song song; thanh cong khi >= 1 ngan hang co du lieu. */
export async function loadFxBank(fetchImpl?: FetchImpl): Promise<Snapshot<FxBankItem[]>> {
  const settled = await Promise.allSettled(FXBANK_IDS.map((b) => fromBank(b, fetchImpl)));
  const data: FxBankItem[] = [];
  const sources: string[] = [];
  const errors: string[] = [];
  settled.forEach((r, i) => {
    const bank = FXBANK_IDS[i];
    if (r.status === "fulfilled") {
      data.push(...r.value);
      sources.push(FXBANK_SOURCES[bank].name);
    } else {
      const why = r.reason instanceof Error ? r.reason.message : String(r.reason);
      errors.push(why);
      console.warn(`[data] fxbank:${bank} lỗi – ${why}`);
    }
  });
  if (!data.length) throw new SourceError("empty", `fxbank: không ngân hàng nào trả tỷ giá (${errors.join("; ")})`);
  return { data, fetchedAt: new Date().toISOString(), sources };
}
