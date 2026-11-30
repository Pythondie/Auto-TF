// Bieu tuong + sac do tram cho tung automation (Tailwind class tinh de duoc sinh CSS).
import { CalendarClock, Gift, GitBranch, Hand, Rocket, ShieldCheck, ShoppingBag, Zap } from "lucide-react";

export const VISUALS = {
  rewards: {
    icon: Gift,
    medal: "text-violet-200 shadow-[0_0_24px_-6px_color-mix(in_srgb,var(--color-violet-400)_55%,transparent),inset_0_1px_0_color-mix(in_srgb,var(--color-white)_12%,transparent)]",
    halo: "bg-violet-500/25",
  },
  shopee: {
    icon: ShoppingBag,
    medal: "text-rose-200 shadow-[0_0_24px_-6px_color-mix(in_srgb,var(--color-rose-700)_65%,transparent),inset_0_1px_0_color-mix(in_srgb,var(--color-white)_12%,transparent)]",
    halo: "bg-blood-700/50",
  },
  osint: {
    icon: ShieldCheck,
    medal: "text-slate-200 shadow-[0_0_24px_-6px_color-mix(in_srgb,var(--color-slate-300)_45%,transparent),inset_0_1px_0_color-mix(in_srgb,var(--color-white)_12%,transparent)]",
    halo: "bg-slate-300/15",
  },
  deploy: {
    icon: Rocket,
    medal: "text-accent-200 shadow-[0_0_24px_-6px_color-mix(in_srgb,var(--color-accent-400)_55%,transparent),inset_0_1px_0_color-mix(in_srgb,var(--color-white)_12%,transparent)]",
    halo: "bg-accent-400/20",
  },
};

export const FALLBACK_VISUAL = {
  icon: Zap,
  medal: "text-stone-200 shadow-[inset_0_1px_0_color-mix(in_srgb,var(--color-white)_12%,transparent)]",
  halo: "bg-stone-400/15",
};

export const SCHEDULE_ICON = { cron: CalendarClock, manual: Hand, push: GitBranch };

export const visualFor = (id) => VISUALS[id] || FALLBACK_VISUAL;
