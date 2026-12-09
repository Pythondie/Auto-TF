// /sitemap.xml = sitemap index (spec v5 3.5) -> /sitemap-{static,tools,gia-vang,ty-gia,lai-suat}.xml.
import { sitemapIndexResponse } from "@/lib/seo/sitemap-server";

export const dynamic = "force-dynamic";

export function GET(): Promise<Response> {
  return sitemapIndexResponse();
}
