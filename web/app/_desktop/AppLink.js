"use client";

// Deep link giu dinh dang cu (/?app=<id>&tab=<tab>) -> HTML co lien ket that (khong JS / mo tab moi van dung);
// bam thuong thi mo cua so ngay tren Sanh, khong tai lai trang. Dung chung: HomeScreen + HomeStory.
import Link from "next/link";

export const deepLink = (q) => `/?app=${q.app}${q.tab ? `&tab=${q.tab}` : ""}`;

export default function AppLink({ q, onOpen, onPrefetch, className, children, testId }) {
  const click = (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onOpen(q);
  };
  return (
    <Link href={deepLink(q)} prefetch={false} scroll={false} onClick={click} onPointerEnter={() => onPrefetch(q.app)} onFocus={() => onPrefetch(q.app)}
      data-testid={testId} className={className}>
      {children}
    </Link>
  );
}
