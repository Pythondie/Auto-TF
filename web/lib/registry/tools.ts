// Registry cong cu theo dang spec v5 3.1 (ToolEntry). KHONG chep danh sach: suy tu lib/tools/registry.ts (TOOLS +
// CLUSTERS, nguon noi dung duy nhat tu Phase 2 v4) -> sitemap, nav, breadcrumb, JSON-LD cung doc 1 cho.
import { CLUSTERS, TOOLS, relatedLinks, type Faq, type Tool } from "@/lib/tools/registry";
import { REGISTRY_UPDATED_AT } from "@/lib/tools/sitemap";

export type ToolEntry = {
  slug: string;
  kind: "tool" | "data" | "game" | "tv";
  title: string;
  h1: string;
  description: string;
  keywords: string[];
  category: string;
  updatedAt: string;
  schemaType: "WebApplication" | "Dataset" | "FAQPage";
  faq: Faq[];
  related: string[];
  indexable: boolean;
};

/** Cong cu hien so lieu thi truong lay tu lib/data (khong phai may tinh thuan). */
const DATA_TOOLS = new Set(["gia-vang", "ty-gia"]);

/** "/ty-gia" -> "ty-gia"; "/?app=calculator" -> "app-calculator" (lien ket cua so tren Sanh). */
const slugOfHref = (href: string): string => href.replace(/^\/\?app=/, "app-").replace(/^\//, "").replace(/[&=]/g, "-") || "/";

export function toToolEntry(t: Tool): ToolEntry {
  return {
    slug: t.slug,
    kind: DATA_TOOLS.has(t.slug) ? "data" : "tool",
    title: t.title,
    h1: t.h1,
    description: t.description,
    keywords: t.keywords,
    category: t.cluster,
    updatedAt: REGISTRY_UPDATED_AT,
    schemaType: "WebApplication",
    faq: t.faq,
    related: relatedLinks(t).map((l) => slugOfHref(l.href)),
    indexable: true,
  };
}

export const TOOL_ENTRIES: readonly ToolEntry[] = TOOLS.map(toToolEntry);
export const CATEGORIES = CLUSTERS.map((c) => ({ id: c.id, path: c.path, name: c.name }));
export const toolEntry = (slug: string): ToolEntry | undefined => TOOL_ENTRIES.find((t) => t.slug === slug);
