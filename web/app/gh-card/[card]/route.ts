// /gh-card/<the>-<light|dark>.svg - the SVG dong cho README GitHub profile (lib/gh-profile); /gh-card/README.md - README
// de dan vao repo Pythondie/Pythondie. Ngoai middleware (khong CSP nonce / rate limit trang): GitHub camo tai anh nay
// phia server; CDN Vercel cache 4 gio (so mau: 10 phut) nen so lan render thuc rat it.
import { siteOrigin } from "@/lib/site";
import { parseCardFile, readme, renderCard } from "@/lib/gh-profile/render";
import { ghAssets, ghConfig, ghData } from "@/lib/gh-profile/server";

export const dynamic = "force-dynamic";

// SVG khong co script; CSP chan moi thu tru style / font / anh nhung san
const SVG_CSP = "default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data:";

export async function GET(_req: Request, ctx: { params: Promise<{ card: string }> }): Promise<Response> {
  const { card } = await ctx.params;
  if (card === "README.md") {
    return new Response(readme(ghConfig, siteOrigin()), {
      headers: { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "public, max-age=600, s-maxage=3600", "X-Robots-Tag": "noindex" },
    });
  }
  const parsed = parseCardFile(card, ghConfig);
  if (!parsed) return new Response("Not found\n", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const data = await ghData();
  const svg = renderCard(parsed[0], parsed[1], ghConfig, ghAssets, data);
  if (!svg) return new Response("Not found\n", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const ttl = data.sample ? 600 : 14400;
  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": `public, max-age=${ttl}, s-maxage=${ttl}, stale-while-revalidate=86400`,
      "Content-Security-Policy": SVG_CSP,
      "X-Robots-Tag": "noindex",
    },
  });
}
