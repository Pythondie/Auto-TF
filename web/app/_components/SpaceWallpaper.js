"use client";

// Hinh nen phia sau giao dien theo tuy chon nguoi dung + theme:
//   - anh toi gian 4K (mac dinh "Ngau nhien": moi phien 1 anh) -> ImageBackground (canvas 2D, rat nhe)
//   - "Trai Dat" -> SpaceBackground (WebGL)
// Ca hai tach chunk rieng, chi tai khi trang da ranh (requestIdleCallback) -> khong anh huong LCP / TBT.
// Anh loi (mang / nguon anh) -> chuyen sang Trai Dat; WebGL loi -> giu nen CSS cu.
// Khi hinh nen da ve: <html data-wallpaper="space"> -> CSS an cac lop nen gradient ben duoi (do ton GPU).
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTheme } from "../_theme/ThemeProvider";
import { lazyModule, useLazy } from "../_lib/lazy";
import { SPACE_THEMES, useWallpaperPrefs } from "../_lib/wallpaper";
import { pickRandom, wallpaperById } from "@/lib/wallpapers";

const spaceLayer = lazyModule(() => import("./SpaceBackground"));
const imageLayer = lazyModule(() => import("./ImageBackground"));

const SESSION_KEY = "tocvinhuni:wallpaper.session";
const LAST_KEY = "tocvinhuni:wallpaper.last";

/** "Ngau nhien": giu nguyen 1 anh trong ca phien (chuyen trang khong doi anh), phien moi -> anh khac lan truoc. */
function sessionPick() {
  try {
    const cur = wallpaperById(sessionStorage.getItem(SESSION_KEY));
    if (cur) return cur;
    const next = pickRandom(localStorage.getItem(LAST_KEY));
    sessionStorage.setItem(SESSION_KEY, next.id);
    localStorage.setItem(LAST_KEY, next.id);
    return next;
  } catch {
    return pickRandom(null);
  }
}

export default function SpaceWallpaper() {
  const { theme } = useTheme();
  const { bg, mono } = useWallpaperPrefs();
  const [idle, setIdle] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [spaceFailed, setSpaceFailed] = useState(false);
  const allowed = SPACE_THEMES.has(theme) && bg !== "none";

  const image = useMemo(() => {
    if (!allowed || !idle || bg === "earth" || imageFailed) return null;
    return bg === "random" ? sessionPick() : wallpaperById(bg);
  }, [allowed, idle, bg, imageFailed]);

  const wantImage = Boolean(image);
  const wantSpace = allowed && idle && !wantImage && !spaceFailed && (bg === "earth" || imageFailed);

  useEffect(() => {
    if (!allowed || idle) return undefined;
    const ric = window.requestIdleCallback || ((cb) => setTimeout(cb, 600));
    const cancel = window.cancelIdleCallback || clearTimeout;
    const id = ric(() => setIdle(true), { timeout: 2500 });
    return () => cancel(id);
  }, [allowed, idle]);

  // Doi anh khac -> cho phep thu lai (lan truoc co the loi mang)
  useEffect(() => { setImageFailed(false); }, [bg]);

  const Space = useLazy(spaceLayer, wantSpace);
  const Img = useLazy(imageLayer, wantImage);
  const on = Boolean((wantImage && Img) || (wantSpace && Space));

  useEffect(() => {
    const root = document.documentElement;
    if (!on) { delete root.dataset.wallpaper; return undefined; }
    // doi hinh nen fade-in mot chut roi moi an nen cu (tranh nhay den)
    const t = setTimeout(() => { root.dataset.wallpaper = "space"; }, 1100);
    return () => { clearTimeout(t); delete root.dataset.wallpaper; };
  }, [on]);

  const onSpaceFail = useCallback(() => setSpaceFailed(true), []);
  const onImageFail = useCallback(() => setImageFailed(true), []);
  if (wantImage && Img) return <Img src={image.src} mono={mono} onFail={onImageFail} />;
  if (wantSpace && Space) return <Space theme={theme} onFail={onSpaceFail} />;
  return null;
}
