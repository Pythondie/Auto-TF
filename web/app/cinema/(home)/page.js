import CinemaHome from "../_ui/CinemaHome";
import { CinemaShell } from "../_ui/ui";
import { pageMeta } from "@/lib/seo";
import { peekTrending } from "@/lib/tmdb";

export const metadata = pageMeta({
  title: "Rạp phim",
  description: "Thư viện phim (metadata TMDB) + trình phát vạn năng: YouTube, Google Drive, HLS, MP4/WebM/MKV.",
  path: "/cinema",
});

export default async function CinemaPage({ searchParams }) {
  // Chi render san "Thinh hanh" khi mo /cinema tron (khong ?q= / ?type=) - truong hop pho bien nhat va la trang do Lighthouse
  const sp = await searchParams;
  const plain = !sp?.q && !sp?.type;
  const trending = plain ? await peekTrending(500) : null;
  return (
    <CinemaShell kicker="Tộc vinhuni · Rạp phim" title="Rạp phim">
      <CinemaHome initialTrending={trending} />
    </CinemaShell>
  );
}
