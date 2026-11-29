import { guardRead } from "@/lib/server";
import { seasonDetail } from "@/lib/tmdb";
import { tmdbResponse } from "@/lib/tmdb-http";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

/** GET /api/movies/tv-1399/season/1 -> danh sach tap (ten, mo ta, anh, ngay phat song). */
export async function GET(request, { params }) {
  const denied = guardRead(request);
  if (denied) return denied;
  const { id, n } = await params;
  return tmdbResponse(() => seasonDetail(id, n));
}
