// Nut hanh dong cua Automation Control - giu nguyen API cu, ve bang primitive Button (_ui/Button.js):
// thuan CSS (khong framer-motion), radius / glow theo theme, nang nhe khi hover, thu 0.97 khi nhan.
import { Loader2 } from "lucide-react";

const TONES = {
  // Ruou vang sam — hanh dong chinh ("Chay Ngay")
  wine: [
    "border-t border-rose-100/25 text-rose-50",
    "bg-gradient-to-b from-blood-600 via-blood-700 to-blood-900",
    "shadow-[0_0_18px_-4px_color-mix(in_srgb,var(--color-blood-600)_70%,transparent),inset_0_1px_0_color-mix(in_srgb,var(--color-white)_20%,transparent),inset_0_-3px_8px_rgb(var(--shade)/0.5)]",
    "hover:shadow-[0_0_30px_-4px_color-mix(in_srgb,var(--color-blood-500)_75%,transparent),0_0_70px_-20px_color-mix(in_srgb,var(--color-blood-500)_50%,transparent),inset_0_1px_0_color-mix(in_srgb,var(--color-white)_30%,transparent),inset_0_-3px_8px_rgb(var(--shade)/0.5)]",
  ].join(" "),
  // Dong thau — trang thai "bam lan nua de xac nhan"
  brass: [
    "border-t border-accent-50/50 text-accent-950",
    "bg-gradient-to-b from-accent-200 via-accent-500 to-accent-700",
    "shadow-[0_0_20px_-4px_color-mix(in_srgb,var(--color-accent-400)_75%,transparent),inset_0_1px_0_color-mix(in_srgb,var(--color-white)_50%,transparent),inset_0_-3px_8px_color-mix(in_srgb,var(--color-accent-900)_50%,transparent)]",
    "hover:shadow-[0_0_32px_-4px_color-mix(in_srgb,var(--color-accent-400)_95%,transparent),inset_0_1px_0_color-mix(in_srgb,var(--color-white)_60%,transparent),inset_0_-3px_8px_color-mix(in_srgb,var(--color-accent-900)_50%,transparent)]",
  ].join(" "),
  // Do tham — huy run
  crimson: [
    "border border-blood-500/50 text-red-200 bg-blood-500/[0.12] backdrop-blur-md",
    "shadow-[0_0_16px_-6px_color-mix(in_srgb,var(--color-blood-500)_70%,transparent),inset_0_1px_0_color-mix(in_srgb,var(--color-white)_8%,transparent)]",
    "hover:border-blood-500/80 hover:bg-blood-500/[0.22] hover:text-white",
    "hover:shadow-[0_0_26px_-4px_color-mix(in_srgb,var(--color-blood-500)_80%,transparent),inset_0_1px_0_color-mix(in_srgb,var(--color-white)_12%,transparent)]",
  ].join(" "),
  // Khoa (dang gui / dang cho / dang chay)
  muted: [
    "border border-white/10 text-white/60 bg-white/[0.04] backdrop-blur-md",
    "shadow-[inset_0_1px_0_color-mix(in_srgb,var(--color-white)_8%,transparent)]",
  ].join(" "),
};

const SHINE = new Set(["wine", "brass"]);

const MOTION = "motion-safe:enabled:hover:-translate-y-px motion-safe:enabled:active:translate-y-0 motion-safe:enabled:active:scale-[0.97]";

/** Nut kinh / giot ruou: gradient sau, vien tren bat sang, glow mo, vet sang luot qua khi hover. */
export function LiquidButton({
  children, icon: Icon, busy = false, disabled = false, tone = "wine", className = "", ...props
}) {
  const off = disabled || busy;
  return (
    <button
      type="button"
      disabled={off}
      aria-busy={busy || undefined}
      className={[
        "group relative isolate inline-flex shrink-0 select-none items-center justify-center gap-2 overflow-hidden whitespace-nowrap",
        "min-h-11 rounded-control px-5 py-2.5 text-sm font-semibold tracking-tight",
        "transition-[transform,box-shadow,background-color,border-color,color,filter] duration-200 ease-[var(--ease-standard)]",
        MOTION,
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
            className="pointer-events-none absolute inset-x-3 top-px h-[42%] rounded-control bg-gradient-to-b from-white/35 to-white/0"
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
    </button>
  );
}

/** Nut kinh phu (dang xuat, lam moi, gui lai...). */
export function GlassButton({ children, icon: Icon, iconClassName = "", className = "", ...props }) {
  return (
    <button
      type="button"
      className={[
        "inline-flex min-h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-control border border-white/10 bg-white/[0.04] px-4 py-2",
        "text-sm font-medium text-stone-300/80 backdrop-blur-md",
        "shadow-[inset_0_1px_0_color-mix(in_srgb,var(--color-white)_9%,transparent),0_8px_20px_-10px_rgb(var(--shade)/0.8)]",
        "transition-[transform,background-color,border-color,color] duration-200 ease-[var(--ease-standard)] hover:border-white/20 hover:bg-white/[0.08] hover:text-white",
        MOTION,
        "disabled:cursor-not-allowed disabled:opacity-50",
        className,
      ].join(" ")}
      {...props}
    >
      {Icon && <Icon className={`size-4 ${iconClassName}`} strokeWidth={1.75} aria-hidden="true" />}
      {children}
    </button>
  );
}
