"use client";

// Man hinh Desktop: mua roi (nen) + dong ho + Daily Quote + hero (web dung de lam gi + 3 nut chinh) + 3 tien ich
// dung nhieu + "Tiện ích khác" + "Vì sao nên dùng?" + icon ung dung. Moi chuc nang nam trong cua so ung dung
// (mo tu the / icon / Dock / Ctrl K); the dung lien ket deep link that /?app=... (giu dinh dang cu).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, AtSign, BookHeart, CalendarDays, Check, Clapperboard, Coins, Gamepad2, MoonStar, NotebookPen, PenLine, Sparkles } from "lucide-react";
import { buttonClass } from "../_ui/Button";
import { BETA_NOTE, REFERENCE_NOTE } from "../_ui/site-notes";
import { APPS } from "../_apps/registry";
import { useDesktop } from "./DesktopContext";
import { useDealsHidden } from "../_lib/deals";
import { useStoreMode } from "../_lib/channel";
import { isStoreHiddenApp } from "@/lib/store-channel";
import Clock from "./Clock";
import DailyQuote from "./DailyQuote";

// Xuat hien lan luot (CSS thuan, chay ngay tu HTML server - khong cho JS). Lop literal de Tailwind sinh ra.
// 8 icon dau so le 40ms (--stagger-step); tu icon thu 9 hien ngay, khong bat nguoi dung cho.
const DELAYS = ["[animation-delay:60ms]", "[animation-delay:100ms]", "[animation-delay:140ms]", "[animation-delay:180ms]",
  "[animation-delay:220ms]", "[animation-delay:260ms]", "[animation-delay:300ms]", "[animation-delay:340ms]"];

function DesktopIcon({ label, icon: Icon, tint, onClick, onPrefetch, testId, index }) {
  return (
    <button
      type="button"
      onClick={onClick}
      onPointerEnter={onPrefetch}
      onFocus={onPrefetch}
      data-testid={testId}
      className={`group/icon flex min-h-11 w-full max-w-[6rem] flex-col items-center rounded-2xl p-1.5 sm:w-24 ${index < DELAYS.length ? `motion-safe:animate-icon-in ${DELAYS[index]}` : ""}`}
    >
      <span className="lg lg-flat grid size-14 place-items-center overflow-hidden rounded-tile transition-transform duration-[var(--dur-base)] ease-[var(--ease-spring)] group-hover/icon:scale-105 group-focus-visible/icon:scale-105 group-active/icon:scale-[0.96] group-active/icon:duration-[var(--dur-press)] motion-reduce:!scale-100 sm:size-16">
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
  { href: "/gia-vang", label: "Giá vàng" },
  { href: "/ty-gia", label: "Tỷ giá" },
  { href: "/quyen-gop", label: "Quyên góp" },
  { href: "/dieu-khoan", label: "Điều khoản" },
  { href: "/chinh-sach-bao-mat", label: "Chính sách quyền riêng tư" },
  { href: "/ho-tro", label: "Hỗ trợ" },
];

// Deep link giu dinh dang cu (/?app=<id>&tab=<tab>) -> HTML co lien ket that (khong JS / mo tab moi van dung);
// bam thuong thi mo cua so ngay tren Sanh, khong tai lai trang.
const deepLink = (q) => `/?app=${q.app}${q.tab ? `&tab=${q.tab}` : ""}`;

function AppLink({ q, onOpen, onPrefetch, className, children, testId }) {
  const click = (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onOpen(q);
  };
  return (
    <Link href={deepLink(q)} prefetch={false} scroll={false} onClick={click} onPointerEnter={() => onPrefetch(q.app)} onFocus={() => onPrefetch(q.app)}
      data-testid={testId} className={className}>
      {children}
    </Link>
  );
}

const CTAS = [
  { app: "huyenhoc", tab: "quesang", label: "Xem Quẻ sáng", icon: BookHeart, primary: true },
  { app: "tienich", tab: "vang", label: "Xem giá vàng", icon: Coins },
  { app: "aiwrite", label: "Dùng AI Viết", icon: PenLine },
];

// 4 tien ich chinh (the lon) + phan con lai o "Tiện ích khác". Task 52: them Tarot (truoc day chi nam chung
// "Tử vi · Tarot" va mo tab Tu vi -> khong co loi vao Tarot nao tren Sanh); AI Viết + Giá vàng da co nut o hero.
const TOP = [
  { app: "huyenhoc", tab: "quesang", label: "Quẻ sáng", note: "Lá Tarot và tóm tắt ngày tốt – xấu mỗi sáng", icon: BookHeart },
  { app: "tienich", tab: "vang", label: "Giá vàng", note: "SJC, nhẫn trơn, vàng thế giới – ghi rõ nguồn và giờ", icon: Coins },
  { app: "huyenhoc", tab: "ngaytot", label: "Ngày tốt", note: "Lịch vạn sự, giờ hoàng đạo, chọn ngày theo việc", icon: CalendarDays },
  { app: "huyenhoc", tab: "tarot", label: "Bói bài Tarot", note: "Rút bài 78 lá, giải nghĩa từng lá, lá bài hôm nay", icon: Sparkles },
];
const OTHER = [
  { app: "aiwrite", label: "AI Viết", icon: PenLine },
  { app: "notes", label: "Ghi chú", icon: NotebookPen },
  { app: "social", label: "TikTok · IG", icon: AtSign },
  { app: "cinema", label: "Rạp phim", icon: Clapperboard },
  { app: "tienich", tab: "tygia", label: "Tỷ giá", icon: Coins },
  { app: "huyenhoc", tab: "tuvi", label: "Tử vi", icon: MoonStar },
];

const WHY = [
  { title: "Miễn phí, không cần cài đặt", text: "Mở trình duyệt là dùng được trên điện thoại lẫn máy tính. Mọi tiện ích đều miễn phí." },
  { title: "Không bắt buộc tài khoản", text: "Ghi chú, việc cần làm và nhật ký quẻ lưu ngay trên máy bạn." },
  { title: "Số liệu ghi rõ nguồn", text: "Giá vàng, tỷ giá luôn kèm nguồn và giờ cập nhật; khi nguồn lỗi, trang báo rõ thay vì tự đưa ra con số." },
];

const GUIDE_LINKS = [
  { href: "/que-sang", label: "Quẻ sáng" },
  { href: "/ngay-tot", label: "Ngày tốt" },
  { href: "/tarot", label: "Tarot" },
  { href: "/ai-viet", label: "AI Viết" },
  { href: "/ghi-chu", label: "Ghi chú" },
  { href: "/gia-vang", label: "Giá vàng" },
  { href: "/cinema", label: "Rạp phim" },
];

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]";

/** Hero: web dung de lam gi + 3 nut chinh. Render tu server (khong CLS, khong cho JS). */
function Hero({ onOpen, onPrefetch }) {
  return (
    <section aria-labelledby="hero-h" data-testid="home-hero" className="flex w-full max-w-md flex-col items-center gap-4 motion-safe:animate-icon-in [animation-delay:80ms] xl:items-start">
      <h1 id="hero-h" className="font-heading text-4xl font-semibold leading-tight text-stone-50 [text-shadow:0_1px_10px_var(--text-halo)] sm:text-5xl">
        {/* Ban cua hang (app Diejj134): ten + mo ta chi gom tien ich co trong app (xem lib/store-channel.js) */}
        <span data-store-hide="">Website của Trọng Đại<span className="sr-only"> · Mọi tiện ích trong một trang</span></span>
        <span data-store-only="">Diejj134</span>
      </h1>
      <p className="text-base leading-relaxed text-stone-200 [text-shadow:0_1px_6px_var(--text-halo)]">
        <span data-store-hide="">Mọi tiện ích cần dùng mỗi ngày trong một trang: xem ngày, giá vàng, AI viết, ghi chú, rạp phim và quẻ sáng.</span>
        <span data-store-only="">Tiện ích hằng ngày trong một ứng dụng: giá vàng, tỷ giá, lãi suất, ngày tốt, Tarot, ghi chú và quẻ sáng.</span>
      </p>
      <div className="flex w-full flex-col gap-2 min-[400px]:flex-row min-[400px]:flex-wrap min-[400px]:justify-center xl:justify-start">
        {CTAS.map((c) => (
          <AppLink key={c.label} q={c} onOpen={onOpen} onPrefetch={onPrefetch} testId={`home-cta-${c.tab || c.app}`}
            className={buttonClass({ variant: c.primary ? "primary" : "secondary", className: "justify-center" })}>
            <c.icon className="size-4" aria-hidden="true" /> {c.label}
          </AppLink>
        ))}
      </div>
    </section>
  );
}

/** 4 the tien ich chinh + "Tiện ích khác" + lien ket trang huong dan. */
function QuickCard({ onOpen, onPrefetch }) {
  return (
    <section aria-labelledby="quick-h" data-testid="home-quick"
      className="lg lg-2 w-full max-w-md rounded-[var(--glass-radius-lg)] p-4 text-left motion-safe:animate-icon-in [animation-delay:120ms]">
      <h2 id="quick-h" className="font-medium text-stone-100">Tiện ích chính</h2>
      <ul className="mt-3 grid grid-cols-1 gap-2">
        {TOP.map((q) => (
          <li key={q.label}>
            <AppLink q={q} onOpen={onOpen} onPrefetch={onPrefetch} testId={`home-quick-${q.tab || q.app}`}
              className={`flex min-h-14 w-full items-center gap-3 rounded-control border border-white/10 bg-white/[0.04] px-3 py-2.5 text-stone-200 transition hover:border-white/25 hover:bg-white/[0.08] hover:text-white ${FOCUS}`}>
              <q.icon className="size-6 shrink-0" strokeWidth={1.5} aria-hidden="true" />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-stone-100">{q.label}</span>
                <span className="block text-xs leading-snug text-stone-400">{q.note}</span>
              </span>
            </AppLink>
          </li>
        ))}
      </ul>

      <div className="mt-4 flex items-center justify-between gap-3">
        <h3 className="text-sm font-medium text-stone-200">Tiện ích khác</h3>
        <Link href="/gioi-thieu" prefetch={false} aria-label="Xem tất cả tiện ích"
          className={`inline-flex min-h-11 items-center gap-1 rounded-control px-2 text-sm text-stone-300 transition hover:text-white ${FOCUS}`}>
          Tất cả <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
      <ul className="mt-1 grid grid-cols-3 gap-2 min-[400px]:grid-cols-5">
        {OTHER.map((q) => (
          <li key={q.label}>
            <AppLink q={q} onOpen={onOpen} onPrefetch={onPrefetch} testId={`home-other-${q.tab || q.app}`}
              className={`flex min-h-16 w-full flex-col items-center justify-center gap-1.5 rounded-control border border-white/10 bg-white/[0.04] px-1.5 py-2 text-center text-xs leading-tight text-stone-200 transition hover:border-white/25 hover:bg-white/[0.08] hover:text-white ${FOCUS}`}>
              <q.icon className="size-5" strokeWidth={1.5} aria-hidden="true" />
              {q.label}
            </AppLink>
          </li>
        ))}
      </ul>

      <nav aria-label="Hướng dẫn tiện ích" className="mt-3 flex flex-wrap items-center gap-x-1 text-xs text-stone-400">
        <span className="pr-1">Hướng dẫn:</span>
        {GUIDE_LINKS.map((l) => (
          <Link key={l.href} href={l.href} prefetch={false} className={`inline-flex min-h-9 items-center rounded px-1.5 underline-offset-4 hover:text-white hover:underline ${FOCUS}`}>{l.label}</Link>
        ))}
      </nav>
    </section>
  );
}

/** "Vì sao nên dùng?" - 3 diem dung su that (khong so lieu nguoi dung / danh gia). */
function WhyUse() {
  return (
    <section aria-labelledby="why-h" data-testid="home-why" className="w-full max-w-md text-left motion-safe:animate-icon-in [animation-delay:160ms]">
      <h2 id="why-h" className="font-heading text-2xl font-semibold text-stone-100 [text-shadow:0_1px_6px_var(--text-halo)]">Vì sao nên dùng?</h2>
      <ul className="mt-3 space-y-2">
        {WHY.map((w) => (
          <li key={w.title} className="flex gap-3 rounded-control border border-white/10 bg-black/40 px-3 py-2.5">
            <Check className="mt-0.5 size-4 shrink-0 text-accent-300" aria-hidden="true" />
            <span>
              <span className="block text-sm font-medium text-stone-100">{w.title}</span>
              <span className="block text-sm leading-relaxed text-stone-300">{w.text}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function HomeScreen({ initialQuote = null, dealsMeta = null }) {
  const { openApp, prefetchApp } = useDesktop();
  const router = useRouter();
  const dealsHidden = useDealsHidden(dealsMeta);
  const store = useStoreMode();

  const icons = [
    ...APPS.filter((a) => !(a.id === "deals" && dealsHidden) && !(store && isStoreHiddenApp(a.id))).map((a) => ({ id: a.id, label: a.title, icon: a.icon, tint: a.tint, onClick: () => openApp(a.id), onPrefetch: () => prefetchApp?.(a.id) })),
    ...(store ? [] : [{ id: "arcade", label: "Trạm Game", icon: Gamepad2, tint: "text-accent-300", onClick: () => router.push("/arcade"), onPrefetch: () => router.prefetch("/arcade") }]),
  ];

  const open = (q) => openApp(q.app, q.tab ? { tab: q.tab } : undefined);
  const prefetch = (id) => prefetchApp?.(id);

  return (
    <main id="noi-dung" tabIndex={-1} className="outline-none relative mx-auto flex min-h-dvh w-full max-w-7xl flex-col gap-10 px-4 pb-[calc(var(--dock-safe)+2.5rem)] pt-14 min-[360px]:px-5 sm:px-10 sm:pt-20 xl:flex-row xl:items-start xl:justify-between xl:gap-16">
      <div className="flex flex-col items-center gap-8 text-center xl:items-start xl:text-left">
        <section aria-label="Đồng hồ và lời sấm hôm nay" className="flex flex-col items-center gap-8 xl:items-start">
          <Clock />
          <DailyQuote initialQuote={initialQuote} />
        </section>
        <Hero onOpen={open} onPrefetch={prefetch} />
        <QuickCard onOpen={open} onPrefetch={prefetch} />
        <WhyUse />

        {/* Lien ket phap ly / ho tro + ghi chu thu nghiem: luon thay duoc tu sanh (nam tren Dock nho padding-bottom = --dock-safe cua main) */}
        <footer className="w-full max-w-md text-xs text-stone-400">
          <nav aria-label="Thông tin" className="flex flex-wrap justify-center gap-x-1 xl:justify-start">
            {FOOTER.map((l) => (
              <Link key={l.href} href={l.href} prefetch={false} className="inline-flex min-h-11 items-center px-2 text-stone-400 [text-shadow:0_1px_6px_var(--text-halo)] hover:text-accent-100 hover:underline">{l.label}</Link>
            ))}
          </nav>
          <p className="mt-1 px-2 leading-relaxed text-stone-400 [text-shadow:0_1px_6px_var(--text-halo)]">{BETA_NOTE} {REFERENCE_NOTE}</p>
        </footer>
      </div>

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
