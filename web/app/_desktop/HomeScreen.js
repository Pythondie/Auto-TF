"use client";

// Man hinh Desktop toi gian: mua roi (nen) + dong ho + Daily Quote + icon ung dung.
// Moi chuc nang khac nam trong cua so ung dung (mo tu icon / Dock / Ctrl K).
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Gamepad2 } from "lucide-react";
import { useEffect, useState } from "react";
import { APPS } from "../_apps/registry";
import { useDesktop } from "./DesktopContext";
import Clock from "./Clock";
import DailyQuote from "./DailyQuote";

function DesktopIcon({ label, icon: Icon, tint, onClick, testId, index, animate }) {
  const body = (
    <>
      <span className="glass-fill neon-frame relative grid size-14 place-items-center rounded-tile backdrop-blur-2xl transition duration-300 group-hover/icon:neon-frame-active group-hover/icon:-translate-y-0.5 group-focus-visible/icon:neon-frame-active sm:size-16">
        <span aria-hidden="true" className="absolute inset-x-2 top-0.5 h-1/2 rounded-[calc(var(--radius-tile)-4px)] bg-gradient-to-b from-white/[0.12] to-transparent" />
        <Icon className={`relative size-7 ${tint} drop-shadow-[0_0_10px_currentColor] sm:size-8`} strokeWidth={1.4} aria-hidden="true" />
      </span>
      <span className="mt-2 line-clamp-2 max-w-[6.5rem] text-center text-xs font-medium leading-tight text-stone-300 [text-shadow:0_1px_6px_var(--text-halo)] group-hover/icon:text-white">
        {label}
      </span>
    </>
  );
  const cls = "group/icon flex w-[5.5rem] flex-col items-center rounded-2xl p-1.5 outline-none sm:w-24";
  // Chi tao phan tu motion sau khi mount (tranh style inline trong HTML server - CSP nonce)
  if (!animate) {
    return <button type="button" onClick={onClick} data-testid={testId} className={cls}>{body}</button>;
  }
  return (
    <motion.button
      type="button"
      onClick={onClick}
      data-testid={testId}
      className={cls}
      initial={{ opacity: 0, y: 14, scale: 0.92 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 260, damping: 22, delay: 0.15 + index * 0.045 }}
      whileTap={{ scale: 0.92 }}
    >
      {body}
    </motion.button>
  );
}

export default function HomeScreen() {
  const { openApp } = useDesktop();
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const icons = [
    ...APPS.map((a) => ({ id: a.id, label: a.title, icon: a.icon, tint: a.tint, onClick: () => openApp(a.id) })),
    { id: "arcade", label: "Trạm Game", icon: Gamepad2, tint: "text-accent-300", onClick: () => router.push("/arcade") },
  ];

  return (
    <main className="relative mx-auto flex min-h-dvh w-full max-w-7xl flex-col gap-10 px-5 pb-36 pt-14 sm:px-10 sm:pt-20 lg:flex-row lg:items-start lg:justify-between lg:gap-16">
      <h1 className="sr-only">Tộc vinhuni · WebOS</h1>
      <section aria-label="Đồng hồ và lời sấm hôm nay" className="flex flex-col items-center gap-8 text-center lg:items-start lg:text-left">
        <Clock />
        <DailyQuote />
      </section>

      <nav aria-label="Ứng dụng" data-testid="desktop-icons"
        className="grid grid-cols-4 justify-items-center gap-x-1 gap-y-4 self-center sm:grid-cols-4 lg:grid-flow-col lg:grid-cols-none lg:grid-rows-4 lg:self-start lg:gap-x-3"
      >
        {icons.map((it, i) => (
          <DesktopIcon key={it.id} index={i} animate={mounted} label={it.label} icon={it.icon} tint={it.tint} onClick={it.onClick} testId={`desktop-icon-${it.id}`} />
        ))}
      </nav>
    </main>
  );
}
