import { CinemaShell } from "../cinema/_ui/ui";
import DonateView from "./_ui/DonateView";
import SupportBlock from "../_components/support/SupportBlock";
import { publicDonation } from "@/lib/donation";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Quyên góp",
  description: "Ủng hộ Website của Trọng Đại bằng chuyển khoản VietQR – tự nguyện, số tiền tuỳ tâm. Mọi tiện ích vẫn miễn phí cho tất cả.",
  path: "/quyen-gop",
});
export const dynamic = "force-dynamic"; // thong tin nhan ung ho doc tu bien moi truong luc chay

export default function DonatePage() {
  return (
    <CinemaShell kicker="Website của Trọng Đại" title="Quyên góp">
      <DonateView bank={publicDonation()} />
      <SupportBlock className="mt-10 max-w-3xl" />
    </CinemaShell>
  );
}
