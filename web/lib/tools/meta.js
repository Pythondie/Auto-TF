// Metadata Next cho trang cong cu / trang cum - sinh tu registry (title, description, canonical, OG, Twitter, keywords).
import { pageMeta } from "@/lib/seo";
import { clusterById, clusterIndexable, toolBySlug } from "./registry";

export function toolMeta(slug) {
  const t = toolBySlug(slug);
  return { ...pageMeta({ title: t.title, description: t.description, path: `/${t.slug}` }), keywords: t.keywords };
}

/** Trang cum chua co cong cu nao -> noindex (noi dung mong), van follow lien ket. */
export function clusterMeta(id) {
  const c = clusterById(id);
  return pageMeta({ title: c.title, description: c.description, path: c.path, index: clusterIndexable(id) });
}
