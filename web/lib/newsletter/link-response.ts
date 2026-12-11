// Tra loi cho link trong tin / thu (xac nhan, huy): thanh cong -> 303 ve /nhan-tin?trang-thai=...; token sai -> 404
// trang HTML tinh (khong script) de nguoi bam link tu email doc duoc.
import { NextResponse } from "next/server";

const NO_STORE = { "Cache-Control": "no-store" };

export function linkOk(request: Request, state: string): Response {
  return NextResponse.redirect(new URL(`/nhan-tin?trang-thai=${state}`, request.url), { status: 303, headers: NO_STORE });
}

export function linkNotFound(message: string): Response {
  const html = `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Link không hợp lệ</title><body><h1>Link không hợp lệ</h1><p>${message}</p><p><a href="/nhan-tin">Về trang nhận bản tin</a></p></body></html>`;
  return new Response(html, {
    status: 404,
    headers: { ...NO_STORE, "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
  });
}

export function linkUnavailable(): Response {
  return NextResponse.json({ ok: false, error: "Tạm thời chưa xử lý được, vui lòng thử lại sau." }, { status: 503, headers: NO_STORE });
}
