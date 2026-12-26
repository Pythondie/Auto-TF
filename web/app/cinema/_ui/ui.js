"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Film, KeyRound, Star, Tv } from "lucide-react";
import { GLASS_PANEL, GlassNav, GlassShellLayers } from "../../_components/glass";
import { ErrorState } from "../../_ui/States";
import SiteFooter from "../../_ui/SiteFooter";
import { posterSources } from "@/lib/poster";

/** Khung trang Rap phim: nut ve Sanh + tieu de bac + noi dung. */
/** serif: tieu de H1 dung Cormorant Garamond (trang huong dan tien ich) thay cho font tieu de cua giao dien. */
/** tarotBack: trong app "Tarot Oi" (kenh ?ch=tarot) hien nut ve /tarot thay cho "Sảnh" (CSS an "Sảnh" - lib/store-channel.js). */
export function CinemaShell({ title, kicker, actions, serif = false, tarotBack = true, children }) {
  return (
    <>
    <main id="noi-dung" tabIndex={-1} data-touch-scope="" data-dock-pad="" className="outline-none relative mx-auto w-full max-w-7xl px-4 pt-6 sm:px-8 sm:pt-10">
      {/* Thanh dieu huong kinh dinh tren, "co lai" khi cuon (GlassNav) */}
      <GlassNav label="Rạp phim" className="sticky top-3 z-40 mb-8 flex items-center justify-between gap-3 p-1.5">
        <Link href="/" prefetch={false}
          className="inline-flex min-h-11 items-center gap-2 rounded-full px-3.5 py-1.5 text-sm text-stone-200 transition-colors hover:bg-white/[0.07] hover:text-accent-100"
        >
          <ArrowLeft className="size-4" aria-hidden="true" /> Sảnh
        </Link>
        {tarotBack && (
          <Link href="/tarot" prefetch={false} data-ch-only="tarot"
            className="inline-flex min-h-11 items-center gap-2 rounded-full px-3.5 py-1.5 text-sm text-stone-200 transition-colors hover:bg-white/[0.07] hover:text-accent-100"
          >
            <ArrowLeft className="size-4" aria-hidden="true" /> Tarot Ơi
          </Link>
        )}
        {actions}
      </GlassNav>
      {(title || kicker) && (
        <header className="mb-8">
          {kicker && <p className="font-mono text-xs uppercase tracking-[0.4em] text-stone-500">{kicker}</p>}
          {title && <h1 className={`mt-3 pb-1 ${serif ? "font-heading" : "font-display"} text-5xl font-semibold leading-none tracking-[-0.02em] sm:text-6xl`}><span className="text-silver">{title}</span></h1>}
          <div aria-hidden="true" className="mt-5 flex max-w-xs items-center gap-3 text-stone-500/70">
            <span className="ornament" /><span className="text-xs">◆</span><span className="ornament reverse" />
          </div>
        </header>
      )}
      {children}
    </main>
    {/* Chan trang NGOAI <main>: dung landmark contentinfo, khong tinh vao noi dung chinh cua trang (cung le / khoang cach cu) */}
    <div className="mx-auto w-full max-w-7xl px-4 pb-24 sm:px-8">
      <SiteFooter className="mt-16" />
    </div>
    </>
  );
}

export function Glass({ as: Tag = "section", className = "", children, ...props }) {
  return (
    <Tag className={`${GLASS_PANEL} rounded-[var(--glass-radius)] ${className}`} {...props}>
      <GlassShellLayers />
      <div className="relative z-10">{children}</div>
    </Tag>
  );
}

/**
 * The poster: kinh toi, hover nang nhe + quang vang mo + lo mo ta.
 * priority: poster nam trong man hinh dau (LCP) -> tai ngay + uu tien cao, khong lazy. Chi dung src (w342, khong srcset):
 * React tu dua anh fetchPriority="high" khong srcset vao header HTTP Link (preload) -> trinh duyet tai ngay khi nhan header.
 */
export function PosterCard({ item, badge, priority = false }) {
  const TypeIcon = item.type === "tv" ? Tv : Film;
  const [broken, setBroken] = useState(false); // anh loi (mat mang / TMDB CDN) -> nen gradient + chu cai dau
  // loading="lazy" cua Chrome tai truoc ca 1250-2500px -> gan nhu ca luoi. Chi gan <img> khi the cach man hinh <= 200px.
  const [near, setNear] = useState(priority);
  const boxRef = useRef(null);
  useEffect(() => {
    const el = boxRef.current;
    if (near || !el) return undefined;
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) { setNear(true); io.disconnect(); }
    }, { rootMargin: "200px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);
  return (
    <Link
      href={`/cinema/${item.id}`}
      prefetch={false}
      className="group relative block overflow-hidden rounded-2xl border border-white/[0.07] bg-ink-900/70 shadow-[0_20px_40px_-24px_rgb(var(--shade)/0.95)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] transition duration-300 ease-[var(--ease-liquid)] hover:-translate-y-1.5 hover:border-accent-200/25 hover:shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-accent-400)_12%,transparent),0_0_42px_-10px_color-mix(in_srgb,var(--color-accent-400)_50%,transparent),0_30px_60px_-28px_rgb(var(--shade)/0.95)] focus-visible:border-accent-200/50 focus-visible:shadow-[0_0_36px_-8px_color-mix(in_srgb,var(--color-accent-400)_60%,transparent)]"
    >
      <div ref={boxRef} className="relative aspect-[2/3] overflow-hidden">
        {item.poster && !broken ? (near ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img {...(priority ? { src: posterSources(item.poster).src } : posterSources(item.poster))} alt={`Poster ${item.title}`} width={342} height={513}
            loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"} decoding="async" onError={() => setBroken(true)}
            className="size-full object-cover transition duration-300 ease-[var(--ease-liquid)] group-hover:scale-[1.06] group-hover:brightness-[0.55]"
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <noscript><img src={posterSources(item.poster).src} alt={`Poster ${item.title}`} width={342} height={513} className="size-full object-cover" /></noscript>
        )) : (
          <div className="grid size-full place-items-center bg-gradient-to-br from-blood-950 via-ink-800 to-ink-950 transition group-hover:brightness-75">
            <span className="font-display text-6xl text-stone-500">{item.title.slice(0, 1)}</span>
          </div>
        )}
        {/* Lop kinh bong + mo ta hien khi hover */}
        <div className="absolute inset-x-0 bottom-0 translate-y-3 bg-gradient-to-t from-black/95 via-black/70 to-transparent p-3 pt-10 opacity-0 transition duration-300 ease-[var(--ease-liquid)] group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">
          <p className="line-clamp-5 text-xs leading-relaxed text-stone-300">{item.overview && item.overviewLang !== "en" ? item.overview : "Chưa có mô tả tiếng Việt."}</p>
        </div>
        <div className="absolute left-2 top-2 flex flex-wrap gap-1">
          <span className="lg-chip inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs text-stone-200">
            <TypeIcon className="size-3" /> {item.type === "tv" ? "Phim bộ" : "Phim lẻ"}
          </span>
          {badge && <span className="lg-chip rounded-full px-2 py-0.5 text-xs text-accent-100">{badge}</span>}
        </div>
        {item.rating ? (
          <span className="lg-chip absolute right-2 top-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-xs text-accent-100">
            <Star className="size-3 fill-accent-300 text-accent-300" /> {item.rating.toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
          </span>
        ) : null}
      </div>
      <div className="px-3 pb-3 pt-2.5">
        {/* min-h 2 dong: the luon cao bang nhau va bang PosterSkeleton -> thay skeleton bang du lieu khong dich chuyen bo cuc (CLS) */}
        <p className="line-clamp-2 min-h-[2lh] text-sm font-medium leading-snug text-stone-100 transition group-hover:text-accent-50">{item.title}</p>
        <p className="mt-0.5 font-mono text-xs text-stone-500">{item.year || "—"}</p>
      </div>
    </Link>
  );
}

export function PosterSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-white/[0.05] bg-white/[0.02]">
      <div className="skeleton aspect-[2/3] motion-safe:animate-shimmer" />
      {/* Cung kich thuoc phan chu cua PosterCard (tieu de 2 dong text-sm leading-snug + nam text-xs) */}
      <div className="px-3 pb-3 pt-2.5">
        <div className="flex h-[2lh] flex-col justify-center gap-1.5 text-sm leading-snug">
          <div className="skeleton h-3 w-4/5 rounded motion-safe:animate-shimmer" />
          <div className="skeleton h-3 w-1/2 rounded motion-safe:animate-shimmer" />
        </div>
        <div className="mt-0.5 flex h-[1lh] items-center text-xs">
          <div className="skeleton h-2.5 w-1/3 rounded motion-safe:animate-shimmer" />
        </div>
      </div>
    </div>
  );
}

/** Thong bao loi / chua cau hinh TMDB (kinh mo). */
export function TmdbNotice({ error, onRetry }) {
  const unconfigured = error?.configured === false;
  if (!unconfigured) {
    return (
      <Glass>
        <ErrorState
          title="Cuộn phim bị kẹt giữa chừng"
          description="Không tải được dữ liệu phim từ TMDB. Kiểm tra mạng rồi thử lại."
          error={error}
          onRetry={onRetry}
        />
      </Glass>
    );
  }
  return (
    <Glass className="p-6 text-center">
      <KeyRound className="mx-auto size-7 text-violet-300" aria-hidden="true" />
      <p className="mt-3 font-display text-xl text-stone-100">Chưa kết nối TMDB</p>
      <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-stone-400">
        Admin cần thêm biến môi trường TMDB_API_KEY (API Key v3 hoặc Read Access Token v4 từ themoviedb.org) vào GitHub Secrets rồi deploy lại. Thư viện đã thêm và “Phát nhanh” vẫn dùng được.
      </p>
    </Glass>
  );
}

/** Chip dinh dang link (YouTube / Drive / HLS / MP4 ...) */
export function FormatChip({ info }) {
  if (info.type === "empty") return null;
  const ok = info.type !== "unsupported";
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-1 font-mono text-xs uppercase tracking-[0.15em] ${ok ? "border-emerald-300/25 bg-emerald-400/10 text-emerald-200" : "border-rose-300/25 bg-rose-400/10 text-rose-200"}`}>
      {ok ? info.label : "Không hỗ trợ"}
    </span>
  );
}
