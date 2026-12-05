"use client";

// Man hinh Desktop toi gian: mua roi (nen) + dong ho + Daily Quote + icon ung dung.
// Moi chuc nang khac nam trong cua so ung dung (mo tu icon / Dock / Ctrl K).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Gamepad2, Smartphone } from "lucide-react";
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

const FOOTER = [
  { href: "/gioi-thieu", label: "Giới thiệu" },
  { href: "/pricing", label: "Bảng giá" },
  { href: "/chinh-sach-bao-mat", label: "Bảo mật" },
  { href: "/dieu-khoan", label: "Điều khoản" },
];

/** The gioi thieu tinh nang chu luc ngay o sanh: nguoi moi thay ngay web dung de lam gi. Render tu server (khong CLS). */
function CloudPhoneCard({ onOpen, onPrefetch }) {
  return (
    <section aria-labelledby="cloud-phone-h" data-testid="home-cloud-phone"
      className="glass-fill neon-frame w-full max-w-md rounded-panel p-4 text-left backdrop-blur-md motion-safe:animate-icon-in [animation-delay:120ms]">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-tile border border-emerald-300/20 bg-emerald-400/[0.08]">
          <Smartphone className="size-5 text-emerald-300" strokeWidth={1.5} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 id="cloud-phone-h" className="font-medium text-stone-100">Cloud Phone</h2>
          <p className="mt-0.5 text-sm leading-snug text-stone-400">Điện thoại Android 14 thật trên đám mây – mở ngay trong trình duyệt, không cài đặt.</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={onOpen} onPointerEnter={onPrefetch} onFocus={onPrefetch}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-control border border-emerald-300/30 bg-emerald-400/[0.12] px-3.5 text-sm font-medium text-emerald-100 transition hover:bg-emerald-400/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
          <Smartphone className="size-4" aria-hidden="true" /> Mở Cloud Phone
        </button>
        <Link href="/gioi-thieu" prefetch={false}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-control border border-white/10 bg-white/[0.04] px-3.5 text-sm text-stone-300 transition hover:text-accent-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
          Tìm hiểu <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </section>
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
      <h1 className="sr-only">Tộc vinhuni · Cloud Phone Android ngay trong trình duyệt</h1>
      <section aria-label="Đồng hồ và lời sấm hôm nay" className="flex flex-col items-center gap-8 text-center xl:items-start xl:text-left">
        <Clock />
        <DailyQuote initialQuote={initialQuote} />
        <CloudPhoneCard onOpen={() => openApp("phone")} onPrefetch={() => prefetchApp?.("phone")} />
      </section>

      <nav aria-label="Ứng dụng" data-testid="desktop-icons"
        className="grid w-full max-w-[20rem] grid-cols-2 justify-items-center gap-x-1 gap-y-4 self-center min-[280px]:grid-cols-3 sm:max-w-[26rem] sm:grid-cols-4 sm:gap-x-3 md:max-w-[33rem] md:grid-cols-5 lg:max-w-[40rem] lg:grid-cols-6 xl:self-start"
      >
        {icons.map((it, i) => (
          <DesktopIcon key={it.id} index={i} label={it.label} icon={it.icon} tint={it.tint} onClick={it.onClick} onPrefetch={it.onPrefetch} testId={`desktop-icon-${it.id}`} />
        ))}
      </nav>

      {/* Lien ket phap ly / gioi thieu: luon thay duoc tu sanh (nam tren Dock nho pb-36 cua main) */}
      <nav aria-label="Thông tin" className="flex flex-wrap justify-center gap-x-1 text-xs text-stone-500 xl:absolute xl:bottom-28 xl:left-10 xl:justify-start">
        {FOOTER.map((l) => (
          <Link key={l.href} href={l.href} prefetch={false} className="inline-flex min-h-11 items-center px-2 text-stone-400 [text-shadow:0_1px_6px_var(--text-halo)] hover:text-accent-100 hover:underline">{l.label}</Link>
        ))}
      </nav>
    </main>
  );
}
