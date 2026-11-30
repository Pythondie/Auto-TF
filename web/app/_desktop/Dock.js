"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { Command, Crown, Gamepad2, Lock } from "lucide-react";
import { APPS } from "../_apps/registry";
import { usePlan } from "../_lib/plan";
import usePointerGlow from "./usePointerGlow";

// Hieu ung Magnification kieu macOS: icon gan con tro phong to + nhay len (spring), xa dan thi nho lai.
const MAGNIFY = 1.38; // ti le phong to toi da ("phong to nhe")
const LIFT = 12; //      do nhay len (px) cua icon ngay duoi con tro
const RANGE = 140; //    ban kinh anh huong (px)
const SPRING = { mass: 0.12, stiffness: 200, damping: 15 };

function DockItem({ mouseX, label, icon: Icon, tint, state, onClick, reduce, base, locked = false, testId }) {
  const ref = useRef(null);
  const [bounce, setBounce] = useState(0);
  const distance = useTransform(mouseX, (v) => {
    const r = ref.current?.getBoundingClientRect();
    return r ? v - r.left - r.width / 2 : Infinity;
  });
  const size = useSpring(useTransform(distance, [-RANGE, 0, RANGE], [base, reduce ? base : Math.round(base * MAGNIFY), base]), SPRING);
  const lift = useSpring(useTransform(distance, [-RANGE, 0, RANGE], [0, reduce ? 0 : -LIFT, 0]), SPRING);

  const press = () => {
    if (state === "closed" && !reduce) setBounce((n) => n + 1); // mo ung dung: nay 2 nhip nhu macOS
    onClick();
  };

  return (
    <div className="group/item relative flex flex-col items-center">
      <span aria-hidden="true" className="pointer-events-none absolute -top-12 translate-y-1 whitespace-nowrap rounded-lg border border-[var(--glass-border)] bg-[color-mix(in_srgb,var(--color-ink-950)_94%,transparent)] px-2.5 py-1 text-xs text-stone-100 opacity-0 shadow-[0_0_18px_-6px_color-mix(in_srgb,var(--glow-color)_80%,transparent)] backdrop-blur-xl transition duration-150 ease-[var(--ease-standard)] group-hover/item:translate-y-0 group-hover/item:opacity-100 group-has-[:focus-visible]/item:translate-y-0 group-has-[:focus-visible]/item:opacity-100">
        {label}
      </span>
      <motion.div style={{ y: lift }}>
        <motion.div
          key={bounce}
          animate={bounce ? { y: [0, -18, 0, -8, 0] } : undefined}
          transition={{ duration: 0.75, times: [0, 0.3, 0.55, 0.78, 1], ease: "easeOut" }}
        >
          <motion.button
            ref={ref}
            type="button"
            onClick={press}
            aria-label={label}
            data-testid={testId}
            whileTap={{ scale: 0.9 }}
            style={{ width: size, height: size }}
            className={[
              "relative grid place-items-center rounded-[30%] border",
              "bg-gradient-to-b from-white/[0.09] to-white/[0.01] backdrop-blur-xl",
              "transition-[border-color,box-shadow] duration-300",
              state === "active"
                ? "border-violet-300/45 shadow-[0_0_22px_-6px_color-mix(in_srgb,var(--glow-color)_85%,transparent),inset_0_1px_0_color-mix(in_srgb,var(--color-white)_18%,transparent)]"
                : "border-white/[0.09] shadow-[inset_0_1px_0_color-mix(in_srgb,var(--color-white)_12%,transparent)] hover:border-violet-300/35 hover:shadow-[0_0_20px_-6px_color-mix(in_srgb,var(--glow-color)_70%,transparent),inset_0_1px_0_color-mix(in_srgb,var(--color-white)_16%,transparent)]",
            ].join(" ")}
          >
            <span aria-hidden="true" className="absolute inset-x-[12%] top-[3%] h-1/2 rounded-[28%] bg-gradient-to-b from-white/[0.14] to-transparent" />
            <Icon className={`relative size-[46%] ${tint}`} strokeWidth={1.5} aria-hidden="true" />
            {locked && (
              <span aria-hidden="true" className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full border border-accent-200/40 bg-black text-accent-200">
                <Lock className="size-2.5" />
              </span>
            )}
          </motion.button>
        </motion.div>
      </motion.div>
      <span
        aria-hidden="true"
        className={[
          "mt-1 size-1 rounded-full transition-colors",
          state === "active" ? "bg-accent-300 shadow-[0_0_8px_color-mix(in_srgb,var(--color-accent-300)_95%,transparent)]" : state === "open" ? "bg-violet-300/70" : "bg-transparent",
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
        ? "group/profile glass-fill absolute -top-12 right-1 flex items-center rounded-full border border-white/10 p-1 shadow-[0_10px_30px_-10px_rgb(var(--shade)/0.9)] backdrop-blur-xl"
        : "group/profile relative mb-1.5 flex items-center gap-2 self-center rounded-2xl border border-white/10 bg-white/[0.04] py-1 pl-1 pr-1 transition hover:border-white/20 sm:pr-2.5"}
    >
      <span className={`relative grid size-8 shrink-0 place-items-center rounded-full border font-display text-sm ${premium
        ? "border-accent-200/50 bg-gradient-to-b from-accent-200/30 to-accent-700/40 text-accent-50 shadow-[0_0_14px_-2px_var(--glow-color)]"
        : "border-white/15 bg-white/[0.06] text-stone-300"}`}
      >
        {initial}
        {premium && (
          <span data-testid="vip-badge"
            className="vip-badge absolute -bottom-1.5 left-1/2 inline-flex -translate-x-1/2 items-center gap-0.5 rounded-full border border-accent-100/60 bg-gradient-to-b from-accent-100 to-accent-500 px-1 font-mono text-xs font-bold leading-[12px] tracking-[0.08em] text-accent-950"
          >
            <Crown className="size-2" strokeWidth={2.5} />VIP
          </span>
        )}
      </span>
      {!compact && (
        <span className="hidden min-w-0 max-w-[7rem] flex-col leading-tight sm:flex">
          <span className="truncate text-xs text-stone-200">{name}</span>
          <span className={`truncate font-mono text-xs uppercase tracking-[0.2em] ${premium ? "text-gold" : "text-stone-500"}`}>
            {plan.role === "admin" ? "Admin" : premium ? "VIP" : plan.role === "user" ? "Free" : "Khách"}
          </span>
        </span>
      )}
    </a>
  );
}

/** Dock kinh neon: Automation Control + ung dung, command palette, Tram Game, ho so. Chi render phia client. */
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
        data-testid="dock"
        className={[
          "group/dock pointer-events-auto relative flex max-w-full items-end gap-1.5 rounded-panel px-2.5 pb-1.5 pt-2.5 sm:gap-2 sm:px-3",
          "glass-fill neon-frame backdrop-blur-3xl backdrop-saturate-150",
        ].join(" ")}
      >
        <div aria-hidden="true" className="gold-hairline" />
        <div aria-hidden="true" className="glass-rim-glow opacity-0 transition-opacity duration-500 group-hover/dock:opacity-100" />
        {APPS.map((a, i) => (
          <Fragment key={a.id}>
            <DockItem
              mouseX={mouseX}
              reduce={reduce}
              base={base}
              label={a.title}
              icon={a.icon}
              tint={a.tint}
              state={stateOf(a.id)}
              testId={`dock-${a.id}`}
              onClick={() => onApp(a.id)}
            />
            {/* Automation Control dung rieng dau Dock, ngan voi cac ung dung khac */}
            {i === 0 && <span aria-hidden="true" className="mx-0.5 mb-3 h-8 w-px self-center bg-gradient-to-b from-transparent via-violet-300/25 to-transparent" />}
          </Fragment>
        ))}
        <span aria-hidden="true" className="mx-0.5 mb-3 h-8 w-px self-center bg-gradient-to-b from-transparent via-violet-300/25 to-transparent" />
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
          tint="text-accent-300"
          state="closed"
          locked={!plan.vip}
          testId="dock-arcade"
          onClick={() => router.push("/arcade")}
        />
        {base >= 40 && <span aria-hidden="true" className="mx-0.5 mb-3 h-8 w-px self-center bg-gradient-to-b from-transparent via-violet-300/25 to-transparent" />}
        <ProfileChip plan={plan} compact={base < 46} floating={base < 40} />
      </div>
    </motion.nav>
  );
}
