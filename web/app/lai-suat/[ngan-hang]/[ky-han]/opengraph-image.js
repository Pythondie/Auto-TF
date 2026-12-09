// Anh Open Graph 1200x630 sinh tu du lieu that cua trang (/lai-suat/[ngan-hang]/[ky-han]) - route opengraph-image cua Next (khong dich vu ngoai).
import { ogImage, OG_SIZE } from "@/lib/seo/programmatic/og";
import { loadPage } from "@/lib/seo/programmatic/server";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "Bảng số liệu hôm nay";

export default async function Image({ params }) {
  const p = await params;
  return ogImage(await loadPage(`/lai-suat/${String(p["ngan-hang"]).toLowerCase()}/${String(p["ky-han"]).toLowerCase()}`));
}
