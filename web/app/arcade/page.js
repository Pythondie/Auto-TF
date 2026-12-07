import { CinemaShell } from "../cinema/_ui/ui";
import VipLock from "../_components/VipLock";
import { accessFromCookies } from "@/lib/members";
import ArcadeView, { ArcadeTeaser } from "./_ui/ArcadeView";
import ArcadeSystems from "./_ui/ArcadeSystems";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Trạm Game cổ điển",
  description: "Chơi game NES, SNES, Game Boy, GBA, Mega Drive… ngay trên trình duyệt bằng ROM của chính bạn – đặc quyền VIP.",
  path: "/arcade",
});
export const dynamic = "force-dynamic";

/** /arcade - VIP / admin choi duoc (kiem tra tu server); khach / thanh vien thuong thay man hinh khoa. */
export default async function ArcadePage() {
  const access = await accessFromCookies();
  const allowed = access.role === "vip" || access.role === "admin";
  return (
    <CinemaShell kicker="Website của Trọng Đại · Đặc quyền VIP" title="Trạm Game cổ điển">
      {allowed ? (
        <ArcadeView />
      ) : (
        <>
          <VipLock
            role={access.role}
            title="Trạm Game cổ điển"
            description="Mở ROM của chính bạn và chơi ngay trên trình duyệt – NES, SNES, Game Boy, GBA, Nintendo DS, N64, Mega Drive và nhiều hệ máy khác."
            perks={["13 hệ máy, hỗ trợ tay cầm", "Không giới hạn thời gian chơi", "ROM chạy trên máy bạn – không tải lên máy chủ"]}
          >
            <ArcadeTeaser />
          </VipLock>
          <ArcadeSystems />
        </>
      )}
    </CinemaShell>
  );
}
