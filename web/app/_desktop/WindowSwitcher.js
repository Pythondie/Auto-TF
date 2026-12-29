"use client";

// Nut "Cua so dang mo" (thay Dock): chi hien khi co it nhat 1 cua so ung dung. Bam -> danh sach cua so (mo lai cua
// so da thu gon / dua len tren / thu gon), Tim nhanh (Ctrl K), Dong tat ca. Gon o goc phai duoi -> khong che noi dung.
import { useEffect, useId, useRef, useState } from "react";
import { AppWindow, Command, SquareX } from "lucide-react";
import { findApp } from "../_apps/registry";

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black";

/** Vung an toan day man hinh: html[data-dock] -> --dock-safe chua cho nut (globals.css). */
function useSafeArea(on) {
  useEffect(() => {
    if (!on) return undefined;
    const root = document.documentElement;
    root.dataset.dock = "";
    return () => { delete root.dataset.dock; };
  }, [on]);
}

export default function WindowSwitcher({ windows, topId, onApp, onPalette, onCloseAll }) {
  const [want, setOpen] = useState(false);
  const wrap = useRef(null);
  const btn = useRef(null);
  const listId = useId();
  const has = windows.length > 0;
  useSafeArea(has);

  const open = want && has; // het cua so -> danh sach tu dong

  // Esc / bam ra ngoai -> dong, tra focus ve nut
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      setOpen(false);
      btn.current?.focus();
    };
    const onDown = (e) => { if (!wrap.current?.contains(e.target)) setOpen(false); };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  if (!has) return null;
  const pick = (fn) => () => { setOpen(false); fn(); };

  return (
    <nav
      ref={wrap}
      aria-label="Cửa sổ đang mở"
      data-dock-nav=""
      className="pointer-events-none fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom))] right-3 z-[60] flex flex-col items-end gap-2 sm:right-4"
    >
      {open && (
        <div id={listId} data-testid="win-switcher-list"
          className="pointer-events-auto w-[min(18rem,calc(100vw-1.5rem))] rounded-2xl border border-white/15 bg-[rgb(12_12_12/0.92)] p-1.5 text-sm text-white shadow-2xl backdrop-blur-md motion-safe:animate-fade-in">
          <p className="px-2.5 pb-1 pt-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-white/60">Cửa sổ đang mở</p>
          <ul>
            {windows.map((w) => {
              const app = findApp(w.app);
              if (!app) return null;
              const Icon = app.icon || AppWindow;
              const state = w.minimized ? "Đã thu gọn" : topId === w.app ? "Đang xem" : "Đang mở";
              return (
                <li key={w.app}>
                  <button type="button" onClick={pick(() => onApp(w.app))} data-testid={`win-switcher-${w.app}`}
                    className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-2.5 text-left transition hover:bg-white/10 ${FOCUS}`}>
                    <Icon className="size-4 shrink-0 text-white/80" strokeWidth={1.6} aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">{app.title}</span>
                    <span className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-white/60">{state}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="mt-1 flex gap-1 border-t border-white/10 pt-1.5">
            <button type="button" onClick={pick(onPalette)}
              className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-2 transition hover:bg-white/10 ${FOCUS}`}>
              <Command className="size-4" aria-hidden="true" /> Tìm nhanh
            </button>
            <button type="button" onClick={pick(onCloseAll)} data-testid="win-close-all"
              className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-2 transition hover:bg-white/10 ${FOCUS}`}>
              <SquareX className="size-4" aria-hidden="true" /> Đóng tất cả
            </button>
          </div>
        </div>
      )}
      <button
        ref={btn}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        data-testid="win-switcher"
        className={`pointer-events-auto inline-flex min-h-11 items-center gap-2 rounded-full border border-white/20 bg-[rgb(12_12_12/0.88)] pl-3.5 pr-2 text-sm font-medium text-white shadow-lg backdrop-blur-md transition hover:border-white/40 ${FOCUS}`}
      >
        <AppWindow className="size-4" aria-hidden="true" />
        Cửa sổ
        <span className="grid min-w-6 place-items-center rounded-full bg-white px-1.5 font-mono text-xs leading-6 text-black">{windows.length}</span>
      </button>
    </nav>
  );
}
