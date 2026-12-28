// Du lieu THAT cho mach ke chuyen "Một ngày" tren Sanh (Scrolltide): la Que sang hom nay, ngay am lich / Hoang dao,
// gio tot, so kieu trai Tarot. Ham thuan (khong mang, khong DB) -> goi moi request o server, test duoc. Khong co
// so lieu gia (vang / ty gia) o day: gia chi hien trong tien ich, kem nguon + gio (khong bao gio ghi cung so).
import { morningReading, vnDate } from "./morning";
import { SPREADS } from "./tarot";

/**
 * @param {{ now?: number, writeFree?: number }} [opts] writeFree: so luot AI Viet mien phi / ngay (lib/tarot-quota, server).
 */
export function homeStory({ now = Date.now(), writeFree = 0 } = {}) {
  const date = vnDate(now);
  const r = morningReading(date);
  const day = r.day;
  return {
    date: `${String(date.d).padStart(2, "0")}/${String(date.m).padStart(2, "0")}`,
    weekday: day.solar.weekday,
    card: { name: r.card.name, en: r.card.en, img: r.card.img, reversed: r.card.reversed, keywords: r.card.keywords },
    day: {
      canChi: day.canChi,
      lunar: `${day.lunar.day}/${day.lunar.month}`,
      good: Boolean(day.than.good),
      than: day.than.name,
      level: day.level.label,
      hours: day.goodHours.slice(0, 3).map((h) => h.chi),
    },
    spreads: Object.keys(SPREADS).length,
    writeFree: Number(writeFree) || 0,
  };
}
