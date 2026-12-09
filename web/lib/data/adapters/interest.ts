// Adapter lai suat tien gui (spec v5 1.2). Nguon la HTML -> parse bang regex, kiem chung tren mau da luu
// docs/data/samples/interest-*.html (luu mau TRUOC khi viet parser; nguon doi dinh dang -> test bao ngay).
//   - VietinBank: bang "Kỳ hạn | VND (%/năm) | USD | EUR" render san o may chu (1 request).
//   - Agribank : trang /vn/lai-suat-tien-gui nap bang bang $('.tab1').load('<manh HTML>') -> goi thang manh HTML
//                (1 request); manh tra 404 / doi cau truc -> doc lai duong dan tu trang khung (them 1 request).
// Chi lay cot VND, ky han tinh bang thang; bo "Dưới 1 tháng" (ky han tuan) va "Tiền gửi thanh toán".
import { fetchHtml, sourceUrl, type FetchImpl } from "../fetcher";
import { withCircuit } from "../circuit";
import { SourceError, type InterestItem, type Snapshot } from "../types";

export const INTEREST_SOURCES = {
  vietinbank: {
    env: "DATA_INTEREST_VIETINBANK_URL",
    url: "https://www.vietinbank.vn/ca-nhan/cong-cu-tien-ich/lai-suat-khcn",
    name: "VietinBank",
  },
  agribank: {
    env: "DATA_INTEREST_AGRIBANK_URL",
    url: "https://www.agribank.com.vn/wcm/connect/ttkhac/lai-suat/lai-suat-cn?source=library&srv=cmpnt&cmpntid=c1687c7c-142f-4616-a8b0-02f09a14f844",
    page: "https://www.agribank.com.vn/vn/lai-suat-tien-gui",
    name: "Agribank",
  },
} as const;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (all, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : all;
    }
    return ENTITIES[e.toLowerCase()] ?? all;
  });
}

const cellText = (html: string) =>
  decodeEntities(html.replace(/<!--[\s\S]*?-->/g, "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

/** Moi <table> -> mang dong, moi dong -> mang o (text thuan). */
export function tables(html: string): string[][][] {
  return [...html.matchAll(/<table\b[\s\S]*?<\/table>/gi)].map((t) =>
    [...t[0].matchAll(/<tr\b[\s\S]*?<\/tr>/gi)]
      .map((tr) => [...tr[0].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => cellText(c[1])))
      .filter((r) => r.length),
  );
}

/** "2,6 %" / "2.6%" -> 2.6 · "-" / "0%" / ngoai (0, 20) -> null. */
export function rateValue(s: string | undefined): number | null {
  const m = s?.replace(",", ".").match(/(\d+(?:\.\d+)?)/);
  const n = m ? Number(m[1]) : NaN;
  return Number.isFinite(n) && n > 0 && n < 20 ? n : null;
}

/**
 * Nhan ky han -> so thang NGAN NHAT dong do ap dung. null = bo (duoi 1 thang, tien gui thanh toan, khong nhan ra).
 *   "Không kỳ hạn" -> 0 · "6 Tháng" -> 6 · "Từ 1 tháng đến dưới 2 tháng" -> 1 · "Trên 12 tháng đến 13 tháng" -> 13
 *   "Trên 13 tháng đến dưới 18 tháng" -> 14 · "Trên 36 tháng" -> 37 · "Từ 24 tháng trở lên" -> 24
 */
export function termMonths(label: string): number | null {
  const s = label.toLowerCase().normalize("NFC");
  if (/không kỳ hạn|khong ky han/.test(s)) return 0;
  if (/thanh toán|dưới 1 tháng|tuần|ngày/.test(s)) return null;
  const trenDen = s.match(/trên\s+(\d+)\s*tháng\s+đến\s+(?!dưới)(\d+)\s*tháng/);
  if (trenDen) return Number(trenDen[2]);
  const tren = s.match(/trên\s+(\d+)\s*tháng/);
  if (tren) return Number(tren[1]) + 1;
  const n = s.match(/(\d+)\s*tháng/);
  return n ? Number(n[1]) : null;
}

/** Tim bang co tieu de "Kỳ hạn"/"Kì hạn" + cot VND -> InterestItem[] (cot VND). */
export function parseTermTable(html: string, bank: string, bankName: string, fetchedAt: string): InterestItem[] {
  for (const rows of tables(html)) {
    const head = rows[0] || [];
    if (!/^k[ìỳ] hạn/i.test(head[0] || "")) continue;
    const vnd = head.findIndex((c) => /^VND\b/i.test(c));
    if (vnd < 1) continue;
    const out: InterestItem[] = [];
    const seen = new Set<number>();
    for (const r of rows.slice(1)) {
      const months = termMonths(r[0] || "");
      const rate = rateValue(r[vnd]);
      if (months === null || rate === null || seen.has(months)) continue;
      seen.add(months);
      out.push({ bank, bankName, term: r[0], termMonths: months, rate, currency: "VND", channel: "Tại quầy", updatedAt: fetchedAt });
    }
    if (out.length >= 3) return out.sort((a, b) => a.termMonths - b.termMonths);
  }
  throw new SourceError("parse", `${bankName}: không thấy bảng lãi suất`);
}

/** Duong dan manh HTML bang lai suat ca nhan tren trang khung Agribank. */
export function agribankFragmentUrl(pageHtml: string): string | null {
  const m = pageHtml.match(/\$\(\s*['"]\.tab1['"]\s*\)\s*\.load\(\s*['"]([^'"]+)['"]/);
  return m ? new URL(decodeEntities(m[1]), INTEREST_SOURCES.agribank.page).toString() : null;
}

async function loadVietinbank(fetchImpl?: FetchImpl): Promise<InterestItem[]> {
  const src = INTEREST_SOURCES.vietinbank;
  const url = sourceUrl(src.env, src.url);
  if (!url) throw new SourceError("empty", `${src.name}: đã tắt bằng ENV`);
  return withCircuit("interest:vietinbank", async () => parseTermTable(await fetchHtml(url, { fetchImpl }), "vietinbank", src.name, new Date().toISOString()));
}

async function loadAgribank(fetchImpl?: FetchImpl): Promise<InterestItem[]> {
  const src = INTEREST_SOURCES.agribank;
  const url = sourceUrl(src.env, src.url);
  if (!url) throw new SourceError("empty", `${src.name}: đã tắt bằng ENV`);
  return withCircuit("interest:agribank", async () => {
    const at = new Date().toISOString();
    try {
      return parseTermTable(await fetchHtml(url, { fetchImpl }), "agribank", src.name, at);
    } catch (err) {
      // Chi doc lai trang khung khi manh doi cho (404) / doi cau truc; URL do ENV ghi de thi khong tu doan
      const moved = err instanceof SourceError && (err.status === 404 || err.kind === "parse");
      if (!moved || url !== src.url) throw err;
      const fresh = agribankFragmentUrl(await fetchHtml(src.page, { fetchImpl }));
      if (!fresh) throw err;
      return parseTermTable(await fetchHtml(fresh, { fetchImpl }), "agribank", src.name, at);
    }
  });
}

export async function loadInterest(fetchImpl?: FetchImpl): Promise<Snapshot<InterestItem[]>> {
  const banks = [
    { name: INTEREST_SOURCES.vietinbank.name, run: loadVietinbank },
    { name: INTEREST_SOURCES.agribank.name, run: loadAgribank },
  ];
  const settled = await Promise.allSettled(banks.map((b) => b.run(fetchImpl)));
  const data: InterestItem[] = [];
  const sources: string[] = [];
  settled.forEach((s, i) => {
    if (s.status === "fulfilled") {
      data.push(...s.value);
      sources.push(banks[i].name);
    } else console.warn(`[data] interest:${banks[i].name} lỗi – ${s.reason instanceof Error ? s.reason.message : s.reason}`);
  });
  if (!data.length) throw new SourceError("empty", "interest: mọi nguồn đều lỗi");
  return { data, fetchedAt: new Date().toISOString(), sources };
}
