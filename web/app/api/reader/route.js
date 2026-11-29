import { NextResponse } from "next/server";
import { FetchError, frameable, safeFetch } from "@/lib/fetcher";
import { extractArticle, extractText } from "@/lib/reader";
import { guardRead, isAuthenticated } from "@/lib/server";
import { siteOrigin } from "@/lib/site";

export const dynamic = "force-dynamic";
export const maxDuration = 10;

const TIMEOUT_MS = 5_000; // AbortController huy ket noi sau 5 giay
const MAX_BYTES = 2 * 1024 * 1024; // toi da 2 MB HTML
// Trang cong khai -> CDN Vercel giu 1 gio, phuc vu ban cu toi 1 ngay trong luc lam moi nen
// (cung URL chi ton 1 lan goi function / gio -> khong an vao gioi han Vercel Free)
const CACHE_OK = "public, s-maxage=3600, stale-while-revalidate=86400";
const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Che do doc sach: GET /api/reader?url=...
 * Chi tai HTML (khong bao gio tai anh / video qua server - anh trong bai do trinh duyet tai thang tu nguon).
 * Tra { url, frameable, reason, title, byline, siteName, blocks[] }.
 */
export async function GET(request) {
  const denied = guardRead(request);
  if (denied) return denied;
  if (!isAuthenticated(request)) {
    return NextResponse.json({ error: "Đăng nhập để dùng chế độ đọc" }, { status: 401, headers: NO_STORE });
  }

  const target = new URL(request.url).searchParams.get("url") || "";
  if (!target) return NextResponse.json({ error: "Thiếu url" }, { status: 400, headers: NO_STORE });
  if (target.length > 2048) return NextResponse.json({ error: "URL quá dài" }, { status: 414, headers: NO_STORE });

  try {
    const page = await safeFetch(target, { timeoutMs: TIMEOUT_MS, maxBytes: MAX_BYTES });
    const f = frameable(page, siteOrigin());
    const article = /text\/plain/i.test(page.contentType)
      ? extractText(page.text, page.url)
      : extractArticle(page.text, page.url);
    const ok = page.status < 400;
    return NextResponse.json(
      { url: page.url, status: page.status, frameable: f.ok, reason: f.reason, ...article },
      { headers: ok ? { "Cache-Control": CACHE_OK } : NO_STORE },
    );
  } catch (err) {
    if (err instanceof FetchError) return NextResponse.json({ error: err.message }, { status: err.status, headers: NO_STORE });
    if (err instanceof TypeError) return NextResponse.json({ error: "URL không hợp lệ" }, { status: 400, headers: NO_STORE });
    console.error("[reader]", err);
    return NextResponse.json({ error: "Không đọc được trang này" }, { status: 502, headers: NO_STORE });
  }
}
