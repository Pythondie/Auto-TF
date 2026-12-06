// GET /api/market -> { gold[], world, fx, errors, at } gia vang (SJC, PNJ, the gioi) + ty gia VND (lib/market).
// Cong khai, chi doc. Bo nho dem 10 phut / instance + CDN (s-maxage) -> nguon ngoai bi goi rat it.
// Nguon loi: tra ban dem cu (toi da 24 gio) kem stale: true thay vi bao loi trang.
import { NextResponse } from "next/server";
import { guardRead } from "@/lib/server";
import { fetchMarket } from "@/lib/market";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

const FRESH_MS = 10 * 60_000;
const STALE_MS = 24 * 3600_000;
let cache = null; // { at, data }
let pending = null;
let lastFail = 0; // nguon deu loi -> nghi 60 giay moi thu lai (khong don dap nguon ngoai)

const okData = (d) => d && (d.gold.length || d.fx);

/** Lay moi + va phan cu cho nguon le bi loi (vd PNJ loi: van con gia PNJ lan truoc). Chay 1 lan / dot lam moi. */
async function refresh(now) {
  const data = await fetchMarket();
  if (!okData(data)) {
    lastFail = now;
    return;
  }
  if (cache && now - cache.at < STALE_MS) {
    if (data.errors.fx && cache.data.fx) data.fx = cache.data.fx;
    if (!data.world && cache.data.world) data.world = cache.data.world;
    for (const src of ["sjc", "pnj"]) {
      if (data.errors[src]) data.gold.push(...cache.data.gold.filter((g) => g.id.startsWith(`${src}:`)));
    }
  }
  cache = { at: now, data };
}

export async function GET(request) {
  const denied = guardRead(request);
  if (denied) return denied;
  const now = Date.now();
  if ((!cache || now - cache.at > FRESH_MS) && now - lastFail > 60_000) {
    pending ??= refresh(now).finally(() => { pending = null; });
    await pending;
  }
  if (!cache || now - cache.at > STALE_MS) {
    return NextResponse.json({ error: "Chưa lấy được giá – thử lại sau ít phút.", code: "market_unavailable" }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
  const stale = now - cache.at > FRESH_MS;
  return NextResponse.json({ ...cache.data, stale }, {
    headers: { "Cache-Control": stale ? "no-store" : "public, max-age=60, s-maxage=600, stale-while-revalidate=3600" },
  });
}
