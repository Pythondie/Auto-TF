import { NextResponse } from "next/server";
import { FetchError, safeFetch } from "@/lib/fetcher";
import { guardRead } from "@/lib/server";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

// Ten mien rut gon duoc phep phan giai (Rap phim: link TikTok dang vm.tiktok.com/..., youtu.be)
const RESOLVE_HOSTS = new Set(["vm.tiktok.com", "vt.tiktok.com", "www.tiktok.com", "tiktok.com", "youtu.be"]);

/**
 * Phan giai link rut gon cho Rap phim - KHONG phai proxy: chi theo redirect (doc header, khong tai body,
 * khong bao gio tra noi dung trang) va CHI cho danh sach ten mien o tren. Rate limit 60/phut/IP (API).
 *   ?mode=resolve&url=...  -> { url } (URL cuoi)
 */
export async function GET(request) {
  const denied = guardRead(request);
  if (denied) return denied;

  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("mode") || "resolve";
  const target = searchParams.get("url") || "";
  if (target.length > 2048) return NextResponse.json({ error: "URL quá dài" }, { status: 414 });
  if (mode !== "resolve") return NextResponse.json({ error: "mode không hợp lệ" }, { status: 400 });

  try {
    const host = new URL(target).hostname.toLowerCase();
    if (!RESOLVE_HOSTS.has(host)) return NextResponse.json({ error: "Tên miền không hỗ trợ phân giải" }, { status: 400 });
    const meta = await safeFetch(target, { body: false, timeoutMs: 5_000 });
    return NextResponse.json({ url: meta.url });
  } catch (err) {
    if (err instanceof FetchError) return NextResponse.json({ error: err.message }, { status: err.status });
    if (err instanceof TypeError) return NextResponse.json({ error: "URL không hợp lệ" }, { status: 400 });
    console.error("[browse]", err);
    return NextResponse.json({ error: "Không phân giải được liên kết" }, { status: 502 });
  }
}
