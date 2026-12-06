"use client";

// Trinh phat tai theo yeu cau: UniversalPlayer (~1.100 dong + framer-motion + bo nap hls.js) KHONG nam trong JS
// ban dau cua /cinema -> trang (poster LCP) tai nhanh hon, it chiem luong chinh khi hydrate. Khung den cung kich
// thuoc giu cho truoc (khong nhay layout); chuot / ngon tay luot gan -> tai truoc.
import { lazyModule, useLazy } from "../_lib/lazy";

export const playerModule = lazyModule(() => import("./UniversalPlayer"));
export const prefetchPlayer = () => { playerModule.get().catch(() => {}); };

const FRAME = "relative isolate aspect-video w-full overflow-hidden rounded-2xl border border-white/10 bg-black";

export default function LazyPlayer({ className = "", ...props }) {
  const Player = useLazy(playerModule, true);
  if (!Player) return <div aria-busy="true" aria-label="Đang tải trình phát" className={`${FRAME} ui-skel ${className}`} />;
  return <Player className={className} {...props} />;
}
