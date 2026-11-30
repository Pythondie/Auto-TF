import { CinemaShell } from "../../cinema/_ui/ui";
import VipLock from "../../_components/VipLock";
import { accessFromCookies } from "@/lib/members";
import ThemeCustomizer, { ThemePreview } from "./_ui/ThemeCustomizer";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({ title: "Tuỳ biến giao diện", description: "Tuỳ biến kính, màu và ánh sáng cho giao diện Tộc vinhuni (VIP).", path: "/settings/theme", index: false });
export const dynamic = "force-dynamic";

/** /settings/theme - chi VIP: chon mau kinh / vien / anh sang, luu users.theme_config (Turso). Quyen kiem tra tu server. */
export default async function ThemeSettingsPage() {
  const access = await accessFromCookies();
  const allowed = access.role === "vip" || access.role === "admin";
  return (
    <CinemaShell kicker="Tộc vinhuni · Cài đặt" title="Tuỳ biến giao diện">
      {allowed ? (
        <ThemeCustomizer initial={access.user?.theme_config || null} canSave={access.role === "vip"} />
      ) : (
        <VipLock
          role={access.role}
          title="Tự tay phối màu giao diện"
          description="Chọn màu nền kính, viền kính và ánh sáng – áp dụng ngay trên toàn bộ trang, lưu vào tài khoản và dùng lại trên mọi thiết bị."
          perks={["6 bảng màu dựng sẵn + tự chọn màu", "Xem trước theo thời gian thực", "Đồng bộ qua Cloud (Turso)"]}
        >
          <ThemePreview />
        </VipLock>
      )}
    </CinemaShell>
  );
}
