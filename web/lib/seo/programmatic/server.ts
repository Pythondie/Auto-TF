// Nap du lieu cho trang programmatic (server): Data Cache cua lib/data (peekData - cho toi da SSR_WAIT_MS, cham thi
// ban du phong) + chuoi lich su DB (Data Cache 1 gio / item / ngay, lib/data/history-http). DB cham / loi -> chuoi rong
// (trang van render, chi an bieu do + cau so sanh) - KHONG nem, KHONG bia diem.
import "server-only";
import { cache } from "react";
import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/seo";
import { peekData } from "@/lib/data/cache";
import { cachedSeries } from "@/lib/data/history-http";
import { vnDay } from "@/lib/data/snapshot";
import { programmaticRefs, refByPath, type ProgInputs, type SeriesKey } from "@/lib/registry/programmatic";
import { pageMetrics, type PageModel, type SeriesPoint } from "./common";

/** Cho chuoi lich su toi da bay nhieu ms (DB lanh) - qua thi bo bieu do luot nay. */
const SERIES_WAIT_MS = 1500;

export const loadInputs = cache(async (): Promise<ProgInputs> => {
  const [gold, fx, fxbank, interest] = await Promise.all([peekData("gold"), peekData("fx"), peekData("fxbank"), peekData("interest")]);
  return { gold, fx, fxbank, interest };
});

async function seriesOf(key: SeriesKey, now: number): Promise<SeriesPoint[]> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const pts = await Promise.race([
      cachedSeries(key.resource, key.item, vnDay(now)),
      new Promise<null>((r) => { timer = setTimeout(() => r(null), SERIES_WAIT_MS); }),
    ]);
    return (pts ?? []).map((p) => ({ date: p.date, value: p.value }));
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/** PageModel cua 1 duong dan (null = khong co du lieu that -> 404). Dung chung cho generateMetadata / page / OG. */
export const loadPage = cache(async (path: string): Promise<PageModel | null> => {
  const inp = await loadInputs();
  const ref = refByPath(programmaticRefs(inp), path);
  if (!ref) return null;
  const now = Date.now();
  return ref.build(await seriesOf(ref.series, now), now);
});

/** Metadata Next: title tuyet doi <= 60, description 140-160, canonical, OG (anh = route opengraph-image), noindex khi mong. */
export function progMetadata(m: PageModel | null): Metadata {
  if (!m) return { title: "Không tìm thấy trang", robots: { index: false, follow: true } };
  const { indexable } = pageMetrics(m);
  return {
    title: { absolute: m.title },
    description: m.description,
    alternates: { canonical: m.path },
    openGraph: { title: m.title, description: m.description, url: m.path, siteName: SITE_NAME, locale: "vi_VN", type: "website" },
    twitter: { card: "summary_large_image", title: m.title, description: m.description },
    ...(indexable ? {} : { robots: { index: false, follow: true } }),
  };
}
