// /sitemap-gia-vang.xml - 1 file con cua sitemap index (lib/seo/sitemap-server.ts).
import { sitemapFileResponse } from "@/lib/seo/sitemap-server";

export const dynamic = "force-dynamic";

export function GET(): Promise<Response> {
  return sitemapFileResponse("gia-vang");
}
