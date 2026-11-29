"use client";

import { motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import { buttonVariants } from "./motion";

const TONES = {
  // Giot pha le xanh — nut hanh dong chinh
  blue: [
    "bg-gradient-to-b from-blue-400 via-blue-500 to-blue-700",
    "shadow-[0_0_20px_rgba(59,130,246,0.6),inset_0_1px_0_rgba(255,255,255,0.35),inset_0_-3px_8px_rgba(30,58,138,0.6)]",
    "hover:shadow-[0_0_32px_rgba(59,130,246,0.95),0_0_80px_rgba(59,130,246,0.35),inset_0_1px_0_rgba(255,255,255,0.5),inset_0_-3px_8px_rgba(30,58,138,0.6)]",
  ].join(" "),
  // Trang thai "xac nhan" — hổ phách
  amber: [
    "bg-gradient-to-b from-amber-300 via-amber-500 to-orange-600",
    "shadow-[0_0_20px_rgba(245,158,11,0.6),inset_0_1px_0_rgba(255,255,255,0.4),inset_0_-3px_8px_rgba(154,52,18,0.6)]",
    "hover:shadow-[0_0_32px_rgba(245,158,11,0.95),0_0_80px_rgba(245,158,11,0.35),inset_0_1px_0_rgba(255,255,255,0.55),inset_0_-3px_8px_rgba(154,52,18,0.6)]",
  ].join(" "),
};

/**
 * Nut "giot pha le long": gradient bong, vien tren sang choi, glow, vet sang luot qua khi hover,
 * lun xuong khi bam (active:scale-95). Hover nhac len bang spring cua Framer Motion.
 */
export function LiquidButton({
  children, icon: Icon, busy = false, disabled = false, tone = "blue", className = "", ...props
}) {
  const off = disabled || busy;
  return (
    <motion.button
      type="button"
      variants={buttonVariants}
      initial="rest"
      animate="rest"
      whileHover={off ? undefined : "hover"}
      disabled={off}
      aria-busy={busy || undefined}
      className={[
        "group relative isolate inline-flex shrink-0 select-none items-center whitespace-nowrap justify-center gap-2 overflow-hidden",
        "rounded-full border-t border-white/40 px-5 py-2.5 text-sm font-semibold tracking-tight text-white",
        "transition-[box-shadow,filter,scale] duration-300 ease-liquid",
        "hover:brightness-115 active:scale-95 active:duration-100",
        "disabled:cursor-not-allowed disabled:opacity-60 disabled:saturate-50 disabled:active:scale-100",
        TONES[tone] || TONES.blue,
        className,
      ].join(" ")}
      {...props}
    >
      {/* Khoi bong cua giot nuoc: anh sang phan chieu nua tren */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-2.5 top-px h-[46%] rounded-full bg-gradient-to-b from-white/60 to-white/0 opacity-80"
      />
      {/* Anh sang khuc xa day nut */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-4 bottom-0 h-1/3 rounded-full bg-gradient-to-t from-cyan-200/30 to-transparent blur-[2px]"
      />
      {/* Vet sang luot qua (shine) khi hover */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-[-20%] left-[-60%] w-[40%] bg-gradient-to-r from-transparent via-white/70 to-transparent opacity-0 group-hover:animate-shine group-hover:opacity-100"
      />
      <span className="relative z-10 flex items-center gap-2 [text-shadow:0_1px_1px_rgba(0,0,0,0.3)]">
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

/** Nut kinh phu (dang xuat, gui lai...). */
export function GlassButton({ children, icon: Icon, className = "", ...props }) {
  return (
    <motion.button
      type="button"
      whileHover={{ y: -1 }}
      whileTap={{ scale: 0.95 }}
      transition={{ type: "spring", stiffness: 420, damping: 18 }}
      className={[
        "inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-white/10 bg-white/5 px-4 py-2",
        "text-sm font-medium text-white/70 backdrop-blur-md",
        "shadow-[inset_0_1px_1px_rgba(255,255,255,0.12),0_8px_20px_-8px_rgba(0,0,0,0.6)]",
        "transition-colors duration-300 hover:border-white/20 hover:bg-white/10 hover:text-white",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className,
      ].join(" ")}
      {...props}
    >
      {Icon && <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />}
      {children}
    </motion.button>
  );
}
