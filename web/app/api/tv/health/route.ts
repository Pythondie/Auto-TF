import { NextResponse, type NextRequest } from "next/server";
import * as z from "zod/mini";
import { guardMutation } from "@/lib/server";
import { readJson } from "@/lib/api-guard";
import { HEALTH_MAX_URLS, HEALTH_TTL, checkHealth, probe, type Health } from "@/lib/tv/health";

export const dynamic = "force-dynamic";
export const maxDuration = 20; // 24 URL / 4 song song / 4 giay -> toi da ~24 giay ly thuyet, thuc te phan lon tra nhanh

/**
 * Kiem tra song cua luong kenh TV ma trinh duyet KHONG tu kiem duoc (CORS / mang chan).
 * Chi doc ma trang thai (HEAD, du phong GET 1 KB) - khong tai noi dung luong, khong qua server khi phat.
 * Body: { urls: string[] (<= 24) } -> { results: { [urlHash]: "ok" | "dead" | "unknown" } }
 * Cache 6 gio / URL trong bo nho instance (0 chi phi). Middleware gioi han 5 lan / phut / IP (bucket nang).
 */
const Body = z.object({ urls: z.array(z.string().check(z.maxLength(2048))).check(z.maxLength(HEALTH_MAX_URLS)) });

const MAX_CACHE = 5000;
const cache = new Map<string, { h: Health; at: number }>();

async function cachedProbe(url: string): Promise<Health> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < HEALTH_TTL * 1000) return hit.h;
  const h = await probe(url);
  cache.delete(url);
  cache.set(url, { h, at: Date.now() });
  if (cache.size > MAX_CACHE) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  return h;
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const denied: NextResponse | null = guardMutation(request);
  if (denied) return denied;
  const body = await readJson(request, Body);
  if (!body.ok) return body.response;
  const results = await checkHealth(body.data.urls, { probeFn: cachedProbe });
  return NextResponse.json({ results }, { headers: { "Cache-Control": "no-store" } });
}
