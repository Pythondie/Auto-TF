import Link from "next/link";
import { Palette } from "lucide-react";
import { CinemaShell } from "../../cinema/_ui/ui";
import { buttonClass } from "../../_ui/Button";
import { accessFromCookies } from "@/lib/members";
import ThemeCustomizer from "./_ui/ThemeCustomizer";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({ title: "Tuỳ biến giao diện", description: "Tuỳ biến kính, màu và ánh sáng cho giao diện Website của Trọng Đại.", path: "/settings/theme", index: false });
export const dynamic = "force-dynamic";

/** /settings/theme - moi nguoi: chon mau kinh / vien / anh sang. Thanh vien da duyet luu theo tai khoan (Turso), con lai luu tren trinh duyet. */
export default async function ThemeSettingsPage() {
  const access = await accessFromCookies();
  const cloud = access.role === "user" && access.approved;
  return (
    <CinemaShell kicker="Website của Trọng Đại · Cài đặt" title="Tuỳ biến giao diện">
      {/* Dieu huong nhanh: 5 theme co san (Pha Le / Tro Tan / Huyet Nguyet / Bang Gia / Co Tu) nam o Hệ thống tren Desktop */}
      <nav aria-label="Điều hướng nhanh" className="mb-6 flex flex-wrap items-center gap-3 text-sm text-stone-400">
        <Link href="/?app=system&section=theme" prefetch={false} data-testid="theme-switcher-link" className={buttonClass({ variant: "secondary", size: "sm" })}>
          <Palette className="size-4" aria-hidden="true" /> Mở bộ chuyển theme
        </Link>
        <span>Đổi nhanh 4 phong cách có sẵn · phím tắt <kbd className="rounded border border-white/15 px-1.5 font-mono text-xs text-stone-300">Ctrl</kbd> + <kbd className="rounded border border-white/15 px-1.5 font-mono text-xs text-stone-300">Shift</kbd> + <kbd className="rounded border border-white/15 px-1.5 font-mono text-xs text-stone-300">T</kbd></span>
      </nav>
      <ThemeCustomizer initial={cloud ? access.user?.theme_config || null : null} cloud={cloud} />
    </CinemaShell>
  );
}
