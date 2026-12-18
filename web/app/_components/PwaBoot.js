"use client";

// Dang ky service worker + bat su kien cai dat PWA o MOI route (truoc day chi o sanh).
// Khong gap: tai module pwa rieng khi trinh duyet ranh -> khong anh huong LCP / bundle trang dau.
import { useEffect } from "react";
import { watchBfcache } from "../_lib/bfcache";

export default function PwaBoot() {
  // bfcache: trang khoi phuc sau khi da dang xuat (o tab / trang khac) -> tai lai, khong hien du lieu cu
  useEffect(() => watchBfcache(), []);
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
