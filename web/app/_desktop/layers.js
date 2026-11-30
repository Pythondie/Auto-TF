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
