"use client";

// Thanh tren cung trang chu + Menu toan man hinh (dieu huong chinh cua Sanh).
//  - Logo: vong tron = tien trinh cuon (bien --sp do useHomeFx ghi) + ten.
//  - "Dừng hiệu ứng": tat moi chuyen dong cua trang chu (luu localStorage; html[data-motion="paused"]).
//  - "Mục lục": menu phu kin man hinh, mo bang vong tron loang tu nut (clip-path), chu khong lo hien dan tung dong.
//    Dong bang nut / Esc / chon muc; khoa cuon nen; giu focus trong menu (Tab vong), tra focus ve nut khi dong;
//    Nut Cua so an di trong luc menu mo (khong chong len menu). Giam chuyen dong -> mo / dong bang mo dan, khong loang.
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Command, Pause, Play, X } from "lucide-react";
import AppLink from "../AppLink";
import { readStore, writeStore } from "../../_lib/storage";
import { MENU_CHAPTERS, MENU_INFO, MENU_MAIN, MENU_MORE } from "./content";

const MOTION_KEY = "home.motion";
const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black";
const FOCUS_DARK = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2 focus-visible:ring-offset-[#f4f4f1]";
const storeAttr = (it) => (it.store === false ? { "data-store-hide": "" } : {});

function usePausedMotion() {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const p = readStore(MOTION_KEY, "") === "paused";
    setPaused(p);
    if (p) document.documentElement.dataset.motion = "paused";
    return () => { delete document.documentElement.dataset.motion; };
  }, []);
  const toggle = useCallback(() => {
    setPaused((p) => {
      const next = !p;
      writeStore(MOTION_KEY, next ? "paused" : "");
      if (next) document.documentElement.dataset.motion = "paused";
      else delete document.documentElement.dataset.motion;
      return next;
    });
  }, []);
  return [paused, toggle];
}

function Menu({ open, onClose, onOpen, onPrefetch, onPalette, origin }) {
  const ref = useRef(null);
  const closeRef = useRef(null);

  // Toa do tam vong loang = tam nut Mục lục (ghi qua CSSOM, hop CSP)
  useEffect(() => {
    const el = ref.current;
    if (!el || !origin) return;
    el.style.setProperty("--mx", `${Math.round(origin.x)}px`);
    el.style.setProperty("--my", `${Math.round(origin.y)}px`);
  }, [origin]);

  useEffect(() => {
    if (!open) return undefined;
    const el = ref.current;
    const t = setTimeout(() => closeRef.current?.focus({ preventScroll: true }), 60);
    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault(); onClose(); return; }
      if (e.key !== "Tab" || !el) return;
      const f = [...el.querySelectorAll("a[href], button:not([disabled])")].filter((x) => x.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => { clearTimeout(t); document.removeEventListener("keydown", onKey); };
  }, [open, onClose]);

  const go = (q) => { onClose(); onOpen(q); };
  const jump = (e, href) => {
    e.preventDefault();
    onClose();
    const target = document.querySelector(href);
    // Cho mo khoa cuon (khung hinh sau) roi moi cuon toi chuong
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      target?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      history.replaceState(null, "", href);
    }));
  };

  return (
    <div ref={ref} id="home-menu" role="dialog" aria-modal="true" aria-label="Mục lục" data-testid="home-menu"
      data-open={open ? "" : undefined} aria-hidden={!open} inert={!open} className="h-menu">
      <div className="mx-auto flex min-h-full w-full max-w-7xl flex-col px-5 pb-10 pt-5 md:px-10">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[11px] uppercase tracking-[0.3em] text-black/60">Mục lục</span>
          <button ref={closeRef} type="button" onClick={onClose} data-testid="home-menu-close"
            className={`inline-flex h-11 items-center gap-2.5 rounded-full border border-black/80 px-4 font-mono text-[11px] uppercase tracking-[0.18em] transition hover:bg-black hover:text-white ${FOCUS_DARK}`}>
            Đóng <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-8 grid flex-1 gap-10 md:mt-12 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] md:gap-16">
          <nav aria-label="Tiện ích chính">
            <ol className="border-t border-black/15">
              {MENU_MAIN.map((it, i) => (
                <li key={it.label} className="h-menu__item border-b border-black/15" data-mi={i} {...storeAttr(it)}>
                  <AppLink q={it} onOpen={go} onPrefetch={onPrefetch} testId={`home-menu-${it.tab || it.app}`}
                    className={`group flex min-h-14 items-baseline gap-4 py-2 md:gap-6 ${FOCUS_DARK}`}>
                    <span className="w-7 shrink-0 font-mono text-[11px] text-black/45">{String(i + 1).padStart(2, "0")}</span>
                    <span className="font-wide text-[clamp(2.1rem,7.2vw,5.6rem)] font-[850] uppercase leading-[1.02] tracking-[-0.03em] transition-transform duration-500 group-hover:translate-x-3 motion-reduce:transition-none">{it.label}</span>
                    <ArrowUpRight className="ml-auto size-6 shrink-0 self-center opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />
                  </AppLink>
                </li>
              ))}
            </ol>
          </nav>

          <div className="flex flex-col gap-8 text-sm">
            <section className="h-menu__item" data-mi="5">
              <h2 className="font-mono text-[11px] uppercase tracking-[0.3em] text-black/50">Đi tới chương</h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {MENU_CHAPTERS.map((c) => (
                  <li key={c.href}>
                    <a href={c.href} onClick={(e) => jump(e, c.href)} className={`inline-flex min-h-11 items-center rounded-full border border-black/20 px-4 font-medium transition hover:bg-black hover:text-white ${FOCUS_DARK}`}>{c.label}</a>
                  </li>
                ))}
              </ul>
            </section>
            <section className="h-menu__item" data-mi="6">
              <h2 className="font-mono text-[11px] uppercase tracking-[0.3em] text-black/50">Tiện ích khác</h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {MENU_MORE.map((it) => (
                  <li key={it.label} {...storeAttr(it)}>
                    {it.href ? (
                      <Link href={it.href} prefetch={false} onClick={onClose} className={`inline-flex min-h-11 items-center rounded-full border border-black/20 px-4 font-medium transition hover:bg-black hover:text-white ${FOCUS_DARK}`}>{it.label}</Link>
                    ) : (
                      <AppLink q={it} onOpen={go} onPrefetch={onPrefetch} className={`inline-flex min-h-11 items-center rounded-full border border-black/20 px-4 font-medium transition hover:bg-black hover:text-white ${FOCUS_DARK}`}>{it.label}</AppLink>
                    )}
                  </li>
                ))}
                <li>
                  <button type="button" onClick={() => { onClose(); onPalette?.(); }} className={`inline-flex min-h-11 items-center gap-2 rounded-full bg-black px-4 font-medium text-white transition hover:bg-black/80 ${FOCUS_DARK}`}>
                    <Command className="size-4" aria-hidden="true" /> Tìm nhanh<span className="pointer-coarse:hidden"> · Ctrl K</span>
                  </button>
                </li>
              </ul>
            </section>
            <section className="h-menu__item" data-mi="7">
              <h2 className="font-mono text-[11px] uppercase tracking-[0.3em] text-black/50">Thông tin</h2>
              <ul className="mt-2 flex flex-col">
                {MENU_INFO.map((l) => (
                  <li key={l.href} {...storeAttr(l)}>
                    <Link href={l.href} prefetch={false} onClick={onClose} className={`inline-flex min-h-11 items-center gap-1.5 text-base font-semibold underline-offset-4 hover:underline ${FOCUS_DARK}`}>
                      {l.label} <ArrowUpRight className="size-4" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}

/** @param {{ onOpen: Function, onPrefetch: Function, onPalette?: Function }} props */
export default function HomeHeader({ onOpen, onPrefetch, onPalette }) {
  const [open, setOpen] = useState(false);
  const [origin, setOrigin] = useState(null);
  const [paused, togglePaused] = usePausedMotion();
  const btnRef = useRef(null);
  const wasOpen = useRef(false);

  const close = useCallback(() => setOpen(false), []);
  const toggle = () => {
    const r = btnRef.current?.getBoundingClientRect();
    if (r) setOrigin({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
    setOpen((o) => !o);
  };

  // Khoa cuon nen + an nut Cua so khi menu mo; dong -> tra focus ve nut Mục lục
  useEffect(() => {
    const html = document.documentElement;
    if (open) {
      wasOpen.current = true;
      html.dataset.menu = "open";
      html.style.setProperty("overflow", "hidden");
    } else {
      delete html.dataset.menu;
      html.style.removeProperty("overflow");
      if (wasOpen.current) btnRef.current?.focus({ preventScroll: true });
    }
    return () => { delete html.dataset.menu; html.style.removeProperty("overflow"); };
  }, [open]);

  return (
    <>
      <header className="h-head" data-testid="home-header">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-3 px-5 md:h-20 md:px-10">
          <a href="#dau-trang" className={`flex min-h-11 items-center gap-2.5 rounded-full ${FOCUS}`} aria-label="Về đầu trang">
            <svg viewBox="0 0 24 24" className="h-ring size-6" aria-hidden="true">
              <circle cx="12" cy="12" r="9" className="h-ring__base" />
              <circle cx="12" cy="12" r="9" className="h-ring__arc" pathLength="100" />
            </svg>
            <span className="whitespace-nowrap font-wide text-[14px] font-black tracking-[-0.02em] min-[400px]:text-[15px] md:text-[17px]">
              <span data-store-hide="">TRỌNG ĐẠI</span><span data-store-only="">DIEJJ134</span>
            </span>
          </a>
          <div className="flex items-center gap-2">
            <button type="button" onClick={togglePaused} aria-pressed={paused} data-testid="home-motion"
              aria-label={paused ? "Bật lại hiệu ứng chuyển động" : "Dừng hiệu ứng chuyển động"}
              className={`h-pill grid size-11 place-items-center ${FOCUS}`}>
              {paused ? <Play className="size-4" aria-hidden="true" /> : <Pause className="size-4" aria-hidden="true" />}
            </button>
            <button ref={btnRef} type="button" onClick={toggle} aria-expanded={open} aria-controls="home-menu" data-testid="home-menu-open"
              className={`h-pill flex h-11 items-center gap-3 whitespace-nowrap pl-4 pr-3.5 font-mono text-[11px] uppercase tracking-[0.18em] ${FOCUS}`}>
              Mục lục
              <span aria-hidden="true" className="flex w-5 flex-col items-end gap-[5px]">
                <span className="h-px w-5 bg-current" />
                <span className="h-px w-3.5 bg-current" />
              </span>
            </button>
          </div>
        </div>
      </header>
      <Menu open={open} onClose={close} onOpen={onOpen} onPrefetch={onPrefetch} onPalette={onPalette} origin={origin} />
    </>
  );
}
