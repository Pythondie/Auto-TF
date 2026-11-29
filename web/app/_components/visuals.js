// Bieu tuong + sac do tram cho tung automation (Tailwind class tinh de duoc sinh CSS).
import { CalendarClock, Gift, GitBranch, Hand, Rocket, ShieldCheck, ShoppingBag, Zap } from "lucide-react";

export const VISUALS = {
  rewards: {
    icon: Gift,
    medal: "text-violet-200 shadow-[0_0_24px_-6px_rgba(167,139,250,0.55),inset_0_1px_0_rgba(255,255,255,0.12)]",
    halo: "bg-violet-500/25",
  },
  shopee: {
    icon: ShoppingBag,
    medal: "text-rose-200 shadow-[0_0_24px_-6px_rgba(190,40,70,0.65),inset_0_1px_0_rgba(255,255,255,0.12)]",
    halo: "bg-[#7f1d2d]/50",
  },
  osint: {
    icon: ShieldCheck,
    medal: "text-slate-200 shadow-[0_0_24px_-6px_rgba(203,213,225,0.45),inset_0_1px_0_rgba(255,255,255,0.12)]",
    halo: "bg-slate-300/15",
  },
  deploy: {
    icon: Rocket,
    medal: "text-amber-200 shadow-[0_0_24px_-6px_rgba(212,166,74,0.55),inset_0_1px_0_rgba(255,255,255,0.12)]",
    halo: "bg-[#d4a64a]/20",
  },
};

export const FALLBACK_VISUAL = {
  icon: Zap,
  medal: "text-stone-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]",
  halo: "bg-stone-400/15",
};

export const SCHEDULE_ICON = { cron: CalendarClock, manual: Hand, push: GitBranch };

export const visualFor = (id) => VISUALS[id] || FALLBACK_VISUAL;
