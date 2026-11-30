import CinemaHome from "../_ui/CinemaHome";
import { CinemaShell } from "../_ui/ui";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Rạp phim",
  description: "Thư viện phim (metadata TMDB) + trình phát vạn năng: YouTube, Google Drive, HLS, MP4/WebM/MKV.",
  path: "/cinema",
});

export default function CinemaPage() {
  return (
    <CinemaShell kicker="Tộc vinhuni · Rạp phim" title="Rạp phim">
      <CinemaHome />
    </CinemaShell>
  );
}
