"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Command, Crown, Gamepad2, Lock } from "lucide-react";
import { APPS } from "../_apps/registry";
import { usePlan } from "../_lib/plan";
import { useDealsHidden } from "../_lib/deals";
import usePointerGlow from "./usePointerGlow";
import useReducedMotion from "../_lib/useReducedMotion";
import Tooltip from "../_ui/Tooltip";

// Hieu ung Magnification kieu macOS: icon gan con tro phong to + nhay len (spring), xa dan thi nho lai.
const MAGNIFY = 1.38; // ti le phong to toi da ("phong to nhe")
const LIFT = 12; //      do nhay len (px) cua icon ngay duoi con tro
const RANGE = 140; //    ban kinh anh huong (px)
const EASE = 0.3; //     he so tien toi dich moi khung (~ spring tat dan, khong vot)

/**
 * Magnification thuan JS (khong framer-motion): 1 vong rAF cho ca Dock, ghi kich thuoc / do nang qua CSSOM
 * (style.width / transform - hop CSP nonce). Dung han khi moi icon da toi dich.
 */
function useMagnify(containerRef, base, reduce) {
  const st = useRef({ x: Infinity, raf: 0, cur: new WeakMap() });
  useEffect(() => {
    const s = st.current;
    const el = containerRef.current;
    if (!el) return undefined;
    const step = () => {
      s.raf = 0;
      let moving = false;
      for (const btn of el.querySelectorAll("[data-dock-btn]")) {
        const r = btn.getBoundingClientRect();
        const d = s.x - (r.left + r.width / 2);
        const k = reduce || !Number.isFinite(d) ? 0 : Math.max(0, 1 - Math.abs(d) / RANGE);
        const target = { size: base + (Math.round(base * MAGNIFY) - base) * k, lift: -LIFT * k };
        const c = s.cur.get(btn) || { size: base, lift: 0 };
        const next = { size: c.size + (target.size - c.size) * EASE, lift: c.lift + (target.lift - c.lift) * EASE };
        if (Math.abs(next.size - target.size) < 0.25 && Math.abs(next.lift - target.lift) < 0.25) Object.assign(next, target);
        else moving = true;
        s.cur.set(btn, next);
        btn.style.width = btn.style.height = `${next.size.toFixed(2)}px`;
        btn.parentElement.style.transform = next.lift ? `translateY(${next.lift.toFixed(2)}px)` : "";
      }
      if (moving) s.raf = requestAnimationFrame(step);
    };
    const kick = () => { if (!s.raf) s.raf = requestAnimationFrame(step); };
    const onMove = (e) => { if (e.pointerType === "mouse") { s.x = e.clientX; kick(); } };
    const onLeave = () => { s.x = Infinity; kick(); };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    // doi base (xoay man hinh / resize): ve lai ngay
    s.cur = new WeakMap();
    kick();
    return () => {
      cancelAnimationFrame(s.raf);
      s.raf = 0;
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
    };
  }, [containerRef, base, reduce]);
}

// Mo ung dung tu Dock: icon nhun 1 nhip (300ms, --ease-standard)
const BOUNCE = [{ transform: "translateY(0)" }, { transform: "translateY(-12px)", offset: 0.45 }, { transform: "translateY(0)" }];

function DockItem({ label, icon: Icon, tint, state, onClick, onPrefetch, reduce, base, locked = false, testId }) {
  const bounceRef = useRef(null);

  const press = () => {
    // mo ung dung: nay 2 nhip nhu macOS (Web Animations API - khong remount, giu focus)
    if (state === "closed" && !reduce) bounceRef.current?.animate?.(BOUNCE, { duration: 300, easing: "cubic-bezier(0.4, 0, 0.2, 1)" });
    onClick();
  };

  return (
    <div className="group/item relative flex flex-col items-center">
      <span aria-hidden="true" className="pointer-events-none absolute -top-12 translate-y-1 whitespace-nowrap rounded-lg border border-[var(--glass-border)] bg-[color-mix(in_srgb,var(--color-ink-950)_94%,transparent)] px-2.5 py-1 text-xs text-stone-100 opacity-0 shadow-[0_0_18px_-6px_color-mix(in_srgb,var(--glow-color)_80%,transparent)] backdrop-blur-xl transition duration-150 ease-[var(--ease-standard)] group-hover/item:translate-y-0 group-hover/item:opacity-100 group-has-[:focus-visible]/item:translate-y-0 group-has-[:focus-visible]/item:opacity-100">
        {label}
      </span>
      <div className="will-change-transform">
        <div ref={bounceRef}>
          <button
            type="button"
            data-dock-btn=""
            onClick={press}
            onPointerEnter={onPrefetch}
            onFocus={onPrefetch}
            aria-label={label}
            data-testid={testId}
            style={{ width: base, height: base }}
            className={[
              "relative grid place-items-center rounded-[30%] border",
              "bg-gradient-to-b from-white/[0.09] to-white/[0.01] backdrop-blur-xl",
              "transition-[border-color,box-shadow,scale] duration-200 ease-[var(--ease-standard)] motion-safe:active:scale-90",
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
          </button>
        </div>
      </div>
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
    <Tooltip label={premium ? `${name} · VIP` : `${name} · nâng cấp VIP`}
      className={floating ? "absolute -top-12 right-1 flex" : "mb-1.5 flex shrink-0 self-center"}>
      <a href={premium && plan.role === "vip" ? "/settings/theme" : "/pricing"} data-testid="dock-profile"
        className={floating
          // Man hinh hep: noi phia tren mep phai Dock de icon van du lon de cham
          ? "group/profile glass-fill flex items-center rounded-full border border-white/10 p-1 shadow-[0_10px_30px_-10px_rgb(var(--shade)/0.9)] backdrop-blur-xl"
          : "group/profile relative flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.04] py-1 pl-1 pr-1 transition hover:border-white/20 sm:pr-2.5"}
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
    </Tooltip>
  );
}

/** Dock kinh neon: Automation Control + ung dung, command palette, Tram Game, ho so. Chi render phia client. */
export default function Dock({ windows, topId, onApp, onPalette, onPrefetch }) {
  const router = useRouter();
  const plan = usePlan();
  const dealsHidden = useDealsHidden();
  const apps = APPS.filter((a) => !(a.id === "deals" && dealsHidden));
  const reduce = useReducedMotion();
  const { ref, onPointerMove } = usePointerGlow();
  const [base, setBase] = useState(46);
  useMagnify(ref, base, reduce);

    useEffect(() => {
    // >= 44px de cham (WCAG 2.5.5); man hinh hep: hang icon cuon ngang ben trong Dock (trang khong cuon ngang)
    const fit = () => setBase(window.innerWidth < 640 ? 44 : 46);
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
    <nav
      aria-label="Dock ứng dụng"
      className="pointer-events-none fixed inset-x-0 bottom-3 z-[60] flex justify-center px-3 motion-safe:animate-dock-in"
    >
      <div
        ref={ref}
        onPointerMove={onPointerMove}
        data-testid="dock"
        className={[
          "group/dock pointer-events-auto relative flex max-w-full items-end gap-1.5 rounded-panel px-2.5 pb-1.5 pt-2.5 sm:gap-2 sm:px-3",
          "glass-fill neon-frame backdrop-blur-3xl backdrop-saturate-150",
        ].join(" ")}
      >
        <div aria-hidden="true" className="gold-hairline" />
        <div aria-hidden="true" className="glass-rim-glow opacity-0 transition-opacity duration-300 group-hover/dock:opacity-100" />
        <div data-testid="dock-scroller" className="contents max-sm:-mt-3 max-sm:flex max-sm:min-w-0 max-sm:snap-x max-sm:items-end max-sm:gap-1.5 max-sm:overflow-x-auto max-sm:overscroll-x-contain max-sm:pt-3 max-sm:[scrollbar-width:none] max-sm:[mask-image:linear-gradient(to_right,black_calc(100%-24px),transparent)] max-sm:[&>*]:shrink-0 max-sm:[&>*]:snap-start">
        {apps.map((a, i) => (
          <Fragment key={a.id}>
            <DockItem
              reduce={reduce}
              base={base}
              label={a.title}
              icon={a.icon}
              tint={a.tint}
              state={stateOf(a.id)}
              testId={`dock-${a.id}`}
              onClick={() => onApp(a.id)}
              onPrefetch={() => onPrefetch?.(a.id)}
            />
            {/* Automation Control dung rieng dau Dock, ngan voi cac ung dung khac */}
            {i === 0 && <span aria-hidden="true" className="mx-0.5 mb-3 h-8 w-px self-center bg-gradient-to-b from-transparent via-violet-300/25 to-transparent" />}
          </Fragment>
        ))}
        <span aria-hidden="true" className="mx-0.5 mb-3 h-8 w-px self-center bg-gradient-to-b from-transparent via-violet-300/25 to-transparent" />
        {(
          <DockItem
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
        {<span aria-hidden="true" className="mx-0.5 mb-3 h-8 w-px self-center bg-gradient-to-b from-transparent via-violet-300/25 to-transparent" />}
        </div>
        <ProfileChip plan={plan} compact={base < 46} />
      </div>
    </nav>
  );
}
