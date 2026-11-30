"use client";

import { useEffect } from "react";

/**
 * Ap theme VIP (neu co) tu ban sao goi trong localStorage ngay sau khi trang hydrate. Khong render gi.
 * plan.js tai rieng (khong nam trong bundle trang dau - chi VIP moi can).
 */
export default function ThemeBoot() {
  useEffect(() => {
    import("../_lib/plan").then((m) => m.bootPlan()).catch(() => {});
  }, []);
  return null;
}
