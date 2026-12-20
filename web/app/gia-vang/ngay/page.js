// /gia-vang/ngay - muc luc bang gia vang theo ngay (kho lich su, cron GitHub Actions chup moi gio).
import DayHub from "../../_components/prog/DayHub";
import { daysOf } from "@/lib/seo/programmatic/daily-server";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Lịch sử giá vàng theo ngày – SJC, nhẫn 999.9",
  description: "Tra giá vàng miếng SJC, nhẫn trơn 999.9, vàng nữ trang và vàng thế giới của từng ngày đã qua: giá mua vào, bán ra chốt cuối ngày và mức tăng giảm so với hôm trước.",
  path: "/gia-vang/ngay",
});
export const dynamic = "force-dynamic";

export default async function Page() {
  return <DayHub kind="gold" days={await daysOf("gold")} />;
}
