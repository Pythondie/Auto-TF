// Anh chia se 1200x630 rieng cho tung tien ich: /og/gia-vang, /og/ngay-tot, /og/que-sang, /og/tarot, /og/ai-viet.
// Route thuong (khong dung quy uoc file opengraph-image: Next bo qua anh do khi trang tu khai bao openGraph.images).
// Sinh 1 lan luc build (force-static), khong dich vu ngoai; tien ich la -> 404.
import { UTILITY_OG, utilityOgImage } from "@/lib/seo/utility-og";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(UTILITY_OG).map((p) => ({ "tien-ich": p.slice(1) }));
}

export async function GET(_request, { params }) {
  const p = await params;
  const path = `/${String(p["tien-ich"] || "")}`;
  if (!UTILITY_OG[path]) return new Response("Not found", { status: 404 });
  return utilityOgImage(path);
}
