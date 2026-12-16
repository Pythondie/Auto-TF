// Chuyen DataResult gold + fx (v5) ve shape cu cua /api/market ma cong cu Tien ich (TienIch.js) dang doc:
//   { gold: [{ id, name, buy, sell, source }], world: { usdPerOz, at, vndPerLuong } | null, fx: { vnd, at } | null,
//     errors, at, goldAt, stale, staleAt, sources }
// -> cua so Tien ich, /gia-vang, /ty-gia giu nguyen giao dien, chi them banner khi stale. Ham thuan (dung o may chu).
import { ER_CODES, FX_SOURCES } from "./adapters/fx";
import type { DataResult, FxItem, GoldItem } from "./types";

export const OZ_PER_LUONG = 37.5 / 31.1034768;

export interface LegacyMarket {
  gold: { id: string; name: string; buy: number; sell: number; source: string }[];
  world: { usdPerOz: number; at: string; vndPerLuong: number | null } | null;
  fx: { vnd: Record<string, number>; at: string } | null;
  errors: Record<string, string>;
  at: string;
  goldAt: string | null; // gio lay gia vang (dong "Nguon ... cap nhat" cua khoi Gia vang); fx co fx.at rieng
  stale: boolean;
  staleAt: string | null;
  sources: string[];
}

/** VND / 1 don vi cho bo doi tien: uu tien ty gia trung binh (nhu truoc v5), khong co thi gia chuyen khoan VCB. */
function vndRate(x: FxItem): number | null {
  return x.mid ?? x.transfer ?? x.sell ?? null;
}

export function toLegacyMarket(gold: DataResult<GoldItem[]> | null, fx: DataResult<FxItem[]> | null): LegacyMarket | null {
  const domestic = (gold?.data || []).filter((g) => g.unit === "VND/lượng");
  const xau = (gold?.data || []).find((g) => g.unit === "USD/oz") || null;
  const vnd: Record<string, number> = {};
  const fxShown = new Set<string>(); // nguon cua CON SO dang hien (mid = open.er-api, chuyen khoan / ban = Vietcombank)
  for (const code of ER_CODES) {
    const item = fx?.data.find((x) => x.code === code);
    const v = item ? vndRate(item) : null;
    if (v && item) {
      vnd[code] = v;
      fxShown.add(item.mid ? FX_SOURCES.er.label : item.source);
    }
  }
  const hasFx = Object.keys(vnd).length > 0;
  if (!domestic.length && !xau && !hasFx) return null;
  const usd = vnd.USD;
  const used = [gold, fx].filter((r): r is NonNullable<typeof r> => r !== null);
  const stale = used.filter((r) => r.stale);
  const times = used.map((r) => r.fetchedAt).sort();
  return {
    gold: domestic.map((g) => ({ id: g.id, name: g.name, buy: g.buy, sell: g.sell, source: g.brand })),
    world: xau ? { usdPerOz: xau.sell, at: xau.updatedAt, vndPerLuong: usd ? Math.round(xau.sell * OZ_PER_LUONG * usd) : null } : null,
    fx: hasFx && fx ? { vnd, at: fx.fetchedAt } : null,
    errors: {},
    at: times[times.length - 1],
    goldAt: gold?.fetchedAt ?? null,
    stale: stale.length > 0,
    staleAt: stale.length ? stale.map((r) => r.fetchedAt).sort()[0] : null,
    sources: [...new Set([...(gold ? sourcesOf(gold) : []), ...fxShown])],
  };
}

/** Ten nguon de hien dong "Nguon: ..." (lay tu du lieu, khong hard-code). */
function sourcesOf(r: DataResult<GoldItem[]>): string[] {
  const names = r.data.map((x) => (x.brand === "Thế giới" ? "gold-api.com" : x.brand));
  return [...new Set(names)];
}
