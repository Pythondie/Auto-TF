"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { motion, useDragControls, useMotionValue } from "framer-motion";
import { Maximize2, Minimize2, Minus, PictureInPicture2, X } from "lucide-react";
import usePointerGlow from "./usePointerGlow";
import { glassSpring } from "../_components/motion";

const winVariants = {
  hidden: { opacity: 0, scale: 0.94, filter: "blur(6px)" },
  shown: { opacity: 1, scale: 1, filter: "blur(0px)", visibility: "visible", transition: glassSpring },
  minimized: {
    opacity: 0, scale: 0.9, filter: "blur(6px)",
    transition: { duration: 0.22 }, transitionEnd: { visibility: "hidden" },
  },
  exit: { opacity: 0, scale: 0.94, filter: "blur(6px)", transition: { duration: 0.18 } },
};

function TitleButton({ label, onClick, children, danger = false }) {
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      onPointerDown={(e) => e.stopPropagation()}
      aria-label={label}
      title={label}
      className={[
        "grid size-7 place-items-center rounded-full text-stone-500 transition-colors",
        danger ? "hover:bg-[#dc2626]/80 hover:text-white" : "hover:bg-white/10 hover:text-stone-100",
      ].join(" ")}
    >
      {children}
    </button>
  );
}

/**
 * Cua so kinh noi: keo tha bang thanh tieu de (Framer Motion drag - transform ghi qua CSSOM),
 * thu gon / phong to / dong, thay doi kich thuoc o goc (CSS resize), che do mini (goc man hinh).
 * Chi render phia client.
 */
export default function Window({
  win, app, active, compact, constraintsRef, onFocus, onClose, onMinimize, onMaximize, onMini, onMove, children,
}) {
  const controls = useDragControls();
  const x = useMotionValue(win.x);
  const y = useMotionValue(win.y);
  const saved = useRef({ x: win.x, y: win.y });
  const { ref: glowRef, onPointerMove } = usePointerGlow();
  const sectionRef = useRef(null);
  const Icon = app.icon;
  const max = win.maximized || compact;
  const mini = win.mini && !compact;

  // Phong to / mini: dua transform ve 0 (vi tri do class quyet dinh), khoi phuc khi tro lai
  useEffect(() => {
    if (max || mini) {
      if (x.get() !== 0 || y.get() !== 0) saved.current = { x: x.get(), y: y.get() };
      x.set(0);
      y.set(0);
      // xoa kich thuoc do nguoi dung keo (CSS resize ghi inline width/height)
      sectionRef.current?.style.removeProperty("width");
      sectionRef.current?.style.removeProperty("height");
    } else {
      x.set(saved.current.x);
      y.set(saved.current.y);
    }
  }, [max, mini, x, y]);

  // Lan dau hien: neu cua so tran khoi man hinh (hoac de len Dock) -> keo vao vung nhin thay
  useLayoutEffect(() => {
    const el = sectionRef.current;
    if (!el || max || mini) return;
    // offsetWidth/Height: kich thuoc that, khong bi anh huong boi scale cua hieu ung mo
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

  const setRefs = (el) => {
    sectionRef.current = el;
    glowRef.current = el;
  };

  const frame = max
    ? "left-2 top-2 right-2 bottom-[92px] sm:left-4 sm:top-4 sm:right-4 sm:bottom-[100px]"
    : mini
      ? "right-4 bottom-[100px] w-[min(360px,calc(100vw-2rem))]"
      : `left-0 top-0 resize ${app.size} max-w-[calc(100vw-1rem)] max-h-[calc(100dvh-7.5rem)] min-w-[300px] min-h-[220px]`;

  return (
    <motion.section
      ref={setRefs}
      role="dialog"
      aria-label={app.title}
      variants={winVariants}
      initial="hidden"
      animate={win.minimized ? "minimized" : "shown"}
      exit="exit"
      drag={!max && !mini}
      dragControls={controls}
      dragListener={false}
      dragMomentum={false}
      dragElastic={0}
      dragConstraints={constraintsRef}
      onDragStart={() => document.documentElement.classList.add("is-dragging")}
      onDragEnd={() => {
        document.documentElement.classList.remove("is-dragging");
        saved.current = { x: x.get(), y: y.get() };
        onMove?.(saved.current);
      }}
      onPointerDownCapture={onFocus}
      onPointerMove={onPointerMove}
      style={{ x, y, zIndex: 30 + win.z }}
      className={[
        "group/win fixed isolate flex flex-col overflow-hidden rounded-[22px] border",
        "bg-gradient-to-b from-[#17121b]/85 to-[#0a080c]/90 backdrop-blur-2xl backdrop-saturate-150",
        "shadow-[0_40px_90px_-30px_rgba(0,0,0,0.95),0_0_0_1px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.08)]",
        active ? "border-white/[0.14]" : "border-white/[0.06]",
        win.minimized ? "pointer-events-none" : "",
        frame,
      ].join(" ")}
    >
      <div aria-hidden="true" className="glass-edge" />
      <div aria-hidden="true" className="glass-rim-glow opacity-0 transition-opacity duration-500 group-hover/win:opacity-100" />

      {/* Thanh tieu de = tay nam keo */}
      <header
        onPointerDown={(e) => { if (!max && !mini) controls.start(e); }}
        onDoubleClick={() => !compact && !mini && onMaximize()}
        className={[
          "relative z-10 flex shrink-0 select-none items-center gap-2 border-b border-white/[0.06] px-3 py-2",
          !max && !mini ? "cursor-grab active:cursor-grabbing" : "",
        ].join(" ")}
      >
        <Icon className={`size-4 ${app.tint}`} strokeWidth={1.75} aria-hidden="true" />
        <h2 className={`min-w-0 flex-1 truncate font-serif text-[15px] font-semibold tracking-wide ${active ? "text-stone-100" : "text-stone-400"}`}>
          {app.title}
        </h2>
        <div className="flex items-center gap-0.5">
          {app.mini && !compact && (
            <TitleButton label={mini ? "Khôi phục cửa sổ" : "Thu nhỏ góc màn hình"} onClick={onMini}>
              <PictureInPicture2 className="size-3.5" strokeWidth={2} aria-hidden="true" />
            </TitleButton>
          )}
          {!mini && (
            <TitleButton label="Thu gọn xuống Dock" onClick={onMinimize}>
              <Minus className="size-3.5" strokeWidth={2} aria-hidden="true" />
            </TitleButton>
          )}
          {!compact && !mini && (
            <TitleButton label={win.maximized ? "Thu về" : "Phóng to"} onClick={onMaximize}>
              {win.maximized
                ? <Minimize2 className="size-3.5" strokeWidth={2} aria-hidden="true" />
                : <Maximize2 className="size-3.5" strokeWidth={2} aria-hidden="true" />}
            </TitleButton>
          )}
          <TitleButton label="Đóng" onClick={onClose} danger>
            <X className="size-3.5" strokeWidth={2} aria-hidden="true" />
          </TitleButton>
        </div>
      </header>

      <div className="relative z-10 min-h-0 flex-1">{children}</div>
    </motion.section>
  );
}
