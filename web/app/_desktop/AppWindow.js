"use client";

// <AppWindow />: cua so ung dung kieu macOS cho WebOS.
//  - Mo: phong to tu 90% + lo xo that (vuot nhe roi lang, kieu macOS Liquid Glass); thu gon: "Genie" - co hep
//    ngang, ep doc, hut xuong Dock; dong: thu nho + mo dan nhanh.
//  - Keo tha bang thanh tieu de (Framer Motion drag, transform ghi qua CSSOM -> hop CSP nonce), tha ra co quan tinh +
//    ma sat + bien dan hoi (nem cua so truot di roi dung, cham mep thi nay ve).
//  - 3 nut "den giao thong" (dong / thu gon / phong to), double-click thanh tieu de = phong to,
//    keo goc duoi phai de doi kich thuoc, che do mini (goc man hinh) cho ung dung ho tro.
// Cau truc 2 lop de 2 chuyen dong khong dung nhau:
//  - lop ngoai (motion.section): vi tri keo tha (x / y);
//  - lop trong (motion.div): kinh long + hieu ung mo / thu gon (y / scale / opacity) nhan qua variants.
import { useEffect, useLayoutEffect, useRef } from "react";
import { motion, useDragControls, useMotionValue } from "framer-motion";
import { Maximize2, Minimize2, Minus, PictureInPicture2, X } from "lucide-react";
import usePointerGlow from "./usePointerGlow";
import Tooltip from "../_ui/Tooltip";
import { liquidSpring, tween } from "../_components/motion";

export const windowSpring = liquidSpring;

// Lop ngoai chi can nhan dung ten variant de truyen xuong lop trong (AnimatePresence cho exit cua lop trong)
const shellVariants = { hidden: {}, shown: {}, minimized: {}, exit: {} };
// Dung scaleX / scaleY rieng (khong "scale") de Genie co the ep 2 truc khac nhau va khoi phuc dung ve 1.
const glassVariants = {
  // Mo: phong tu 0.9 + lo xo (opacity tween nhanh 180ms) · thu gon: Genie ve Dock (380ms) · dong: thu nho 160ms
  hidden: { opacity: 0, y: 18, scaleX: 0.9, scaleY: 0.9 },
  shown: {
    opacity: 1, y: 0, scaleX: 1, scaleY: 1, visibility: "visible",
    transition: { default: windowSpring, opacity: tween(0.18) },
  },
  minimized: {
    opacity: 0, y: 240, scaleX: 0.32, scaleY: 0.1,
    transition: { default: tween(0.38, { ease: [0.55, 0, 0.75, 0.2] }), opacity: tween(0.3, { delay: 0.08 }) },
    transitionEnd: { visibility: "hidden" },
  },
  exit: { opacity: 0, y: 6, scaleX: 0.94, scaleY: 0.94, transition: tween(0.16) },
};

function Light({ label, onClick, color, children, testId }) {
  return (
    <Tooltip label={label} side="bottom">
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      aria-label={label}
      data-hit-ext=""
      data-testid={testId}
      className={`relative grid size-3.5 place-items-center rounded-full border border-black/30 ${color} text-black/0 transition after:absolute after:-inset-1.5 after:content-[''] pointer-coarse:size-[22px] pointer-coarse:after:-inset-[11px] group-hover/lights:text-black/70`}
    >
      {children}
    </button>
    </Tooltip>
  );
}

export default function AppWindow({
  win, app, active, compact, constraintsRef, onFocus, onClose, onMinimize, onMaximize, onMini, onMove, children,
}) {
  const controls = useDragControls();
  const x = useMotionValue(win.x);
  const y = useMotionValue(win.y);
  const saved = useRef({ x: win.x, y: win.y });
  const { ref: glowRef, onPointerMove } = usePointerGlow();
  const shellRef = useRef(null);
  const glassRef = useRef(null);
  // KHONG dung kinh khuc xa SVG (useLiquidRefraction) cho cua so: tren Chrome co GPU, backdrop-filter url(#svg) o phan tu
  // chua iframe / vung cuon lam mo luon NOI DUNG ben trong (Dien thoai ao, Trinh duyet...). Chi giu kinh mo + vien sang CSS.
  const Icon = app.icon;
  const max = win.maximized || compact;
  const mini = win.mini && !compact;

  // Phong to / mini: dua transform ve 0 (vi tri do class quyet dinh), khoi phuc khi tro lai
  useEffect(() => {
    if (max || mini) {
      if (x.get() !== 0 || y.get() !== 0) saved.current = { x: x.get(), y: y.get() };
      x.set(0);
      y.set(0);
      // xoa kich thuoc do nguoi dung keo (CSS resize ghi inline width/height qua CSSOM)
      glassRef.current?.style.removeProperty("width");
      glassRef.current?.style.removeProperty("height");
    } else {
      x.set(saved.current.x);
      y.set(saved.current.y);
    }
  }, [max, mini, x, y]);

  // Ban phim: mo cua so -> focus vao cua so (neu ung dung chua tu focus o nhap); dong -> tra focus ve noi da mo
  useEffect(() => {
    const opener = document.activeElement;
    const shell = shellRef.current; // cung 1 node trong suot vong doi cua so
    const t = setTimeout(() => {
      const el = shell;
      if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true });
    }, 60);
    return () => {
      clearTimeout(t);
      const el = shell;
      const lost = !document.activeElement || document.activeElement === document.body || el?.contains(document.activeElement);
      if (!lost) return;
      const target = opener && opener !== document.body && opener.isConnected ? opener : document.querySelector(`[data-testid="dock-${app.id}"]`);
      requestAnimationFrame(() => target?.focus?.({ preventScroll: true }));
    };
    // chi khi mount / unmount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Lan dau hien: neu cua so tran khoi man hinh (hoac de len Dock) -> dua vao vung nhin thay
  useLayoutEffect(() => {
    const el = shellRef.current;
    if (!el || max || mini) return;
    const maxY = window.innerHeight - 96 - el.offsetHeight;
    const maxX = window.innerWidth - 8 - el.offsetWidth;
    const nx = Math.max(8, Math.min(x.get(), maxX));
    const ny = Math.max(8, Math.min(y.get(), maxY));
    if (nx !== x.get() || ny !== y.get()) {
      x.set(nx);
      y.set(ny);
      saved.current = { x: nx, y: ny };
    }
    // chi khi mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setGlassRef = (el) => {
    glassRef.current = el;
    glowRef.current = el;
  };

  const shellFrame = max
    ? "left-2 top-2 right-2 bottom-[92px] sm:left-4 sm:top-4 sm:right-4 sm:bottom-[100px]"
    : mini
      ? "right-4 bottom-[100px] w-[min(360px,calc(100vw-2rem))]"
      : "left-0 top-0";
  const glassFrame = max
    ? "size-full"
    : mini
      ? "w-full"
      : `resize ${app.size} max-w-[calc(100vw-1rem)] max-h-[calc(100dvh-7.5rem)] min-w-[300px] min-h-[220px]`;

  return (
    <motion.section
      ref={shellRef}
      role="dialog"
      aria-label={app.title}
      tabIndex={-1}
      data-testid={`window-${app.id}`}
      data-touch-scope=""
      variants={shellVariants}
      initial="hidden"
      animate={win.minimized ? "minimized" : "shown"}
      exit="exit"
      drag={!max && !mini}
      dragControls={controls}
      dragListener={false}
      // Quan tinh khi tha: cua so truot tiep theo van toc luc tha, cham dan theo ma sat nhot (tat ham mu, hang thoi
      // gian 0,2 s); vuot mep thi gian nhu day cao su (dan hoi 10%) roi lo xo keo ve (giam chan ~0,7, khong rung).
      dragMomentum
      dragElastic={0.1}
      dragTransition={{ power: 0.22, timeConstant: 200, bounceStiffness: 420, bounceDamping: 30 }}
      dragConstraints={constraintsRef}
      onDragStart={() => document.documentElement.classList.add("is-dragging")}
      onDragEnd={() => {
        document.documentElement.classList.remove("is-dragging");
        saved.current = { x: x.get(), y: y.get() };
        onMove?.(saved.current); // luu ngay (phong khi khong co pha quan tinh), cap nhat lai khi truot xong
      }}
      onDragTransitionEnd={() => {
        saved.current = { x: x.get(), y: y.get() };
        onMove?.(saved.current);
      }}
      onPointerDownCapture={onFocus}
      onFocusCapture={active ? undefined : onFocus}
      style={{ x, y, zIndex: 30 + win.z }}
      className={["fixed outline-none", win.minimized ? "pointer-events-none" : "", shellFrame].join(" ")}
    >
      <motion.div
        ref={setGlassRef}
        variants={glassVariants}
        onPointerMove={onPointerMove}
        className={[
          "group/win relative isolate flex origin-[50%_85%] flex-col overflow-hidden rounded-window",
          "glass-fill-strong backdrop-saturate-[1.8]",
          // Cua so phia sau: blur nhe hon (bi che phan lon) -> bot chi phi GPU khi nhieu cua so chong nhau
          active ? "backdrop-blur-3xl" : "backdrop-blur-xl",
          active ? "neon-frame-active" : "neon-frame",
          glassFrame,
        ].join(" ")}
      >
        <div aria-hidden="true" className="glass-rim" />
        <div aria-hidden="true" className={`glass-edge transition-opacity duration-300 ${active ? "opacity-100" : "opacity-50"}`} />
        <span aria-hidden="true" className={`gold-hairline transition-opacity duration-300 ${active ? "opacity-100" : "opacity-30"}`} />
        <div aria-hidden="true" className="glass-rim-glow opacity-0 transition-opacity duration-300 group-hover/win:opacity-60" />

        {/* Thanh tieu de = tay nam keo */}
        <header
          onPointerDown={(e) => { if (!max && !mini) controls.start(e); }}
          onDoubleClick={() => !compact && !mini && onMaximize()}
          data-testid={`window-titlebar-${app.id}`}
          className={[
            "relative z-10 grid shrink-0 select-none grid-cols-[auto_1fr_auto] items-center gap-3 border-b border-[rgb(var(--lg-fill)/0.08)] px-3.5 py-2.5",
            !max && !mini ? "cursor-grab active:cursor-grabbing" : "",
          ].join(" ")}
        >
          <div className="group/lights flex items-center gap-2 pointer-coarse:gap-[22px] pointer-coarse:px-[11px]">
            <Light label="Đóng" onClick={onClose} color="bg-light-close" testId={`window-close-${app.id}`}>
              <X className="size-2.5" strokeWidth={3} aria-hidden="true" />
            </Light>
            {!mini && (
              <Light label="Thu gọn xuống Dock" onClick={onMinimize} color="bg-light-min" testId={`window-minimize-${app.id}`}>
                <Minus className="size-2.5" strokeWidth={3} aria-hidden="true" />
              </Light>
            )}
            {!compact && !mini && (
              <Light label={win.maximized ? "Thu về" : "Phóng to"} onClick={onMaximize} color="bg-light-max" testId={`window-maximize-${app.id}`}>
                {win.maximized
                  ? <Minimize2 className="size-2" strokeWidth={3} aria-hidden="true" />
                  : <Maximize2 className="size-2" strokeWidth={3} aria-hidden="true" />}
              </Light>
            )}
          </div>
          <h2 className={`flex min-w-0 items-center justify-center gap-2 truncate font-display text-base font-semibold tracking-wide ${active ? "text-stone-100" : "text-stone-500"}`}>
            <Icon className={`size-4 shrink-0 ${app.tint}`} strokeWidth={1.75} aria-hidden="true" />
            <span className="truncate">{app.title}</span>
          </h2>
          <div className="flex min-w-[3.25rem] justify-end">
            {app.mini && !compact && (
              <Tooltip label={mini ? "Khôi phục cửa sổ" : "Thu nhỏ góc màn hình"} side="bottom">
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onMini(); }}
                  onPointerDown={(e) => e.stopPropagation()}
                  aria-label={mini ? "Khôi phục cửa sổ" : "Thu nhỏ góc màn hình"}
                  className="grid size-7 place-items-center rounded-full text-stone-500 transition-colors hover:bg-white/10 hover:text-stone-100"
                >
                  <PictureInPicture2 className="size-3.5" strokeWidth={2} aria-hidden="true" />
                </button>
              </Tooltip>
            )}
          </div>
        </header>

        <div className="relative z-10 min-h-0 flex-1">{children}</div>
      </motion.div>
    </motion.section>
  );
}
