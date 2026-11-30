"use client";

// Man hinh Desktop toi gian: mua roi (nen) + dong ho + Daily Quote + icon ung dung.
// Moi chuc nang khac nam trong cua so ung dung (mo tu icon / Dock / Ctrl K).
import { useRouter } from "next/navigation";
import { Gamepad2 } from "lucide-react";
import { APPS } from "../_apps/registry";
import { useDesktop } from "./DesktopContext";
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
      className={`group/icon flex min-h-11 w-[5.5rem] flex-col items-center rounded-2xl p-1.5 transition-transform duration-150 motion-safe:animate-icon-in motion-safe:active:scale-95 sm:w-24 ${DELAYS[index] || DELAYS.at(-1)}`}
    >
      <span className="glass-fill neon-frame lift-glow relative grid size-14 place-items-center rounded-tile backdrop-blur-2xl group-hover/icon:neon-frame-active group-hover/icon:scale-105 group-focus-visible/icon:neon-frame-active group-focus-visible/icon:scale-105 motion-reduce:!scale-100 sm:size-16">
        <span aria-hidden="true" className="absolute inset-x-2 top-0.5 h-1/2 rounded-[calc(var(--radius-tile)-4px)] bg-gradient-to-b from-white/[0.12] to-transparent" />
        <Icon className={`relative size-7 ${tint} drop-shadow-[0_0_10px_currentColor] sm:size-8`} strokeWidth={1.4} aria-hidden="true" />
      </span>
      <span className="mt-2 line-clamp-2 max-w-[6.5rem] text-center text-xs font-medium leading-tight text-stone-300 [text-shadow:0_1px_6px_var(--text-halo)] group-hover/icon:text-white">
        {label}
      </span>
    </button>
  );
}

export default function HomeScreen({ initialQuote = null }) {
  const { openApp, prefetchApp } = useDesktop();
  const router = useRouter();

  const icons = [
    ...APPS.map((a) => ({ id: a.id, label: a.title, icon: a.icon, tint: a.tint, onClick: () => openApp(a.id), onPrefetch: () => prefetchApp?.(a.id) })),
    { id: "arcade", label: "Trạm Game", icon: Gamepad2, tint: "text-accent-300", onClick: () => router.push("/arcade"), onPrefetch: () => router.prefetch("/arcade") },
  ];

  return (
    <main id="noi-dung" tabIndex={-1} className="outline-none relative mx-auto flex min-h-dvh w-full max-w-7xl flex-col gap-10 px-5 pb-36 pt-14 sm:px-10 sm:pt-20 lg:flex-row lg:items-start lg:justify-between lg:gap-16">
      <h1 className="sr-only">Tộc vinhuni · WebOS</h1>
      <section aria-label="Đồng hồ và lời sấm hôm nay" className="flex flex-col items-center gap-8 text-center lg:items-start lg:text-left">
        <Clock />
        <DailyQuote initialQuote={initialQuote} />
      </section>

      <nav aria-label="Ứng dụng" data-testid="desktop-icons"
        className="grid grid-cols-4 justify-items-center gap-x-1 gap-y-4 self-center sm:grid-cols-4 lg:grid-flow-col lg:grid-cols-none lg:grid-rows-4 lg:self-start lg:gap-x-3"
      >
        {icons.map((it, i) => (
          <DesktopIcon key={it.id} index={i} label={it.label} icon={it.icon} tint={it.tint} onClick={it.onClick} onPrefetch={it.onPrefetch} testId={`desktop-icon-${it.id}`} />
        ))}
      </nav>
    </main>
  );
}
