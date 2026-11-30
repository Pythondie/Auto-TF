// /cinema/[id] - kiem tra ma phim TRUOC khi stream (nam NGOAI ranh gioi Suspense cua loading.js cung cap)
// -> notFound() o day tra dung HTTP 404 (soft-404 truoc day: loading.js da gui 200 roi moi biet ma sai).
//   1. Sai dinh dang (khac movie-123 / tv-456)                       -> 404
//   2. TMDB tra 404 VA thu vien dung chung khong co tap nao cua ma do -> 404
//   TMDB cham / loi mang / chua cau hinh -> van hien trang (an toan; giao dien tu bao loi + Thu lai).
import { notFound } from "next/navigation";
import { TMDB_ID_RE } from "@/lib/vault-schema";
import { titleExists } from "@/lib/title-check";

export default async function TitleLayout({ children, params }) {
  const { id } = await params;
  if (!TMDB_ID_RE.test(id)) notFound();
  if ((await titleExists(id)) === false) notFound();
  return children;
}
