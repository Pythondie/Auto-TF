// /gia-vang/[loai-vang] (spec v5 Phase 3.2, da tu quyet thay [tinh-thanh]: PNJ tra gia GIONG HET nhau o ca 6 khu vuc -
// docs/data/samples/phase3/pnj-zone-*.body -> trang theo tinh se la doorway). 8 loai vang, moi loai co gia + lich su rieng.
import { GOLD_TYPES, type GoldType } from "@/lib/registry/dimensions";
import type { DataResult, FxItem, GoldItem } from "@/lib/data/types";
import { TTL } from "@/lib/data/ttl";
import { GUIDES, type GuideKind } from "./guides";
import {
  capWords, changePct, ddmm, ddmmyyyy, fitDescription, fitTitle, hhmm, num, pct, pick, seriesStats, signed, trieu, vnd, vnDayOf,
  type Faq, type PageLink, type PageModel, type SeriesPoint,
} from "./common";

/** 1 luong = 37,5 g; 1 ounce troy = 31,1035 g. */
export const OZ_PER_LUONG = 37.5 / 31.1035;

const GUIDE_OF: Record<GoldType["kind"], GuideKind> = { mieng: "gold-mieng", nhan: "gold-nhan", trangsuc: "gold-trangsuc", thegioi: "gold-thegioi" };

export function goldItem(type: GoldType, gold: GoldItem[]): GoldItem | null {
  const it = gold.find((g) => g.id === type.id);
  return it && it.buy > 0 && it.sell > 0 ? it : null;
}

/** Gia the gioi quy doi VND / luong (ty gia ban USD Vietcombank) hoac null khi thieu so. */
export function worldPerLuong(gold: GoldItem[], fx: FxItem[] | null): { usdOz: number; usdRate: number; vnd: number } | null {
  const xau = gold.find((g) => g.id === "world:XAU");
  const usd = fx?.find((f) => f.code === "USD" && f.source === "Vietcombank");
  const usdRate = usd?.sell ?? null;
  if (!xau || !usdRate) return null;
  return { usdOz: xau.sell, usdRate, vnd: xau.sell * OZ_PER_LUONG * usdRate };
}

/** 3 loai vang ke tiep (vong tron) - lien ket cung loai. */
function siblings(type: GoldType, available: Set<string>): GoldType[] {
  const list = GOLD_TYPES.filter((g) => available.has(g.id));
  const i = list.findIndex((g) => g.slug === type.slug);
  return [1, 2, 3].map((k) => list[(i + k) % list.length]).filter((g) => g.slug !== type.slug);
}

const TOOL_LINKS: PageLink[] = [
  { href: "/gia-vang", label: "Giá vàng hôm nay", note: "Bảng đầy đủ vàng miếng, nhẫn trơn, nữ trang và máy tính tiền vàng." },
  { href: "/ty-gia/usd", label: "Tỷ giá USD hôm nay", note: "Tỷ giá đô la Mỹ dùng để quy đổi giá vàng thế giới ra đồng." },
];

export interface GoldInput {
  type: GoldType;
  gold: DataResult<GoldItem[]>;
  fx: DataResult<FxItem[]> | null;
  /** Chuoi gia (ban ra VND/luong; the gioi USD/oz) tu DB, chi ngay that. */
  series: SeriesPoint[];
  now: number;
}

export function buildGoldPage({ type, gold, fx, series, now }: GoldInput): PageModel | null {
  const it = goldItem(type, gold.data);
  if (!it) return null;
  const world = worldPerLuong(gold.data, fx?.data ?? null);
  const date = ddmmyyyy(now);
  const at = hhmm(it.updatedAt);
  const st = seriesStats(series, now);
  const isWorld = type.kind === "thegioi";
  const unit = isWorld ? "USD/ounce" : "đồng/lượng";
  const money = (n: number) => (isWorld ? `${num(n, 2)} USD` : `${trieu(n)} đồng`);
  const spread = it.sell - it.buy;
  const available = new Set(gold.data.map((g) => g.id));
  const sjc = gold.data.find((g) => g.id === "pnj:SJC") ?? null;
  const ring = gold.data.find((g) => g.id === "pnj:N24K") ?? null;
  const k24 = gold.data.find((g) => g.id === "pnj:24K") ?? null;
  const today = vnDayOf(now);

  const H1 = `Giá ${type.short} hôm nay ${date}`;

  // 2. Tra loi truc tiep (40-60 chu)
  const vsPrev = st.prev ? ` So với ngày ${ddmm(st.prev.date)}, giá bán ${signed(it.sell - st.prev.value, money)}.` : "";
  const answer = isWorld
    ? `Giá vàng thế giới hôm nay ${date} là ${num(it.sell, 2)} USD mỗi ounce theo gold-api.com lúc ${at}.` +
      (world ? ` Quy đổi bằng tỷ giá bán đô la Mỹ của Vietcombank ${vnd(world.usdRate)} đồng, mức này tương đương khoảng ${trieu(world.vnd)} đồng mỗi lượng, chưa gồm thuế và phí.` : " Hiện chưa có tỷ giá đô la Mỹ để quy đổi ra đồng.") +
      vsPrev
    : `Giá ${type.short} hôm nay ${date} là ${trieu(it.buy)} đồng mỗi lượng mua vào và ${trieu(it.sell)} đồng mỗi lượng bán ra theo bảng giá PNJ lúc ${at}, chênh lệch mua bán ${trieu(spread)} đồng.` +
      (vsPrev || ` Một chỉ ${type.short} đang bán khoảng ${vnd(it.sell / 10)} đồng.`);

  // 3. Bang du lieu
  const table: PageModel["table"] = isWorld
    ? {
        caption: `Giá vàng thế giới quy đổi theo khối lượng, cập nhật ${at} ${date}`,
        head: ["Loại / khối lượng", "Giá (USD)", "Quy đổi (đồng)", "Cập nhật"],
        rows: [
          ["Vàng thế giới · 1 ounce", num(it.sell, 2), world ? vnd(it.sell * world.usdRate) : "–", at],
          ["Vàng thế giới · 1 lượng (37,5 g)", num(it.sell * OZ_PER_LUONG, 2), world ? vnd(world.vnd) : "–", at],
          ["Vàng thế giới · 1 chỉ (3,75 g)", num((it.sell * OZ_PER_LUONG) / 10, 2), world ? vnd(world.vnd / 10) : "–", at],
          ["Vàng thế giới · 1 kg", num((it.sell * 1000) / 31.1035, 0), world ? vnd((world.vnd * 1000) / 37.5) : "–", at],
        ],
        note: world ? `Quy đổi bằng tỷ giá bán USD của Vietcombank: ${vnd(world.usdRate)} đồng.` : null,
      }
    : {
        caption: `Giá ${type.short} PNJ theo khối lượng (đồng), cập nhật ${at} ${date}`,
        head: ["Loại / khối lượng", "Mua vào", "Bán ra", "Chênh lệch", "Cập nhật"],
        rows: ([[1, "1 chỉ"], [2, "2 chỉ"], [5, "5 chỉ"], [10, "1 lượng"]] as const).map(([chi, label]) => [
          `${type.name} · ${label}`,
          vnd((it.buy * chi) / 10),
          vnd((it.sell * chi) / 10),
          vnd((spread * chi) / 10),
          at,
        ]),
        note: "Giá niêm yết theo lượng (10 chỉ), quy ra từng khối lượng; trang sức chưa gồm tiền công chế tác.",
      };

  // 4. Bieu do (>= 7 diem that)
  const month = series.filter((p) => p.date >= new Date(Date.parse(`${today}T00:00:00Z`) - 29 * 86400_000).toISOString().slice(0, 10));
  const chart = month.length >= 7
    ? (() => {
        const lo = month.reduce((a, b) => (b.value < a.value ? b : a));
        const hi = month.reduce((a, b) => (b.value > a.value ? b : a));
        return {
          label: `Giá ${isWorld ? "" : "bán "}${type.short} 30 ngày gần nhất (${unit})`,
          unit,
          points: month,
          summary: `Biểu đồ ${month.length} ngày có dữ liệu từ ${ddmm(month[0].date)} đến ${ddmm(month[month.length - 1].date)}: thấp nhất ${money(lo.value)} ngày ${ddmm(lo.date)}, cao nhất ${money(hi.value)} ngày ${ddmm(hi.date)}.`,
        };
      })()
    : null;

  // 5. Phan tich tu du lieu (150-250 chu)
  const a: string[] = [];
  if (st.prev) {
    const d = it.sell - st.prev.value;
    a.push(
      pick(
        [
          `So với phiên ngày ${ddmm(st.prev.date)} (${money(st.prev.value)}), giá ${isWorld ? "" : "bán "}${type.short} hôm nay ${signed(d, money)}${d ? `, tương đương ${pct(Math.abs(changePct(st.prev.value, it.sell)))}` : ""}.`,
          `Giá ${isWorld ? "" : "bán "}${type.short} ${signed(d, money)} so với mốc ${money(st.prev.value)} ghi nhận ngày ${ddmm(st.prev.date)}${d ? ` (${pct(Math.abs(changePct(st.prev.value, it.sell)))})` : ""}.`,
        ],
        type.slug,
      ),
    );
  } else {
    a.push(`Kho dữ liệu của trang chưa có phiên trước để so sánh cho ${type.short}, nên mức ${money(it.sell)} hôm nay sẽ là mốc đối chiếu cho những ngày tới.`);
  }
  if (!isWorld) {
    a.push(
      `Khoảng chênh giữa giá mua vào và bán ra đang là ${trieu(spread)} đồng mỗi lượng, bằng ${pct((spread / it.sell) * 100)} giá bán. ` +
        `Nói cách khác, mua một chỉ rồi bán lại ngay trong ngày sẽ mất khoảng ${vnd(spread / 10)} đồng.`,
    );
    a.push(`Người mua hôm nay chỉ hòa vốn khi giá mua vào của PNJ tăng thêm ${trieu(spread)} đồng, tức ${pct((spread / it.buy) * 100)} so với mức mua vào ${trieu(it.buy)} đồng hiện tại.`);
  }
  if (st.week.length >= 2 && st.weekMax && st.weekMin) {
    a.push(
      `Trong ${st.week.length} ngày có dữ liệu của tuần gần nhất, giá ${isWorld ? "" : "bán "}cao nhất là ${money(st.weekMax.value)} ngày ${ddmm(st.weekMax.date)} và thấp nhất ${money(st.weekMin.value)} ngày ${ddmm(st.weekMin.date)}, biên độ ${money(st.weekMax.value - st.weekMin.value)}.`,
    );
  }
  if (st.monthFirst && st.monthFirst.date !== today && st.monthFirst.date !== st.prev?.date) {
    const d = it.sell - st.monthFirst.value;
    a.push(`Tính từ ngày ${ddmm(st.monthFirst.date)}, mức giá này đã ${signed(d, money)}${d ? ` (${pct(Math.abs(changePct(st.monthFirst.value, it.sell)))})` : ""}.`);
  }
  if (type.kind === "mieng" && ring) {
    a.push(`Vàng miếng SJC đang bán cao hơn nhẫn trơn 999.9 của PNJ ${trieu(it.sell - ring.sell)} đồng mỗi lượng dù cùng hàm lượng vàng, phần chênh này là giá của thương hiệu vàng miếng quốc gia.`);
  }
  if (type.kind === "nhan" && sjc) {
    a.push(`So với vàng miếng SJC (${trieu(sjc.sell)} đồng), nhẫn trơn đang rẻ hơn ${trieu(sjc.sell - it.sell)} đồng mỗi lượng, tức người mua nhẫn tiết kiệm khoảng ${vnd((sjc.sell - it.sell) / 10)} đồng cho mỗi chỉ.`);
  }
  if (type.kind === "trangsuc" && k24 && type.purity && type.id !== k24.id) {
    const ratio = (it.sell / k24.sell) * 100;
    a.push(
      `Giá bán ${type.short} bằng ${pct(ratio)} giá vàng nữ trang 24K (${trieu(k24.sell)} đồng), ` +
        `${ratio >= type.purity ? "cao hơn" : "thấp hơn"} tỷ lệ hàm lượng ${pct(type.purity, 1)} khoảng ${num(Math.abs(ratio - type.purity), 2)} điểm phần trăm; phần lệch này phản ánh chi phí chế tác và chính sách giá của doanh nghiệp.`,
    );
  }
  if (world && !isWorld) {
    const fine = type.purity ? world.vnd * (type.purity / 100) : world.vnd;
    const gap = it.sell - fine;
    a.push(
      type.purity && type.purity < 99
        ? `Theo giá thế giới quy đổi ${trieu(world.vnd)} đồng mỗi lượng, phần vàng nguyên chất trong một lượng ${type.short} trị giá khoảng ${trieu(fine)} đồng; giá bán của PNJ đang ${gap >= 0 ? "cao hơn" : "thấp hơn"} mức này ${trieu(Math.abs(gap))} đồng.`
        : `Giá bán ${type.short} đang ${gap >= 0 ? "cao hơn" : "thấp hơn"} giá vàng thế giới quy đổi (${trieu(world.vnd)} đồng mỗi lượng) khoảng ${trieu(Math.abs(gap))} đồng, tương đương ${pct((Math.abs(gap) / world.vnd) * 100)}.`,
    );
  }
  if (type.kind === "trangsuc" && ring) {
    a.push(`So với nhẫn trơn 999.9 của PNJ (bán ${trieu(ring.sell)}, mua ${trieu(ring.buy)} đồng mỗi lượng), ${type.short} ${it.sell <= ring.sell ? "rẻ hơn" : "đắt hơn"} ${trieu(Math.abs(ring.sell - it.sell))} đồng ở chiều bán và được thu mua ${it.buy <= ring.buy ? "thấp hơn" : "cao hơn"} ${trieu(Math.abs(ring.buy - it.buy))} đồng.`);
  }
  if (isWorld && world) {
    a.push(`Ở tỷ giá hiện tại, mỗi 100 đồng thay đổi của tỷ giá bán đô la Mỹ làm giá vàng thế giới quy đổi dịch chuyển khoảng ${vnd(100 * it.sell * OZ_PER_LUONG)} đồng mỗi lượng.`);
    a.push(`Tính theo gam, vàng nguyên chất trên thị trường quốc tế đang ở khoảng ${num(it.sell / 31.1035, 2)} USD mỗi gam, tức khoảng ${vnd((it.sell / 31.1035) * world.usdRate)} đồng; một chỉ 3,75 gam quy đổi khoảng ${vnd(world.vnd / 10)} đồng.`);
  }
  if (isWorld && world && sjc) {
    a.push(`Cùng thời điểm, vàng miếng SJC trong nước bán ${trieu(sjc.sell)} đồng mỗi lượng, cao hơn giá thế giới quy đổi ${trieu(sjc.sell - world.vnd)} đồng (${pct(((sjc.sell - world.vnd) / world.vnd) * 100)}).`);
    if (ring) a.push(`Nhẫn trơn 999.9 của PNJ bán ${trieu(ring.sell)} đồng mỗi lượng, cao hơn mức quy đổi ${trieu(ring.sell - world.vnd)} đồng, thấp hơn khoảng cách của vàng miếng.`);
    a.push(`Một ounce vàng bằng khoảng ${num(1 / OZ_PER_LUONG, 4)} lượng, nên mỗi khi giá thế giới thay đổi 10 USD, giá quy đổi một lượng dịch chuyển khoảng ${vnd(10 * OZ_PER_LUONG * world.usdRate)} đồng ở tỷ giá hiện tại.`);
  }
  if (!isWorld) {
    a.push(`Với ${pick(["ngân sách", "số tiền"], type.slug)} mười triệu đồng, theo giá bán hiện tại bạn mua được khoảng ${num(1e7 / (it.sell / 10), 2)} chỉ ${type.short}.`);
  }

  // 6. Huong dan (theo loai) + mo ta loai vang
  const base = GUIDES[GUIDE_OF[type.kind]];
  const guide = { heading: base.heading, paragraphs: [type.about, ...base.paragraphs] };

  // 7. FAQ
  const faq: Faq[] = isWorld
    ? [
        { q: "Giá vàng thế giới hôm nay bao nhiêu?", a: `Lúc ${at} ngày ${date}, giá vàng thế giới là ${num(it.sell, 2)} USD mỗi ounce theo gold-api.com${world ? `, quy đổi khoảng ${trieu(world.vnd)} đồng mỗi lượng với tỷ giá bán USD ${vnd(world.usdRate)} đồng của Vietcombank` : ""}.` },
        { q: "Một ounce vàng bằng bao nhiêu chỉ, bao nhiêu gam?", a: `Một ounce troy bằng 31,1035 gam, khoảng ${num(10 / OZ_PER_LUONG, 2)} chỉ. Ngược lại một lượng 37,5 gam bằng khoảng ${num(OZ_PER_LUONG, 4)} ounce, nên giá một lượng theo giá thế giới hôm nay là ${num(it.sell * OZ_PER_LUONG, 2)} USD.` },
        { q: "Giá vàng thế giới quy đổi ra đồng tính thế nào?", a: `Lấy giá mỗi ounce nhân ${num(OZ_PER_LUONG, 4)} để ra giá một lượng, rồi nhân tỷ giá đô la Mỹ. Hôm nay: ${num(it.sell, 2)} × ${num(OZ_PER_LUONG, 4)}${world ? ` × ${vnd(world.usdRate)} ≈ ${vnd(world.vnd)} đồng` : ""}, chưa gồm thuế, phí và gia công.` },
        { q: "Vì sao giá vàng trong nước khác giá thế giới?", a: sjc && world ? `Hôm nay vàng miếng SJC bán ${trieu(sjc.sell)} đồng mỗi lượng, cao hơn mức quy đổi ${trieu(sjc.sell - world.vnd)} đồng. Khoảng cách đến từ cung cầu trong nước, chi phí nhập khẩu, gia công và cách quản lý thị trường vàng miếng.` : "Giá trong nước phụ thuộc cung cầu tại Việt Nam, chi phí nhập khẩu, gia công và cách quản lý thị trường vàng miếng, nên thường không bằng giá thế giới quy đổi." },
        { q: "Hôm qua giá vàng thế giới bao nhiêu?", a: st.prev ? `Phiên gần nhất trước hôm nay trong kho dữ liệu là ngày ${ddmm(st.prev.date)} với ${num(st.prev.value, 2)} USD mỗi ounce; so với đó, giá hiện tại ${signed(it.sell - st.prev.value, (n) => `${num(n, 2)} USD`)}.` : "Kho dữ liệu của trang chưa có phiên trước hôm nay cho vàng thế giới; trang chỉ hiện ngày có số liệu thật, không tự điền số." },
        { q: "Giá vàng thế giới trên trang cập nhật bao lâu một lần?", a: `Máy chủ lấy giá từ gold-api.com và lưu tạm ${TTL.gold.cache / 60} phút. Lần cập nhật gần nhất lúc ${at}. Nếu nguồn tạm lỗi, trang hiện số gần nhất kèm giờ thay vì để trống.` },
      ]
    : [
        { q: `Giá ${type.short} hôm nay bao nhiêu?`, a: `Lúc ${at} ngày ${date}, PNJ niêm yết ${type.short} mua vào ${vnd(it.buy)} đồng và bán ra ${vnd(it.sell)} đồng mỗi lượng. Đây là giá tham khảo, giá tại từng cửa hàng có thể khác.` },
        { q: `Một chỉ ${type.short} giá bao nhiêu?`, a: `Một chỉ bằng một phần mười lượng, nên hôm nay mua một chỉ ${type.short} cần khoảng ${vnd(it.sell / 10)} đồng, còn bán lại một chỉ nhận khoảng ${vnd(it.buy / 10)} đồng${type.kind === "trangsuc" ? ", chưa tính tiền công chế tác" : ""}.` },
        { q: `Chênh lệch mua bán ${type.short} là bao nhiêu?`, a: `Hiện chênh lệch là ${vnd(spread)} đồng mỗi lượng, bằng ${pct((spread / it.sell) * 100)} giá bán. Mua rồi bán lại ngay, bạn chịu khoảng chênh này.` },
        type.kind === "mieng"
          ? { q: "Vì sao giá vàng miếng SJC cao hơn giá thế giới?", a: world ? `Hôm nay vàng miếng SJC bán cao hơn giá thế giới quy đổi ${trieu(it.sell - world.vnd)} đồng mỗi lượng. Nguyên nhân là nguồn cung vàng miếng trong nước hạn chế, chi phí nhập khẩu, gia công và tâm lý người mua.` : "Nguồn cung vàng miếng trong nước hạn chế, chi phí nhập khẩu, gia công và tâm lý người mua khiến giá vàng miếng thường cao hơn giá thế giới quy đổi." }
          : type.kind === "nhan"
            ? { q: "Nhẫn trơn 999.9 khác vàng miếng SJC thế nào?", a: sjc ? `Cùng hàm lượng 99,99% nhưng nhẫn trơn không mang thương hiệu vàng miếng quốc gia. Hôm nay nhẫn trơn PNJ bán ${trieu(it.sell)} đồng, thấp hơn vàng miếng SJC ${trieu(sjc.sell - it.sell)} đồng mỗi lượng.` : "Cùng hàm lượng 99,99% nhưng nhẫn trơn không mang thương hiệu vàng miếng quốc gia nên giá thường thấp hơn và bám giá thế giới sát hơn." }
            : { q: `${type.short.charAt(0).toUpperCase()}${type.short.slice(1)} có bao nhiêu phần vàng?`, a: `${type.name} chứa ${pct(type.purity ?? 0, 1)} vàng nguyên chất. Hôm nay giá bán của nó bằng ${k24 ? pct((it.sell / k24.sell) * 100) : "–"} giá vàng nữ trang 24K${k24 ? ` (${trieu(k24.sell)} đồng mỗi lượng)` : ""}.` },
        { q: `Hôm qua giá ${type.short} thế nào?`, a: st.prev ? `Phiên gần nhất trước hôm nay trong kho dữ liệu là ngày ${ddmm(st.prev.date)}, giá bán ${vnd(st.prev.value)} đồng mỗi lượng; so với đó giá hiện tại ${signed(it.sell - st.prev.value, vnd)} đồng.` : `Kho dữ liệu chưa có phiên trước hôm nay cho ${type.short}. Trang chỉ hiện những ngày có số liệu thật, không tự điền hay ước đoán.` },
        { q: "Giá trên trang lấy từ đâu và cập nhật khi nào?", a: `Giá lấy từ bảng giá công khai của PNJ, máy chủ của trang làm mới ${TTL.gold.cache / 60} phút một lần; bản hiện tại lúc ${at}. Khi nguồn lỗi, trang hiện bản gần nhất kèm giờ cập nhật.` },
      ];

  // 8. Lien ket
  const same: PageLink[] = siblings(type, available).map((g) => ({ href: `/gia-vang/${g.slug}`, label: `Giá ${g.short}`, note: g.kind === "thegioi" ? "Giá giao ngay USD/ounce và quy đổi ra đồng." : `Mua vào, bán ra ${g.name} hôm nay.` }));

  const names = isWorld ? ["gold-api.com", ...(world ? ["Vietcombank"] : [])] : ["PNJ", ...(world ? ["gold-api.com", "Vietcombank"] : [])];

  return {
    path: `/gia-vang/${type.slug}`,
    title: fitTitle(`${H1} – mua vào, bán ra`, H1),
    description: isWorld
      ? fitDescription(
          [`Giá vàng thế giới hôm nay ${date}: ${num(it.sell, 2)} USD/ounce${world ? `, quy đổi ${trieu(world.vnd)} đồng/lượng` : ""}.`],
          ["Bảng quy đổi theo ounce, lượng, chỉ, kg.", "So với vàng SJC trong nước.", "Biểu đồ và phân tích theo ngày.", "Nguồn gold-api.com."],
        )
      : fitDescription(
          [`Giá ${type.short} hôm nay ${date}: mua vào ${trieu(it.buy)}, bán ra ${trieu(it.sell)} đồng/lượng, chênh ${trieu(spread)}.`],
          ["Bảng giá theo chỉ và lượng.", "Phân tích so với hôm qua và 7 ngày.", "Nguồn PNJ, cập nhật 10 phút/lần.", "Có biểu đồ.", "Ghi rõ giờ."],
        ),
    kicker: "Giá vàng · Tài chính",
    crumbs: [{ name: "Giá vàng", path: "/gia-vang" }, { name: type.name, path: `/gia-vang/${type.slug}` }],
    h1: H1,
    answer,
    table,
    chart,
    analysis: capWords(a),
    guide,
    faq,
    links: { same, tools: TOOL_LINKS },
    source: { names, fetchedAt: gold.fetchedAt, stale: gold.stale },
    dataset: {
      name: `Giá ${type.name} theo ngày`,
      description: `Giá ${isWorld ? "giao ngay" : "mua vào và bán ra"} ${type.name}${isWorld ? " (USD/ounce)" : " do PNJ niêm yết (đồng/lượng)"}, mỗi ngày một bản ghi lấy tự động từ nguồn công khai.`,
      variables: isWorld ? ["Giá giao ngay (USD/ounce)"] : ["Giá mua vào (đồng/lượng)", "Giá bán ra (đồng/lượng)"],
      temporalCoverage: st.first ? `${st.first.date}/${today}` : null,
    },
    revalidate: TTL.gold.revalidate,
  };
}
