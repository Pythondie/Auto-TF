// Ban tin sang (spec v5 Phase 4.1): 5-8 dong gon - gia vang SJC (mua/ban + chenh so hom qua), USD/VND, lai suat
// cao nhat, 1 link chi tiet, link huy. CHI so lieu that tu cache Phase 1 + DB lich su; thieu muc nao -> bo dong do,
// KHONG dien 0 / uoc doan. Khong co muc nao -> null (cron khong gui).
// Module thuan (khong import server) -> dung chung cho cron, lenh /homnay cua bot, trang /nhan-tin va kiem thu.
import type { DataResult, FxItem, GoldItem, InterestItem } from "@/lib/data/types";
import { ddmmyyyy, hhmm, pct, rate, trieu, vnd } from "@/lib/seo/programmatic/common";

export interface DigestInput {
  gold: DataResult<GoldItem[]> | null;
  fx: DataResult<FxItem[]> | null;
  interest: DataResult<InterestItem[]> | null;
  /** Gia ban vang mieng SJC cua ngay gan nhat TRUOC hom nay trong DB lich su (null = chua co). */
  sjcPrevSell: { day: string; value: number } | null;
  now: number;
  siteUrl: string;
}

export interface Digest {
  day: string; // dd/mm/yyyy (gio VN)
  title: string;
  lines: string[]; // dong so lieu (da co nguon trong cau)
  staleNote: string | null;
  link: string;
}

const pos = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n > 0;

/** Vang mieng SJC: uu tien bang PNJ (pnj:SJC), PNJ loi -> dong vang mieng cua SJC. */
export function pickSjc(gold: GoldItem[] | undefined): GoldItem | null {
  const list = (gold ?? []).filter((g) => g.unit === "VND/lượng" && pos(g.buy) && pos(g.sell));
  return list.find((g) => g.id === "pnj:SJC") ?? list.find((g) => g.id.startsWith("sjc:") && /1\s*L|miếng/i.test(g.name)) ?? null;
}

/** Lai suat co ky han cao nhat (bo khong ky han); bang nhau -> ky han ngan hon (it khoa tien hon). */
export function topInterest(items: InterestItem[] | undefined): InterestItem | null {
  const list = (items ?? []).filter((i) => i.termMonths > 0 && pos(i.rate));
  if (!list.length) return null;
  return list.reduce((best, i) => (i.rate > best.rate || (i.rate === best.rate && i.termMonths < best.termMonths) ? i : best));
}

export function buildDigest(inp: DigestInput): Digest | null {
  const lines: string[] = [];
  const staleAt: string[] = [];

  const sjc = pickSjc(inp.gold?.data);
  if (sjc && inp.gold) {
    let change = "";
    const prev = inp.sjcPrevSell;
    if (prev && pos(prev.value)) {
      const d = sjc.sell - prev.value;
      const when = `${prev.day.slice(8, 10)}/${prev.day.slice(5, 7)}`;
      change = d === 0 ? ` (bán không đổi so với ${when})` : ` (bán ${d > 0 ? "tăng" : "giảm"} ${vnd(Math.abs(d))} đ so với ${when})`;
    }
    lines.push(`Vàng miếng SJC (${sjc.brand}): mua ${trieu(sjc.buy)} · bán ${trieu(sjc.sell)} đ/lượng${change}`);
    if (inp.gold.stale) staleAt.push(inp.gold.fetchedAt);
  }

  const usd = (inp.fx?.data ?? []).find((f) => f.code === "USD");
  if (usd && inp.fx) {
    if (pos(usd.transfer) && pos(usd.sell)) {
      lines.push(`USD/VND (${usd.source}): mua chuyển khoản ${rate(usd.transfer)} · bán ${rate(usd.sell)} đ`);
    } else if (pos(usd.mid)) {
      lines.push(`USD/VND (tỷ giá trung bình ${usd.source}): ${rate(usd.mid)} đ`);
    }
    if (inp.fx.stale && lines.length) staleAt.push(inp.fx.fetchedAt);
  }

  const top = topInterest(inp.interest?.data);
  if (top && inp.interest) {
    lines.push(`Lãi suất tiết kiệm cao nhất: ${pct(top.rate)}/năm – ${top.bankName}, kỳ hạn ${top.termMonths} tháng (${top.channel.toLowerCase()})`);
    if (inp.interest.stale) staleAt.push(inp.interest.fetchedAt);
  }

  if (!lines.length) return null;
  const oldest = staleAt.sort()[0];
  const day = ddmmyyyy(inp.now);
  return {
    day,
    title: `Bản tin sáng ${day}`,
    lines,
    staleNote: oldest ? `Một số nguồn đang cập nhật lại – số liệu lúc ${hhmm(oldest)} ${ddmmyyyy(oldest)}.` : null,
    link: `${inp.siteUrl.replace(/\/+$/, "")}/gia-vang/vang-mieng-sjc`,
  };
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);

/** Tin Telegram (parse_mode HTML): 5-8 dong, luon co cach huy. */
export function telegramText(d: Digest, unsubUrl: string | null, subscribed = true): string {
  return [
    `☀️ <b>${esc(d.title)}</b>`,
    ...d.lines.map((l) => `• ${esc(l)}`),
    ...(d.staleNote ? [`<i>${esc(d.staleNote)}</i>`] : []),
    `Chi tiết: ${esc(d.link)}`,
    ...(!subscribed ? [] : unsubUrl ? [`<i>Huỷ nhận tin: gõ /huy hoặc mở ${esc(unsubUrl)}</i>`] : ["<i>Huỷ nhận tin: gõ /huy</i>"]),
  ].join("\n");
}

/** Thu digest: text + HTML don gian (khong anh / khong tracking), footer bat buoc co link huy. */
export function emailContent(d: Digest, unsubUrl: string, siteName: string): { subject: string; text: string; html: string } {
  const text = [
    d.title,
    "",
    ...d.lines.map((l) => `- ${l}`),
    ...(d.staleNote ? ["", d.staleNote] : []),
    "",
    `Chi tiết: ${d.link}`,
    "",
    `Bạn nhận thư này vì đã xác nhận đăng ký bản tin của ${siteName}. Huỷ nhận tin: ${unsubUrl}`,
  ].join("\n");
  const html = [
    `<p><strong>${esc(d.title)}</strong></p>`,
    `<ul>${d.lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>`,
    d.staleNote ? `<p><em>${esc(d.staleNote)}</em></p>` : "",
    `<p>Chi tiết: <a href="${esc(d.link)}">${esc(d.link)}</a></p>`,
    `<hr><p style="font-size:12px;color:#666">Bạn nhận thư này vì đã xác nhận đăng ký bản tin của ${esc(siteName)}. <a href="${esc(unsubUrl)}">Huỷ nhận tin</a></p>`,
  ].join("");
  return { subject: `${d.title} – giá vàng, USD, lãi suất`, text, html };
}
