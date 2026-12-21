// /gh-card - trang xem truoc README GitHub profile o ca giao dien toi va sang, dung be rong README cua GitHub (~830 px).
// HTML tinh, khong script (ngoai middleware nen tu dat CSP rieng).
import { readme } from "@/lib/gh-profile/render";
import { ghConfig } from "@/lib/gh-profile/server";

export const dynamic = "force-dynamic";

const CSP = "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

export function GET(): Response {
  // README dung URL tuyet doi; xem truoc dung URL cung goc va ep tung che do (khong phu thuoc prefers-color-scheme)
  const md = readme(ghConfig, "");
  // Bo dong chu thich dau README (loc theo dong, khong regex tren HTML) + bo <source> de ep che do
  const body = md.split("\n").filter((l) => !l.startsWith("<!--")).join("\n");
  const pane = (theme: "dark" | "light") => body
    .replace(/<source media="\(prefers-color-scheme: dark\)" srcset="[^"]*">/g, "")
    .replace(/-light\.svg/g, `-${theme}.svg`)
    .replace(/\n\n/g, "<br>");
  const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>GitHub profile - xem truoc</title><style>
body{margin:0;font:14px/1.5 system-ui,sans-serif;background:#888}
header{padding:12px 20px;background:#111;color:#eee}header a{color:#ff8a8e}
.wrap{display:flex;flex-wrap:wrap;gap:20px;padding:20px;justify-content:center}
.pane{width:830px;max-width:100%;padding:24px 16px;border-radius:8px;box-sizing:border-box}
.dark{background:#0d1117}.light{background:#fff}
.pane img{max-width:100%;vertical-align:top}.pane a{text-decoration:none}
.pane div{line-height:0}.pane br{display:block;content:"";margin-top:8px}
</style></head><body><header>Xem trước README GitHub profile · <a href="/gh-card/README.md">README.md</a> (dán vào repo ${ghConfig.username}/${ghConfig.username})</header>
<div class="wrap"><section class="pane dark">${pane("dark")}</section><section class="pane light">${pane("light")}</section></div></body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": CSP, "Cache-Control": "public, max-age=300", "X-Robots-Tag": "noindex" } });
}
