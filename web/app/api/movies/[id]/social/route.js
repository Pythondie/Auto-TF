// GET /api/movies/movie-671/social -> { trailer, comments, reddit } - binh luan noi bat duoi trailer YouTube + thao luan
// Reddit cua 1 tua (Monid, mien phi; lib/monid/film.ts). Chua cau hinh Monid -> 404 { enabled: false }.
// Khoi "Mọi người nói gì" chi goi khi nguoi xem cuon toi (khong ton luot cho moi lan mo trang).
// Nguon cham -> tra ngay { pending: [...] } (<= 2,5 s), luot Monid chay nen; trinh duyet hoi lai toi khi xong.
import { NextResponse } from "next/server";
import { guardRead } from "@/lib/server";
import { titleDetail, TmdbError } from "@/lib/tmdb";
import { TMDB_ID_RE } from "@/lib/vault-schema";
import { monidEnabled } from "@/lib/monid/server";
import { filmBuzz } from "@/lib/monid/film";

export const dynamic = "force-dynamic";
// KHONG dat maxDuration rieng: moi gia tri moi = 1 nhom function moi tren Vercel (Hobby toi da 12 / deployment).
// Mac dinh du an = 300 s (fluid compute) -> du cho luot Monid chay nen (after) toi ~110 s.

const NO_STORE = { "Cache-Control": "no-store" };
// Du lieu cong khai, da cache 3 ngay o Data Cache -> CDN giu 1 gio
const PUBLIC = { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" };

export async function GET(request, { params }) {
  const denied = guardRead(request);
  if (denied) return denied;
  if (!monidEnabled()) return NextResponse.json({ enabled: false }, { status: 404, headers: NO_STORE });
  const { id } = await params;
  if (!TMDB_ID_RE.test(String(id))) return NextResponse.json({ error: "Mã phim không hợp lệ" }, { status: 400, headers: NO_STORE });

  let detail;
  try {
    detail = await titleDetail(id);
  } catch (err) {
    const status = err instanceof TmdbError ? err.status : 502;
    return NextResponse.json({ error: "Chưa đọc được thông tin phim" }, { status, headers: NO_STORE });
  }
  const buzz = await filmBuzz(detail.trailer?.key ?? null, detail.originalTitle || detail.title || "");
  const complete = !buzz.pending.length && !Object.keys(buzz.errors).length;
  return NextResponse.json({ enabled: true, trailer: detail.trailer, ...buzz }, { headers: complete ? PUBLIC : NO_STORE });
}
