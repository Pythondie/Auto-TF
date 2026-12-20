// /sitemap-lich-su.xml - 1 file con cua sitemap index (lib/seo/sitemap-server.ts): trang luu tru gia vang / ty gia theo ngay.
import { sitemapFileResponse } from "@/lib/seo/sitemap-server";

export const dynamic = "force-dynamic";

export function GET(): Promise<Response> {
  return sitemapFileResponse("lich-su");
}
