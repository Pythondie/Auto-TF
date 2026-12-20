// /ty-gia/ngay - muc luc bang ty gia theo ngay (kho lich su, cron GitHub Actions chup moi gio).
import DayHub from "../../_components/prog/DayHub";
import { daysOf } from "@/lib/seo/programmatic/daily-server";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Lịch sử tỷ giá theo ngày – USD, EUR, JPY",
  description: "Tra tỷ giá Vietcombank và giá USD tại các ngân hàng của từng ngày đã qua: mua tiền mặt, mua chuyển khoản, bán ra chốt cuối ngày và mức thay đổi so với hôm trước.",
  path: "/ty-gia/ngay",
});
export const dynamic = "force-dynamic";

export default async function Page() {
  return <DayHub kind="fx" days={await daysOf("fx")} />;
}
