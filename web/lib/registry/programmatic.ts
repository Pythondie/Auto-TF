// Registry trang programmatic (spec v5 Phase 3.1) - NGUON DUY NHAT cho: route nao ton tai, sitemap tung nhom,
// lien ket tu trang cong cu, scripts/seo-audit.ts. Ham thuan: nhan du lieu THAT (DataResult) -> danh sach trang;
// muc nao khong co du lieu -> khong co trang (khong sinh trang rong, spec 3.2).
import { buildGoldPage } from "@/lib/seo/programmatic/gold";
import { availableCurrencies, buildBankFxPage, buildCurrencyPage, currencySeries, quotesFor } from "@/lib/seo/programmatic/fx";
import { buildInterestBankPage, buildInterestTermPage, termsOf } from "@/lib/seo/programmatic/interest";
import { pageMetrics, type PageModel, type SeriesPoint } from "@/lib/seo/programmatic/common";
import { CURRENCIES, FX_BANKS, GOLD_TYPES, INTEREST_BANKS } from "./dimensions";
import type { DataResult, FxBankItem, FxItem, GoldItem, InterestItem, Resource } from "@/lib/data/types";

export type ProgGroup = "gia-vang" | "ty-gia" | "lai-suat";
export type Freq = "hourly" | "daily";

export interface ProgPattern {
  pattern: string;
  group: ProgGroup;
  /** Resource du lieu chinh (lib/data) - trang chi ton tai khi resource co muc tuong ung. */
  dataSource: Resource;
  /** So muc du lieu that toi thieu de sinh 1 trang. */
  minItems: number;
  changeFrequency: Freq;
}

export const PATTERNS: readonly ProgPattern[] = [
  { pattern: "/gia-vang/[loai-vang]", group: "gia-vang", dataSource: "gold", minItems: 1, changeFrequency: "hourly" },
  { pattern: "/ty-gia/[ngoai-te]", group: "ty-gia", dataSource: "fx", minItems: 1, changeFrequency: "hourly" },
  { pattern: "/ty-gia/[ngoai-te]/[ngan-hang]", group: "ty-gia", dataSource: "fxbank", minItems: 1, changeFrequency: "hourly" },
  { pattern: "/lai-suat/[ngan-hang]", group: "lai-suat", dataSource: "interest", minItems: 3, changeFrequency: "daily" },
  { pattern: "/lai-suat/[ngan-hang]/[ky-han]", group: "lai-suat", dataSource: "interest", minItems: 1, changeFrequency: "daily" },
];

export interface ProgInputs {
  gold: DataResult<GoldItem[]> | null;
  fx: DataResult<FxItem[]> | null;
  fxbank: DataResult<FxBankItem[]> | null;
  interest: DataResult<InterestItem[]> | null;
}

/** Khoa chuoi lich su (resource + item_key cua lib/data/snapshot.ts) cho tung trang. */
export interface SeriesKey {
  resource: Resource;
  item: string;
}

export interface ProgRef {
  path: string;
  group: ProgGroup;
  pattern: string;
  series: SeriesKey;
  /** Dung trang tu du lieu + chuoi lich su (null = khong con du lieu). */
  build: (series: SeriesPoint[], now: number) => PageModel | null;
}

/** Moi trang programmatic co du lieu that tai thoi diem nay (thu tu: vang -> ty gia -> lai suat). */
export function programmaticRefs(inp: ProgInputs): ProgRef[] {
  const out: ProgRef[] = [];
  const { gold, fx, fxbank, interest } = inp;
  if (gold) {
    for (const type of GOLD_TYPES) {
      if (!gold.data.some((g) => g.id === type.id && g.buy > 0 && g.sell > 0)) continue;
      out.push({
        path: `/gia-vang/${type.slug}`, group: "gia-vang", pattern: PATTERNS[0].pattern, series: { resource: "gold", item: type.item },
        build: (series, now) => buildGoldPage({ type, gold, fx, series, now }),
      });
    }
  }
  const avail = availableCurrencies(fx?.data ?? null, fxbank?.data ?? null);
  for (const cur of CURRENCIES) {
    const ss = avail.has(cur.code) ? currencySeries(cur.code, fx?.data ?? null, fxbank?.data ?? null) : null;
    if (!ss) continue;
    out.push({
      path: `/ty-gia/${cur.slug}`, group: "ty-gia", pattern: PATTERNS[1].pattern, series: { resource: ss.resource, item: ss.item },
      build: (series, now) => buildCurrencyPage({ cur, fx, fxbank, series, now }),
    });
  }
  for (const cur of CURRENCIES) {
    const banks = new Set(quotesFor(cur.code, fx?.data ?? null, fxbank?.data ?? null).map((q) => q.bank));
    for (const bank of FX_BANKS) {
      if (!banks.has(bank)) continue;
      out.push({
        path: `/ty-gia/${cur.slug}/${bank}`, group: "ty-gia", pattern: PATTERNS[2].pattern,
        series: bank === "vietcombank" ? { resource: "fx", item: cur.code } : { resource: "fxbank", item: `${bank}-${cur.code}` },
        build: (series, now) => buildBankFxPage({ cur, bank, fx, fxbank, series, now }),
      });
    }
  }
  if (interest) {
    for (const bank of INTEREST_BANKS) {
      const terms = termsOf(bank, interest.data);
      if (!terms.length || interest.data.filter((r) => r.bank === bank).length < PATTERNS[3].minItems) continue;
      out.push({
        path: `/lai-suat/${bank}`, group: "lai-suat", pattern: PATTERNS[3].pattern, series: { resource: "interest", item: `${bank}-12m` },
        build: (series, now) => buildInterestBankPage({ bank, interest, series, now }),
      });
      for (const term of terms) {
        out.push({
          path: `/lai-suat/${bank}/${term.slug}`, group: "lai-suat", pattern: PATTERNS[4].pattern, series: { resource: "interest", item: `${bank}-${term.months}m` },
          build: (series, now) => buildInterestTermPage({ bank, term, interest, series, now }),
        });
      }
    }
  }
  return out;
}

export const refByPath = (refs: ProgRef[], path: string): ProgRef | undefined => refs.find((r) => r.path === path);

export const changeFrequencyOf = (group: ProgGroup): Freq => (group === "lai-suat" ? "daily" : "hourly");

/** Thoi diem du lieu that cua trang (lastModified sitemap): moc moi nhat trong cac nguon trang dung. */
export const lastModifiedOf = (m: PageModel): string => m.source.fetchedAt;

export interface ProgSitemapEntry {
  path: string;
  group: ProgGroup;
  lastModified: string;
  changeFrequency: Freq;
  indexable: boolean;
}

/**
 * Muc sitemap: dung trang voi chuoi lich su RONG (bao thu - chuoi that chi them cau phan tich) roi chi giu trang dat
 * nguong 450 chu / 6 so (spec 3.4: trang mong -> noindex + khong vao sitemap).
 */
export function programmaticSitemap(inp: ProgInputs, now: number): ProgSitemapEntry[] {
  const out: ProgSitemapEntry[] = [];
  for (const ref of programmaticRefs(inp)) {
    const m = ref.build([], now);
    if (!m) continue;
    out.push({ path: ref.path, group: ref.group, lastModified: lastModifiedOf(m), changeFrequency: changeFrequencyOf(ref.group), indexable: pageMetrics(m).indexable });
  }
  return out;
}
