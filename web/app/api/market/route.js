// GET /api/market -> { gold[], world, fx, errors, at, stale, staleAt, sources } (shape cu cho cong cu Tien ich).
// Tu v5: lay qua tang du lieu lib/data (Data Cache theo TTL -> single-flight -> circuit breaker -> adapter -> last-good)
// thay vi goi thang nguon -> moi luot xem KHONG con kich request nguon. Nguon chet: tra ban last-good + stale: true;
// chi 503 khi khong con ban du phong nao.
import { NextResponse } from "next/server";
import { guardRead } from "@/lib/server";
import { getData } from "@/lib/data/cache";
import { MAINTENANCE } from "@/lib/data/http";
import { toLegacyMarket } from "@/lib/data/legacy-market";
import { STALE_S_MAXAGE, TTL } from "@/lib/data/ttl";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

export async function GET(request) {
  const denied = guardRead(request);
  if (denied) return denied;
  const [gold, fx] = await Promise.all([getData("gold"), getData("fx")]);
  const market = toLegacyMarket(gold, fx);
  if (!market) {
    return NextResponse.json({ error: MAINTENANCE, code: "market_unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const ttl = Math.min(TTL.gold.cache, TTL.fx.cache);
  return NextResponse.json(market, {
    headers: { "Cache-Control": market.stale ? `public, s-maxage=${STALE_S_MAXAGE}` : `public, max-age=60, s-maxage=${ttl}, stale-while-revalidate=${ttl * 4}` },
  });
}
