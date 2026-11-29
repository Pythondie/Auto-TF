import { notFound } from "next/navigation";
import { TMDB_ID_RE } from "@/lib/vault-schema";
import TitleView from "../_ui/TitleView";
import { CinemaShell } from "../_ui/ui";

export const metadata = { title: "Rạp phim · Tộc vinhuni" };

/** /cinema/movie-671 | /cinema/tv-1399 - chi tiet (TMDB) + danh sach tap / phan + trinh phat. */
export default async function TitlePage({ params }) {
  const { id } = await params;
  if (!TMDB_ID_RE.test(id)) notFound();
  return (
    <CinemaShell>
      <TitleView key={id} id={id} />
    </CinemaShell>
  );
}
