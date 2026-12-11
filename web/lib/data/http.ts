// Phan hoi chung cho GET /api/data/<resource> (spec v5 1.4):
//   200 + DataResult (live / cache / last-good) · header Cache-Control theo TTL, X-Data-Source, X-Data-Fetched-At
//   503 CHI khi khong co ca last-good · khong bao gio 500 kem stack (moi loi bat het, thong diep tieng Viet).
import "server-only";
import { NextResponse } from "next/server";
import { guardRead } from "@/lib/server";
import { peekData } from "./cache";
import { API_WAIT_MS, STALE_S_MAXAGE, TTL } from "./ttl";
import type { Resource } from "./types";

export const MAINTENANCE = "Nguồn đang bảo trì, vui lòng thử lại sau";

export async function dataResponse(request: Request, resource: Resource): Promise<Response> {
  const denied = guardRead(request);
  if (denied) return denied;
  try {
    const result = await peekData(resource, API_WAIT_MS);
    if (!result) {
      return NextResponse.json({ error: MAINTENANCE, code: "source_unavailable" }, { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "120" } });
    }
    const ttl = TTL[resource].cache;
    return NextResponse.json(result, {
      headers: {
        // ban du phong: CDN giu ngan de nguon song lai la cap nhat ngay
        "Cache-Control": result.stale ? `public, s-maxage=${STALE_S_MAXAGE}` : `public, s-maxage=${ttl}, stale-while-revalidate=${ttl * 4}`,
        "X-Data-Source": result.source,
        "X-Data-Fetched-At": result.fetchedAt,
      },
    });
  } catch (err) {
    console.error(`[data] /api/data/${resource} lỗi ngoài dự kiến – ${err instanceof Error ? err.message : String(err)}`);
    return NextResponse.json({ error: MAINTENANCE, code: "source_unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
