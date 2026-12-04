"use client";

// Bat / tat hinh nen vu tru theo tuy chon nguoi dung + theme. Code WebGL (SpaceBackground) tach chunk rieng,
// chi tai khi trang da ranh (requestIdleCallback) -> khong anh huong LCP / TBT. Loi WebGL -> giu nen CSS cu.
// Khi canvas da ve: <html data-wallpaper="space"> -> CSS an cac lop nen gradient ben duoi (do ton GPU).
import { useCallback, useEffect, useState } from "react";
import { useTheme } from "../_theme/ThemeProvider";
import { lazyModule, useLazy } from "../_lib/lazy";
import { SPACE_THEMES, useWallpaperPrefs } from "../_lib/wallpaper";

const spaceLayer = lazyModule(() => import("./SpaceBackground"));

export default function SpaceWallpaper() {
  const { theme } = useTheme();
  const { space } = useWallpaperPrefs();
  const [idle, setIdle] = useState(false);
  const [failed, setFailed] = useState(false);
  const want = space && SPACE_THEMES.has(theme) && !failed;

  useEffect(() => {
    if (!want || idle) return undefined;
    const ric = window.requestIdleCallback || ((cb) => setTimeout(cb, 600));
    const cancel = window.cancelIdleCallback || clearTimeout;
    const id = ric(() => setIdle(true), { timeout: 2500 });
    return () => cancel(id);
  }, [want, idle]);

  const Space = useLazy(spaceLayer, want && idle);
  const on = Boolean(want && Space);

  useEffect(() => {
    const root = document.documentElement;
    if (!on) { delete root.dataset.wallpaper; return undefined; }
    // doi canvas fade-in mot chut roi moi an nen cu (tranh nhay den)
    const t = setTimeout(() => { root.dataset.wallpaper = "space"; }, 1100);
    return () => { clearTimeout(t); delete root.dataset.wallpaper; };
  }, [on]);

  const onFail = useCallback(() => setFailed(true), []);
  return on ? <Space theme={theme} onFail={onFail} /> : null;
}
