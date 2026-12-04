"use client";

// Man hinh Desktop toi gian: mua roi (nen) + dong ho + Daily Quote + icon ung dung.
// Moi chuc nang khac nam trong cua so ung dung (mo tu icon / Dock / Ctrl K).
import { useRouter } from "next/navigation";
import { Gamepad2 } from "lucide-react";
import { APPS } from "../_apps/registry";
import { useDesktop } from "./DesktopContext";
import { useDealsHidden } from "../_lib/deals";
import Clock from "./Clock";
import DailyQuote from "./DailyQuote";

// Xuat hien lan luot (CSS thuan, chay ngay tu HTML server - khong cho JS). Lop literal de Tailwind sinh ra.
const DELAYS = ["[animation-delay:60ms]", "[animation-delay:100ms]", "[animation-delay:140ms]", "[animation-delay:180ms]",
  "[animation-delay:220ms]", "[animation-delay:260ms]", "[animation-delay:300ms]", "[animation-delay:340ms]", "[animation-delay:380ms]"];

function DesktopIcon({ label, icon: Icon, tint, onClick, onPrefetch, testId, index }) {
  return (
    <button
      type="button"
      onClick={onClick}
      onPointerEnter={onPrefetch}
      onFocus={onPrefetch}
      data-testid={testId}
      className={`group/icon flex min-h-11 w-full max-w-[6rem] flex-col items-center rounded-2xl p-1.5 transition-transform duration-150 motion-safe:animate-icon-in motion-safe:active:scale-95 sm:w-24 ${DELAYS[index] || DELAYS.at(-1)}`}
    >
      <span className="glass-fill neon-frame lift-glow relative grid size-14 place-items-center overflow-hidden rounded-tile backdrop-blur-md backdrop-saturate-[1.8] group-hover/icon:neon-frame-active group-hover/icon:scale-105 group-focus-visible/icon:neon-frame-active group-focus-visible/icon:scale-105 motion-reduce:!scale-100 sm:size-16">
        <span aria-hidden="true" className="absolute inset-x-1.5 top-px h-1/2 rounded-[calc(var(--radius-tile)-3px)] rounded-b-[50%] bg-gradient-to-b from-[rgb(var(--lg-spec)/0.22)] to-transparent" />
        <Icon className={`relative size-7 ${tint} drop-shadow-[0_0_10px_currentColor] sm:size-8`} strokeWidth={1.4} aria-hidden="true" />
      </span>
      <span className="mt-2 line-clamp-2 max-w-[6.5rem] text-center text-xs font-medium leading-tight text-stone-300 [text-shadow:0_1px_6px_var(--text-halo)] group-hover/icon:text-white">
        {label}
      </span>
    </button>
  );
}

export default function HomeScreen({ initialQuote = null, dealsMeta = null }) {
  const { openApp, prefetchApp } = useDesktop();
  const router = useRouter();
  const dealsHidden = useDealsHidden(dealsMeta);

  const icons = [
    ...APPS.filter((a) => !(a.id === "deals" && dealsHidden)).map((a) => ({ id: a.id, label: a.title, icon: a.icon, tint: a.tint, onClick: () => openApp(a.id), onPrefetch: () => prefetchApp?.(a.id) })),
    { id: "arcade", label: "Trạm Game", icon: Gamepad2, tint: "text-accent-300", onClick: () => router.push("/arcade"), onPrefetch: () => router.prefetch("/arcade") },
  ];

  return (
    <main id="noi-dung" tabIndex={-1} className="outline-none relative mx-auto flex min-h-dvh w-full max-w-7xl flex-col gap-10 px-4 pb-36 pt-14 min-[360px]:px-5 sm:px-10 sm:pt-20 xl:flex-row xl:items-start xl:justify-between xl:gap-16">
      <h1 className="sr-only">Tộc vinhuni · WebOS</h1>
      <section aria-label="Đồng hồ và lời sấm hôm nay" className="flex flex-col items-center gap-8 text-center xl:items-start xl:text-left">
        <Clock />
        <DailyQuote initialQuote={initialQuote} />
      </section>

      <nav aria-label="Ứng dụng" data-testid="desktop-icons"
        className="grid w-full max-w-[20rem] grid-cols-2 justify-items-center gap-x-1 gap-y-4 self-center min-[280px]:grid-cols-3 sm:max-w-[26rem] sm:grid-cols-4 sm:gap-x-3 md:max-w-[33rem] md:grid-cols-5 lg:max-w-[40rem] lg:grid-cols-6 xl:self-start"
      >
        {icons.map((it, i) => (
          <DesktopIcon key={it.id} index={i} label={it.label} icon={it.icon} tint={it.tint} onClick={it.onClick} onPrefetch={it.onPrefetch} testId={`desktop-icon-${it.id}`} />
        ))}
      </nav>
    </main>
  );
}
