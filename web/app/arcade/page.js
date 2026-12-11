import { CinemaShell } from "../cinema/_ui/ui";
import ArcadeView from "./_ui/ArcadeView";
import ArcadeSystems from "./_ui/ArcadeSystems";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Trạm Game cổ điển",
  description: "Chơi game NES, SNES, Game Boy, GBA, Mega Drive… ngay trên trình duyệt bằng ROM của chính bạn.",
  path: "/arcade",
});

/** /arcade - mo cho moi nguoi (ROM chay tren may nguoi choi, khong tai len server). */
export default function ArcadePage() {
  return (
    <CinemaShell kicker="Website của Trọng Đại" title="Trạm Game cổ điển">
      <ArcadeView />
      <ArcadeSystems />
    </CinemaShell>
  );
}
