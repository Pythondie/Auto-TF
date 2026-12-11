// JSON-LD cho trang cong cu / trang cum (Phase 2): WebApplication + FAQPage (dung khoi FAQ hien tren trang)
// + BreadcrumbList (Sanh -> cum -> cong cu). Ham thuan: URL tuyet doi tu siteUrl.
import type { Cluster, Tool } from "./registry";

type Ld = Record<string, unknown>;

export function breadcrumbLd(siteUrl: string, items: { name: string; path: string }[]): Ld {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: `${siteUrl}${it.path}` })),
  };
}

export function faqLd(faq: { q: string; a: string }[]): Ld {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
}

export function toolLd(tool: Tool, cluster: Cluster, siteUrl: string): Ld[] {
  const url = `${siteUrl}/${tool.slug}`;
  return [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: tool.name,
      url,
      description: tool.description,
      inLanguage: "vi",
      applicationCategory: tool.category,
      operatingSystem: "Mọi trình duyệt hiện đại",
      browserRequirements: "Cần JavaScript để tính toán; bảng số liệu xem được không cần JavaScript",
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "VND" },
      featureList: tool.features,
      keywords: tool.keywords.join(", "),
    },
    faqLd(tool.faq),
    breadcrumbLd(siteUrl, [{ name: "Sảnh", path: "/" }, { name: cluster.name, path: cluster.path }, { name: tool.name, path: `/${tool.slug}` }]),
  ];
}

export function clusterLd(cluster: Cluster, tools: Tool[], siteUrl: string): Ld[] {
  return [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: cluster.h1,
      url: `${siteUrl}${cluster.path}`,
      description: cluster.description,
      inLanguage: "vi",
      mainEntity: {
        "@type": "ItemList",
        itemListElement: tools.map((t, i) => ({ "@type": "ListItem", position: i + 1, name: t.name, url: `${siteUrl}/${t.slug}` })),
      },
    },
    breadcrumbLd(siteUrl, [{ name: "Sảnh", path: "/" }, { name: cluster.name, path: cluster.path }]),
  ];
}
