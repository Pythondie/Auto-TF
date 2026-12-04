import { summarizeCspReports } from "@/lib/csp-report";

export const dynamic = "force-dynamic";
export const maxDuration = 5;

const MAX_BYTES = 16 * 1024;
const ACCEPTED = /^application\/(csp-report|reports\+json|json)\b/i;

/**
 * Nhan bao cao vi pham CSP / Trusted Types do TRINH DUYET tu gui (report-uri + Reporting API).
 * Khong co cookie / CSRF (trinh duyet khong gan) -> route chi GHI LOG da rut gon, khong ghi DB, khong phan hoi du lieu.
 * Chong lam dung: middleware rate limit rieng (bo nho, 30/phut/IP), gioi han 16 KB, chi nhan Content-Type cua bao cao,
 * moi truong duoc cat ngan + loai query string (tranh log token trong URL).
 */
export async function POST(request) {
  const type = request.headers.get("content-type") || "";
  const length = Number(request.headers.get("content-length") || 0);
  if (!ACCEPTED.test(type) || length > MAX_BYTES) return new Response(null, { status: 204 });
  let body;
  try {
    const text = await request.text();
    if (text.length > MAX_BYTES) return new Response(null, { status: 204 });
    body = JSON.parse(text);
  } catch {
    return new Response(null, { status: 204 });
  }
  for (const line of summarizeCspReports(body)) console.warn(`[csp] ${line}`);
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
