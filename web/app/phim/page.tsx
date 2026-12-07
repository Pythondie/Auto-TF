// /phim - danh sach phim (module Phim). Server render san trang ket qua dau (cho toi da 1,5 giay - nguon cham thi
// client tu tai qua /api/phim/list) -> poster LCP co trong HTML, JSON-LD ItemList cho SEO. Phan con lai: PhimBrowser.
import type { Metadata } from "next";
import { Suspense } from "react";
import { after } from "next/server";
import { CinemaShell } from "../cinema/_ui/ui";
import JsonLd from "../_components/JsonLd";
import PhimBrowser from "./_ui/PhimBrowser";
import { PhimBrowserSkeleton } from "./_ui/PhimCard";
import { pageMeta, SITE_NAME, SITE_URL } from "@/lib/seo";
import { getFilters, getList } from "@/lib/phim/data";
import { hasFilters, parseListParams, toSearch } from "@/lib/phim/params";
import type { PhimList } from "@/lib/phim/types";
import type { PhimFetchErrorKind } from "@/lib/phim/client";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const TITLE = "Phim";
const DESCRIPTION = "Xem phim online: tìm theo tên, lọc thể loại, quốc gia, năm phát hành – phát ngay trên trình duyệt, không cần cài đặt.";

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const params = parseListParams(await searchParams);
  // Trang loc / tim kiem / trang 2+: canonical ve /phim, khong index (tranh trang trung lap vo han)
  const meta = pageMeta({ title: TITLE, description: DESCRIPTION, path: "/phim", index: !hasFilters(params) && params.page === 1 });
  return meta as Metadata;
}

const ERROR_KIND: Record<string, PhimFetchErrorKind> = { UPSTREAM_TIMEOUT: "timeout", NOT_FOUND: "notfound", UPSTREAM_ERROR: "upstream", MAINTENANCE: "maintenance" };

async function peekList(params: ReturnType<typeof parseListParams>, waitMs = 1500): Promise<{ data: PhimList | null; error: PhimFetchErrorKind | null }> {
  const work = getList(params);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const hit = await Promise.race([work, new Promise<null>((r) => { timer = setTimeout(() => r(null), waitMs); })]);
    if (!hit) after(() => work.catch(() => {})); // qua han: van doc xong de lam nong cache cho luot sau
    return { data: hit, error: null };
  } catch (err) {
    return { data: null, error: ERROR_KIND[(err as { code?: string })?.code ?? ""] ?? "upstream" };
  } finally {
    clearTimeout(timer);
  }
}

async function Results({ searchParams }: { searchParams: SearchParams }) {
  const params = parseListParams(await searchParams);
  const [{ data, error }, filters] = await Promise.all([peekList(params), getFilters()]);
  const ld = data?.items.length ? {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `${TITLE} · ${SITE_NAME}`,
    url: `${SITE_URL}/phim${toSearch(params)}`,
    numberOfItems: data.items.length,
    itemListElement: data.items.map((it, i) => ({ "@type": "ListItem", position: (params.page - 1) * 24 + i + 1, url: `${SITE_URL}/phim/${it.slug}`, name: it.title })),
  } : null;
  return (
    <>
      {ld && <JsonLd data={ld} />}
      <PhimBrowser filters={filters} initialKey={toSearch(params)} initialData={data} initialError={error} />
    </>
  );
}

export default function PhimPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <CinemaShell kicker="Xem phim online" title={TITLE} actions={null}>
      <Suspense fallback={<PhimBrowserSkeleton />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </CinemaShell>
  );
}
