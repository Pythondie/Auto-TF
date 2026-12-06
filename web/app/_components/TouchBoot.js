"use client";

// Vat ly cham toan site (_lib/pressPhysics): nut lun theo luc an + lo xo nay, rung phan hoi.
// Tai rieng khi trinh duyet ranh -> khong nam trong bundle trang dau, khong anh huong LCP.
import { useEffect } from "react";

export default function TouchBoot() {
  useEffect(() => {
    let off = () => {};
    let dead = false;
    const run = () => import("../_lib/pressPhysics").then((m) => { if (!dead) off = m.installPressPhysics(); }).catch(() => {});
    const id = window.requestIdleCallback ? window.requestIdleCallback(run, { timeout: 1200 }) : setTimeout(run, 300);
    return () => {
      dead = true;
      off();
      if (window.cancelIdleCallback) window.cancelIdleCallback(id);
      clearTimeout(id);
    };
  }, []);
  return null;
}
