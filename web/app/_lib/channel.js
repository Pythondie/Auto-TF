"use client";

// Ban cua hang (xem lib/store-channel.js): <html data-ch="store"> do script trong <head> gan truoc khi hydrate.
import { useSyncExternalStore } from "react";
import { STORE_VALUE, isStoreHiddenApp } from "@/lib/store-channel";

export function isStoreMode() {
  return typeof document !== "undefined" && document.documentElement.getAttribute("data-ch") === STORE_VALUE;
}

const noop = () => () => {};

/** true trong app cua hang. Server + lan render hydrate dau: false (CSS da an san phan can an -> khong nhay). */
export function useStoreMode() {
  return useSyncExternalStore(noop, isStoreMode, () => false);
}

/** Ung dung co duoc mo / hien trong moi truong hien tai khong. */
export function appAllowed(id) {
  return !(isStoreMode() && isStoreHiddenApp(id));
}
