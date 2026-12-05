import CinemaHome from "../_ui/CinemaHome";
import { CinemaShell } from "../_ui/ui";
import { pageMeta } from "@/lib/seo";
import { peekTrending } from "@/lib/tmdb";
import { dbConfigured, readPublic } from "@/lib/db";
import { libraryTitles } from "../_ui/library";

/** Thu vien dung chung (Turso) cho lan render dau, toi da waitMs; loi / cham -> null (client tu tai qua /api/sync). */
async function peekLibrary(waitMs = 400) {
  if (!dbConfigured()) return null;
  let timer;
  try {
    const data = await Promise.race([readPublic(), new Promise((r) => { timer = setTimeout(() => r(null), waitMs); })]);
    return data ? libraryTitles(data.media_items).slice(0, 24) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export const metadata = pageMeta({
  title: "Rạp phim",
  description: "Thư viện phim (metadata TMDB) + trình phát vạn năng: YouTube, Google Drive, HLS, MP4/WebM/MKV.",
  path: "/cinema",
});

export default async function CinemaPage({ searchParams }) {
  // Chi render san "Thinh hanh" khi mo /cinema tron (khong ?q= / ?type=) - truong hop pho bien nhat va la trang do Lighthouse
  const sp = await searchParams;
  const plain = !sp?.q && !sp?.type;
  // Song song: Thinh hanh (TMDB, Data Cache) + Thu vien (Turso) -> poster LCP nam san trong HTML
  const [trending, library] = await Promise.all([plain ? peekTrending(500) : null, peekLibrary(400)]);
  return (
    <CinemaShell kicker="Tộc vinhuni · Rạp phim" title="Rạp phim">
      <CinemaHome initialTrending={trending} initialLibrary={library} />
    </CinemaShell>
  );
}
