"use client";

// Diem gan toast trong layout: rat nhe (chi dang ky kho toast). Giao dien (icon, hieu ung) tai rieng khi co
// toast dau tien. Vung aria-live luon co san trong DOM de trinh doc man hinh nhan thong bao dau tien.
import { useSyncExternalStore } from "react";
import { lazyModule, useLazy } from "../_lib/lazy";
import { getServerSnapshot, getSnapshot, subscribe } from "./toast";

const view = lazyModule(() => import("./ToastView"));

export default function Toaster() {
  const list = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const View = useLazy(view, list.length > 0);
  if (View) return <View list={list} />;
  return <section aria-label="Thông báo" className="pointer-events-none fixed inset-x-3 top-3 z-[90] sm:inset-x-auto sm:right-4 sm:top-4"><ol /></section>;
}
