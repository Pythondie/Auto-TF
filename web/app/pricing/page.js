import { CinemaShell } from "../cinema/_ui/ui";
import PricingView from "./_ui/PricingView";
import { pageMeta } from "@/lib/seo";
import { maxMinutes, vipDaily } from "@/lib/cloud-phone";

export const metadata = pageMeta({
  title: "Nâng cấp VIP",
  description: "Gói VIP: lượt AI không giới hạn (Tarot, Kinh Dịch, giải mộng, hợp tuổi, AI viết…), sao lưu Cloud, 1080p/4K và Cloud Phone – máy Android 14 thật trên đám mây. Thanh toán một lần bằng VietQR, không tự gia hạn.",
  path: "/pricing",
});

export default function PricingPage() {
  // Han muc Cloud Phone theo bien moi truong -> quyen loi VIP hien dung so dang ap dung
  return (
    <CinemaShell kicker="Website của Trọng Đại · Bảng giá" title="Nâng cấp VIP">
      <PricingView phone={{ daily: vipDaily(), minutes: maxMinutes() }} />
    </CinemaShell>
  );
}
