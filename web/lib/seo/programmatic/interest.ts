// /lai-suat/[ngan-hang] va /lai-suat/[ngan-hang]/[ky-han] (spec v5 Phase 3.2). Chi ngan hang co bieu lai suat that
// (VietinBank, Agribank - lib/data/adapters/interest.ts); trang ky han chi sinh khi bieu co DUNG dong termMonths = N
// (da tu quyet: khong suy dong gan nhat de tranh gan nham lai suat cho ky han ngan hang khong niem yet).
import { BANKS, INTEREST_BANKS, TERMS, type InterestBankSlug, type Term } from "@/lib/registry/dimensions";
import type { DataResult, InterestItem } from "@/lib/data/types";
import { TTL } from "@/lib/data/ttl";
import { GUIDES } from "./guides";
import {
  capWords, ddmm, ddmmyyyy, fitDescription, fitTitle, num, pct, pick, seriesStats, vnd, vnDayOf,
  type Faq, type PageLink, type PageModel, type SeriesPoint,
} from "./common";

const ok = (r: InterestItem) => Number.isFinite(r.rate) && r.rate > 0;

/** Bieu lai suat cua 1 ngan hang, sap theo ky han. */
export function bankRows(bank: InterestBankSlug, data: InterestItem[] | null): InterestItem[] {
  return (data ?? []).filter((r) => r.bank === bank && ok(r)).sort((a, b) => a.termMonths - b.termMonths);
}

/** Dong DUNG ky han N thang (khong suy dong lan can). */
export function termRow(bank: InterestBankSlug, months: number, data: InterestItem[] | null): InterestItem | null {
  return bankRows(bank, data).find((r) => r.termMonths === months) ?? null;
}

/** Ky han (trong TERMS) ma ngan hang co dong that. */
export function termsOf(bank: InterestBankSlug, data: InterestItem[] | null): Term[] {
  return TERMS.filter((t) => termRow(bank, t.months, data) !== null);
}

/** Lai cuoi ky (lai don, tra cuoi ky) = goc × lai suat nam × so thang / 12 - cach tinh gan dung ngan hang cong bo. */
export const interestOf = (principal: number, ratePct: number, months: number): number => (principal * ratePct * months) / 1200;

const tr = (n: number) => `${num(n / 1e6, 2)} triệu`;
const r = (n: number) => pct(n, 2);
const termName = (m: number) => (m === 0 ? "không kỳ hạn" : `${m} tháng`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const TOOL_LINKS: PageLink[] = [
  { href: "/tai-chinh", label: "Công cụ tài chính", note: "Giá vàng, tỷ giá và các máy tính tiền bạc miễn phí." },
  { href: "/?app=calculator", label: "Máy tính", note: "Tự tính tiền lãi theo số tiền và kỳ hạn của bạn ngay trên trình duyệt." },
];

export interface InterestInput {
  bank: InterestBankSlug;
  interest: DataResult<InterestItem[]>;
  /** Chuoi lai suat that (%/nam) cua ky han chinh: trang ngan hang = 12 thang, trang ky han = ky han do. */
  series: SeriesPoint[];
  now: number;
}

function otherBank(bank: InterestBankSlug): InterestBankSlug | null {
  return INTEREST_BANKS.find((b) => b !== bank) ?? null;
}

function historyLine(series: SeriesPoint[], now: number, current: number, what: string): string {
  const st = seriesStats(series, now);
  if (st.prev) {
    const d = current - st.prev.value;
    return d === 0
      ? `${cap(what)} giữ nguyên ${r(current)} so với lần ghi gần nhất ngày ${ddmm(st.prev.date)}${st.first && st.first.date !== st.prev.date ? `; kho dữ liệu theo dõi mức này từ ${ddmm(st.first.date)}` : ""}.`
      : `${cap(what)} ${d > 0 ? "tăng" : "giảm"} ${num(Math.abs(d), 2)} điểm phần trăm so với ${r(st.prev.value)} ghi ngày ${ddmm(st.prev.date)}.`;
  }
  return `Đây là lần đầu kho dữ liệu của trang ghi ${what}, nên chưa có mốc cũ để so sánh; các ngày sau sẽ được lưu lại để theo dõi thay đổi.`;
}

/** /lai-suat/[ngan-hang] */
export function buildInterestBankPage({ bank, interest, series, now }: InterestInput): PageModel | null {
  const rows = bankRows(bank, interest.data);
  const terms = termsOf(bank, interest.data);
  if (rows.length < 3 || !terms.length) return null;
  const info = BANKS[bank];
  const ob = otherBank(bank);
  const oRows = ob ? bankRows(ob, interest.data) : [];
  const date = ddmmyyyy(now);
  const H1 = `Lãi suất tiết kiệm ${info.name} hôm nay ${date}`;
  const timed = rows.filter((x) => x.termMonths > 0);
  const top = timed.reduce((a, b) => (b.rate > a.rate || (b.rate === a.rate && b.termMonths < a.termMonths) ? b : a));
  const kkh = rows.find((x) => x.termMonths === 0) ?? null;
  const t1 = termRow(bank, 1, interest.data);
  const t6 = termRow(bank, 6, interest.data);
  const t12 = termRow(bank, 12, interest.data);

  const answer =
    `Lãi suất tiết kiệm tại quầy của ${info.name} ngày ${date}: ${[t1, t6, t12].filter((x): x is InterestItem => x !== null).map((x) => `kỳ hạn ${x.termMonths} tháng ${r(x.rate)}`).join(", ")} một năm. ` +
    `Mức cao nhất là ${r(top.rate)} từ kỳ hạn ${top.termMonths} tháng${kkh ? `, không kỳ hạn chỉ ${r(kkh.rate)}` : ""}. Gửi 100 triệu đồng ${top.termMonths} tháng nhận khoảng ${tr(interestOf(1e8, top.rate, top.termMonths))} đồng tiền lãi.`;

  const table: PageModel["table"] = {
    caption: `Biểu lãi suất tiết kiệm tại quầy ${info.name} (%/năm, tiền đồng, cá nhân), ngày ${date}`,
    head: ["Kỳ hạn (theo ngân hàng)", "Lãi suất", "Lãi 100 triệu cả kỳ", ob ? `${BANKS[ob].name} cùng kỳ hạn` : "Ghi chú"],
    rows: rows.map((x) => {
      const o = oRows.find((y) => y.termMonths === x.termMonths);
      return [
        x.term,
        r(x.rate),
        x.termMonths === 0 ? `${vnd(interestOf(1e8, x.rate, 12))} / năm` : vnd(interestOf(1e8, x.rate, x.termMonths)),
        o ? r(o.rate) : "–",
      ];
    }),
    note: `Lãi tính đơn, trả cuối kỳ: gốc × lãi suất × số tháng ÷ 12; không kỳ hạn tính cho tròn 1 năm. Ô "–": ngân hàng kia không có dòng đúng kỳ hạn này.`,
  };

  const a: string[] = [];
  // Buoc nhay lon nhat giua 2 ky han lien ke
  let jump: { from: InterestItem; to: InterestItem } | null = null;
  for (let i = 1; i < timed.length; i++) {
    if (!jump || timed[i].rate - timed[i - 1].rate > jump.to.rate - jump.from.rate) jump = { from: timed[i - 1], to: timed[i] };
  }
  if (jump && jump.to.rate > jump.from.rate) {
    a.push(`Bước tăng lớn nhất trong biểu nằm giữa kỳ hạn ${jump.from.termMonths} tháng (${r(jump.from.rate)}) và ${jump.to.termMonths} tháng (${r(jump.to.rate)}), chênh ${num(jump.to.rate - jump.from.rate, 2)} điểm phần trăm; gửi thêm một chút thời gian để vượt mốc này mang lại lãi cao hơn rõ rệt.`);
  }
  const distinct = [...new Set(timed.map((x) => x.rate))];
  a.push(`${info.name} niêm yết ${rows.length} dòng kỳ hạn nhưng chỉ có ${distinct.length} mức lãi suất khác nhau cho tiền gửi có kỳ hạn, từ ${r(Math.min(...distinct))} đến ${r(Math.max(...distinct))}.`);
  if (t12 && t6) a.push(`Gửi 100 triệu đồng 12 tháng được khoảng ${tr(interestOf(1e8, t12.rate, 12))} đồng tiền lãi, trong khi gửi hai lần 6 tháng ở mức ${r(t6.rate)} hiện tại chỉ được khoảng ${tr(interestOf(1e8, t6.rate, 6) * 2 + interestOf(interestOf(1e8, t6.rate, 6), t6.rate, 6))} đồng nếu lãi suất giữ nguyên.`);
  if (kkh && t1) a.push(`Để tiền không kỳ hạn chỉ hưởng ${r(kkh.rate)}, thấp hơn kỳ hạn 1 tháng ${num(t1.rate - kkh.rate, 2)} điểm phần trăm: 100 triệu để không kỳ hạn một tháng lãi khoảng ${vnd(interestOf(1e8, kkh.rate, 1))} đồng so với ${vnd(interestOf(1e8, t1.rate, 1))} đồng nếu gửi 1 tháng.`);
  if (ob && oRows.length) {
    const cmp = TERMS.map((t) => ({ t, me: termRow(bank, t.months, interest.data), o: termRow(ob, t.months, interest.data) })).filter((x) => x.me && x.o);
    const higher = cmp.filter((x) => (x.me as InterestItem).rate > (x.o as InterestItem).rate);
    const lower = cmp.filter((x) => (x.me as InterestItem).rate < (x.o as InterestItem).rate);
    if (cmp.length) {
      a.push(
        `So với ${BANKS[ob].name} ở ${cmp.length} kỳ hạn phổ biến, ${info.name} ` +
          (higher.length ? `cao hơn ở ${higher.map((x) => x.t.label).join(", ")}` : "") +
          (higher.length && lower.length ? ", " : "") +
          (lower.length ? `thấp hơn ở ${lower.map((x) => `${x.t.label} (${r((x.me as InterestItem).rate)} so với ${r((x.o as InterestItem).rate)})`).join(", ")}` : "") +
          (!higher.length && !lower.length ? "bằng nhau ở tất cả" : "") +
          ".",
      );
    }
  }
  if (t12) a.push(historyLine(series, now, t12.rate, `lãi suất 12 tháng của ${info.name}`));

  const guide = { heading: GUIDES["interest-bank"].heading, paragraphs: [`${info.about} Số liệu trên trang lấy từ ${info.feed}.`, ...GUIDES["interest-bank"].paragraphs] };

  const st = seriesStats(series, now);
  const faq: Faq[] = [
    { q: `Lãi suất ${info.name} hôm nay bao nhiêu?`, a: `Ngày ${date}, ${info.name} trả ${terms.map((t) => `${r((termRow(bank, t.months, interest.data) as InterestItem).rate)} cho ${t.label}`).join(", ")} mỗi năm khi gửi tại quầy.` },
    { q: `Gửi kỳ hạn nào ở ${info.name} lãi cao nhất?`, a: `Mức cao nhất trong biểu là ${r(top.rate)} một năm, bắt đầu từ kỳ hạn ${top.termMonths} tháng. Kỳ hạn dài hơn có thể cùng mức nhưng khóa tiền lâu hơn, nên chọn kỳ hạn ngắn nhất đạt mức này nếu không chắc nhu cầu dùng tiền.` },
    { q: `Gửi 100 triệu ở ${info.name} 12 tháng được bao nhiêu tiền lãi?`, a: t12 ? `Với lãi suất ${r(t12.rate)}, 100 triệu đồng gửi 12 tháng nhận khoảng ${vnd(interestOf(1e8, t12.rate, 12))} đồng tiền lãi cuối kỳ, tổng nhận ${vnd(1e8 + interestOf(1e8, t12.rate, 12))} đồng.` : `Biểu hiện tại của ${info.name} không có dòng đúng 12 tháng.` },
    { q: `Lãi suất không kỳ hạn của ${info.name} là bao nhiêu?`, a: kkh ? `Tiền gửi không kỳ hạn hưởng ${r(kkh.rate)} một năm, tức 100 triệu đồng để cả năm chỉ được khoảng ${vnd(interestOf(1e8, kkh.rate, 12))} đồng. Mức này cũng thường áp dụng khi rút sổ có kỳ hạn trước hạn.` : `Biểu lấy được hôm nay không có dòng không kỳ hạn của ${info.name}.` },
    { q: `${info.name} hay ${ob ? BANKS[ob].name : "ngân hàng khác"} lãi cao hơn?`, a: ob && t12 && termRow(ob, 12, interest.data) ? `Ở kỳ hạn 12 tháng, ${info.name} trả ${r(t12.rate)}, ${BANKS[ob].name} trả ${r((termRow(ob, 12, interest.data) as InterestItem).rate)}. Bảng ở trên so từng kỳ hạn giữa hai ngân hàng.` : "Bảng ở trên đặt lãi suất cùng kỳ hạn của hai ngân hàng cạnh nhau khi cả hai cùng niêm yết." },
    { q: `Lãi suất ${info.name} có thay đổi gần đây không?`, a: st.prev && t12 ? `Lần ghi trước ngày ${ddmm(st.prev.date)}, kỳ hạn 12 tháng là ${r(st.prev.value)}; hiện tại ${r(t12.rate)}.` : `Trang chưa có bản ghi trước hôm nay của biểu ${info.name} để so sánh. Biểu được đọc lại khoảng ${TTL.interest.cache / 3600} giờ một lần và mỗi ngày lưu một bản, nên thay đổi sẽ hiện ở đây khi có.` },
  ];

  const same: PageLink[] = [
    ...terms.slice(0, 4).map((t) => ({ href: `/lai-suat/${bank}/${t.slug}`, label: `Lãi suất ${t.label} ${info.name}`, note: `Tiền lãi theo số tiền gửi kỳ hạn ${t.label}.` })),
    ...(ob && oRows.length ? [{ href: `/lai-suat/${ob}`, label: `Lãi suất ${BANKS[ob].name}`, note: `Biểu lãi suất tiết kiệm tại quầy của ${BANKS[ob].name}.` }] : []),
  ];

  return {
    path: `/lai-suat/${bank}`,
    title: fitTitle(`${H1} – tại quầy`, H1),
    description: fitDescription(
      [`Lãi suất tiết kiệm ${info.name} ${date}: ${[t1, t6, t12].filter((x): x is InterestItem => x !== null).map((x) => `${x.termMonths} tháng ${r(x.rate)}`).join(", ")}; cao nhất ${r(top.rate)}.`],
      ["Bảng đủ kỳ hạn, tiền lãi 100 triệu.", `So với ${ob ? BANKS[ob].name : "ngân hàng khác"}.`, "Cập nhật mỗi 6 giờ."],
    ),
    kicker: "Lãi suất · Tài chính",
    crumbs: [{ name: "Lãi suất", path: "/lai-suat" }, { name: info.name, path: `/lai-suat/${bank}` }],
    h1: H1,
    answer,
    table,
    chart: chartOf(series, now, `Lãi suất 12 tháng ${info.name} (%/năm)`),
    analysis: capWords(a, 250, true),
    guide,
    faq,
    links: { same, tools: TOOL_LINKS },
    source: { names: [info.name], fetchedAt: interest.fetchedAt, stale: interest.stale },
    dataset: {
      name: `Lãi suất tiết kiệm ${info.name} theo kỳ hạn`,
      description: `Biểu lãi suất tiền gửi tiết kiệm tại quầy cho khách hàng cá nhân bằng tiền đồng của ${info.fullName}, theo từng kỳ hạn, lấy tự động từ trang công khai.`,
      variables: ["Kỳ hạn (tháng)", "Lãi suất (%/năm)"],
      temporalCoverage: st.first ? `${st.first.date}/${vnDayOf(now)}` : null,
    },
    revalidate: TTL.interest.revalidate,
  };
}

function chartOf(series: SeriesPoint[], now: number, label: string): PageModel["chart"] {
  const from = new Date(Date.parse(`${vnDayOf(now)}T00:00:00Z`) - 29 * 86400_000).toISOString().slice(0, 10);
  const month = series.filter((p) => p.date >= from);
  if (month.length < 7) return null;
  const lo = month.reduce((x, y) => (y.value < x.value ? y : x));
  const hi = month.reduce((x, y) => (y.value > x.value ? y : x));
  return {
    label,
    unit: "%/năm",
    points: month,
    summary: `Biểu đồ ${month.length} ngày có dữ liệu từ ${ddmm(month[0].date)} đến ${ddmm(month[month.length - 1].date)}: thấp nhất ${r(lo.value)} (${ddmm(lo.date)}), cao nhất ${r(hi.value)} (${ddmm(hi.date)}).`,
  };
}

const AMOUNTS = [50e6, 100e6, 200e6, 500e6, 1e9];

/** /lai-suat/[ngan-hang]/[ky-han] */
export function buildInterestTermPage({ bank, interest, series, now, term }: InterestInput & { term: Term }): PageModel | null {
  const row = termRow(bank, term.months, interest.data);
  if (!row) return null;
  const info = BANKS[bank];
  const ob = otherBank(bank);
  const oRow = ob ? termRow(ob, term.months, interest.data) : null;
  const rows = bankRows(bank, interest.data);
  const kkh = rows.find((x) => x.termMonths === 0) ?? null;
  const terms = termsOf(bank, interest.data);
  const i = terms.findIndex((t) => t.months === term.months);
  const shorter = i > 0 ? termRow(bank, terms[i - 1].months, interest.data) : null;
  const longer = i < terms.length - 1 ? termRow(bank, terms[i + 1].months, interest.data) : null;
  const date = ddmmyyyy(now);
  const H1 = `Lãi suất gửi ${term.label} ${info.name} hôm nay ${date}`;
  const lai100 = interestOf(1e8, row.rate, term.months);
  const labelNote = row.term.toLowerCase() !== `${term.months} tháng` ? ` (biểu ghi "${row.term}")` : "";

  const answer =
    `Lãi suất tiết kiệm kỳ hạn ${term.label} tại quầy của ${info.name} ngày ${date} là ${r(row.rate)} một năm${labelNote}. ` +
    `Gửi 100 triệu đồng ${term.label}, cuối kỳ nhận khoảng ${vnd(lai100)} đồng tiền lãi, tổng ${vnd(1e8 + lai100)} đồng` +
    (oRow && ob ? `; ${BANKS[ob].name} cùng kỳ hạn trả ${r(oRow.rate)}.` : ".");

  const table: PageModel["table"] = {
    caption: `Tiền lãi gửi ${term.label} tại ${info.name}, lãi suất ${r(row.rate)}/năm (đồng), ngày ${date}`,
    head: ["Số tiền gửi", "Lãi cuối kỳ", "Tổng nhận", "Lãi bình quân mỗi tháng", ob && oRow ? `Lãi nếu gửi ${BANKS[ob].name}` : "Lãi nếu để không kỳ hạn"],
    rows: AMOUNTS.map((p) => {
      const l = interestOf(p, row.rate, term.months);
      const alt = ob && oRow ? interestOf(p, oRow.rate, term.months) : kkh ? interestOf(p, kkh.rate, term.months) : null;
      return [vnd(p), vnd(l), vnd(p + l), vnd(l / term.months), alt === null ? "–" : vnd(alt)];
    }),
    note: `Lãi đơn, trả cuối kỳ: gốc × ${num(row.rate, 2)}% × ${term.months} ÷ 12. Số thực nhận có thể chênh vài nghìn đồng do ngân hàng tính theo số ngày thực gửi.`,
  };

  const a: string[] = [];
  const perM = interestOf(1e8, row.rate, 1);
  a.push(
    pick(
      [
        `Ở mức ${r(row.rate)}, mỗi 100 triệu đồng gửi ${info.name} sinh khoảng ${vnd(perM)} đồng tiền lãi cho mỗi tháng nằm trong sổ, cộng dồn ${vnd(lai100)} đồng sau ${term.label}.`,
        `Mỗi tháng của kỳ hạn ${term.label}, 100 triệu đồng gửi ${info.name} mang lại khoảng ${vnd(perM)} đồng, tổng cộng ${vnd(lai100)} đồng khi đáo hạn.`,
      ],
      `${bank}-${term.slug}`,
    ),
  );
  if (shorter) a.push(`So với kỳ hạn ngắn hơn liền kề ${shorter.termMonths} tháng (${r(shorter.rate)}), kỳ hạn ${term.label} ${row.rate > shorter.rate ? `cao hơn ${num(row.rate - shorter.rate, 2)} điểm phần trăm` : row.rate < shorter.rate ? `thấp hơn ${num(shorter.rate - row.rate, 2)} điểm phần trăm` : "có cùng lãi suất, nên chọn kỳ hạn ngắn hơn sẽ linh hoạt hơn mà không mất lãi"}.`);
  if (longer) a.push(`Nếu chờ được tới ${longer.termMonths} tháng, lãi suất lên ${r(longer.rate)}${longer.rate > row.rate ? `, tức thêm ${num(longer.rate - row.rate, 2)} điểm phần trăm mỗi năm` : longer.rate === row.rate ? ", không cao hơn kỳ hạn này" : ""}.`);
  if (ob && oRow) {
    const d = row.rate - oRow.rate;
    a.push(d === 0 ? `${info.name} và ${BANKS[ob].name} đang trả cùng mức ${r(row.rate)} cho kỳ hạn ${term.label}, nên khác biệt nằm ở sự thuận tiện của chi nhánh.` : `${BANKS[ob].name} trả ${r(oRow.rate)} cho cùng kỳ hạn, ${d > 0 ? "thấp hơn" : "cao hơn"} ${info.name} ${num(Math.abs(d), 2)} điểm phần trăm; với 500 triệu đồng, khoảng cách này là ${vnd(Math.abs(interestOf(5e8, row.rate, term.months) - interestOf(5e8, oRow.rate, term.months)))} đồng sau ${term.label}.`);
  }
  if (kkh) a.push(`Rút trước hạn thường chỉ được hưởng lãi không kỳ hạn ${r(kkh.rate)}; khi đó 100 triệu gửi ${term.label} chỉ còn khoảng ${vnd(interestOf(1e8, kkh.rate, term.months))} đồng lãi thay vì ${vnd(lai100)} đồng.`);
  if (term.months < 12) {
    const t12 = termRow(bank, 12, interest.data);
    if (t12) {
      const n = 12 / term.months;
      let p = 1e8;
      for (let k = 0; k < Math.round(n); k++) p += interestOf(p, row.rate, term.months);
      a.push(`Quay vòng kỳ hạn ${term.label} trong một năm (${Math.round(n)} lần, lãi nhập gốc, giả sử lãi suất giữ nguyên) cho khoảng ${vnd(p - 1e8)} đồng trên 100 triệu, so với ${vnd(interestOf(1e8, t12.rate, 12))} đồng nếu gửi thẳng 12 tháng ở ${r(t12.rate)}.`);
    }
  }
  const sameRate = rows.filter((x) => x.termMonths > 0 && x.rate === row.rate);
  if (sameRate.length > 1) {
    a.push(`Trong biểu của ${info.name}, mức ${r(row.rate)} áp dụng chung cho ${sameRate.length} dòng kỳ hạn: ${sameRate.map((x) => `"${x.term}"`).join(", ")}.`);
  } else {
    a.push(`Mức ${r(row.rate)} chỉ áp dụng riêng cho dòng "${row.term}" trong biểu ${rows.length} dòng của ${info.name}.`);
  }
  const levels = [...new Set(rows.filter((x) => x.termMonths > 0).map((x) => x.rate))].sort((x, y) => y - x);
  const top = rows.filter((x) => x.termMonths > 0 && x.rate === levels[0]);
  if (levels.length > 1 && top.length) {
    const rank = levels.indexOf(row.rate) + 1;
    a.push(`Biểu có kỳ hạn của ${info.name} chia thành ${levels.length} mức lãi suất, từ ${r(levels[levels.length - 1])} đến ${r(levels[0])} (dòng dài nhất được niêm yết là "${rows[rows.length - 1].term}"); ${term.label} ${rank === 1 ? "thuộc mức cao nhất" : `đứng ở mức thứ ${rank} tính từ trên xuống, thấp hơn đỉnh ${num(levels[0] - row.rate, 2)} điểm phần trăm`}.`);
  }
  a.push(`Sau ${term.label}, số tiền lãi bằng ${pct((row.rate * term.months) / 12, 3)} tiền gốc, nên muốn có 10 triệu đồng tiền lãi ở kỳ hạn này cần gửi khoảng ${vnd(1e7 / ((row.rate * term.months) / 1200))} đồng.`);
  a.push(historyLine(series, now, row.rate, `lãi suất ${term.label} của ${info.name}`));

  const guide = { heading: GUIDES["interest-term"].heading, paragraphs: [...GUIDES["interest-term"].paragraphs, `${info.about} Số liệu trên trang lấy từ ${info.feed}.`] };

  const st = seriesStats(series, now);
  const faq: Faq[] = [
    { q: `Lãi suất ${term.label} ${info.name} hôm nay là bao nhiêu?`, a: `Ngày ${date}, ${info.name} trả ${r(row.rate)} một năm cho tiền gửi tiết kiệm tại quầy kỳ hạn ${term.label}${labelNote}.` },
    { q: `Gửi 100 triệu ${term.label} ở ${info.name} được bao nhiêu tiền lãi?`, a: `Khoảng ${vnd(lai100)} đồng, tổng nhận cuối kỳ ${vnd(1e8 + lai100)} đồng, tính theo lãi đơn trả cuối kỳ với mức ${r(row.rate)}.` },
    { q: `Gửi 1 tỷ ${term.label} ở ${info.name} được bao nhiêu?`, a: `Với 1 tỷ đồng, tiền lãi sau ${term.label} khoảng ${vnd(interestOf(1e9, row.rate, term.months))} đồng, trung bình ${vnd(interestOf(1e9, row.rate, 1))} đồng mỗi tháng.` },
    { q: `Rút trước hạn sổ ${term.label} có mất lãi không?`, a: kkh ? `Thông thường phần lãi được tính lại theo lãi suất không kỳ hạn, hiện ${r(kkh.rate)} ở ${info.name}. Với 100 triệu, bạn chỉ còn khoảng ${vnd(interestOf(1e8, kkh.rate, term.months))} đồng nếu giữ đủ ${term.label} rồi rút sớm một ngày.` : "Thông thường phần lãi được tính lại theo lãi suất không kỳ hạn, thấp hơn nhiều so với lãi có kỳ hạn; hãy hỏi chi nhánh quy định cụ thể." },
    { q: `Kỳ hạn ${term.label} ở ${info.name} so với ngân hàng khác thế nào?`, a: ob && oRow ? `${BANKS[ob].name} trả ${r(oRow.rate)} cho kỳ hạn ${term.label}, ${info.name} trả ${r(row.rate)}. Cột cuối của bảng tính sẵn tiền lãi nếu gửi ${BANKS[ob].name}.` : `Hôm nay chưa có biểu cùng kỳ hạn của ngân hàng khác để so sánh.` },
    { q: `Lãi suất ${term.label} ${info.name} có thay đổi không?`, a: st.prev ? `Lần ghi trước ngày ${ddmm(st.prev.date)} là ${r(st.prev.value)}, hiện tại ${r(row.rate)}.` : `Trang chưa có bản ghi trước hôm nay cho kỳ hạn ${term.label} của ${info.name} để so sánh. Biểu được đọc lại khoảng ${TTL.interest.cache / 3600} giờ một lần, mỗi ngày lưu một bản.` },
  ];

  const same: PageLink[] = [
    ...terms.filter((t) => t.months !== term.months).slice(0, 3).map((t) => ({ href: `/lai-suat/${bank}/${t.slug}`, label: `Lãi suất ${t.label} ${info.name}`, note: `Kỳ hạn ${t.label}: ${r((termRow(bank, t.months, interest.data) as InterestItem).rate)}/năm.` })),
    ...(ob && oRow ? [{ href: `/lai-suat/${ob}/${term.slug}`, label: `Lãi suất ${term.label} ${BANKS[ob].name}`, note: `Cùng kỳ hạn tại ${BANKS[ob].name}.` }] : []),
    { href: `/lai-suat/${bank}`, label: `Biểu lãi suất ${info.name}`, note: `Đủ ${rows.length} dòng kỳ hạn của ${info.name}.` },
  ];

  return {
    path: `/lai-suat/${bank}/${term.slug}`,
    title: fitTitle(`${H1}`, `Lãi suất ${term.label} ${info.name} hôm nay ${date}`),
    description: fitDescription(
      [`Lãi suất ${term.label} ${info.name} ${date}: ${r(row.rate)}/năm. Gửi 100 triệu nhận ${tr(lai100)} đồng lãi.`],
      [oRow && ob ? `${BANKS[ob].name} cùng kỳ hạn ${r(oRow.rate)}.` : "", "Bảng lãi theo số tiền gửi.", "Cập nhật mỗi 6 giờ.", "Tính sẵn lãi rút trước hạn.", "Ghi rõ nguồn."].filter(Boolean),
    ),
    kicker: `Lãi suất · ${info.name}`,
    crumbs: [{ name: "Lãi suất", path: "/lai-suat" }, { name: info.name, path: `/lai-suat/${bank}` }, { name: cap(termName(term.months)), path: `/lai-suat/${bank}/${term.slug}` }],
    h1: H1,
    answer,
    table,
    chart: chartOf(series, now, `Lãi suất ${term.label} ${info.name} (%/năm)`),
    analysis: capWords(a, 250, true),
    guide,
    faq,
    links: { same, tools: TOOL_LINKS },
    source: { names: [info.name], fetchedAt: interest.fetchedAt, stale: interest.stale },
    dataset: {
      name: `Lãi suất ${term.label} ${info.name} theo ngày`,
      description: `Lãi suất tiết kiệm tại quầy kỳ hạn ${term.label} cho khách hàng cá nhân bằng tiền đồng của ${info.fullName}, mỗi ngày một bản ghi lấy tự động từ trang công khai.`,
      variables: ["Lãi suất (%/năm)"],
      temporalCoverage: st.first ? `${st.first.date}/${vnDayOf(now)}` : null,
    },
    revalidate: TTL.interest.revalidate,
  };
}
