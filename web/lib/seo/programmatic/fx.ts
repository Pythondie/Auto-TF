// /ty-gia/[ngoai-te] va /ty-gia/[ngoai-te]/[ngan-hang] (spec v5 Phase 3.2): CHI ngoai te / ngan hang co gia that.
// Vietcombank lay tu resource fx (XML), BIDV / Techcombank / VietinBank tu resource fxbank.
import { BANKS, CURRENCIES, FX_BANKS, type Currency, type FxBankSlug } from "@/lib/registry/dimensions";
import type { DataResult, FxBankItem, FxItem } from "@/lib/data/types";
import { TTL } from "@/lib/data/ttl";
import { GUIDES } from "./guides";
import {
  capWords, changePct, ddmm, ddmmyyyy, fitDescription, fitTitle, hhmm, num, pct, pick, rate, seriesStats, signed, vnd, vnDayOf,
  orDash, type Faq, type PageLink, type PageModel, type SeriesPoint,
} from "./common";

/** 1 dong gia cua 1 ngan hang cho 1 ngoai te. */
export interface BankQuote {
  bank: FxBankSlug;
  bankName: string;
  buyCash: number | null;
  buyTransfer: number | null;
  sell: number | null;
  updatedAt: string;
}

const pos = (n: number | null | undefined): n is number => typeof n === "number" && Number.isFinite(n) && n > 0;

/** Gia cua moi ngan hang co niem yet `code` (thu tu FX_BANKS). Ngan hang khong niem yet -> khong co dong (khong bia). */
export function quotesFor(code: string, fx: FxItem[] | null, fxbank: FxBankItem[] | null): BankQuote[] {
  const out: BankQuote[] = [];
  for (const bank of FX_BANKS) {
    if (bank === "vietcombank") {
      const r = fx?.find((f) => f.code === code && f.source === "Vietcombank");
      if (r && (pos(r.buy) || pos(r.transfer) || pos(r.sell))) out.push({ bank, bankName: "Vietcombank", buyCash: r.buy, buyTransfer: r.transfer, sell: r.sell, updatedAt: r.updatedAt });
    } else {
      const r = fxbank?.find((f) => f.bank === bank && f.code === code);
      if (r && (pos(r.buyCash) || pos(r.buyTransfer) || pos(r.sell))) out.push({ bank, bankName: r.bankName, buyCash: r.buyCash, buyTransfer: r.buyTransfer, sell: r.sell, updatedAt: r.updatedAt });
    }
  }
  return out;
}

export const midFor = (code: string, fx: FxItem[] | null): number | null => {
  const m = fx?.find((f) => f.code === code)?.mid;
  return pos(m) ? m : null;
};

/** Gia mua tot nhat cua 1 ngan hang (chuyen khoan, khong co thi tien mat). */
const buyOf = (q: BankQuote): number | null => (pos(q.buyTransfer) ? q.buyTransfer : pos(q.buyCash) ? q.buyCash : null);

/** So luong vi du sao cho gia tri ~ 10-30 trieu dong (1.000 USD, 100.000 JPY, 10.000.000 LAK...). */
export function sampleAmount(rateVnd: number): number {
  return 10 ** Math.max(0, Math.round(Math.log10(2e7 / rateVnd)));
}

const amountText = (n: number) => vnd(n);

function best(quotes: BankQuote[], f: (q: BankQuote) => number | null, dir: "max" | "min"): { q: BankQuote; v: number } | null {
  let out: { q: BankQuote; v: number } | null = null;
  for (const q of quotes) {
    const v = f(q);
    if (v === null) continue;
    if (!out || (dir === "max" ? v > out.v : v < out.v)) out = { q, v };
  }
  return out;
}

function nextCurrencies(cur: Currency, available: Set<string>, n: number): Currency[] {
  const list = CURRENCIES.filter((c) => available.has(c.code));
  const i = list.findIndex((c) => c.code === cur.code);
  const out: Currency[] = [];
  for (let k = 1; out.length < n && k < list.length; k++) out.push(list[(i + k) % list.length]);
  return out;
}

const TOOL_LINKS: PageLink[] = [
  { href: "/ty-gia", label: "Tỷ giá ngoại tệ hôm nay", note: "Bảng tỷ giá nhiều ngoại tệ và máy đổi tiền hai chiều." },
  { href: "/tai-chinh", label: "Công cụ tài chính", note: "Giá vàng, tỷ giá, lãi suất và các máy tính tiền bạc miễn phí." },
];

/** Ngoai te co it nhat 1 ngan hang niem yet (danh sach trang /ty-gia/[ngoai-te]). */
export function availableCurrencies(fx: FxItem[] | null, fxbank: FxBankItem[] | null): Set<string> {
  return new Set(CURRENCIES.filter((c) => quotesFor(c.code, fx, fxbank).length > 0).map((c) => c.code));
}

export interface SeriesSource {
  resource: "fx" | "fxbank";
  item: string;
  /** Ten chuoi trong cau (vd "giá mua chuyển khoản của Vietcombank"). */
  what: string;
  /** Gia tri hom nay cung dinh nghia voi chuoi (lib/data/snapshot.ts itemValue) hoac null. */
  current: number | null;
}

/**
 * Chuoi lich su cua trang /ty-gia/[ngoai-te]: fx/<CODE> khi resource fx co ma nay (Vietcombank hoac trung binh
 * open.er-api), khong thi chuoi cua ngan hang dau tien niem yet ma do. Gia tri hom nay tinh DUNG nhu itemValue.
 */
export function currencySeries(code: string, fx: FxItem[] | null, fxbank: FxBankItem[] | null): SeriesSource | null {
  const f = fx?.find((x) => x.code === code);
  if (f) {
    if (pos(f.transfer)) return { resource: "fx", item: code, what: `giá mua chuyển khoản của ${f.source}`, current: f.transfer };
    if (pos(f.mid)) return { resource: "fx", item: code, what: "tỷ giá trung bình thị trường", current: f.mid };
    if (pos(f.sell)) return { resource: "fx", item: code, what: `giá bán của ${f.source}`, current: f.sell };
  }
  for (const bank of FX_BANKS) {
    const b = fxbank?.find((x) => x.bank === bank && x.code === code);
    if (!b) continue;
    const item = `${b.bank}-${code}`;
    if (pos(b.buyTransfer)) return { resource: "fxbank", item, what: `giá mua chuyển khoản của ${b.bankName}`, current: b.buyTransfer };
    if (pos(b.buyCash)) return { resource: "fxbank", item, what: `giá mua tiền mặt của ${b.bankName}`, current: b.buyCash };
    if (pos(b.sell)) return { resource: "fxbank", item, what: `giá bán của ${b.bankName}`, current: b.sell };
  }
  return null;
}

/** Cau quy doi cheo qua USD trong cung bang 1 ngan hang (chi khi ca 2 gia ban that). */
function crossUsd(code: string, q: BankQuote, fx: FxItem[] | null, fxbank: FxBankItem[] | null): string | null {
  if (code === "USD" || !pos(q.sell)) return null;
  const usd = quotesFor("USD", fx, fxbank).find((x) => x.bank === q.bank);
  if (!usd || !pos(usd.sell)) return null;
  const k = q.sell / usd.sell;
  return `Quy đổi chéo trong bảng của ${q.bankName}, 1 ${code} tương đương khoảng ${num(k, k >= 0.01 ? 4 : 6)} USD, hay 1 USD đổi được ${num(1 / k, 2)} ${code}.`;
}

export interface FxInput {
  cur: Currency;
  fx: DataResult<FxItem[]> | null;
  fxbank: DataResult<FxBankItem[]> | null;
  /** Chuoi DB: trang ngoai te = fx/<CODE> (VCB chuyen khoan, ma VCB khong co = trung binh); trang ngan hang = chuoi cua ngan hang. */
  series: SeriesPoint[];
  now: number;
}

const latestOf = (a: DataResult<unknown> | null, b: DataResult<unknown> | null) =>
  [a, b].filter((x): x is DataResult<unknown> => x !== null).sort((x, y) => Date.parse(y.fetchedAt) - Date.parse(x.fetchedAt))[0];

function chartOf(series: SeriesPoint[], now: number, label: string, f: (n: number) => string): PageModel["chart"] {
  const from = new Date(Date.parse(`${vnDayOf(now)}T00:00:00Z`) - 29 * 86400_000).toISOString().slice(0, 10);
  const month = series.filter((p) => p.date >= from);
  if (month.length < 7) return null;
  const lo = month.reduce((a, b) => (b.value < a.value ? b : a));
  const hi = month.reduce((a, b) => (b.value > a.value ? b : a));
  return {
    label,
    unit: "đồng",
    points: month,
    summary: `Biểu đồ ${month.length} ngày có dữ liệu từ ${ddmm(month[0].date)} đến ${ddmm(month[month.length - 1].date)}: thấp nhất ${f(lo.value)} đồng ngày ${ddmm(lo.date)}, cao nhất ${f(hi.value)} đồng ngày ${ddmm(hi.date)}.`,
  };
}

function historySentences(series: SeriesPoint[], now: number, current: number, what: string, seed: string): string[] {
  const st = seriesStats(series, now);
  const out: string[] = [];
  if (st.prev) {
    const d = current - st.prev.value;
    out.push(
      pick(
        [
          `So với ngày ${ddmm(st.prev.date)} (${rate(st.prev.value)} đồng), ${what} hôm nay ${signed(d, rate)}${d ? ` đồng, tức ${pct(Math.abs(changePct(st.prev.value, current)))}` : ""}.`,
          `${what.charAt(0).toUpperCase()}${what.slice(1)} ${signed(d, rate)}${d ? " đồng" : ""} so với mốc ${rate(st.prev.value)} đồng của ngày ${ddmm(st.prev.date)}.`,
        ],
        seed,
      ),
    );
  }
  if (st.week.length >= 2 && st.weekMax && st.weekMin) {
    out.push(`Trong ${st.week.length} ngày có dữ liệu gần nhất, ${what} dao động từ ${rate(st.weekMin.value)} (${ddmm(st.weekMin.date)}) đến ${rate(st.weekMax.value)} đồng (${ddmm(st.weekMax.date)}).`);
  }
  if (st.monthFirst && st.monthFirst.date !== vnDayOf(now) && st.monthFirst.date !== st.prev?.date) {
    const d = current - st.monthFirst.value;
    out.push(`So với đầu chuỗi 30 ngày (${ddmm(st.monthFirst.date)}), mức hiện tại ${signed(d, rate)}${d ? ` đồng (${pct(Math.abs(changePct(st.monthFirst.value, current)))})` : ""}.`);
  }
  if (!out.length) out.push(`Kho dữ liệu của trang chưa có phiên trước để so sánh ${what}, nên con số hôm nay sẽ là mốc đối chiếu cho những ngày tới.`);
  return out;
}

/** /ty-gia/[ngoai-te] */
export function buildCurrencyPage({ cur, fx, fxbank, series, now }: FxInput): PageModel | null {
  const quotes = quotesFor(cur.code, fx?.data ?? null, fxbank?.data ?? null);
  if (!quotes.length) return null;
  const mid = midFor(cur.code, fx?.data ?? null);
  const date = ddmmyyyy(now);
  const lead = quotes[0];
  const leadBuy = buyOf(lead);
  const bBuy = best(quotes, buyOf, "max");
  const bSell = best(quotes, (q) => (pos(q.sell) ? q.sell : null), "min");
  const ref = leadBuy ?? lead.sell ?? mid ?? 0;
  const amount = sampleAmount(ref);
  const noCash = quotes.filter((q) => !pos(q.buyCash));
  const H1 = `Tỷ giá ${cur.code} hôm nay ${date}`;
  const avail = availableCurrencies(fx?.data ?? null, fxbank?.data ?? null);
  const src = latestOf(fx, fxbank);

  const leadSpread = leadBuy && pos(lead.sell) ? lead.sell - leadBuy : null;
  const answer =
    `Tỷ giá ${cur.name} (${cur.code}) hôm nay ${date}: ${lead.bankName} mua ${pos(lead.buyTransfer) ? "chuyển khoản" : "tiền mặt"} ${orDash(leadBuy, rate)} đồng và bán ra ${orDash(lead.sell, rate)} đồng${leadSpread !== null ? `, chênh ${rate(leadSpread)} đồng` : ""}, cập nhật lúc ${hhmm(lead.updatedAt)}. ` +
    (quotes.length > 1 && bBuy && bSell
      ? `Trong ${quotes.length} ngân hàng, ${bBuy.q.bankName} mua cao nhất ${rate(bBuy.v)} đồng, ${bSell.q.bankName} bán thấp nhất ${rate(bSell.v)} đồng.`
      : `Hiện chỉ ${lead.bankName} niêm yết đồng tiền này trong ${FX_BANKS.length} ngân hàng trang theo dõi${mid ? `; tỷ giá trung bình thị trường khoảng ${rate(mid)} đồng` : ""}.`);

  const table: PageModel["table"] = {
    caption: `Tỷ giá ${cur.code} tại ${quotes.length} ngân hàng (đồng / 1 ${cur.code}), ngày ${date}`,
    head: ["Ngân hàng", "Mua tiền mặt", "Mua chuyển khoản", "Bán ra", "Chênh lệch", "Cập nhật"],
    rows: [
      ...quotes.map((q) => {
        const b = buyOf(q);
        return [q.bankName, orDash(q.buyCash, rate), orDash(q.buyTransfer, rate), orDash(q.sell, rate), b && pos(q.sell) ? rate(q.sell - b) : "–", hhmm(q.updatedAt)];
      }),
      ...(mid ? [["Trung bình thị trường (open.er-api)", "–", "–", "–", "–", fx ? hhmm(fx.fetchedAt) : "–"]] : []),
    ],
    note: `Ô "–": ngân hàng không giao dịch hình thức đó cho ${cur.code}. Chênh lệch = bán ra trừ giá mua chuyển khoản (không có thì giá mua tiền mặt).${mid ? ` Trung bình thị trường: ${rate(mid)} đồng.` : ""}`,
  };

  const vcbRow = quotes.find((q) => q.bank === "vietcombank");
  const ss = currencySeries(cur.code, fx?.data ?? null, fxbank?.data ?? null);
  const seriesWhat = ss?.what ?? "tỷ giá";
  const seriesNow = ss?.current ?? null;

  const a: string[] = [];
  if (bBuy && bSell && quotes.length > 1) {
    const wBuy = best(quotes, buyOf, "min");
    const wSell = best(quotes, (q) => (pos(q.sell) ? q.sell : null), "max");
    a.push(
      `Giá mua ${cur.code} giữa các ngân hàng chênh nhau ${rate(bBuy.v - (wBuy?.v ?? bBuy.v))} đồng, từ ${rate(wBuy?.v ?? bBuy.v)} của ${wBuy?.q.bankName ?? bBuy.q.bankName} đến ${rate(bBuy.v)} của ${bBuy.q.bankName}; ` +
        `giá bán dao động từ ${rate(bSell.v)} (${bSell.q.bankName}) đến ${rate(wSell?.v ?? bSell.v)} đồng (${wSell?.q.bankName ?? bSell.q.bankName}).`,
    );
    a.push(`Bán ${amountText(amount)} ${cur.code} cho ${bBuy.q.bankName} nhận khoảng ${vnd(amount * bBuy.v)} đồng, nhiều hơn ${vnd(amount * (bBuy.v - (wBuy?.v ?? bBuy.v)))} đồng so với bán ở nơi mua thấp nhất.`);
  } else if (leadBuy) {
    a.push(`Bán ${amountText(amount)} ${cur.code} cho ${lead.bankName} hôm nay nhận khoảng ${vnd(amount * leadBuy)} đồng${pos(lead.sell) ? `, còn mua lại cùng số đó cần ${vnd(amount * lead.sell)} đồng` : ""}.`);
  }
  if (seriesNow) a.push(...historySentences(series, now, seriesNow, seriesWhat, cur.code));
  const midRef = vcbRow && pos(vcbRow.sell) ? vcbRow : quotes.find((q) => pos(q.sell));
  if (mid && midRef && pos(midRef.sell)) {
    a.push(`Giá bán của ${midRef.bankName} đang ${midRef.sell >= mid ? "cao hơn" : "thấp hơn"} tỷ giá trung bình thị trường ${rate(Math.abs(midRef.sell - mid))} đồng, tương đương ${pct((Math.abs(midRef.sell - mid) / mid) * 100)}; đây là phần biên ngân hàng cộng vào khi bán ngoại tệ.`);
  }
  const missing = FX_BANKS.filter((b) => !quotes.some((q) => q.bank === b)).map((b) => BANKS[b].name);
  if (missing.length) {
    a.push(`Trong ${FX_BANKS.length} ngân hàng trang theo dõi, ${missing.join(", ")} không có ${cur.code} trong bảng tỷ giá công khai, nên trang chỉ so sánh ${quotes.length === 1 ? `giá của ${lead.bankName}` : `${quotes.length} ngân hàng còn lại`}.`);
  }
  const cashGap = quotes.filter((q) => pos(q.buyCash) && pos(q.buyTransfer)).map((q) => ({ q, d: (q.buyTransfer as number) - (q.buyCash as number) }));
  if (cashGap.length) {
    const g = cashGap.reduce((x, y) => (y.d > x.d ? y : x));
    a.push(`Khoảng cách giữa mua chuyển khoản và mua tiền mặt lớn nhất ở ${g.q.bankName}: ${rate(g.d)} đồng mỗi ${cur.code}, nên nếu ngoại tệ đã nằm trong tài khoản thì bán chuyển khoản có lợi hơn.`);
  }
  if (noCash.length) {
    a.push(`${noCash.map((q) => q.bankName).join(", ")} hiện không mua ${cur.code} tiền mặt, chỉ nhận chuyển khoản${noCash.length === quotes.length ? ", vì vậy mang tiền giấy đi đổi sẽ khó hơn" : ""}.`);
  } else if (quotes.length > 1) {
    a.push(`Cả ${quotes.length} ngân hàng đều mua ${cur.code} tiền mặt, thuận tiện cho người cầm tờ ngoại tệ đi đổi.`);
  }
  if (leadSpread !== null && pos(lead.sell)) {
    a.push(`Tại ${lead.bankName}, khoảng chênh mua bán ${rate(leadSpread)} đồng bằng ${pct((leadSpread / lead.sell) * 100)} giá bán; đổi qua rồi đổi lại ngay ${amountText(amount)} ${cur.code} sẽ mất khoảng ${vnd(amount * leadSpread)} đồng.`);
  }
  if (bSell) a.push(`Với 10 triệu đồng, mua ở ${bSell.q.bankName}${quotes.length > 1 ? ", nơi bán thấp nhất," : ""} bạn được khoảng ${num(1e7 / bSell.v, 2)} ${cur.code}.`);
  const cross = crossUsd(cur.code, bSell?.q ?? lead, fx?.data ?? null, fxbank?.data ?? null);
  if (cross) a.push(cross);

  const guide = { heading: GUIDES["fx-currency"].heading, paragraphs: [cur.about, ...GUIDES["fx-currency"].paragraphs] };

  const st = seriesStats(series, now);
  const faq: Faq[] = [
    { q: `1 ${cur.code} bằng bao nhiêu tiền Việt hôm nay?`, a: `Ngày ${date}, ${lead.bankName} mua ${orDash(leadBuy, rate)} đồng và bán ${orDash(lead.sell, rate)} đồng cho mỗi ${cur.code}${mid ? `; tỷ giá trung bình thị trường khoảng ${rate(mid)} đồng` : ""}. Bạn bán ngoại tệ thì nhìn giá mua, cần mua thì nhìn giá bán.` },
    { q: `Ngân hàng nào mua ${cur.code} giá cao nhất?`, a: bBuy ? `Theo các bảng trang đang theo dõi, ${bBuy.q.bankName} mua cao nhất với ${rate(bBuy.v)} đồng mỗi ${cur.code}${quotes.length > 1 ? ` trong số ${quotes.length} ngân hàng` : ""}. Giá tại chi nhánh có thể khác chút ít so với bảng chung.` : `Hôm nay chưa có ngân hàng nào niêm yết giá mua ${cur.code} trong dữ liệu của trang.` },
    { q: `Ngân hàng nào bán ${cur.code} rẻ nhất?`, a: bSell ? `${bSell.q.bankName} đang bán thấp nhất: ${rate(bSell.v)} đồng mỗi ${cur.code}. Mua ${amountText(amount)} ${cur.code} ở đây cần khoảng ${vnd(amount * bSell.v)} đồng, chưa gồm phí nếu có.` : `Chưa có giá bán ${cur.code} trong dữ liệu của trang hôm nay.` },
    { q: `Đổi ${amountText(amount)} ${cur.code} được bao nhiêu tiền Việt?`, a: leadBuy ? `Theo giá mua của ${lead.bankName} (${rate(leadBuy)} đồng), ${amountText(amount)} ${cur.code} đổi được khoảng ${vnd(amount * leadBuy)} đồng. Mỗi ngân hàng mua một giá khác nhau, xem bảng ở trên để so.` : `Chưa có giá mua ${cur.code} để tính.` },
    { q: `Hôm qua tỷ giá ${cur.code} thế nào?`, a: st.prev && seriesNow ? `Phiên gần nhất trước hôm nay trong kho dữ liệu là ngày ${ddmm(st.prev.date)}: ${seriesWhat} ${rate(st.prev.value)} đồng; hôm nay ${signed(seriesNow - st.prev.value, rate)}${seriesNow - st.prev.value ? " đồng" : ""}.` : `Kho dữ liệu chưa có phiên trước hôm nay cho ${cur.code}. Trang chỉ hiện ngày có số liệu thật, không tự điền số.` },
    { q: "Tỷ giá trên trang lấy từ đâu, bao lâu cập nhật?", a: `Lấy tự động từ trang công khai của ${quotes.map((q) => q.bankName).join(", ")}${mid ? " và open.er-api.com" : ""}, máy chủ làm mới khoảng ${TTL.fx.cache / 60} phút một lần. Khi một nguồn lỗi, trang hiện bản gần nhất kèm giờ.` },
  ];

  const same: PageLink[] = [
    ...nextCurrencies(cur, avail, 3).map((c) => ({ href: `/ty-gia/${c.slug}`, label: `Tỷ giá ${c.code}`, note: `${c.name} so với đồng Việt Nam tại các ngân hàng.` })),
    ...quotes.map((q) => ({ href: `/ty-gia/${cur.slug}/${q.bank}`, label: `Tỷ giá ${cur.code} ${q.bankName}`, note: `Bảng giá ${cur.code} riêng của ${q.bankName}.` })),
  ];

  const names = [...quotes.map((q) => q.bankName), ...(mid ? ["open.er-api.com"] : [])];
  return {
    path: `/ty-gia/${cur.slug}`,
    title: fitTitle(`${H1} – ${cur.name} so với VND`, H1),
    description: fitDescription(
      [`Tỷ giá ${cur.code} (${cur.name}) hôm nay ${date}: ${lead.bankName} mua ${orDash(leadBuy, rate)}, bán ${orDash(lead.sell, rate)} đồng.`],
      [quotes.length > 1 ? `So sánh ${quotes.length} ngân hàng.` : `Bảng giá ${lead.bankName}.`, "Biểu đồ, phân tích theo ngày.", "Cập nhật 15 phút/lần.", "Ghi rõ nguồn và giờ niêm yết.", "Có máy tính quy đổi."],
    ),
    kicker: "Tỷ giá · Tài chính",
    crumbs: [{ name: "Tỷ giá", path: "/ty-gia" }, { name: cur.code, path: `/ty-gia/${cur.slug}` }],
    h1: H1,
    answer,
    table,
    chart: chartOf(series, now, `${cur.code}: ${seriesWhat}, 30 ngày gần nhất (đồng)`, rate),
    analysis: capWords(a),
    guide,
    faq,
    links: { same, tools: TOOL_LINKS },
    source: { names, fetchedAt: src.fetchedAt, stale: Boolean(fx?.stale || fxbank?.stale) },
    dataset: {
      name: `Tỷ giá ${cur.code} theo ngân hàng`,
      description: `Tỷ giá mua tiền mặt, mua chuyển khoản và bán ra của ${cur.name} (${cur.code}) so với đồng Việt Nam tại ${quotes.map((q) => q.bankName).join(", ")}, lấy tự động từ nguồn công khai.`,
      variables: ["Mua tiền mặt (VND)", "Mua chuyển khoản (VND)", "Bán ra (VND)"],
      temporalCoverage: st.first ? `${st.first.date}/${vnDayOf(now)}` : null,
    },
    revalidate: TTL.fx.revalidate,
  };
}

/** /ty-gia/[ngoai-te]/[ngan-hang] */
export function buildBankFxPage(input: FxInput & { bank: FxBankSlug }): PageModel | null {
  const { cur, fx, fxbank, series, now, bank } = input;
  const quotes = quotesFor(cur.code, fx?.data ?? null, fxbank?.data ?? null);
  const q = quotes.find((x) => x.bank === bank);
  if (!q) return null;
  const others = quotes.filter((x) => x.bank !== bank);
  const info = BANKS[bank];
  const mid = midFor(cur.code, fx?.data ?? null);
  const date = ddmmyyyy(now);
  const at = hhmm(q.updatedAt);
  const qBuy = buyOf(q);
  const amount = sampleAmount(qBuy ?? q.sell ?? mid ?? 1);
  const H1 = `Tỷ giá ${cur.code} ${info.name} hôm nay ${date}`;
  const avg = (f: (x: BankQuote) => number | null): number | null => {
    const v = others.map(f).filter(pos);
    return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
  };
  const rank = (f: (x: BankQuote) => number | null, dir: "desc" | "asc"): number | null => {
    const mine = f(q);
    if (mine === null) return null;
    const vals = quotes.map(f).filter(pos);
    return 1 + vals.filter((v) => (dir === "desc" ? v > mine : v < mine)).length;
  };
  const bankFx = bank === "vietcombank" ? (fx?.data ?? []).filter((f) => f.source === "Vietcombank") : (fxbank?.data ?? []).filter((f) => f.bank === bank);
  const bankNoCash = bank === "vietcombank" ? bankFx.filter((f) => !pos((f as FxItem).buy)).length : bankFx.filter((f) => !pos((f as FxBankItem).buyCash)).length;
  const buyRank = rank(buyOf, "desc");
  const sellRank = rank((x) => (pos(x.sell) ? x.sell : null), "asc");

  const answer =
    `${info.name} niêm yết ${cur.name} (${cur.code}) hôm nay ${date} lúc ${at}: mua tiền mặt ${orDash(q.buyCash, rate)} đồng, mua chuyển khoản ${orDash(q.buyTransfer, rate)} đồng, bán ra ${orDash(q.sell, rate)} đồng${qBuy && pos(q.sell) ? `, chênh lệch mua bán ${rate(q.sell - qBuy)} đồng` : ""}. ` +
    (others.length && buyRank
      ? `Giá mua của ${info.name} ${buyRank === 1 ? "cao nhất" : `đứng thứ ${buyRank}`} trong ${quotes.length} ngân hàng trang theo dõi.`
      : `Hiện chỉ ${info.name} niêm yết ${cur.code} trong ${FX_BANKS.length} ngân hàng trang theo dõi, đây là bảng giá chính thức ngân hàng công bố công khai.`);

  const rows: string[][] = (
    [
      ["Mua tiền mặt", (x: BankQuote) => x.buyCash],
      ["Mua chuyển khoản", (x: BankQuote) => x.buyTransfer],
      ["Bán ra", (x: BankQuote) => x.sell],
    ] as const
  ).map(([label, f]) => {
    const mine = f(q);
    const o = avg(f);
    return [label, orDash(mine, rate), orDash(o, rate), pos(mine) && o !== null ? `${mine >= o ? "+" : "−"}${rate(Math.abs(mine - o))}` : "–", at];
  });
  if (qBuy && pos(q.sell)) rows.push(["Chênh lệch bán − mua", rate(q.sell - qBuy), (() => { const o = others.map((x) => { const b = buyOf(x); return b && pos(x.sell) ? x.sell - b : null; }).filter(pos); return o.length ? rate(o.reduce((s, v) => s + v, 0) / o.length) : "–"; })(), "–", at]);

  const table: PageModel["table"] = {
    caption: `Tỷ giá ${cur.code} ${info.name} (đồng / 1 ${cur.code}) so với trung bình ${others.length} ngân hàng khác, ${date}`,
    head: ["Loại giá", info.name, `TB ${others.length} ngân hàng khác`, "Lệch", "Cập nhật"],
    rows,
    note: others.length ? `Ngân hàng so sánh: ${others.map((x) => x.bankName).join(", ")}.` : "Chưa có ngân hàng khác niêm yết đồng tiền này để so sánh.",
  };

  const a: string[] = [];
  if (qBuy) a.push(`Bán ${amountText(amount)} ${cur.code} cho ${info.name} hôm nay nhận khoảng ${vnd(amount * qBuy)} đồng${pos(q.sell) ? `, còn mua lại đúng số đó phải trả ${vnd(amount * q.sell)} đồng, chênh ${vnd(amount * (q.sell - qBuy))} đồng` : ""}.`);
  if (others.length) {
    const oBuy = avg(buyOf);
    const oSell = avg((x) => (pos(x.sell) ? x.sell : null));
    if (qBuy && oBuy) a.push(`Giá mua của ${info.name} ${qBuy >= oBuy ? "cao hơn" : "thấp hơn"} trung bình ${others.map((x) => x.bankName).join(", ")} ${rate(Math.abs(qBuy - oBuy))} đồng${buyRank ? `, xếp thứ ${buyRank}/${quotes.length} về giá mua` : ""}.`);
    if (pos(q.sell) && oSell) a.push(`Ở chiều bán, ${info.name} ${q.sell <= oSell ? "rẻ hơn" : "đắt hơn"} mức trung bình ${rate(Math.abs(q.sell - oSell))} đồng mỗi ${cur.code}${sellRank ? ` (thứ ${sellRank}/${quotes.length}, thứ 1 là rẻ nhất)` : ""}.`);
  }
  if (mid && pos(q.sell)) a.push(`So với tỷ giá trung bình thị trường ${rate(mid)} đồng, giá bán của ${info.name} cao hơn ${pct(((q.sell - mid) / mid) * 100)}${qBuy ? ` và giá mua thấp hơn ${pct(((mid - qBuy) / mid) * 100)}` : ""}.`);
  if (qBuy && pos(q.sell)) a.push(`Khoảng chênh ${rate(q.sell - qBuy)} đồng giữa giá bán và giá mua của ${info.name} bằng ${pct(((q.sell - qBuy) / q.sell) * 100)} giá bán, là chi phí mất đi nếu đổi qua rồi đổi lại ngay.`);
  if (pos(q.buyCash) && pos(q.buyTransfer)) a.push(`Bán chuyển khoản được nhiều hơn bán tiền mặt ${rate(q.buyTransfer - q.buyCash)} đồng mỗi ${cur.code}, tức ${vnd(amount * (q.buyTransfer - q.buyCash))} đồng cho ${amountText(amount)} ${cur.code}.`);
  else if (!pos(q.buyCash)) a.push(`${info.name} không mua ${cur.code} tiền mặt tại thời điểm niêm yết, chỉ mua chuyển khoản; muốn bán tờ ${cur.code} cần tìm ngân hàng khác.`);
  const seriesNow = qBuy;
  if (seriesNow) a.push(...historySentences(series, now, seriesNow, `giá mua ${cur.code} của ${info.name}`, `${bank}-${cur.code}`));
  a.push(`Bảng của ${info.name} hiện có ${bankFx.length} ngoại tệ${bankNoCash ? `, trong đó ${bankNoCash} đồng không có giá mua tiền mặt` : ""}.`);
  const crossB = crossUsd(cur.code, q, fx?.data ?? null, fxbank?.data ?? null);
  if (crossB) a.push(crossB);
  if (pos(q.sell)) a.push(`Với 10 triệu đồng, theo giá bán của ${info.name} bạn mua được khoảng ${num(1e7 / q.sell, 2)} ${cur.code}${qBuy ? `; ngược lại cần bán khoảng ${num(1e7 / qBuy, 2)} ${cur.code} để nhận đủ 10 triệu đồng` : ""}.`);

  const guide = { heading: GUIDES["fx-bank"].heading, paragraphs: [`${info.about} Dữ liệu trên trang lấy từ ${info.feed}.`, cur.about, ...GUIDES["fx-bank"].paragraphs] };

  const st = seriesStats(series, now);
  const faq: Faq[] = [
    { q: `${info.name} mua ${cur.code} giá bao nhiêu hôm nay?`, a: `Lúc ${at} ngày ${date}, ${info.name} mua ${cur.code} tiền mặt ${orDash(q.buyCash, rate)} đồng và chuyển khoản ${orDash(q.buyTransfer, rate)} đồng mỗi đơn vị.${!pos(q.buyCash) ? " Ô trống nghĩa là ngân hàng không mua tiền mặt." : ""}` },
    { q: `${info.name} bán ${cur.code} giá bao nhiêu?`, a: pos(q.sell) ? `Giá bán ra hiện là ${rate(q.sell)} đồng mỗi ${cur.code}; mua ${amountText(amount)} ${cur.code} cần khoảng ${vnd(amount * q.sell)} đồng, chưa gồm phí dịch vụ nếu có.` : `${info.name} chưa niêm yết giá bán ${cur.code} trong bảng hiện tại.` },
    { q: `Đổi ${amountText(amount)} ${cur.code} ở ${info.name} được bao nhiêu?`, a: qBuy ? `Theo giá mua ${rate(qBuy)} đồng, ${amountText(amount)} ${cur.code} đổi được khoảng ${vnd(amount * qBuy)} đồng tại ${info.name}. Số thực nhận có thể khác nếu chi nhánh áp giá riêng hoặc thu phí.` : `Hiện chưa có giá mua ${cur.code} của ${info.name} để tính.` },
    { q: `${info.name} có mua ${cur.code} tiền mặt không?`, a: pos(q.buyCash) ? `Có. Giá mua tiền mặt hôm nay là ${rate(q.buyCash)} đồng${pos(q.buyTransfer) ? `, thấp hơn giá chuyển khoản ${rate(q.buyTransfer - q.buyCash)} đồng` : ""}. Tờ tiền rách, cũ hoặc mệnh giá nhỏ có thể bị mua giá thấp hơn.` : `Không. Bảng hiện tại của ${info.name} để trống cột mua tiền mặt cho ${cur.code}, nghĩa là ngân hàng chỉ nhận ngoại tệ chuyển khoản.` },
    { q: `Tỷ giá ${cur.code} của ${info.name} so với ngân hàng khác thế nào?`, a: others.length && buyRank ? `Về giá mua, ${info.name} xếp thứ ${buyRank} trong ${quotes.length} ngân hàng trang theo dõi${sellRank ? `; về giá bán xếp thứ ${sellRank} (thứ 1 là rẻ nhất)` : ""}. Chi tiết ở bảng so sánh phía trên.` : `Hiện chỉ có ${info.name} niêm yết ${cur.code} trong các ngân hàng trang theo dõi nên chưa so sánh được.` },
    { q: `Hôm qua ${info.name} mua ${cur.code} giá bao nhiêu?`, a: st.prev ? `Ngày ${ddmm(st.prev.date)} kho dữ liệu ghi giá mua ${rate(st.prev.value)} đồng; hôm nay ${qBuy ? signed(qBuy - st.prev.value, rate) : "chưa có giá mua"}${qBuy && qBuy - st.prev.value ? " đồng" : ""}.` : `Trang chưa có bản ghi trước hôm nay về tỷ giá ${cur.code} của ${info.name} để so sánh. Mỗi ngày trang lưu một bản và không tự điền số cho ngày chưa có dữ liệu.` },
  ];

  const avail = availableCurrencies(fx?.data ?? null, fxbank?.data ?? null);
  const sameBankCur = nextCurrencies(cur, avail, CURRENCIES.length)
    .filter((c) => quotesFor(c.code, fx?.data ?? null, fxbank?.data ?? null).some((x) => x.bank === bank))
    .slice(0, 2);
  const same: PageLink[] = [
    ...others.slice(0, 3).map((x) => ({ href: `/ty-gia/${cur.slug}/${x.bank}`, label: `Tỷ giá ${cur.code} ${x.bankName}`, note: `Giá ${cur.code} của ${x.bankName} hôm nay.` })),
    ...sameBankCur.map((c) => ({ href: `/ty-gia/${c.slug}/${bank}`, label: `Tỷ giá ${c.code} ${info.name}`, note: `${c.name} tại ${info.name}.` })),
    { href: `/ty-gia/${cur.slug}`, label: `Tỷ giá ${cur.code} các ngân hàng`, note: `So sánh ${cur.code} giữa ${quotes.length} ngân hàng.` },
  ];

  return {
    path: `/ty-gia/${cur.slug}/${bank}`,
    title: fitTitle(`${H1} – mua, bán`, H1, `Tỷ giá ${cur.code} ${info.name} ${date}`),
    description: fitDescription(
      [`Tỷ giá ${cur.code} ${info.name} hôm nay ${date}: mua tiền mặt ${orDash(q.buyCash, rate)}, chuyển khoản ${orDash(q.buyTransfer, rate)}, bán ${orDash(q.sell, rate)} đồng.`],
      [others.length ? `So với ${others.length} ngân hàng khác.` : "", "Cập nhật 15 phút/lần.", "Có giờ niêm yết.", "Ghi rõ nguồn.", "Kèm phân tích."].filter(Boolean),
    ),
    kicker: `Tỷ giá · ${info.name}`,
    crumbs: [{ name: "Tỷ giá", path: "/ty-gia" }, { name: cur.code, path: `/ty-gia/${cur.slug}` }, { name: info.name, path: `/ty-gia/${cur.slug}/${bank}` }],
    h1: H1,
    answer,
    table,
    chart: chartOf(series, now, `${cur.code}: giá mua của ${info.name}, 30 ngày gần nhất (đồng)`, rate),
    analysis: capWords(a),
    guide,
    faq,
    links: { same, tools: TOOL_LINKS },
    source: { names: [info.name, ...(mid ? ["open.er-api.com"] : [])], fetchedAt: (bank === "vietcombank" ? fx : fxbank)?.fetchedAt ?? q.updatedAt, stale: Boolean((bank === "vietcombank" ? fx : fxbank)?.stale) },
    dataset: {
      name: `Tỷ giá ${cur.code} ${info.name} theo ngày`,
      description: `Giá mua tiền mặt, mua chuyển khoản và bán ra ${cur.name} (${cur.code}) do ${info.fullName} niêm yết công khai, mỗi ngày một bản ghi.`,
      variables: ["Mua tiền mặt (VND)", "Mua chuyển khoản (VND)", "Bán ra (VND)"],
      temporalCoverage: st.first ? `${st.first.date}/${vnDayOf(now)}` : null,
    },
    revalidate: TTL.fx.revalidate,
  };
}

export { num };
