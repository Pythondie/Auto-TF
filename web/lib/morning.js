// "Que sang" moi ngay: 1 la Tarot cua ngay + tom tat ngay tot / xau (lich van su) - ham thuan, dung chung
// cho tab Nhat ky (trinh duyet) va thong bao day 07:00 (cron bao tri, may chu) -> ca hai ra CUNG mot ket qua.
import { DECK } from "./tarot";
import { seeded } from "./tuvi";
import { dayDetail } from "./ngay-tot";

const pad = (n) => String(n).padStart(2, "0");
/** Ngay theo gio Viet Nam (UTC+7) -> { y, m, d } (may chu chay UTC). */
export function vnDate(now = Date.now()) {
  const t = new Date(now + 7 * 3600_000);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}
export const dateKey = ({ y, m, d }) => `${y}-${pad(m)}-${pad(d)}`;

/**
 * Que sang cua ngay `date` ({ y, m, d }) cho nguoi xem (tuy chon { chi, menhElement }).
 * -> { key, card: { id, name, en, img, reversed, keywords, text, advice }, day: dayDetail, title, body, url }
 */
export function morningReading(date, person = null) {
  const key = dateKey(date);
  const who = person && Number.isInteger(person.chi) ? `|${person.chi}` : "";
  const rng = seeded(`que-sang|${key}${who}`);
  const card = DECK[Math.floor(rng() * DECK.length)];
  const reversed = rng() < 0.25;
  const day = dayDetail(date, who ? person : null);
  const keywords = (reversed ? card.keywords.rev : card.keywords.up).slice(0, 3);
  const hours = day.goodHours.slice(0, 3).map((h) => `${h.chi} (${h.hours})`).join(", ");
  const personal = day.personal?.clash ? " · Ngày xung tuổi bạn, bớt việc lớn" : day.personal?.harmony ? " · Ngày hợp tuổi bạn" : "";
  return {
    key,
    card: {
      id: card.id, name: card.name, en: card.en, img: card.img, reversed, keywords,
      text: reversed ? card.reversed : card.upright,
      advice: card.advice,
    },
    day,
    title: `🌅 Quẻ sáng ${date.d}/${date.m} · ${card.name}${reversed ? " (ngược)" : ""}`,
    body: `${keywords.join(" · ")}. Ngày ${day.canChi} – ${day.level.label.toLowerCase()}${personal}. Giờ tốt: ${hours}.`,
    url: "/?app=huyenhoc&tab=quesang",
  };
}
