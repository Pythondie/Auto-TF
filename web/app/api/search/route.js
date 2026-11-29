import { NextResponse } from "next/server";
import { FetchError, safeFetch } from "@/lib/fetcher";
import { guardRead, isAuthenticated } from "@/lib/server";

export const dynamic = "force-dynamic";
export const maxDuration = 10;

const NO_STORE = { "Cache-Control": "no-store" };

function flatten(topics, out = []) {
  for (const t of topics || []) {
    if (Array.isArray(t.Topics)) flatten(t.Topics, out);
    else if (t.FirstURL && t.Text) out.push({ text: t.Text.slice(0, 300), url: t.FirstURL });
  }
  return out;
}

/**
 * Tim nhanh qua DuckDuckGo Instant Answer API (JSON nho, cache CDN 1 gio).
 * Wikipedia duoc goi THANG tu trinh duyet (CORS origin=*) - khong qua server.
 */
export async function GET(request) {
  const denied = guardRead(request);
  if (denied) return denied;
  if (!isAuthenticated(request)) return NextResponse.json({ error: "Đăng nhập để tìm qua DuckDuckGo" }, { status: 401, headers: NO_STORE });

  const q = (new URL(request.url).searchParams.get("q") || "").trim();
  if (!q || q.length > 200) return NextResponse.json({ error: "Từ khóa không hợp lệ" }, { status: 400, headers: NO_STORE });

  const api = `https://api.duckduckgo.com/?${new URLSearchParams({ q, format: "json", no_html: "1", skip_disambig: "1", no_redirect: "1", t: "tocvinhuni" })}`;
  try {
    const res = await safeFetch(api, { timeoutMs: 5_000, maxBytes: 512 * 1024, json: true });
    const d = JSON.parse(res.text || "{}");
    const result = {
      query: q,
      heading: d.Heading || "",
      abstract: d.AbstractText || "",
      abstractUrl: d.AbstractURL || "",
      source: d.AbstractSource || "",
      answer: typeof d.Answer === "string" ? d.Answer : "",
      definition: d.Definition || "",
      definitionUrl: d.DefinitionURL || "",
      related: [...(d.Results || []).map((r) => ({ text: r.Text, url: r.FirstURL })), ...flatten(d.RelatedTopics)]
        .filter((r) => /^https:\/\//.test(r.url || ""))
        .slice(0, 12),
    };
    return NextResponse.json(result, { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } });
  } catch (err) {
    const status = err instanceof FetchError ? err.status : 502;
    return NextResponse.json({ error: err instanceof FetchError ? err.message : "DuckDuckGo không phản hồi" }, { status, headers: NO_STORE });
  }
}
