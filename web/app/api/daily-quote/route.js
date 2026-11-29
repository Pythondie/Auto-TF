// GET /api/daily-quote - quote Dark Gothic cua hom nay (cong khai, khong can dang nhap).
// Middleware da chan bot / request cheo trang; route chi doc + (toi da 1 lan / ngay) ghi cache Turso.
import { NextResponse } from "next/server";
import { guardRead } from "@/lib/server";
import { fallbackQuote, getDailyQuote, todayString } from "@/lib/daily-quote";

export const dynamic = "force-dynamic";

// Quote that: trinh duyet 10 phut + CDN 30 phut (doi ngay muon nhat ~30 phut sau 0h).
// Quote mac dinh (OpenRouter loi): cache ngan de som lay duoc quote that.
const CACHE_OK = "public, max-age=600, s-maxage=1800, stale-while-revalidate=3600";
const CACHE_FALLBACK = "public, max-age=60, s-maxage=120";

export async function GET(request) {
  const denied = guardRead(request);
  if (denied) return denied;
  try {
    const q = await getDailyQuote();
    return NextResponse.json(
      { quote: q.quote, author: q.author, date: q.date, source: q.source },
      { headers: { "Cache-Control": q.source === "fallback" ? CACHE_FALLBACK : CACHE_OK } },
    );
  } catch (err) {
    console.error(`[daily-quote] ${err?.message || err}`);
    const date = todayString();
    return NextResponse.json({ ...fallbackQuote(date), date, source: "fallback" }, { headers: { "Cache-Control": CACHE_FALLBACK } });
  }
}
