import { NextResponse } from "next/server";
import { FetchError, frameable, safeFetch } from "@/lib/fetcher";
import { guardRead, isAuthenticated } from "@/lib/server";
import { siteOrigin } from "@/lib/site";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// Ten mien rut gon duoc phep phan giai (Short Feed: link TikTok dang vm.tiktok.com/...)
const RESOLVE_HOSTS = new Set(["vm.tiktok.com", "vt.tiktok.com", "www.tiktok.com", "tiktok.com", "youtu.be"]);

/**
 * Trinh duyet ao (chi admin da dang nhap - tranh thanh open proxy). Che do doc: xem /api/reader.
 *   ?mode=probe&url=...    trang co nhung iframe duoc khong (chi doc header, khong tai body)
 *   ?mode=resolve&url=...  theo redirect cua link rut gon -> URL cuoi
 */
export async function GET(request) {
  const denied = guardRead(request);
  if (denied) return denied;
  if (!isAuthenticated(request)) return NextResponse.json({ error: "Đăng nhập để dùng chế độ proxy / đọc" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("mode") || "probe";
  const target = searchParams.get("url") || "";
  if (target.length > 2048) return NextResponse.json({ error: "URL quá dài" }, { status: 414 });

  try {
    if (mode === "probe") {
      const meta = await safeFetch(target, { body: false, timeoutMs: 5_000 });
      const f = frameable(meta, siteOrigin());
      return NextResponse.json({ url: meta.url, frameable: f.ok, reason: f.reason, status: meta.status });
    }
    if (mode === "resolve") {
      const host = new URL(target).hostname.toLowerCase();
      if (!RESOLVE_HOSTS.has(host)) return NextResponse.json({ error: "Tên miền không hỗ trợ phân giải" }, { status: 400 });
      const meta = await safeFetch(target, { body: false, timeoutMs: 5_000 });
      return NextResponse.json({ url: meta.url });
    }
    return NextResponse.json({ error: "mode không hợp lệ" }, { status: 400 });
  } catch (err) {
    if (err instanceof FetchError) return NextResponse.json({ error: err.message }, { status: err.status });
    if (err instanceof TypeError) return NextResponse.json({ error: "URL không hợp lệ" }, { status: 400 });
    console.error("[browse]", err);
    return NextResponse.json({ error: "Không đọc được trang này" }, { status: 502 });
  }
}
