// JSON-LD trang programmatic (spec v5 Phase 3.4): BreadcrumbList + WebPage + FAQPage + Dataset (trang nao cung co bang
// so lieu). Ham thuan, URL tuyet doi tu siteUrl. Noi dung FAQ = dung khoi FAQ hien tren trang (khong them cau an).
import { breadcrumbLd, faqLd } from "@/lib/tools/ld";
import type { PageModel } from "./common";

type Ld = Record<string, unknown>;

export function progLd(m: PageModel, siteUrl: string, siteName: string): Ld[] {
  const url = `${siteUrl}${m.path}`;
  return [
    breadcrumbLd(siteUrl, [{ name: "Sảnh", path: "/" }, ...m.crumbs]),
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: m.h1,
      headline: m.title,
      url,
      description: m.description,
      inLanguage: "vi",
      dateModified: m.source.fetchedAt,
      isPartOf: { "@type": "WebSite", name: siteName, url: siteUrl },
    },
    faqLd(m.faq),
    {
      "@context": "https://schema.org",
      "@type": "Dataset",
      name: m.dataset.name,
      description: m.dataset.description,
      url,
      inLanguage: "vi",
      isAccessibleForFree: true,
      dateModified: m.source.fetchedAt,
      creator: { "@type": "Organization", name: siteName, url: siteUrl },
      ...(m.dataset.temporalCoverage ? { temporalCoverage: m.dataset.temporalCoverage } : {}),
      variableMeasured: m.dataset.variables,
    },
  ];
}
