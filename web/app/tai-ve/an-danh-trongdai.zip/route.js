// /tai-ve/an-danh-trongdai.zip - tien ich trinh duyet "Ẩn danh" (ma nguon: web/extension/an-danh).
// force-static: dong goi 1 lan LUC BUILD -> file tinh tren CDN (khong ton Vercel function, khong goi gi luc chay).
import { buildExtension, ZIP_NAME } from "@/lib/extension-pack";
import { SITE_URL } from "@/lib/seo";

export const dynamic = "force-static";

export function GET() {
  const pack = buildExtension(process.cwd(), `${SITE_URL}/an-danh`);
  return new Response(pack.zip, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${ZIP_NAME}"`,
      "Cache-Control": "public, max-age=0, must-revalidate",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
