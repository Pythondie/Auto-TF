// Button - nut co ban dung chung (thuan CSS, khong framer-motion -> dung duoc o server lan client).
//   variant: primary (mau nhan theme) · danger · secondary (kinh) · ghost
//   size:    sm (36px) · md (44px - vung cham toi thieu) · lg (48px) · icon (44x44, BAT BUOC aria-label)
//   busy:    spinner + aria-busy + khoa nut. as="a": render the <a> (link trong suot nhu nut).
// Hover: nang nhe + glow; nhan: lun theo luc an + lo xo (vat ly cham toan site, _lib/pressPhysics). Moi thoi gian 150-200ms, --ease-standard; reduced-motion: khong dich.
import { Loader2 } from "lucide-react";

const BASE = [
  "relative inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap font-semibold",
  "rounded-control outline-offset-2 transition-[transform,box-shadow,background-color,border-color,color,opacity] duration-200 ease-[var(--ease-standard)]",
  "motion-safe:enabled:hover:-translate-y-px motion-safe:enabled:active:translate-y-0",
  "disabled:cursor-not-allowed disabled:opacity-55 aria-disabled:pointer-events-none aria-disabled:opacity-55",
].join(" ");

export const BUTTON_VARIANTS = {
  primary: "border border-accent-300/40 bg-accent-400 bg-[linear-gradient(180deg,rgb(255_255_255/0.28),transparent_55%)] text-black shadow-[inset_0_1px_0_rgb(255_255_255/0.45),var(--shadow-soft)] hover:bg-accent-300 hover:shadow-[inset_0_1px_0_rgb(255_255_255/0.5),0_0_24px_-6px_var(--glow-color)]",
  danger: "border border-blood-500/50 bg-blood-500/15 text-red-200 shadow-soft hover:border-blood-500/80 hover:bg-blood-500/25 hover:text-red-100",
  // Vien ngoai (white = muc theo theme) + bong trong Liquid Glass (--lg-inset): nut kinh long kieu macOS
  secondary: "border border-white/12 bg-white/[0.05] text-stone-200 shadow-[var(--lg-inset),var(--shadow-soft)] backdrop-blur-md backdrop-saturate-[1.8] hover:border-white/25 hover:bg-white/[0.09] hover:text-stone-50",
  ghost: "border border-transparent text-stone-300 hover:bg-white/[0.06] hover:text-stone-50",
};

export const BUTTON_SIZES = {
  sm: "h-9 px-3 text-sm",
  md: "h-11 px-4 text-sm",
  lg: "h-12 px-6 text-base",
  icon: "size-11 p-0",
};

export function buttonClass({ variant = "secondary", size = "md", className = "" } = {}) {
  return `${BASE} ${BUTTON_VARIANTS[variant] || BUTTON_VARIANTS.secondary} ${BUTTON_SIZES[size] || BUTTON_SIZES.md} ${className}`;
}

export default function Button({
  as: Tag = "button", variant = "secondary", size = "md", icon: Icon, iconRight: IconRight, busy = false,
  disabled = false, className = "", children, type, ...props
}) {
  const off = disabled || busy;
  const isButton = Tag === "button";
  const iconCls = size === "lg" ? "size-5" : "size-4";
  return (
    <Tag
      type={isButton ? type || "button" : undefined}
      disabled={isButton ? off : undefined}
      aria-disabled={!isButton && off ? true : undefined}
      aria-busy={busy || undefined}
      className={buttonClass({ variant, size, className })}
      {...props}
    >
      {busy ? (
        <Loader2 className={`${iconCls} animate-spin`} aria-hidden="true" />
      ) : (
        Icon && <Icon className={iconCls} strokeWidth={2} aria-hidden="true" />
      )}
      {children}
      {IconRight && !busy && <IconRight className={iconCls} strokeWidth={2} aria-hidden="true" />}
    </Tag>
  );
}
