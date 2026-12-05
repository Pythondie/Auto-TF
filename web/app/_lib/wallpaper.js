"use client";

// Tuy chon hinh nen + kinh (luu localStorage, dong bo moi component qua useSyncExternalStore):
//   space   - hinh nen vu tru song (WebGL: Trai Dat xoay, mat trang, sao, tinh van, sao bang)
//   refract - kinh khuc xa "giot nuoc" (SVG displacement trong backdrop-filter - chi Chromium)
// Co Tu (giay sang, chu muc nau) KHONG dung nen vu tru: chu toi tren nen toi se khong doc duoc.
import { useSyncExternalStore } from "react";
import { readStore, writeStore } from "./storage";

const KEY = "wallpaper.v1";
export const WALLPAPER_DEFAULTS = Object.freeze({ space: true, refract: true });
export const SPACE_THEMES = new Set(["pha-le", "tro-tan", "huyet-nguyet", "bang-gia"]);

const listeners = new Set();
let cache = null;

function load() {
  if (cache) return cache;
  const saved = readStore(KEY, null);
  cache = Object.freeze({
    space: typeof saved?.space === "boolean" ? saved.space : WALLPAPER_DEFAULTS.space,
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
 * Kinh khuc xa can backdrop-filter: url(#svg) - hien chi Chromium (Chrome / Edge / Opera / Brave / Samsung) ve dung.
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
