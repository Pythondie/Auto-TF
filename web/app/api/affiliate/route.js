// GET /api/affiliate - Goc Deal cong khai: { enabled, vipMode, deals[] } (chi deal dang bat, toi da 60).
// Zero-Bandwidth: ETag theo noi dung -> trinh duyet gui If-None-Match, khong doi tra 304 rong;
// cache trinh duyet 60 giay + CDN 2 phut (admin sua deal -> hien tren web toi da ~2 phut, khong can deploy).
import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { guardRead } from "@/lib/server";
import { affiliateConfigured, publicDeals } from "@/lib/affiliate";

export const dynamic = "force-dynamic";

const CACHE = "public, max-age=60, s-maxage=120, stale-while-revalidate=600";

export async function GET(request) {
  const denied = guardRead(request);
  if (denied) return denied;
  let payload;
  let cache = CACHE;
  if (!affiliateConfigured()) {
    // Chua cau hinh Turso: Goc Deal tat (van co ETag -> trinh duyet nhan 304 rong)
    payload = { enabled: false, vipMode: "normal", deals: [], configured: false };
    cache = "public, max-age=300";
  } else {
    try {
      payload = await publicDeals();
    } catch (err) {
      console.error(`[affiliate] ${err?.message || err}`);
      return NextResponse.json({ error: "Chưa tải được Góc Deal – thử lại sau ít phút.", code: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
  }
  const body = JSON.stringify(payload);
  const etag = `W/"${crypto.createHash("sha1").update(body).digest("base64url").slice(0, 27)}"`;
  const headers = { ETag: etag, "Cache-Control": cache, "Content-Type": "application/json" };
  if ((request.headers.get("if-none-match") || "").split(/\s*,\s*/).includes(etag)) {
    return new NextResponse(null, { status: 304, headers });
  }
  return new NextResponse(body, { status: 200, headers });
}
