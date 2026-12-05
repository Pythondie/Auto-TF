import CinemaHome from "../_ui/CinemaHome";
import { CinemaShell } from "../_ui/ui";
import { pageMeta } from "@/lib/seo";
import { peekTrending } from "@/lib/tmdb";
import { dbConfigured, readPublic } from "@/lib/db";
import { libraryTitles } from "../_ui/library";
import { preload } from "react-dom";
import { unstable_cache } from "next/cache";
import { after } from "next/server";
import { posterSources } from "@/lib/poster";

// 24 tua dau cua thu vien dung chung trong Vercel Data Cache (chung moi instance, lam moi sau 60 giay):
// render /cinema khong phai cho Turso (instance lanh: ket noi + truy van 200-400ms) -> HTML + poster LCP ve som.
// Admin vua them phim: client van dong bo kho day du qua /api/sync ngay sau khi hien trang.
const cachedLibrary = unstable_cache(
  async () => {
    const data = await readPublic();
    if (!data) throw new Error("thu vien chua san sang"); // loi -> khong luu cache
    return libraryTitles(data.media_items).slice(0, 24);
  },
  ["cinema-library-v1"],
  { revalidate: 60, tags: ["cinema-library"] },
);

/** Thu vien dung chung (Turso) cho lan render dau, toi da waitMs; loi / cham -> null (client tu tai qua /api/sync). */
async function peekLibrary(waitMs = 400) {
  if (!dbConfigured()) return null;
  let timer;
  const work = cachedLibrary();
  try {
    const hit = await Promise.race([work, new Promise((r) => { timer = setTimeout(() => r(null), waitMs); })]);
    // Qua han: giu function song toi khi doc xong -> Data Cache duoc lam nong cho luot sau
    if (!hit) after(() => work.catch(() => {}));
    return hit;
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
  // Poster dau tien (LCP: thu vien neu co, khong thi Thinh hanh) -> preload uu tien cao ngay trong header HTTP:
  // trinh duyet tai anh song song voi CSS / JS thay vi doi phan tich toi the <img>
  const first = posterSources((library?.length ? library[0] : trending?.results?.[0])?.poster);
  if (first.src) preload(first.src, { as: "image", fetchPriority: "high", imageSrcSet: first.srcSet, imageSizes: first.sizes });
  return (
    <CinemaShell kicker="Tộc vinhuni · Rạp phim" title="Rạp phim">
      <CinemaHome initialTrending={trending} initialLibrary={library} />
    </CinemaShell>
  );
}
