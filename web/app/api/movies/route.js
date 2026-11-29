import { guardRead } from "@/lib/server";
import { searchTitles, trendingTitles } from "@/lib/tmdb";
import { tmdbResponse } from "@/lib/tmdb-http";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

/**
 * GET /api/movies?q=harry+potter&type=all|movie|tv&page=1 -> ket qua tim tren TMDB (ten, poster, mo ta, nam).
 * Khong co q -> phim thinh hanh tuan nay. Ai cung doc duoc (metadata cong khai), cache CDN 1 gio.
 */
export async function GET(request) {
  const denied = guardRead(request);
  if (denied) return denied;
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim();
  const type = ["movie", "tv"].includes(searchParams.get("type")) ? searchParams.get("type") : "all";
  return tmdbResponse(() => (q ? searchTitles(q, { type, page: searchParams.get("page") }) : trendingTitles({ type })));
}
