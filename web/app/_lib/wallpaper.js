"use client";

// Tuy chon hinh nen + kinh (luu localStorage, dong bo moi component qua useSyncExternalStore):
//   bg      - "random" (moi lan mo trang 1 anh toi gian 4K) | "earth" (vu tru WebGL: Trai Dat xoay, mat trang,
//             sao, tinh van, sao bang) | "none" (nen CSS cua theme) | id anh trong lib/wallpapers.js
//   mono    - anh nen den trang (hop giao dien Pha Le)
//   refract - khuc xa vien kinh (SVG #glass-refract tren lop vien - glass.css; chi Chromium, tang T0, man >= 1024px)
//   space   - (cu) false = da tat hinh nen vu tru -> doc thanh bg "none"
// Co Tu (giay sang, chu muc nau) KHONG dung nen vu tru: chu toi tren nen toi se khong doc duoc.
import { useSyncExternalStore } from "react";
import { readStore, writeStore } from "./storage";
import { wallpaperById } from "@/lib/wallpapers";

const KEY = "wallpaper.v1";
export const WALLPAPER_DEFAULTS = Object.freeze({ bg: "random", mono: false, space: true, refract: true });
const BG_FIXED = new Set(["random", "earth", "none"]);
export const SPACE_THEMES = new Set(["pha-le", "tro-tan", "huyet-nguyet", "bang-gia"]);

const listeners = new Set();
let cache = null;

function load() {
  if (cache) return cache;
  const saved = readStore(KEY, null);
  const space = typeof saved?.space === "boolean" ? saved.space : WALLPAPER_DEFAULTS.space;
  const bg = typeof saved?.bg === "string" && (BG_FIXED.has(saved.bg) || wallpaperById(saved.bg))
    ? saved.bg
    : space ? WALLPAPER_DEFAULTS.bg : "none";
  cache = Object.freeze({
    bg,
    mono: typeof saved?.mono === "boolean" ? saved.mono : WALLPAPER_DEFAULTS.mono,
    space,
    refract: typeof saved?.refract === "boolean" ? saved.refract : WALLPAPER_DEFAULTS.refract,
  });
  return cache;
}

export function getWallpaperPrefs() {
  return load();
}

export function setWallpaperPrefs(patch) {
  cache = Object.freeze({ ...load(), ...patch });
  writeStore(KEY, cache);
  for (const l of listeners) l();
}

function subscribe(cb) {
  listeners.add(cb);
  const onStorage = (e) => {
    if (e.key && e.key.endsWith(KEY)) { cache = null; cb(); } // tab khac doi tuy chon
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useWallpaperPrefs() {
  return useSyncExternalStore(subscribe, load, () => WALLPAPER_DEFAULTS);
}

/**
 * Khuc xa vien (filter: url(#svg) tren lop co backdrop-filter) - hien chi Chromium (Chrome / Edge / Opera / Brave / Samsung) ve dung.
 * Safari / Firefox nhan cu phap nhung bo ca bo loc -> mat luon lop mo => chi bat khi chac chan la Chromium.
 * Tat khi nguoi dung bat "Giam do trong suot" hoac may qua yeu (< 4 luong CPU).
 */
export function refractSupported() {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  const brands = navigator.userAgentData?.brands || [];
  if (!brands.some((b) => /Chromium/i.test(b.brand))) return false;
  if (window.matchMedia?.("(prefers-reduced-transparency: reduce)").matches) return false;
  if ((navigator.hardwareConcurrency || 8) < 4) return false;
  return true;
}
