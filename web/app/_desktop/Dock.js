"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { Command, Crown, Gamepad2, LayoutDashboard, Lock } from "lucide-react";
import { APPS } from "../_apps/registry";
import { usePlan } from "../_lib/plan";
import usePointerGlow from "./usePointerGlow";

function DockItem({ mouseX, label, icon: Icon, tint, state, onClick, reduce, base, locked = false, testId }) {
  const ref = useRef(null);
  const distance = useTransform(mouseX, (v) => {
    const r = ref.current?.getBoundingClientRect();
    return r ? v - r.left - r.width / 2 : Infinity;
  });
  const target = useTransform(distance, [-130, 0, 130], [base, reduce ? base : Math.round(base * 1.4), base]);
  const size = useSpring(target, { mass: 0.12, stiffness: 190, damping: 15 });

  return (
    <div className="group/item relative flex flex-col items-center">
      <span className="pointer-events-none absolute -top-10 whitespace-nowrap rounded-lg border border-white/10 bg-[#0d0a10]/90 px-2.5 py-1 text-xs text-stone-200 opacity-0 shadow-lg backdrop-blur-xl transition-opacity duration-200 group-hover/item:opacity-100 group-focus-within/item:opacity-100">
        {label}
      </span>
      <motion.button
        ref={ref}
        type="button"
        onClick={onClick}
        aria-label={label}
        data-testid={testId}
        whileTap={{ scale: 0.9 }}
        style={{ width: size, height: size }}
        className={[
          "relative grid place-items-center rounded-2xl border",
          "bg-gradient-to-b from-white/[0.10] to-white/[0.02]",
          "shadow-[inset_0_1px_0_rgba(255,255,255,0.15),0_10px_24px_-12px_rgba(0,0,0,0.9)]",
          "transition-[border-color,background-color] duration-300",
          state === "active" ? "border-white/25" : "border-white/10 hover:border-white/20",
        ].join(" ")}
      >
        <span aria-hidden="true" className="absolute inset-x-2 top-0.5 h-1/2 rounded-xl bg-gradient-to-b from-white/15 to-transparent" />
        <Icon className={`relative size-[46%] ${tint}`} strokeWidth={1.5} aria-hidden="true" />
        {locked && (
          <span aria-hidden="true" className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full border border-amber-200/40 bg-[#1a1208] text-amber-200">
            <Lock className="size-2.5" />
          </span>
        )}
      </motion.button>
      <span
        aria-hidden="true"
        className={[
          "mt-1 size-1 rounded-full transition-colors",
          state === "active" ? "bg-[#e2bd6b] shadow-[0_0_6px_rgba(226,189,107,0.9)]" : state === "open" ? "bg-stone-400" : "bg-transparent",
        ].join(" ")}
      />
    </div>
  );
}

/** Ten / avatar + huy hieu VIP phat sang (VIP / admin) o cuoi Dock. Bam -> trang goi (/pricing). */
function ProfileChip({ plan, compact, floating = false }) {
  const premium = plan.vip;
  const name = plan.name || (plan.role === "guest" ? "Khách" : "Thành viên");
  const initial = (name.trim()[0] || "K").toUpperCase();
  return (
    <a href={premium && plan.role === "vip" ? "/settings/theme" : "/pricing"} data-testid="dock-profile"
      title={premium ? `${name} · VIP` : `${name} · nâng cấp VIP`}
      className={floating
        // Man hinh hep: noi phia tren mep phai Dock de icon van du lon de cham
        ? "group/profile glass-fill absolute -top-12 right-1 flex items-center rounded-full border border-white/10 p-1 shadow-[0_10px_30px_-10px_rgba(0,0,0,0.9)] backdrop-blur-xl"
        : "group/profile relative mb-1.5 flex items-center gap-2 self-center rounded-2xl border border-white/10 bg-white/[0.04] py-1 pl-1 pr-1 transition hover:border-white/20 sm:pr-2.5"}
    >
      <span className={`relative grid size-8 shrink-0 place-items-center rounded-full border font-serif text-sm ${premium
        ? "border-amber-200/50 bg-gradient-to-b from-[#f0d290]/30 to-[#7a5716]/40 text-amber-50 shadow-[0_0_14px_-2px_var(--glow-color)]"
        : "border-white/15 bg-white/[0.06] text-stone-300"}`}
      >
        {initial}
        {premium && (
          <span data-testid="vip-badge"
            className="vip-badge absolute -bottom-1.5 left-1/2 inline-flex -translate-x-1/2 items-center gap-0.5 rounded-full border border-amber-100/60 bg-gradient-to-b from-[#f6dc9a] to-[#b8892f] px-1 font-mono text-[8px] font-bold leading-[12px] tracking-[0.08em] text-[#1c1305]"
          >
            <Crown className="size-2" strokeWidth={2.5} />VIP
          </span>
        )}
      </span>
      {!compact && (
        <span className="hidden min-w-0 max-w-[7rem] flex-col leading-tight sm:flex">
          <span className="truncate text-xs text-stone-200">{name}</span>
          <span className={`truncate font-mono text-[9px] uppercase tracking-[0.2em] ${premium ? "text-gold" : "text-stone-500"}`}>
            {plan.role === "admin" ? "Admin" : premium ? "VIP" : plan.role === "user" ? "Free" : "Khách"}
          </span>
        </span>
      )}
    </a>
  );
}

/** Thanh Dock kinh: mo / thu gon ung dung, Tram Game, command palette, ho so. Chi render phia client. */
export default function Dock({ windows, topId, onApp, onPalette }) {
  const router = useRouter();
  const plan = usePlan();
  const mouseX = useMotionValue(Infinity);
  const reduce = useReducedMotion();
  const { ref, onPointerMove } = usePointerGlow();
  const [base, setBase] = useState(46);

  // Man hinh hep: icon nho hon de Dock vua mot hang (khong cuon -> tooltip khong bi cat)
  useEffect(() => {
    const fit = () => setBase(window.innerWidth < 380 ? 31 : window.innerWidth < 420 ? 34 : window.innerWidth < 640 ? 40 : 46);
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  const stateOf = (id) => {
    const w = windows.find((x) => x.app === id);
    if (!w) return "closed";
    return !w.minimized && topId === id ? "active" : "open";
  };

  return (
    <motion.nav
      aria-label="Dock ứng dụng"
      initial={{ y: 40, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 220, damping: 26, delay: 0.2 }}
      className="pointer-events-none fixed inset-x-0 bottom-3 z-[60] flex justify-center px-3"
    >
      <div
        ref={ref}
        onMouseMove={(e) => mouseX.set(e.clientX)}
        onMouseLeave={() => mouseX.set(Infinity)}
        onPointerMove={onPointerMove}
        className={[
          "group/dock pointer-events-auto relative flex max-w-full items-end gap-1.5 rounded-[26px] border border-white/[0.1] px-2.5 pb-1.5 pt-2.5 sm:gap-2 sm:px-3",
          "glass-fill backdrop-blur-2xl backdrop-saturate-150",
          "shadow-[0_30px_60px_-20px_rgba(0,0,0,0.95),inset_0_1px_0_rgba(255,255,255,0.1)]",
        ].join(" ")}
      >
        <div aria-hidden="true" className="glass-edge" />
        <div aria-hidden="true" className="glass-rim-glow opacity-0 transition-opacity duration-500 group-hover/dock:opacity-100" />
        <DockItem
          mouseX={mouseX}
          reduce={reduce}
          base={base}
          label="Bảng điều khiển"
          icon={LayoutDashboard}
          tint="text-stone-200"
          state="closed"
          onClick={() => window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" })}
        />
        <span aria-hidden="true" className="mx-0.5 mb-3 h-8 w-px self-center bg-white/10" />
        {APPS.map((a) => (
          <DockItem
            key={a.id}
            mouseX={mouseX}
            reduce={reduce}
          base={base}
            label={a.title}
            icon={a.icon}
            tint={a.tint}
            state={stateOf(a.id)}
            onClick={() => onApp(a.id)}
          />
        ))}
        <span aria-hidden="true" className="mx-0.5 mb-3 h-8 w-px self-center bg-white/10" />
        {base >= 40 && (
          <DockItem
            mouseX={mouseX}
            reduce={reduce}
            base={base}
            label="Tìm nhanh (Ctrl + K)"
            icon={Command}
            tint="text-stone-300"
            state="closed"
            onClick={onPalette}
          />
        )}
        <DockItem
          mouseX={mouseX}
          reduce={reduce}
          base={base}
          label={plan.vip ? "Trạm Game cổ điển" : "Trạm Game cổ điển · VIP"}
          icon={Gamepad2}
          tint="text-amber-200"
          state="closed"
          locked={!plan.vip}
          testId="dock-arcade"
          onClick={() => router.push("/arcade")}
        />
        {base >= 40 && <span aria-hidden="true" className="mx-0.5 mb-3 h-8 w-px self-center bg-white/10" />}
        <ProfileChip plan={plan} compact={base < 46} floating={base < 40} />
      </div>
    </motion.nav>
  );
}
