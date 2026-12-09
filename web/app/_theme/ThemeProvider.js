"use client";

// ThemeProvider: doi theme giao dien KHONG reload.
//  - Theme ap bang <html data-theme="..."> (server doc cookie -> HTML dau tien da dung theme, khong nhay mau).
//  - Luu localStorage + cookie (fallback khi localStorage bi chan / xoa) -> server render dung o lan sau.
//  - Chuyen theme: crossfade 300ms bang View Transitions (neu trinh duyet ho tro + khong giam chuyen dong).
//  - Phim tat toan cuc: Ctrl + Shift + T (Alt + Shift + T du phong: nhieu trinh duyet giu Ctrl+Shift+T de mo lai tab).
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { DEFAULT_THEME, THEME_COOKIE, THEME_IDS, THEME_STORE_KEY, THEMES, normalizeTheme, themeMeta } from "@/lib/themes";
import { readStore, writeStore } from "../_lib/storage";
// Quyen tai khoan (plan.js + bang han muc) khong nam trong bundle trang dau: tai rieng khi can ap theme tuy bien
const applyVipTheme = () => import("../_lib/plan").then((m) => m.applyTheme()).catch(() => {});

const ThemeContext = createContext({ theme: DEFAULT_THEME, themes: THEMES, setTheme: () => {}, cycleTheme: () => {} });

function writeCookie(id) {
  try {
    document.cookie = `${THEME_COOKIE}=${id}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
  } catch { /* cookie bi chan */ }
}

function paint(id) {
  const root = document.documentElement;
  root.dataset.theme = id;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", themeMeta(id).themeColor);
  applyVipTheme(); // theme tuy bien chi ap tren theme mac dinh
  window.dispatchEvent(new CustomEvent("atf:theme", { detail: id }));
}

export function applyThemeNow(id, { animate = true } = {}) {
  const next = normalizeTheme(id);
  if (document.documentElement.dataset.theme === next) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (animate && !reduce && typeof document.startViewTransition === "function") {
    document.startViewTransition(() => paint(next));
  } else {
    paint(next);
  }
}

export default function ThemeProvider({ initialTheme, children }) {
  const [theme, setThemeState] = useState(() => normalizeTheme(initialTheme));

  // Dong bo lan dau: localStorage (nguon chinh) > cookie (server da render). Lech -> ap + ghi lai ca hai.
  useEffect(() => {
    const stored = readStore(THEME_STORE_KEY, null);
    const id = THEME_IDS.includes(stored) ? stored : normalizeTheme(initialTheme);
    if (id !== document.documentElement.dataset.theme) applyThemeNow(id, { animate: false });
    if (id !== stored) writeStore(THEME_STORE_KEY, id);
    writeCookie(id);
    setThemeState(id);
    // chi khi mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setTheme = useCallback((id) => {
    const next = normalizeTheme(id);
    writeStore(THEME_STORE_KEY, next);
    writeCookie(next);
    applyThemeNow(next);
    setThemeState(next);
  }, []);

  const cycleTheme = useCallback((dir = 1) => {
    setThemeState((cur) => {
      const next = THEME_IDS[(THEME_IDS.indexOf(cur) + dir + THEME_IDS.length) % THEME_IDS.length];
      writeStore(THEME_STORE_KEY, next);
      writeCookie(next);
      applyThemeNow(next);
      return next;
    });
  }, []);

  // Phim tat Ctrl/⌘ + Shift + T (va Alt + Shift + T) - hoat dong o moi route
  useEffect(() => {
    function onKey(e) {
      if (!e.shiftKey || (e.key !== "T" && e.key !== "t" && e.code !== "KeyT")) return;
      if (!(e.ctrlKey || e.metaKey || e.altKey)) return;
      e.preventDefault();
      cycleTheme(1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cycleTheme]);

  // Tab khac doi theme -> dong bo
  useEffect(() => {
    function onStorage(e) {
      if (!e.key?.endsWith(THEME_STORE_KEY) || !e.newValue) return;
      try {
        const id = normalizeTheme(JSON.parse(e.newValue));
        applyThemeNow(id);
        setThemeState(id);
      } catch { /* bo qua */ }
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const value = useMemo(() => ({ theme, themes: THEMES, setTheme, cycleTheme }), [theme, setTheme, cycleTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
