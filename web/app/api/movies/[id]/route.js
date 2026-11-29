import { guardRead } from "@/lib/server";
import { titleDetail } from "@/lib/tmdb";
import { tmdbResponse } from "@/lib/tmdb-http";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

/** GET /api/movies/movie-671 | /api/movies/tv-1399 -> chi tiet + cac phan cung bo / danh sach mua + trailer. */
export async function GET(request, { params }) {
  const denied = guardRead(request);
  if (denied) return denied;
  const { id } = await params;
  return tmdbResponse(() => titleDetail(id));
}
