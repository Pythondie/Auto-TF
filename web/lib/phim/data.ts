// Lop du lieu Phim (CHI server): goi nguon qua fetchJson (timeout 5s + thu lai 1 lan) roi chuan hoa (normalize.ts).
// Cache: Vercel Data Cache (unstable_cache, dung chung moi instance) - danh sach 1 gio, chi tiet + bo loc 6 gio.
// Loi KHONG duoc cache. Khoa cache gom cau hinh nguon -> doi ENV la doi cache.
// ENV chua cau hinh / sai -> PhimError("MAINTENANCE"), KHONG goi mang, KHONG fallback nguon khac.
import "server-only";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import type { PhimDetail, PhimFilters, PhimList, PhimListParams } from "./types";
import { detailRequest, EMPTY_FILTERS, filtersRequest, listRequest, normalizeDetail, normalizeFilters, normalizeList, sourceConfig, type SourceConfig } from "./normalize";
import { fetchJson, PhimError, toPhimError } from "./upstream";
import { checkHealth, HEALTH_TTL, probe, type Health } from "./health";
import { SITE_URL } from "@/lib/seo";

export const LIST_TTL = 3600;
export const DETAIL_TTL = 6 * 3600;
const USER_AGENT = `PhimModule/1.0 (+${SITE_URL}/phim)`;

const cachedList = unstable_cache(
  async (cfg: SourceConfig, p: PhimListParams): Promise<PhimList> => normalizeList(await fetchJson(listRequest(p, cfg.base), { userAgent: USER_AGENT }), p.page, cfg.base),
  ["phim-list-v3"],
  { revalidate: LIST_TTL, tags: ["phim"] },
);

const cachedDetail = unstable_cache(
  async (cfg: SourceConfig, slug: string): Promise<PhimDetail> => {
    const d = normalizeDetail(await fetchJson(detailRequest(slug, cfg.base), { userAgent: USER_AGENT }), slug, cfg.embedHosts, cfg.base);
    if (!d) throw new PhimError("NOT_FOUND");
    return d;
  },
  ["phim-detail-v3"],
  { revalidate: DETAIL_TTL, tags: ["phim"] },
);

const cachedFilters = unstable_cache(
  async (url: string): Promise<PhimFilters> => normalizeFilters(await fetchJson(url, { userAgent: USER_AGENT, retries: 0 })),
  ["phim-filters-v3"],
  { revalidate: DETAIL_TTL, tags: ["phim"] },
);

function config(): SourceConfig {
  const cfg = sourceConfig();
  if (!cfg) throw new PhimError("MAINTENANCE");
  return cfg;
}

/** Nguon da cau hinh hop le chua (khong goi mang). */
export const phimConfigured = (): boolean => sourceConfig() !== null;

/** Danh sach phim (da chuan hoa). Nem PhimError. */
export async function getList(p: PhimListParams): Promise<PhimList> {
  try {
    return await cachedList(config(), p);
  } catch (err) {
    throw toPhimError(err);
  }
}

/** Chi tiet 1 phim. Nem PhimError. React cache(): layout + generateMetadata + page trong 1 request chi doc 1 lan. */
export const getDetail = cache(async (slug: string): Promise<PhimDetail> => {
  try {
    return await cachedDetail(config(), slug);
  } catch (err) {
    throw toPhimError(err);
  }
});

/** Bo loc the loai / quoc gia (neu nguon co endpoint). Loi / khong co -> chi con loc theo nam, khong goi mang. */
export const getFilters = cache(async (): Promise<PhimFilters> => {
  const cfg = sourceConfig();
  const url = cfg ? filtersRequest(cfg.base) : null;
  if (!url) return EMPTY_FILTERS;
  try {
    return await cachedFilters(url);
  } catch {
    return EMPTY_FILTERS;
  }
});

// Health-check link nhung: cache 6 gio / URL (ca "unknown"); referer = trang goc cua minh.
const cachedProbe = unstable_cache(async (url: string): Promise<Health> => probe(url, { referer: `${SITE_URL}/` }), ["phim-health-v1"], {
  revalidate: HEALTH_TTL,
  tags: ["phim"],
});

/** { [urlHash]: ok|dead|unknown }. Nguon chua cau hinh -> {}. */
export async function getEmbedHealth(urls: unknown[]): Promise<Record<string, Health>> {
  const cfg = sourceConfig();
  if (!cfg) return {};
  return checkHealth(urls, { embedHosts: cfg.embedHosts, referer: `${SITE_URL}/`, probeFn: cachedProbe });
}
