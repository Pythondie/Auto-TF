import { CinemaShell } from "../cinema/_ui/ui";
import PricingView from "./_ui/PricingView";
import { pageMeta } from "@/lib/seo";
import { maxMinutes, vipDaily } from "@/lib/cloud-phone";

export const metadata = pageMeta({
  title: "Nâng cấp VIP",
  description: "Gói VIP mở Cloud Phone – máy Android 14 thật trên đám mây, điều khiển trong trình duyệt – cùng sao lưu Cloud, 1080p/4K, Tarot AI không giới hạn. Thanh toán một lần bằng VietQR, không tự gia hạn.",
  path: "/pricing",
});

export default function PricingPage() {
  // Han muc Cloud Phone theo bien moi truong -> quyen loi VIP hien dung so dang ap dung
  return (
    <CinemaShell kicker="Tộc vinhuni · Bảng giá" title="Nâng cấp VIP">
      <PricingView phone={{ daily: vipDaily(), minutes: maxMinutes() }} />
    </CinemaShell>
  );
}
