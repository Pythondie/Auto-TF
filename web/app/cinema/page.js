import CinemaHome from "./_ui/CinemaHome";
import { CinemaShell } from "./_ui/ui";

export const metadata = {
  title: "Rạp phim · Tộc vinhuni",
  description: "Thư viện phim (metadata TMDB) + trình phát vạn năng: YouTube, Google Drive, HLS, MP4/WebM/MKV.",
};

export default function CinemaPage() {
  return (
    <CinemaShell kicker="Tộc vinhuni · Rạp phim" title="Rạp phim">
      <CinemaHome />
    </CinemaShell>
  );
}
