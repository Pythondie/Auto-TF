"use client";

import { useEffect } from "react";

/**
 * Ap theme VIP (neu co) tu ban sao goi trong localStorage ngay sau khi trang hydrate. Khong render gi.
 * plan.js tai rieng (khong nam trong bundle trang dau - chi VIP moi can).
 * Bat nen dong (<html data-ambient>) khi trang da tai xong + 2,5 giay (globals.css dung yen truoc do).
 */
export default function ThemeBoot() {
  useEffect(() => {
    import("../_lib/plan").then((m) => m.bootPlan()).catch(() => {});
  }, []);
  useEffect(() => {
    let timer = 0;
    const on = () => { timer = setTimeout(() => { document.documentElement.dataset.ambient = "1"; }, 2500); };
    if (document.readyState === "complete") on();
    else window.addEventListener("load", on, { once: true });
    return () => { window.removeEventListener("load", on); clearTimeout(timer); };
  }, []);
  return null;
}
