import { NextResponse } from "next/server";
import { RssError, loadYoutubeFeed } from "@/lib/youtube-rss";
import { guardRead } from "@/lib/server";

export const dynamic = "force-dynamic";

// Chu ky cache: 30 phut tren CDN (moi nguoi xem dung chung 1 lan tai), con dung ban cu toi 2 gio khi dang lam moi.
// Goc luot video ngan tu lam moi theo dung chu ky nay (FEED_REFRESH_MS phia trinh duyet).
const CACHE = { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=7200" };

/** GET /api/feed/youtube?src=<UC… | PL… | @handle | link> -> { source, title, entries: [{ id, title, published, author, short }] } */
export async function GET(request) {
  const denied = guardRead(request);
  if (denied) return denied;
  const src = new URL(request.url).searchParams.get("src") || "";
  if (!src || src.length > 200) return NextResponse.json({ error: "Thiếu nguồn RSS" }, { status: 400 });
  try {
    return NextResponse.json(await loadYoutubeFeed(src), { headers: CACHE });
  } catch (err) {
    const status = err instanceof RssError ? err.status : err?.status === 504 ? 504 : 502;
    return NextResponse.json({ error: err instanceof RssError ? err.message : "Không tải được RSS YouTube" }, { status, headers: { "Cache-Control": "public, s-maxage=60" } });
  }
}
