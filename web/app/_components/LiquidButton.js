"use client";

import { motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import { snappySpring } from "./motion";

const TONES = {
  // Ruou vang sam — hanh dong chinh ("Chay Ngay")
  wine: [
    "border-t border-rose-100/25 text-rose-50",
    "bg-gradient-to-b from-[#a3223a] via-[#6e1124] to-[#3a0811]",
    "shadow-[0_0_18px_-4px_rgba(163,34,58,0.7),inset_0_1px_0_rgba(255,255,255,0.2),inset_0_-3px_8px_rgba(0,0,0,0.5)]",
    "hover:shadow-[0_0_30px_-4px_rgba(220,38,38,0.75),0_0_70px_-20px_rgba(220,38,38,0.5),inset_0_1px_0_rgba(255,255,255,0.3),inset_0_-3px_8px_rgba(0,0,0,0.5)]",
  ].join(" "),
  // Dong thau — trang thai "bam lan nua de xac nhan"
  brass: [
    "border-t border-amber-50/50 text-[#1c1305]",
    "bg-gradient-to-b from-[#f0d290] via-[#c69a3e] to-[#7a5716]",
    "shadow-[0_0_20px_-4px_rgba(212,166,74,0.75),inset_0_1px_0_rgba(255,255,255,0.5),inset_0_-3px_8px_rgba(60,40,5,0.5)]",
    "hover:shadow-[0_0_32px_-4px_rgba(212,166,74,0.95),inset_0_1px_0_rgba(255,255,255,0.6),inset_0_-3px_8px_rgba(60,40,5,0.5)]",
  ].join(" "),
  // Do tham — huy run
  crimson: [
    "border border-[#dc2626]/50 text-red-200 bg-[#dc2626]/[0.12] backdrop-blur-md",
    "shadow-[0_0_16px_-6px_rgba(220,38,38,0.7),inset_0_1px_0_rgba(255,255,255,0.08)]",
    "hover:border-[#dc2626]/80 hover:bg-[#dc2626]/[0.22] hover:text-white",
    "hover:shadow-[0_0_26px_-4px_rgba(220,38,38,0.8),inset_0_1px_0_rgba(255,255,255,0.12)]",
  ].join(" "),
  // Khoa (dang gui / dang cho / dang chay)
  muted: [
    "border border-white/10 text-white/60 bg-white/[0.04] backdrop-blur-md",
    "shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]",
  ].join(" "),
};

const SHINE = new Set(["wine", "brass"]);

/**
 * Nut kinh / giot ruou: gradient sau, vien tren bat sang, glow mo, vet sang luot qua khi hover.
 * Chi dung gesture (whileHover / whileTap) -> an toan CSP ke ca khi render tu server.
 */
export function LiquidButton({
  children, icon: Icon, busy = false, disabled = false, tone = "wine", className = "", ...props
}) {
  const off = disabled || busy;
  return (
    <motion.button
      type="button"
      whileHover={off ? undefined : { y: -1 }}
      whileTap={off ? undefined : { scale: 0.96 }}
      transition={snappySpring}
      disabled={off}
      aria-busy={busy || undefined}
      className={[
        "group relative isolate inline-flex shrink-0 select-none items-center justify-center gap-2 overflow-hidden whitespace-nowrap",
        "rounded-full px-5 py-2.5 text-sm font-semibold tracking-tight",
        "transition-[box-shadow,background-color,border-color,color,filter] duration-300 ease-liquid",
        "disabled:cursor-not-allowed disabled:opacity-70",
        TONES[tone] || TONES.wine,
        className,
      ].join(" ")}
      {...props}
    >
      {SHINE.has(tone) && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-3 top-px h-[42%] rounded-full bg-gradient-to-b from-white/35 to-white/0"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-[-20%] left-[-60%] w-[40%] bg-gradient-to-r from-transparent via-white/50 to-transparent opacity-0 group-hover:opacity-100 motion-safe:group-hover:animate-shine"
          />
        </>
      )}
      <span className="relative z-10 flex items-center gap-2">
        {busy ? (
          <Loader2 className="size-4 animate-spin" strokeWidth={2.25} aria-hidden="true" />
        ) : (
          Icon && <Icon className="size-4" strokeWidth={2.25} aria-hidden="true" />
        )}
        {children}
      </span>
    </motion.button>
  );
}

/** Nut kinh phu (dang xuat, lam moi, gui lai...). */
export function GlassButton({ children, icon: Icon, iconClassName = "", className = "", ...props }) {
  return (
    <motion.button
      type="button"
      whileHover={props.disabled ? undefined : { y: -1 }}
      whileTap={props.disabled ? undefined : { scale: 0.95 }}
      transition={snappySpring}
      className={[
        "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-white/10 bg-white/[0.04] px-4 py-2",
        "text-sm font-medium text-stone-300/80 backdrop-blur-md",
        "shadow-[inset_0_1px_0_rgba(255,255,255,0.09),0_8px_20px_-10px_rgba(0,0,0,0.8)]",
        "transition-colors duration-300 hover:border-white/20 hover:bg-white/[0.08] hover:text-white",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className,
      ].join(" ")}
      {...props}
    >
      {Icon && <Icon className={`size-4 ${iconClassName}`} strokeWidth={1.75} aria-hidden="true" />}
      {children}
    </motion.button>
  );
}
