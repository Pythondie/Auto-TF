"use client";

// "Che do stream": khi dang xem may ao (Cloud Android) - nhuong GPU / CPU cho trinh xem VNC trong iframe.
//  - Nen vu tru (WebGL ~30 khung/giay toan man hinh) dung lai o 1 khung tinh.
//  - Kinh khuc xa SVG cua Dock (bo loc dat nhat) tat tam -> con blur thuong.
//  - <html class="stream-mode"> de CSS / thanh phan khac biet (neu can tiet kiem them).
// Dem so nguoi giu (nhieu may cung luc): chi tat khi nha het.
import { useSyncExternalStore } from "react";

let holds = 0;
const subs = new Set();

function apply() {
  if (typeof document !== "undefined") document.documentElement.classList.toggle("stream-mode", holds > 0);
  subs.forEach((fn) => fn());
}

export const streaming = () => holds > 0;

/** Bat che do stream; tra ham nha (goi nhieu lan van an toan). */
export function holdStream() {
  holds++;
  if (holds === 1) apply();
  let done = false;
  return () => {
    if (done) return;
    done = true;
    holds = Math.max(0, holds - 1);
    if (holds === 0) apply();
  };
}

export function onStreamChange(fn) {
  subs.add(fn);
  return () => subs.delete(fn);
}

/** React: true khi dang co may ao hien man hinh. */
export function useStreaming() {
  return useSyncExternalStore(onStreamChange, streaming, () => false);
}
