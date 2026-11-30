import { CinemaShell } from "../cinema/_ui/ui";
import PricingView from "./_ui/PricingView";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Nâng cấp VIP",
  description: "Gói Khách miễn phí và VIP: sao lưu Cloud, lưu nhiều phim / bookmark hơn, theme Hoàng kim, không banner. Thanh toán bằng chuyển khoản VietQR.",
  path: "/pricing",
});

export default function PricingPage() {
  return (
    <CinemaShell kicker="Tộc vinhuni · Bảng giá" title="Nâng cấp VIP">
      <PricingView />
    </CinemaShell>
  );
}
