"use client";

// Kenh app cua hang (xem lib/store-channel.js): <html data-ch="store" | "tarot"> do script trong <head> gan truoc khi hydrate.
import { useSyncExternalStore } from "react";
import { CHANNELS, STORE_VALUE, TAROT_VALUE, isStoreHiddenApp } from "@/lib/store-channel";

/** Kenh hien tai: "store" | "tarot" | null (website thuong). */
export function currentChannel() {
  if (typeof document === "undefined") return null;
  const c = document.documentElement.getAttribute("data-ch");
  return c && Object.hasOwn(CHANNELS, c) ? c : null;
}

export function isStoreMode() {
  return currentChannel() === STORE_VALUE;
}

export function isTarotMode() {
  return currentChannel() === TAROT_VALUE;
}

const noop = () => () => {};

/** Kenh app. Server + lan render hydrate dau: null (CSS da an san phan can an -> khong nhay). */
export function useChannel() {
  return useSyncExternalStore(noop, currentChannel, () => null);
}

/** true trong app cua hang Diejj134. */
export function useStoreMode() {
  return useChannel() === STORE_VALUE;
}

/** Ung dung co duoc mo / hien trong moi truong hien tai khong. */
export function appAllowed(id) {
  return !(isStoreMode() && isStoreHiddenApp(id));
}
