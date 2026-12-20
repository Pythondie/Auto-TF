// Trang LUU TRU theo ngay (Task 47 phan 2 - SEO): /gia-vang/ngay/<dd-mm-yyyy> va /ty-gia/ngay/<dd-mm-yyyy>.
// Moi ngay co du lieu THAT trong kho lich su (data_snapshot, cron GitHub Actions chup moi gio, giu ban cuoi ngay) -> 1 trang.
// Ngay khong co ban chup -> 404 (khong noi suy, khong bia). Ham thuan: dung o page, metadata, sitemap, test.
// Dung chung PageModel 9 khoi + nguong 450 chu / 6 so cua trang programmatic (common.ts) -> trang mong tu noindex.
import { GOLD_TYPES } from "@/lib/registry/dimensions";
import type { FxBankItem, FxItem, GoldItem } from "@/lib/data/types";
import type { Guide } from "./guides";
import { OZ_PER_LUONG } from "./gold";
import {
  capWords, changePct, ddmm, fitDescription, fitTitle, hhmm, num, pct, rate, seriesStats, signed, trieu, vnd,
  type Faq, type PageLink, type PageModel, type SeriesPoint,
} from "./common";

// ---------------------------------------------------------------- ngay
export const DAY_SLUG_RE = /^(\d{2})-(\d{2})-(\d{4})$/;

/** "20-12-2026" -> "2026-12-20" (ngay that, tu 2020 toi nam sau) hoac null. */
export function dayFromSlug(raw: string): string | null {
  const m = DAY_SLUG_RE.exec(String(raw || ""));
  if (!m) return null;
  const day = `${m[3]}-${m[2]}-${m[1]}`;
  const t = Date.parse(`${day}T00:00:00Z`);
  if (!Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== day) return null;
  const y = Number(m[3]);
  return y >= 2020 && y <= 2100 ? day : null;
}
export const slugOfDay = (day: string) => `${day.slice(8, 10)}-${day.slice(5, 7)}-${day.slice(0, 4)}`;
export const viDate = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;
const WEEKDAYS = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
export const weekday = (day: string) => WEEKDAYS[new Date(`${day}T00:00:00Z`).getUTCDay()];
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);

export const goldDayPath = (day: string) => `/gia-vang/ngay/${slugOfDay(day)}`;
export const fxDayPath = (day: string) => `/ty-gia/ngay/${slugOfDay(day)}`;

// ---------------------------------------------------------------- dau vao
export interface DaySnap<T> {
  day: string; // YYYY-MM-DD gio VN
  items: T[];
  capturedAt: string; // ISO - lan chup cuoi trong ngay
}

export interface DayInput<T> {
  cur: DaySnap<T>;
  prev: DaySnap<T> | null; // ngay co du lieu gan nhat TRUOC do
  nextDay: string | null; // ngay co du lieu ke tiep (lien ket)
  series: SeriesPoint[]; // 30 ngay toi `cur.day` cua muc chinh (SJC ban ra / USD chuyen khoan)
  /** Phu tro: ty gia USD Vietcombank ngay do (trang vang quy doi the gioi) / gia vang ngay do (trang ty gia). */
  usd?: FxItem | null;
  fxbank?: FxBankItem[] | null;
}

// ---------------------------------------------------------------- huong dan (rieng cho trang luu tru)
export const DAY_GUIDES: Record<"gold-day" | "fx-day", Guide> = {
  "gold-day": {
    heading: "Dùng bảng giá vàng các ngày trước thế nào",
    paragraphs: [
      "Bảng giá vàng của một ngày đã qua giúp bạn đối chiếu lại giao dịch cũ: biết hôm đó mình mua đắt hay rẻ so với mặt bằng, tính lãi lỗ khi bán lại, hoặc kiểm tra hóa đơn của cửa hàng có khớp với giá niêm yết công khai hay không. Mỗi trang lưu trữ là bản chụp cuối ngày của bảng giá, tức mức giá được niêm yết lần sau cùng trước nửa đêm theo giờ Việt Nam.",
      "Giá vàng trong một ngày có thể đổi nhiều lần, nhất là khi thị trường thế giới biến động mạnh trong phiên châu Âu và Mỹ. Vì vậy con số trên trang là mức chốt cuối ngày, có thể khác giá lúc sáng sớm hay giữa trưa mà bạn đã giao dịch. Nếu cần chính xác tới từng giờ, hãy dựa vào hóa đơn hoặc chứng từ do cửa hàng cấp.",
      "Khi so sánh hai ngày, nên so cùng một loại vàng và cùng chiều giá: giá bán ra với giá bán ra, giá mua vào với giá mua vào. Một phép tính nhanh để biết khoản đầu tư đang lời hay lỗ là lấy giá mua vào của ngày hiện tại trừ đi giá bán ra của ngày bạn đã mua, rồi nhân với số lượng vàng đang giữ.",
      "Các trang theo ngày được tạo tự động từ kho lịch sử của trang web, không chỉnh sửa tay. Ngày nào hệ thống không chụp được bảng giá thì không có trang, thay vì tự điền số đoán. Bạn có thể đi tới ngày trước hoặc ngày sau bằng các liên kết bên dưới, hoặc mở trang mục lục để chọn ngày bất kỳ.",
    ],
  },
  "fx-day": {
    heading: "Tra tỷ giá của một ngày đã qua để làm gì",
    paragraphs: [
      "Tỷ giá của một ngày cụ thể thường cần khi quyết toán chứng từ, đối chiếu sao kê thẻ thanh toán quốc tế, tính giá vốn hàng nhập khẩu hoặc kiểm tra khoản kiều hối đã nhận có được quy đổi đúng không. Trang lưu trữ ghi lại bảng tỷ giá công bố lần cuối trong ngày theo giờ Việt Nam, kèm mức chênh so với ngày có số liệu gần nhất trước đó.",
      "Ngân hàng cập nhật bảng tỷ giá nhiều lần trong ngày, nên mức chốt cuối ngày có thể khác tỷ giá áp dụng cho giao dịch của bạn lúc buổi sáng. Với kế toán và thuế, quy định thường yêu cầu dùng tỷ giá của chính ngân hàng nơi phát sinh giao dịch tại thời điểm giao dịch; bảng trên trang dùng để tham khảo và đối chiếu nhanh.",
      "Cột mua chuyển khoản phản ánh giá ngân hàng trả khi ngoại tệ đã nằm trong tài khoản, cột mua tiền mặt dành cho tờ ngoại tệ giấy và cột bán ra là giá bạn trả khi mua. Khi so hai ngày, hãy so cùng một cột và cùng một ngân hàng; so lẫn các cột sẽ cho kết quả sai lệch đúng bằng khoảng chênh mua bán.",
      "Mỗi trang được tạo tự động từ kho lịch sử của trang web. Ngày không chụp được dữ liệu sẽ không có trang, hệ thống không nội suy hay tự điền số. Dùng liên kết ngày trước, ngày sau hoặc trang mục lục để xem các ngày khác.",
    ],
  },
};

const HUB_GOLD: PageLink = { href: "/gia-vang/ngay", label: "Lịch sử giá vàng theo ngày", note: "Mục lục mọi ngày có bảng giá vàng đã lưu." };
const HUB_FX: PageLink = { href: "/ty-gia/ngay", label: "Lịch sử tỷ giá theo ngày", note: "Mục lục mọi ngày có bảng tỷ giá đã lưu." };
const ALERT_LINK: PageLink = { href: "/canh-bao", label: "Cảnh báo giá qua Telegram", note: "Bot nhắn ngay khi giá vàng hoặc tỷ giá chạm mức bạn đặt." };

function navLinks(kind: "gold" | "fx", day: string, prevDay: string | null, nextDay: string | null): PageLink[] {
  const path = kind === "gold" ? goldDayPath : fxDayPath;
  const what = kind === "gold" ? "Giá vàng" : "Tỷ giá";
  const out: PageLink[] = [];
  if (prevDay) out.push({ href: path(prevDay), label: `${what} ngày ${viDate(prevDay)}`, note: `${weekday(prevDay)} – ngày có số liệu liền trước.` });
  if (nextDay) out.push({ href: path(nextDay), label: `${what} ngày ${viDate(nextDay)}`, note: `${weekday(nextDay)} – ngày có số liệu liền sau.` });
  out.push(kind === "gold"
    ? { href: fxDayPath(day), label: `Tỷ giá ngày ${viDate(day)}`, note: "Tỷ giá Vietcombank và các ngân hàng cùng ngày." }
    : { href: goldDayPath(day), label: `Giá vàng ngày ${viDate(day)}`, note: "Giá vàng SJC, nhẫn trơn, nữ trang cùng ngày." });
  out.push(kind === "gold" ? HUB_GOLD : HUB_FX);
  return out;
}

const statsAt = (series: SeriesPoint[], day: string) => seriesStats(series.filter((p) => p.date <= day), Date.parse(`${day}T12:00:00+07:00`));

// ---------------------------------------------------------------- vang
const goldOk = (g: GoldItem | undefined): g is GoldItem => Boolean(g && g.buy > 0 && g.sell > 0);
const mil = (n: number) => num(n / 1e6, 2);

export function buildGoldDayPage(inp: DayInput<GoldItem>, now: number): PageModel | null {
  const { cur, prev, nextDay, series, usd } = inp;
  const byId = (items: GoldItem[], id: string) => items.find((g) => g.id === id);
  const rows = GOLD_TYPES.map((t) => ({ t, it: byId(cur.items, t.id), was: prev ? byId(prev.items, t.id) : undefined })).filter((r) => goldOk(r.it));
  const sjc = byId(cur.items, "pnj:SJC");
  if (!goldOk(sjc) || rows.length < 3) return null; // khong co SJC hoac qua it loai -> khong lam trang
  const day = cur.day;
  const date = viDate(day);
  const wd = weekday(day);
  const at = hhmm(cur.capturedAt);
  const ring = byId(cur.items, "pnj:N24K");
  const xau = byId(cur.items, "world:XAU");
  const pSjc = prev ? byId(prev.items, "pnj:SJC") : undefined;
  const isWorld = (id: string) => id === "world:XAU";
  const money = (id: string, n: number) => (isWorld(id) ? `${num(n, 2)} USD` : `${trieu(n)} đồng`);
  const st = statsAt(series, day);

  const dSjc = goldOk(pSjc) ? sjc.sell - pSjc.sell : null;
  const answer =
    `${wd} ngày ${date}, vàng miếng SJC chốt ở ${trieu(sjc.buy)} đồng mỗi lượng mua vào và ${trieu(sjc.sell)} đồng bán ra theo bảng giá PNJ cập nhật lúc ${at}.` +
    (goldOk(ring) ? ` Nhẫn trơn 999.9 bán ra ${trieu(ring.sell)} đồng mỗi lượng.` : "") +
    (dSjc !== null && prev ? ` So với ngày ${ddmm(prev.day)}, giá bán SJC ${signed(dSjc, (n) => `${trieu(n)} đồng`)}.` : "");

  const table = {
    caption: `Bảng giá vàng ngày ${date} (bản chụp cuối ngày)`,
    head: ["Loại vàng", "Mua vào", "Bán ra", prev ? `So với ${ddmm(prev.day)}` : "Chênh mua bán"],
    rows: rows.map(({ t, it, was }) => {
      const g = it as GoldItem;
      const f = (n: number) => (isWorld(g.id) ? num(n, 2) : mil(n));
      const last = prev
        ? goldOk(was) ? (g.sell === was.sell ? "0" : `${g.sell > was.sell ? "+" : "−"}${f(Math.abs(g.sell - was.sell))}`) : "–"
        : f(g.sell - g.buy);
      return [t.name, f(g.buy), f(g.sell), last];
    }),
    note: "Vàng trong nước: triệu đồng/lượng. Vàng thế giới: USD/ounce. Cột so sánh tính theo giá bán ra.",
  };

  const chart = st.count >= 7
    ? { label: "Giá bán vàng miếng SJC", unit: "đồng/lượng", points: series.filter((p) => p.date <= day).slice(-30), summary: st.weekMin && st.weekMax ? `Trong 7 ngày tới ${date}, giá bán SJC thấp nhất ${trieu(st.weekMin.value)} đồng (${ddmm(st.weekMin.date)}) và cao nhất ${trieu(st.weekMax.value)} đồng (${ddmm(st.weekMax.date)}).` : "Giá bán vàng miếng SJC theo ngày." }
    : null;

  // Phan tich tu so lieu that
  const an: string[] = [];
  an.push(`Khoảng chênh giữa giá mua và giá bán vàng miếng SJC ngày ${date} là ${trieu(sjc.sell - sjc.buy)} đồng mỗi lượng, tức người mua vào rồi bán ra ngay trong ngày chịu khoảng ${pct((sjc.sell - sjc.buy) / sjc.sell * 100)} chi phí.`);
  if (goldOk(ring)) an.push(`Vàng miếng SJC đắt hơn nhẫn trơn 999.9 ${trieu(sjc.sell - ring.sell)} đồng mỗi lượng ở chiều bán ra, dù hai loại có cùng hàm lượng vàng.`);
  const movers = rows.filter((r) => goldOk(r.was) && !isWorld(r.t.id)).map((r) => ({ r, d: changePct((r.was as GoldItem).sell, (r.it as GoldItem).sell) }));
  if (movers.length) {
    const top = movers.reduce((a, b) => (Math.abs(b.d) > Math.abs(a.d) ? b : a));
    an.push(top.d === 0
      ? `Cả bảng vàng trong nước đứng yên so với ngày ${ddmm((prev as DaySnap<GoldItem>).day)}.`
      : `Loại biến động mạnh nhất so với ngày có số liệu trước là ${top.r.t.short}, giá bán ${top.d > 0 ? "tăng" : "giảm"} ${pct(Math.abs(top.d))}.`);
  }
  if (xau && xau.sell > 0) {
    const usdRate = usd?.sell ?? null;
    if (usdRate) {
      const conv = xau.sell * OZ_PER_LUONG * usdRate;
      an.push(`Vàng thế giới chốt ${num(xau.sell, 2)} USD mỗi ounce; quy đổi theo tỷ giá bán USD Vietcombank cùng ngày ${vnd(usdRate)} đồng thì tương đương ${trieu(conv)} đồng mỗi lượng, thấp hơn giá bán SJC ${trieu(sjc.sell - conv)} đồng.`);
    } else an.push(`Vàng thế giới chốt ${num(xau.sell, 2)} USD mỗi ounce trong ngày.`);
  }
  if (st.monthFirst && st.monthFirst.date < day) {
    an.push(`Tính từ ngày ${ddmm(st.monthFirst.date)}, giá bán SJC đã ${signed(sjc.sell - st.monthFirst.value, (n) => `${trieu(n)} đồng`)} (${pct(Math.abs(changePct(st.monthFirst.value, sjc.sell)))}).`);
  }
  an.push(`Số liệu là bản chụp lúc ${at} giờ Việt Nam, lần cập nhật cuối cùng mà hệ thống ghi nhận trong ngày ${date}.`);

  const faq: Faq[] = [
    { q: `Giá vàng SJC ngày ${date} bao nhiêu?`, a: `Vàng miếng SJC ngày ${date} mua vào ${trieu(sjc.buy)} đồng, bán ra ${trieu(sjc.sell)} đồng mỗi lượng (PNJ niêm yết, bản chụp lúc ${at}).` },
    ...(goldOk(ring) ? [{ q: `Giá nhẫn trơn 999.9 ngày ${date}?`, a: `Nhẫn trơn 999.9 ngày ${date} mua vào ${trieu(ring.buy)} đồng, bán ra ${trieu(ring.sell)} đồng mỗi lượng; một chỉ bán khoảng ${vnd(ring.sell / 10)} đồng.` }] : []),
    { q: `Ngày ${date} giá vàng tăng hay giảm?`, a: dSjc !== null && prev ? `So với ngày ${viDate(prev.day)}, giá bán vàng miếng SJC ${signed(dSjc, (n) => `${trieu(n)} đồng`)} mỗi lượng.` : `Hệ thống chưa có bảng giá của ngày trước đó để so sánh.` },
    ...(xau && xau.sell > 0 ? [{ q: `Giá vàng thế giới ngày ${date}?`, a: `Giá vàng thế giới (XAU) chốt ${num(xau.sell, 2)} USD mỗi ounce theo gold-api.com.` }] : []),
    { q: "Giá trên trang có phải giá cả ngày không?", a: "Không. Đây là bảng giá cập nhật lần cuối trong ngày; giá trong ngày có thể thay đổi nhiều lần. Hãy dựa vào hóa đơn nếu cần chính xác theo giờ." },
    { q: "Xem giá vàng các ngày khác ở đâu?", a: "Mở trang Lịch sử giá vàng theo ngày để chọn ngày bất kỳ có số liệu, hoặc bấm liên kết ngày trước, ngày sau ngay trên trang này." },
  ];

  const title = fitTitle(`Giá vàng ngày ${date}: SJC bán ${trieu(sjc.sell)}`, `Giá vàng ngày ${date} – SJC, nhẫn 999.9`, `Giá vàng ngày ${date}`);
  const description = fitDescription(
    [`Giá vàng ngày ${date}: SJC mua ${trieu(sjc.buy)}, bán ${trieu(sjc.sell)} đồng/lượng.`],
    [goldOk(ring) ? `Nhẫn 999.9 bán ${trieu(ring.sell)}.` : "", dSjc !== null && prev ? `So với ${ddmm(prev.day)}: ${signed(dSjc, trieu)}.` : "", "Bảng đầy đủ các loại vàng, cập nhật cuối ngày."].filter(Boolean),
  );

  return {
    path: goldDayPath(day), title, description, kicker: "Lịch sử giá vàng",
    crumbs: [{ name: "Giá vàng", path: "/gia-vang" }, { name: "Theo ngày", path: "/gia-vang/ngay" }, { name: date, path: goldDayPath(day) }],
    h1: `Giá vàng ngày ${date}`, answer, table, chart,
    analysis: capWords(an, 250, true),
    analysisHeading: `Phân tích ngày ${date}`,
    guide: DAY_GUIDES["gold-day"], faq,
    links: {
      same: navLinks("gold", day, prev?.day ?? null, nextDay),
      tools: [
        { href: "/gia-vang", label: "Giá vàng hôm nay", note: "Bảng giá đang niêm yết và máy tính tiền vàng." },
        { href: "/gia-vang/vang-mieng-sjc", label: "Giá vàng miếng SJC", note: "Giá SJC hiện tại, biểu đồ và phân tích." },
        ALERT_LINK,
      ],
    },
    source: { names: xau ? ["PNJ", "gold-api.com"] : ["PNJ"], fetchedAt: cur.capturedAt, stale: false },
    dataset: { name: `Giá vàng Việt Nam ngày ${date}`, description: `Giá mua vào, bán ra các loại vàng trong nước và vàng thế giới chốt cuối ngày ${date}.`, variables: ["Giá mua vào", "Giá bán ra"], temporalCoverage: day },
    revalidate: day < vnToday(now) ? 86400 : 3600,
  };
}

const vnToday = (now: number) => new Date(now + 7 * 3600_000).toISOString().slice(0, 10);

// ---------------------------------------------------------------- ty gia
const fxPos = (n: number | null | undefined): n is number => typeof n === "number" && Number.isFinite(n) && n > 0;
const MAJOR = ["USD", "EUR", "JPY", "GBP", "CNY", "AUD", "SGD", "KRW", "THB", "CAD", "CHF", "HKD", "TWD", "NZD", "MYR", "SEK", "DKK", "NOK", "INR", "RUB", "KWD", "SAR"];

export function buildFxDayPage(inp: DayInput<FxItem>, now: number): PageModel | null {
  const { cur, prev, nextDay, series, fxbank } = inp;
  const vcb = cur.items.filter((f) => f.source === "Vietcombank" && (fxPos(f.transfer) || fxPos(f.sell)));
  const usd = vcb.find((f) => f.code === "USD");
  if (!usd || !fxPos(usd.sell) || vcb.length < 5) return null;
  const day = cur.day;
  const date = viDate(day);
  const wd = weekday(day);
  const at = hhmm(cur.capturedAt);
  const was = (code: string) => prev?.items.find((f) => f.code === code && f.source === "Vietcombank");
  const ref = (f: FxItem) => (fxPos(f.transfer) ? f.transfer : f.sell) as number;
  const sorted = [...vcb].sort((a, b) => (MAJOR.indexOf(a.code) + 1 || 99) - (MAJOR.indexOf(b.code) + 1 || 99) || a.code.localeCompare(b.code));
  const st = statsAt(series, day);
  const pUsd = was("USD");
  const dUsd = pUsd && fxPos(pUsd.sell) ? usd.sell - pUsd.sell : null;

  const answer =
    `${wd} ngày ${date}, Vietcombank niêm yết đô la Mỹ ở mức ${rate(usd.buy ?? 0)} đồng mua tiền mặt, ${rate(usd.transfer ?? 0)} đồng mua chuyển khoản và ${rate(usd.sell)} đồng bán ra (bản chụp lúc ${at}).` +
    (dUsd !== null && prev ? ` So với ngày ${ddmm(prev.day)}, giá bán USD ${signed(dUsd, (n) => `${rate(n)} đồng`)}.` : "");

  const table = {
    caption: `Tỷ giá Vietcombank ngày ${date} (bản chụp cuối ngày)`,
    head: ["Ngoại tệ", "Mua tiền mặt", "Mua chuyển khoản", "Bán ra", prev ? `So với ${ddmm(prev.day)}` : "Chênh mua bán"],
    rows: sorted.map((f) => {
      const p = was(f.code);
      const d = prev ? (p && fxPos(p.sell) && fxPos(f.sell) ? f.sell - p.sell : null) : fxPos(f.sell) && fxPos(f.transfer) ? f.sell - f.transfer : null;
      const ds = d === null ? "–" : d === 0 ? "0" : `${prev ? (d > 0 ? "+" : "−") : ""}${rate(Math.abs(d))}`;
      return [`${f.code} – ${f.name}`, fxPos(f.buy) ? rate(f.buy) : "–", fxPos(f.transfer) ? rate(f.transfer) : "–", fxPos(f.sell) ? rate(f.sell) : "–", ds];
    }),
    note: "Đơn vị: đồng cho 1 đơn vị ngoại tệ. Ô “–” là ngân hàng không giao dịch hình thức đó. Cột so sánh tính theo giá bán ra.",
  };

  const chart = st.count >= 7
    ? { label: "Tỷ giá USD Vietcombank (mua chuyển khoản)", unit: "đồng", points: series.filter((p) => p.date <= day).slice(-30), summary: st.weekMin && st.weekMax ? `Trong 7 ngày tới ${date}, USD mua chuyển khoản thấp nhất ${rate(st.weekMin.value)} đồng (${ddmm(st.weekMin.date)}) và cao nhất ${rate(st.weekMax.value)} đồng (${ddmm(st.weekMax.date)}).` : "Tỷ giá USD Vietcombank theo ngày." }
    : null;

  const an: string[] = [];
  if (fxPos(usd.transfer)) an.push(`Khoảng chênh giữa giá bán và giá mua chuyển khoản USD tại Vietcombank ngày ${date} là ${rate(usd.sell - usd.transfer)} đồng, tương đương ${pct((usd.sell - usd.transfer) / usd.sell * 100)}.`);
  const banks = (fxbank ?? []).filter((b) => b.code === "USD" && fxPos(b.sell));
  if (banks.length) {
    const all = [{ name: "Vietcombank", sell: usd.sell }, ...banks.map((b) => ({ name: b.bankName, sell: b.sell as number }))];
    const lo = all.reduce((a, b) => (b.sell < a.sell ? b : a));
    const hi = all.reduce((a, b) => (b.sell > a.sell ? b : a));
    an.push(`Cùng ngày, giá bán USD rẻ nhất thuộc về ${lo.name} (${rate(lo.sell)} đồng) và cao nhất là ${hi.name} (${rate(hi.sell)} đồng), chênh ${rate(hi.sell - lo.sell)} đồng mỗi đô la giữa ${all.length} ngân hàng có số liệu.`);
  }
  const movers = sorted.map((f) => ({ f, p: was(f.code) })).filter((x) => x.p && fxPos(x.p.sell) && fxPos(x.f.sell)).map((x) => ({ f: x.f, d: changePct((x.p as FxItem).sell as number, x.f.sell as number) }));
  if (movers.length) {
    const top = movers.reduce((a, b) => (Math.abs(b.d) > Math.abs(a.d) ? b : a));
    an.push(top.d === 0 ? `Bảng tỷ giá không đổi so với ngày ${ddmm((prev as DaySnap<FxItem>).day)}.` : `Ngoại tệ biến động mạnh nhất so với ngày có số liệu trước là ${top.f.code} (${top.f.name}), giá bán ${top.d > 0 ? "tăng" : "giảm"} ${pct(Math.abs(top.d), 2)}.`);
  }
  const eur = vcb.find((f) => f.code === "EUR");
  const jpy = vcb.find((f) => f.code === "JPY");
  if (eur && fxPos(eur.sell)) an.push(`Euro bán ra ${rate(eur.sell)} đồng${jpy && fxPos(jpy.sell) ? `, yên Nhật ${rate(jpy.sell)} đồng mỗi yên` : ""}.`);
  if (st.monthFirst && st.monthFirst.date < day) an.push(`Từ ngày ${ddmm(st.monthFirst.date)}, USD mua chuyển khoản đã ${signed(ref(usd) - st.monthFirst.value, (n) => `${rate(n)} đồng`)}.`);
  an.push(`Bảng gồm ${vcb.length} ngoại tệ, là lần cập nhật cuối mà hệ thống ghi nhận trong ngày ${date} lúc ${at}.`);

  const faq: Faq[] = [
    { q: `Tỷ giá USD ngày ${date} bao nhiêu?`, a: `Vietcombank ngày ${date}: mua tiền mặt ${rate(usd.buy ?? 0)}, mua chuyển khoản ${rate(usd.transfer ?? 0)}, bán ra ${rate(usd.sell)} đồng mỗi USD (lúc ${at}).` },
    { q: `Ngày ${date} đô la tăng hay giảm?`, a: dUsd !== null && prev ? `So với ngày ${viDate(prev.day)}, giá bán USD tại Vietcombank ${signed(dUsd, (n) => `${rate(n)} đồng`)}.` : "Hệ thống chưa có bảng tỷ giá của ngày trước đó để so sánh." },
    ...(eur && fxPos(eur.sell) ? [{ q: `Tỷ giá euro ngày ${date}?`, a: `Vietcombank bán euro ${rate(eur.sell)} đồng${fxPos(eur.transfer) ? `, mua chuyển khoản ${rate(eur.transfer)} đồng` : ""}.` }] : []),
    { q: "Nên dùng cột nào để đối chiếu sao kê thẻ?", a: "Giao dịch thẻ quốc tế thường được quy đổi gần với giá bán ra của ngân hàng phát hành thẻ cộng phí chuyển đổi ngoại tệ, nên hãy so với cột bán ra." },
    { q: "Tỷ giá trên trang có phải tỷ giá cả ngày không?", a: "Không. Đây là bảng cập nhật lần cuối trong ngày; ngân hàng có thể đổi tỷ giá nhiều lần mỗi ngày." },
    { q: "Xem tỷ giá các ngày khác ở đâu?", a: "Mở trang Lịch sử tỷ giá theo ngày để chọn ngày bất kỳ có số liệu, hoặc bấm liên kết ngày trước, ngày sau." },
  ];

  const title = fitTitle(`Tỷ giá ngày ${date}: USD bán ${rate(usd.sell)}`, `Tỷ giá ngày ${date} – USD, EUR, JPY`, `Tỷ giá ngày ${date}`);
  const description = fitDescription(
    [`Tỷ giá ngày ${date}: USD Vietcombank mua ${rate(usd.transfer ?? usd.buy ?? 0)}, bán ${rate(usd.sell)} đồng.`],
    [dUsd !== null && prev ? `So với ${ddmm(prev.day)}: ${signed(dUsd, rate)}.` : "", eur && fxPos(eur.sell) ? `EUR bán ${rate(eur.sell)}.` : "", `Bảng ${vcb.length} ngoại tệ chốt cuối ngày.`].filter(Boolean),
  );

  return {
    path: fxDayPath(day), title, description, kicker: "Lịch sử tỷ giá",
    crumbs: [{ name: "Tỷ giá", path: "/ty-gia" }, { name: "Theo ngày", path: "/ty-gia/ngay" }, { name: date, path: fxDayPath(day) }],
    h1: `Tỷ giá ngoại tệ ngày ${date}`, answer, table, chart,
    analysis: capWords(an, 250, true),
    analysisHeading: `Phân tích ngày ${date}`,
    guide: DAY_GUIDES["fx-day"], faq,
    links: {
      same: navLinks("fx", day, prev?.day ?? null, nextDay),
      tools: [
        { href: "/ty-gia", label: "Tỷ giá hôm nay", note: "Bảng tỷ giá đang niêm yết và công cụ quy đổi." },
        { href: "/ty-gia/usd", label: "Tỷ giá USD hôm nay", note: "USD tại các ngân hàng, biểu đồ và phân tích." },
        ALERT_LINK,
      ],
    },
    source: { names: ["Vietcombank", ...new Set(banks.map((b) => b.bankName))], fetchedAt: cur.capturedAt, stale: false },
    dataset: { name: `Tỷ giá ngoại tệ Vietcombank ngày ${date}`, description: `Tỷ giá mua tiền mặt, mua chuyển khoản và bán ra ${vcb.length} ngoại tệ chốt cuối ngày ${date}.`, variables: ["Mua tiền mặt", "Mua chuyển khoản", "Bán ra"], temporalCoverage: day },
    revalidate: day < vnToday(now) ? 86400 : 3600,
  };
}

// ---------------------------------------------------------------- muc luc
export interface HubMonth {
  key: string; // YYYY-MM
  label: string; // "Tháng 12/2026"
  days: string[]; // moi -> cu
}

/** Nhom ngay (moi -> cu) theo thang cho trang muc luc. */
export function groupByMonth(days: string[]): HubMonth[] {
  const out: HubMonth[] = [];
  for (const d of [...days].sort().reverse()) {
    const key = d.slice(0, 7);
    let m = out[out.length - 1];
    if (!m || m.key !== key) {
      m = { key, label: `Tháng ${Number(d.slice(5, 7))}/${d.slice(0, 4)}`, days: [] };
      out.push(m);
    }
    m.days.push(d);
  }
  return out;
}

/** Sitemap: chi ngay DA QUA (trang hom nay con doi + trung y voi /gia-vang). */
export function archiveDays(days: string[], now: number): string[] {
  const today = vnToday(now);
  return days.filter((d) => d < today && d >= addDays(today, -3650));
}
