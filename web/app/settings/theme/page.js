import Link from "next/link";
import { Palette } from "lucide-react";
import { CinemaShell } from "../../cinema/_ui/ui";
import { buttonClass } from "../../_ui/Button";
import VipLock from "../../_components/VipLock";
import { accessFromCookies } from "@/lib/members";
import ThemeCustomizer, { ThemePreview } from "./_ui/ThemeCustomizer";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({ title: "Tuỳ biến giao diện", description: "Tuỳ biến kính, màu và ánh sáng cho giao diện Website của Trọng Đại (VIP).", path: "/settings/theme", index: false });
export const dynamic = "force-dynamic";

/** /settings/theme - chi VIP: chon mau kinh / vien / anh sang, luu users.theme_config (Turso). Quyen kiem tra tu server. */
export default async function ThemeSettingsPage() {
  const access = await accessFromCookies();
  const allowed = access.role === "vip" || access.role === "admin";
  return (
    <CinemaShell kicker="Website của Trọng Đại · Cài đặt" title="Tuỳ biến giao diện">
      {/* Dieu huong nhanh: 5 theme co san (Pha Le / Tro Tan / Huyet Nguyet / Bang Gia / Co Tu) nam o Hệ thống tren Desktop */}
      <nav aria-label="Điều hướng nhanh" className="mb-6 flex flex-wrap items-center gap-3 text-sm text-stone-400">
        <Link href="/?app=system&section=theme" prefetch={false} data-testid="theme-switcher-link" className={buttonClass({ variant: "secondary", size: "sm" })}>
          <Palette className="size-4" aria-hidden="true" /> Mở bộ chuyển theme
        </Link>
        <span>Đổi nhanh 4 phong cách có sẵn · phím tắt <kbd className="rounded border border-white/15 px-1.5 font-mono text-xs text-stone-300">Ctrl</kbd> + <kbd className="rounded border border-white/15 px-1.5 font-mono text-xs text-stone-300">Shift</kbd> + <kbd className="rounded border border-white/15 px-1.5 font-mono text-xs text-stone-300">T</kbd></span>
      </nav>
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
