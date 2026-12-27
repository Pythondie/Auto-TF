"use client";
// Gan do luong vao moi trang (layout goc): luot vao (nguon), xem trang, tien ich dang dung. Desktop dong bo URL khi mo /
// doi tab cua so (P0-3) -> usePathname / useSearchParams doi theo -> moi lan vao tien ich duoc dem 1 lan (bo lap lien tiep).
import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { pvPath, utilityOf } from "@/lib/metrics";
import { track, trackVisit } from "@/app/_lib/track";

export default function TrackBoot() {
  const pathname = usePathname();
  const search = useSearchParams();
  const last = useRef({ pv: null, use: null });
  const qs = search?.toString() || "";

  useEffect(() => { trackVisit(); }, []);
  useEffect(() => {
    const pv = pvPath(pathname);
    if (pv && pv !== last.current.pv) { last.current.pv = pv; track("pv", pv); }
    const use = utilityOf(pathname, qs);
    if (use !== last.current.use) {
      last.current.use = use;
      if (use) track("use", use);
    }
  }, [pathname, qs]);
  return null;
}
