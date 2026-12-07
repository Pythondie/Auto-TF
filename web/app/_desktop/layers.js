"use client";

// Cac lop nang cua Desktop tach khoi bundle trang chu (framer-motion chi nam o day):
//   windowLayer - cua so ung dung (keo tha, phong to, hieu ung mo / dong)
//   paletteLayer - Command Palette (Ctrl+K)
//   dockLayer    - Dock (khong co trong HTML server; tai ngay sau khi trang hydrate xong)
// Tai khi can (mo cua so / Ctrl+K) hoac prefetch khi hover / focus icon ung dung.
import { lazyModule } from "../_lib/lazy";
import { findApp } from "../_apps/registry";

export const windowLayer = lazyModule(() => import("./WindowLayer"));
export const paletteLayer = lazyModule(() => import("./CommandPalette"));
// Dock chi render phia client (sau mount) va co hieu ung truot vao -> tai rieng ngay sau hydrate
export const dockLayer = lazyModule(() => import("./Dock"));
// Huong dan nhap mon (chi lan ghe dau) - tai khi trinh duyet ranh, sau khi trang da ve xong
export const onboardingLayer = lazyModule(() => import("./Onboarding"));

const swallow = () => {};

/** Prefetch ung dung + lop cua so (hover / focus icon). An loi: lan mo that se thu lai. */
export function prefetchApp(id) {
  windowLayer.get().catch(swallow);
  findApp(id)?.component?.preload?.().catch?.(swallow);
}

/**
 * Lam nong khi trang da ranh (~3s sau load): tai san lop cua so (framer-motion) -> lan bam mo app dau tien
 * khong phai cho tai + chay ~45 KB JS (tren dien thoai khong co hover nen prefetch theo hover khong chay).
 * Mang nhanh (4G / khong ro) them app chu luc Huyen hoc. Tiet kiem du lieu / 2G-3G: bo qua.
 */
export function warmUp() {
  const c = typeof navigator !== "undefined" ? navigator.connection : null;
  if (c?.saveData || /(^|-)2g|3g/.test(c?.effectiveType || "")) return;
  windowLayer.get().catch(swallow);
  if (!c || c.effectiveType === "4g") findApp("huyenhoc")?.component?.preload?.().catch?.(swallow);
}
