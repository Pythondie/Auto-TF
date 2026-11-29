import { NextResponse } from "next/server";
import { FetchError, frameable, safeFetch } from "@/lib/fetcher";
import { extractArticle, extractText } from "@/lib/reader";
import { guardRead, isAuthenticated } from "@/lib/server";
import { siteOrigin } from "@/lib/site";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// Ten mien rut gon duoc phep phan giai (Short Feed: link TikTok dang vm.tiktok.com/...)
const RESOLVE_HOSTS = new Set(["vm.tiktok.com", "vt.tiktok.com", "www.tiktok.com", "tiktok.com", "youtu.be"]);

/**
 * Trinh duyet ao (chi admin da dang nhap - tranh thanh open proxy):
 *   ?mode=auto&url=...     1 request: nhung duoc -> { frameable: true }, khong -> noi dung che do doc
 *   ?mode=probe&url=...    trang co nhung iframe duoc khong
 *   ?mode=read&url=...     che do doc: trich noi dung chinh thanh JSON
 *   ?mode=resolve&url=...  theo redirect cua link rut gon -> URL cuoi
 */
export async function GET(request) {
  const denied = guardRead(request);
  if (denied) return denied;
  if (!isAuthenticated(request)) return NextResponse.json({ error: "Đăng nhập để dùng chế độ proxy / đọc" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("mode") || "read";
  const target = searchParams.get("url") || "";
  if (target.length > 2048) return NextResponse.json({ error: "URL quá dài" }, { status: 414 });

  try {
    if (mode === "probe") {
      const meta = await safeFetch(target, { body: false });
      const f = frameable(meta, siteOrigin());
      return NextResponse.json({ url: meta.url, frameable: f.ok, reason: f.reason, status: meta.status });
    }
    if (mode === "resolve") {
      const host = new URL(target).hostname.toLowerCase();
      if (!RESOLVE_HOSTS.has(host)) return NextResponse.json({ error: "Tên miền không hỗ trợ phân giải" }, { status: 400 });
      const meta = await safeFetch(target, { body: false });
      return NextResponse.json({ url: meta.url });
    }
    if (mode === "auto") {
      // Tiet kiem rate limit (20 req/phut): kiem tra iframe + trich noi dung trong cung 1 lan tai
      const page = await safeFetch(target);
      const f = frameable(page, siteOrigin());
      if (f.ok) return NextResponse.json({ url: page.url, frameable: true, status: page.status });
      const article = /text\/plain/i.test(page.contentType)
        ? extractText(page.text, page.url)
        : extractArticle(page.text, page.url);
      return NextResponse.json({ url: page.url, frameable: false, reason: f.reason, status: page.status, ...article });
    }
    if (mode === "read") {
      const page = await safeFetch(target);
      const article = /text\/plain/i.test(page.contentType)
        ? extractText(page.text, page.url)
        : extractArticle(page.text, page.url);
      return NextResponse.json({ url: page.url, status: page.status, ...article });
    }
    return NextResponse.json({ error: "mode không hợp lệ" }, { status: 400 });
  } catch (err) {
    if (err instanceof FetchError) return NextResponse.json({ error: err.message }, { status: err.status });
    if (err instanceof TypeError) return NextResponse.json({ error: "URL không hợp lệ" }, { status: 400 });
    console.error("[browse]", err);
    return NextResponse.json({ error: "Không đọc được trang này" }, { status: 502 });
  }
}
