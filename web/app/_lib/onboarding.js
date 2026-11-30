"use client";

// Trang thai "da xem huong dan nhap mon": localStorage (nguon chinh, qua _lib/storage -> tien to tocvinhuni:)
// + cookie du phong (trinh duyet chan localStorage / che do rieng tu xoa storage nhung giu cookie phien).
import { readStore, writeStore } from "./storage";

export const ONBOARDING_KEY = "onboarding.v1";
const COOKIE = "atf_onb";

function hasCookie() {
  try {
    return document.cookie.split(";").some((c) => c.trim() === `${COOKIE}=1`);
  } catch {
    return false;
  }
}

export function isOnboarded() {
  return readStore(ONBOARDING_KEY, null) === "done" || hasCookie();
}

export function markOnboarded() {
  writeStore(ONBOARDING_KEY, "done");
  try {
    document.cookie = `${COOKIE}=1; Max-Age=31536000; Path=/; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
  } catch { /* cookie bi chan: van con localStorage */ }
}
