"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Command, Crown, Gamepad2, Lock } from "lucide-react";
import { APPS } from "../_apps/registry";
import { usePlan } from "../_lib/plan";
import { useDealsHidden } from "../_lib/deals";
import usePointerGlow from "./usePointerGlow";
import useLiquidRefraction from "../_components/useLiquidRefraction";
import { useStreaming } from "../_lib/streamMode";
import useReducedMotion from "../_lib/useReducedMotion";
import Tooltip from "../_ui/Tooltip";

// Hieu ung Magnification kieu macOS: icon gan con tro phong to + nhay len (spring), xa dan thi nho lai.
const MAGNIFY = 1.38; // ti le phong to toi da ("phong to nhe")
const LIFT = 12; //      do nhay len (px) cua icon ngay duoi con tro
const RANGE = 140; //    ban kinh anh huong (px)
const STIFF = 520; //    lo xo that (k) - cang lon cang bam con tro nhanh
const DAMP = 34; //      giam chan (zeta ~0.75: vuot nhe roi lang, cam giac "giot kinh" nhu macOS)

/**
 * Magnification thuan JS (khong framer-motion): 1 vong rAF cho ca Dock, vat ly lo xo (van toc + giam chan, theo
 * thoi gian thuc -> muot nhu nhau o 60/120Hz), ghi kich thuoc / do nang qua CSSOM (style.width / transform - hop
 * CSP nonce). Moi khung: DOC het vi tri truoc roi moi GHI (tranh layout thrash). Dung han khi moi icon da lang.
 */
function useMagnify(containerRef, base, reduce) {
  const st = useRef({ x: Infinity, raf: 0, last: 0, cur: new WeakMap() });
  useEffect(() => {
    const s = st.current;
    const el = containerRef.current;
    if (!el) return undefined;
    const step = (now) => {
      s.raf = 0;
      const dt = Math.min(1 / 30, Math.max(1 / 240, s.last ? (now - s.last) / 1000 : 1 / 60));
      s.last = now;
      let moving = false;
      const btns = [...el.querySelectorAll("[data-dock-btn]")];
      const centers = btns.map((b) => { const r = b.getBoundingClientRect(); return r.left + r.width / 2; }); // doc 1 lan
      btns.forEach((btn, i) => {
        const d = s.x - centers[i];
        const k = reduce || !Number.isFinite(d) ? 0 : Math.max(0, 1 - Math.abs(d) / RANGE);
        const ease = k * k * (3 - 2 * k); // smoothstep: suon cong mem nhu Dock that
        const target = { size: base + (Math.round(base * MAGNIFY) - base) * ease, lift: -LIFT * ease };
        const c = s.cur.get(btn) || { size: base, lift: 0, vs: 0, vl: 0 };
        if (reduce) Object.assign(c, target, { vs: 0, vl: 0 });
        else {
          c.vs += (STIFF * (target.size - c.size) - DAMP * c.vs) * dt;
          c.vl += (STIFF * (target.lift - c.lift) - DAMP * c.vl) * dt;
          c.size += c.vs * dt;
          c.lift += c.vl * dt;
          if (Math.abs(c.size - target.size) < 0.2 && Math.abs(c.lift - target.lift) < 0.2 && Math.abs(c.vs) + Math.abs(c.vl) < 4) {
            Object.assign(c, target, { vs: 0, vl: 0 });
          } else moving = true;
        }
        s.cur.set(btn, c);
        btn.style.width = btn.style.height = `${c.size.toFixed(2)}px`;
        btn.parentElement.style.transform = Math.abs(c.lift) > 0.01 ? `translateY(${c.lift.toFixed(2)}px)` : "";
      });
      if (moving) s.raf = requestAnimationFrame(step);
      else s.last = 0;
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

// Mo ung dung tu Dock: icon nay 2 nhip kieu macOS (nhip 2 thap hon), co nhe khi cham day
const BOUNCE = [
  { transform: "translateY(0) scale(1, 1)" },
  { transform: "translateY(-16px) scale(0.96, 1.04)", offset: 0.28, easing: "cubic-bezier(0.33, 0, 0.67, 1)" },
  { transform: "translateY(0) scale(1.06, 0.94)", offset: 0.55, easing: "cubic-bezier(0.33, 0, 0.67, 1)" },
  { transform: "translateY(-6px) scale(0.99, 1.01)", offset: 0.75, easing: "cubic-bezier(0.33, 0, 0.67, 1)" },
  { transform: "translateY(0) scale(1, 1)" },
];

function DockItem({ label, icon: Icon, tint, state, onClick, onPrefetch, reduce, base, locked = false, testId }) {
  const bounceRef = useRef(null);

  const press = () => {
    // mo ung dung: nay 2 nhip nhu macOS (Web Animations API - khong remount, giu focus)
    if (state === "closed" && !reduce) bounceRef.current?.animate?.(BOUNCE, { duration: 640 });
    onClick();
  };

  return (
    <div className="group/item relative flex flex-col items-center">
      <span aria-hidden="true" className="pointer-events-none absolute -top-12 translate-y-1 scale-95 whitespace-nowrap rounded-full border border-[var(--glass-border)] bg-[color-mix(in_srgb,var(--color-ink-950)_82%,transparent)] px-3 py-1 text-xs font-medium text-stone-100 opacity-0 shadow-[var(--lg-inset),0_8px_24px_-10px_rgb(var(--shade)/0.8)] backdrop-blur-md backdrop-saturate-[1.8] transition-[opacity,translate,scale] duration-300 ease-[var(--ease-spring)] group-hover/item:translate-y-0 group-hover/item:scale-100 group-hover/item:opacity-100 group-has-[:focus-visible]/item:scale-100 group-has-[:focus-visible]/item:translate-y-0 group-has-[:focus-visible]/item:opacity-100">
        {label}
      </span>
      <div className="will-change-transform">
        <div ref={bounceRef} className="origin-bottom">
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
              // Icon kinh long (squircle): KHONG backdrop-blur rieng - Dock da lam mo nen phia sau; 14 lop blur long nhau
              // phai ve lai moi khung khi phong to -> bo di cho muot. Vien khuc xa + bong trong tao do day cua kinh.
              "relative grid place-items-center overflow-hidden rounded-[30%] border",
              "bg-[linear-gradient(160deg,rgb(var(--lg-fill)/0.16),rgb(var(--lg-fill)/0.03)_55%,rgb(var(--lg-fill)/0.08))]",
              "transition-[border-color,box-shadow,scale] duration-300 ease-[var(--ease-spring)] motion-safe:active:scale-90",
              state === "active"
                ? "border-[rgb(var(--lg-fill)/0.32)] shadow-[0_0_22px_-6px_color-mix(in_srgb,var(--glow-color)_85%,transparent),var(--lg-inset)]"
                : "border-[rgb(var(--lg-fill)/0.13)] shadow-[var(--lg-inset),0_6px_14px_-8px_rgb(var(--shade)/0.7)] hover:border-[rgb(var(--lg-fill)/0.28)] hover:shadow-[0_0_20px_-6px_color-mix(in_srgb,var(--glow-color)_70%,transparent),var(--lg-inset)]",
            ].join(" ")}
          >
            <span aria-hidden="true" className="absolute inset-x-[10%] top-[2%] h-[48%] rounded-[40%_40%_50%_50%/60%_60%_40%_40%] bg-gradient-to-b from-[rgb(var(--lg-spec)/0.28)] to-transparent" />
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
  // Giot nuoc trong: vien be cong anh nen (Trai Dat / sao) - icon da du tuong phan nen chi mo rat nhe
  const stream = useStreaming(); // dang xem may ao -> tat khuc xa SVG (bo loc dat nhat), nhuong GPU cho iframe
  useLiquidRefraction(ref, { blur: 2.5, saturate: 1.9, strength: 1.1, enabled: !stream });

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
          "glass-fill neon-frame backdrop-blur-2xl backdrop-saturate-[1.8]",
        ].join(" ")}
      >
        <div aria-hidden="true" className="glass-rim" />
        <div aria-hidden="true" className="glass-edge inset-0 h-auto" />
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
