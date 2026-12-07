// Kiem tra + lam sach tham so (query string / slug) cho module Phim. Ham thuan, co test.
import type { PhimListParams } from "./types";

export const PAGE_MAX = 500;
export const Q_MAX = 100;
export const YEAR_MIN = 1880;
const SLUG_RE = /^[A-Za-z0-9][\w.-]{0,99}$/;
const VALUE_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;

type RawParams = URLSearchParams | Record<string, string | string[] | undefined> | null | undefined;

function pick(raw: RawParams, key: string): string {
  if (!raw) return "";
  if (raw instanceof URLSearchParams) return raw.get(key) ?? "";
  const v = raw[key];
  return String(Array.isArray(v) ? v[0] ?? "" : v ?? "");
}

/** Chuoi tim kiem: bo ky tu dieu khien / the HTML, gop khoang trang, toi da 100 ky tu. */
export function cleanQuery(q: string): string {
  return q.replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, Q_MAX).trim();
}

export function isSlug(slug: unknown): slug is string {
  return typeof slug === "string" && SLUG_RE.test(slug);
}

/** page: so nguyen 1..PAGE_MAX · cat / country: slug a-z0-9- (<= 40) · year: 4 chu so hop le · q: <= 100 ky tu. */
export function parseListParams(raw: RawParams, now = new Date()): PhimListParams {
  const pageRaw = pick(raw, "page");
  const page = /^\d{1,4}$/.test(pageRaw) ? Math.min(PAGE_MAX, Math.max(1, Number(pageRaw))) : 1;
  const cat = pick(raw, "cat");
  const country = pick(raw, "country");
  const yearRaw = pick(raw, "year");
  const yearNum = /^\d{4}$/.test(yearRaw) ? Number(yearRaw) : NaN;
  const year = yearNum >= YEAR_MIN && yearNum <= now.getFullYear() + 1 ? yearNum : null;
  return {
    page,
    cat: VALUE_RE.test(cat) ? cat : "",
    country: VALUE_RE.test(country) ? country : "",
    year,
    q: cleanQuery(pick(raw, "q")),
  };
}

/** Query string chuan (bo gia tri mac dinh) -> "?cat=x&page=2" hoac "". */
export function toSearch(p: Partial<PhimListParams>): string {
  const s = new URLSearchParams();
  if (p.q) s.set("q", p.q);
  if (p.cat) s.set("cat", p.cat);
  if (p.country) s.set("country", p.country);
  if (p.year) s.set("year", String(p.year));
  if (p.page && p.page > 1) s.set("page", String(p.page));
  const out = s.toString();
  return out ? `?${out}` : "";
}

export const hasFilters = (p: PhimListParams): boolean => Boolean(p.q || p.cat || p.country || p.year);
