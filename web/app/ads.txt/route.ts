// /ads.txt - khai bao nguoi ban quang cao duoc uy quyen (IAB). Chua bat AdSense (ADSENSE_CLIENT) -> 404.
import { adsTxt } from "@/lib/ads";

export const dynamic = "force-dynamic";

export function GET(): Response {
  const body = adsTxt();
  if (!body) return new Response("Not found\n", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, s-maxage=3600" } });
}
