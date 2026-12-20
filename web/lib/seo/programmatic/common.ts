// Phan dung chung cua trang programmatic (spec v5 Phase 3.3): kieu PageModel (9 khoi), dinh dang so kieu Viet,
// thong ke chuoi lich su, dem chu / dem so (nguong chong doorway). Ham thuan - dung o page, metadata, sitemap, test,
// scripts/seo-audit.ts. KHONG bia so: moi con so trong trang den tu DataResult / chuoi DB truyen vao.
import type { Guide } from "./guides";

export interface PageLink {
  href: string;
  label: string;
  note: string;
}

export interface Faq {
  q: string;
  a: string;
}

export interface SeriesPoint {
  date: string; // YYYY-MM-DD gio VN
  value: number;
}

/** 9 khoi bat buoc theo dung thu tu spec 3.3 + du lieu cho metadata / JSON-LD. */
export interface PageModel {
  path: string;
  /** <title> tuyet doi (<= 60 ky tu, khong gan ten site). */
  title: string;
  /** meta description 140-160 ky tu, co so lieu that. */
  description: string;
  kicker: string;
  crumbs: { name: string; path: string }[];
  /** 1. H1 */
  h1: string;
  /** 2. Tra loi truc tiep 40-60 chu */
  answer: string;
  /** 3. Bang du lieu HTML */
  table: { caption: string; head: string[]; rows: string[][]; note: string | null };
  /** 4. Bieu do (chi khi >= 7 diem lich su that) */
  chart: { label: string; unit: string; points: SeriesPoint[]; summary: string } | null;
  /** 5. Phan tich sinh tu du lieu 150-250 chu */
  analysis: string[];
  /** Tieu de khoi phan tich (mac dinh "Phan tich hom nay"; trang luu tru theo ngay dung ngay cu the). */
  analysisHeading?: string;
  /** 6. Huong dan / giai thich theo loai trang (+ mo ta muc) */
  guide: Guide;
  /** 7. FAQ 5-8 cau */
  faq: Faq[];
  /** 8. Lien ket noi bo: >= 3 trang cung loai + >= 2 cong cu */
  links: { same: PageLink[]; tools: PageLink[] };
  /** 9. Nguon + thoi diem */
  source: { names: string[]; fetchedAt: string; stale: boolean };
  dataset: { name: string; description: string; variables: string[]; temporalCoverage: string | null };
  /** Data Cache / ISR theo resource chinh (lib/data/ttl.ts). */
  revalidate: number;
}

export const DISCLAIMER = "Giá chỉ mang tính tham khảo.";

const VN = 7 * 3600_000;

/** "2026-12-09T07:58:45Z" -> "09/12/2026" (gio VN). */
export function ddmmyyyy(t: string | number): string {
  const d = new Date((typeof t === "number" ? t : Date.parse(t)) + VN);
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;
}

/** "YYYY-MM-DD" -> "09/12" */
export function ddmm(day: string): string {
  return `${day.slice(8, 10)}/${day.slice(5, 7)}`;
}

/** Gio:phut theo gio VN. */
export function hhmm(t: string | number): string {
  const d = new Date((typeof t === "number" ? t : Date.parse(t)) + VN);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

/** Ngay gio VN YYYY-MM-DD. */
export function vnDayOf(t: number): string {
  return new Date(t + VN).toISOString().slice(0, 10);
}

const nf = (min: number, max: number) => new Intl.NumberFormat("vi-VN", { minimumFractionDigits: min, maximumFractionDigits: max });

/** 152300000 -> "152.300.000" */
export const vnd = (n: number): string => nf(0, 0).format(Math.round(n));

/** 152300000 -> "152,3 triệu" */
export const trieu = (n: number): string => `${nf(0, 2).format(n / 1e6)} triệu`;

/** Ty gia: >= 1000 -> "26.173" · >= 10 -> "157,52" · < 10 -> "0,88" (giu dung so le nguon). */
export function rate(n: number): string {
  if (n >= 1000) return nf(0, 2).format(n);
  return nf(0, n >= 10 ? 2 : 4).format(n);
}

/** 4.2 -> "4,2%" */
export const pct = (n: number, digits = 2): string => `${nf(0, digits).format(n)}%`;

/** 2.45 -> "2,45" */
export const num = (n: number, digits = 2): string => nf(0, digits).format(n);

/** Chuoi rong / thieu -> "–" */
export const orDash = (n: number | null | undefined, f: (x: number) => string): string => (typeof n === "number" && Number.isFinite(n) && n > 0 ? f(n) : "–");

export const wordCount = (s: string): number => s.split(/\s+/).filter(Boolean).length;

/** Cac con so (gia, %, ngay) xuat hien trong text - dem so DUY NHAT. */
export function numbersIn(s: string): string[] {
  return [...new Set(s.match(/\d+(?:[.,:/]\d+)*/g) ?? [])];
}

/** Toan bo chu hien trong <main> cua 9 khoi (khong tinh nav / footer) - dung cho nguong 450 chu / 6 so. */
export function pageText(m: PageModel): string {
  const t = m.table;
  return [
    m.h1,
    m.answer,
    t.caption,
    ...t.head,
    ...t.rows.flat(),
    t.note ?? "",
    m.chart?.summary ?? "",
    ...m.analysis,
    m.guide.heading,
    ...m.guide.paragraphs,
    ...m.faq.flatMap((f) => [f.q, f.a]),
    ...m.links.same.flatMap((l) => [l.label, l.note]),
    ...m.links.tools.flatMap((l) => [l.label, l.note]),
    `Nguồn: ${m.source.names.join(", ")}`,
    DISCLAIMER,
  ].join(" ");
}

export interface PageMetrics {
  words: number;
  numbers: number;
  indexable: boolean;
}

/** Nguong spec 3.3 / 3.4: >= 450 chu va >= 6 con so rieng -> index; thieu -> noindex + ngoai sitemap. */
export const MIN_WORDS = 450;
export const MIN_NUMBERS = 6;

export function pageMetrics(m: PageModel): PageMetrics {
  const text = pageText(m);
  const words = wordCount(text);
  const numbers = numbersIn(text).length;
  return { words, numbers, indexable: words >= MIN_WORDS && numbers >= MIN_NUMBERS };
}

/** Ghep meta description 140-160 ky tu tu cac menh de (uu tien thu tu), khong cat giua chu. */
export function fitDescription(parts: string[], extras: string[]): string {
  const len = (s: string) => [...s].length;
  let out = parts.join(" ");
  for (const e of extras) {
    if (len(out) >= 140) break;
    const next = `${out} ${e}`;
    if (len(next) <= 160) out = next;
  }
  if (len(out) > 160) {
    const cut = [...out].slice(0, 159).join("");
    out = `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:–-]\s*$/, "")}.`;
  }
  return out;
}

/** Tieu de tuyet doi <= 60 ky tu: thu cac bien the tu dai -> ngan. */
export function fitTitle(...candidates: string[]): string {
  return candidates.find((c) => [...c].length <= 60) ?? [...candidates[candidates.length - 1]].slice(0, 60).join("");
}

export interface SeriesStats {
  /** Diem that gan nhat TRUOC hom nay (so sanh "hom qua"). */
  prev: SeriesPoint | null;
  /** Cac diem trong 7 ngay gan nhat (tinh ca hom nay). */
  week: SeriesPoint[];
  weekMin: SeriesPoint | null;
  weekMax: SeriesPoint | null;
  /** Diem dau tien trong 30 ngay gan nhat. */
  monthFirst: SeriesPoint | null;
  first: SeriesPoint | null;
  count: number;
}

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);

/** Thong ke tren chuoi THAT (khong noi suy): diem thieu ngay = khong co, khong fill. */
export function seriesStats(points: SeriesPoint[], now: number): SeriesStats {
  const today = vnDayOf(now);
  const sorted = [...points].filter((p) => p.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  const before = sorted.filter((p) => p.date < today);
  const week = sorted.filter((p) => p.date >= addDays(today, -6));
  const month = sorted.filter((p) => p.date >= addDays(today, -29));
  const by = (cmp: (a: number, b: number) => boolean) => week.reduce<SeriesPoint | null>((best, p) => (best === null || cmp(p.value, best.value) ? p : best), null);
  return {
    prev: before[before.length - 1] ?? null,
    week,
    weekMin: by((a, b) => a < b),
    weekMax: by((a, b) => a > b),
    monthFirst: month[0] ?? null,
    first: sorted[0] ?? null,
    count: sorted.length,
  };
}

/** Bien dong co dau: "+1,2 triệu" / "-300.000" theo ham dinh dang. */
export function signed(delta: number, f: (n: number) => string): string {
  if (delta === 0) return "không đổi";
  return `${delta > 0 ? "tăng" : "giảm"} ${f(Math.abs(delta))}`;
}

/** Phan tram thay doi (2 so le) giua 2 gia tri. */
export const changePct = (from: number, to: number): number => ((to - from) / from) * 100;

/**
 * Giu phan tich trong gioi han spec 3.3 (150-250 chu): lay cau theo thu tu uu tien (cau dau quan trong nhat), bo cau
 * lam vuot `max`. `keepLast` = cau cuoi luon giu (vd cau lich su).
 */
export function capWords(sentences: string[], max = 250, keepLast = false): string[] {
  const tail = keepLast && sentences.length ? sentences[sentences.length - 1] : null;
  const body = tail === null ? sentences : sentences.slice(0, -1);
  let used = tail === null ? 0 : wordCount(tail);
  const out: string[] = [];
  for (const x of body) {
    const w = wordCount(x);
    if (used + w > max) continue;
    out.push(x);
    used += w;
  }
  return tail === null ? out : [...out, tail];
}

/** Chon cau theo chi so on dinh (khong random): cung du lieu -> cung cau, du lieu khac -> co the khac cau. */
export function pick<T>(options: readonly T[], seed: string): T {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return options[h % options.length];
}
