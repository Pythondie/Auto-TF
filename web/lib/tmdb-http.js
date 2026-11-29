// Tra JSON cho cac route /api/movies/*: metadata cong khai -> Edge Cache 1 gio (do ton luot goi function / TMDB).
import "server-only";
import { NextResponse } from "next/server";
import { TmdbError } from "./tmdb";

export const PUBLIC_CACHE = { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" };
const NO_STORE = { "Cache-Control": "no-store" };

export async function tmdbResponse(work) {
  try {
    return NextResponse.json(await work(), { headers: PUBLIC_CACHE });
  } catch (err) {
    if (err instanceof TmdbError) {
      // configured:false -> giao dien hien huong dan dat TMDB_API_KEY (thieu / sai key)
      const body = /TMDB_API_KEY/.test(err.message) ? { error: err.message, configured: false } : { error: err.message };
      return NextResponse.json(body, { status: err.status, headers: NO_STORE });
    }
    console.error(`[tmdb] ${err?.message || err}`);
    return NextResponse.json({ error: "Lỗi máy chủ khi đọc dữ liệu phim" }, { status: 500, headers: NO_STORE });
  }
}
