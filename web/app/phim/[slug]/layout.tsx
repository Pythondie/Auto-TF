// /phim/[slug] - kiem tra TRUOC khi stream (ngoai ranh gioi Suspense cua loading.tsx) -> ma sai / phim khong ton tai
// tra dung HTTP 404. Nguon cham / loi -> van hien trang (trang tu bao loi than thien + Thu lai).
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { isSlug } from "@/lib/phim/params";
import { getDetail } from "@/lib/phim/data";

export default async function PhimDetailLayout({ children, params }: { children: ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!isSlug(slug)) notFound();
  const missing = await getDetail(slug).then(() => false, (err: { code?: string }) => err?.code === "NOT_FOUND");
  if (missing) notFound();
  return children;
}
