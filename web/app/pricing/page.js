import { CinemaShell } from "../cinema/_ui/ui";
import PricingView from "./_ui/PricingView";

export const metadata = {
  title: "Nâng cấp VIP · Tộc vinhuni",
  description: "Gói Khách miễn phí và VIP: sao lưu Cloud, lưu nhiều phim / bookmark hơn, theme Hoàng kim, không banner. Thanh toán bằng chuyển khoản VietQR.",
};

export default function PricingPage() {
  return (
    <CinemaShell kicker="Tộc vinhuni · Bảng giá" title="Nâng cấp VIP">
      <PricingView />
    </CinemaShell>
  );
}
