"use client";

// Dang ky service worker + bat su kien cai dat PWA o MOI route (truoc day chi o sanh).
// Khong gap: tai module pwa rieng khi trinh duyet ranh -> khong anh huong LCP / bundle trang dau.
import { useEffect } from "react";

export default function PwaBoot() {
  useEffect(() => {
    const run = () => import("../_lib/pwa").then((m) => m.initPwa()).catch(() => {});
    const id = window.requestIdleCallback ? window.requestIdleCallback(run, { timeout: 4000 }) : setTimeout(run, 1500);
    return () => {
      if (window.cancelIdleCallback) window.cancelIdleCallback(id);
      clearTimeout(id);
    };
  }, []);
  return null;
}
