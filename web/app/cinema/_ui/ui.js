"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, ArrowLeft, Film, KeyRound, Star, Tv } from "lucide-react";
import { GLASS_SURFACE, GlassLayers } from "../../_components/GlassPanel";

/** Khung trang Rap phim: nut ve Sanh + tieu de bac + noi dung. */
export function CinemaShell({ title, kicker, actions, children }) {
  return (
    <main className="relative mx-auto w-full max-w-7xl px-4 pb-24 pt-6 sm:px-8 sm:pt-10">
      <nav className="mb-8 flex items-center justify-between gap-3">
        <Link href="/" prefetch={false}
          className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3.5 py-1.5 text-sm text-stone-300 backdrop-blur-md transition hover:border-amber-200/30 hover:text-amber-100 hover:shadow-[0_0_20px_-6px_rgba(212,166,74,0.6)]"
        >
          <ArrowLeft className="size-4" /> Sảnh
        </Link>
        {actions}
      </nav>
      {(title || kicker) && (
        <header className="mb-8">
          {kicker && <p className="font-mono text-[11px] uppercase tracking-[0.4em] text-stone-500">{kicker}</p>}
          {title && <h1 className="mt-3 pb-1 font-serif text-5xl font-semibold leading-none tracking-[-0.02em] sm:text-6xl"><span className="text-silver">{title}</span></h1>}
          <div aria-hidden="true" className="mt-5 flex max-w-xs items-center gap-3 text-stone-500/70">
            <span className="ornament" /><span className="text-[10px]">◆</span><span className="ornament reverse" />
          </div>
        </header>
      )}
      {children}
    </main>
  );
}

export function Glass({ as: Tag = "section", className = "", children, ...props }) {
  return (
    <Tag className={`${GLASS_SURFACE} rounded-2xl ${className}`} {...props}>
      <GlassLayers />
      <div className="relative z-10">{children}</div>
    </Tag>
  );
}

/** The poster: kinh toi, hover nang nhe + quang vang mo + lo mo ta. */
export function PosterCard({ item, badge }) {
  const TypeIcon = item.type === "tv" ? Tv : Film;
  const [broken, setBroken] = useState(false); // anh loi (mat mang / TMDB CDN) -> nen gradient + chu cai dau
  return (
    <Link
      href={`/cinema/${item.id}`}
      prefetch={false}
      className="group relative block overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0c0a0e]/70 shadow-[0_20px_40px_-24px_rgba(0,0,0,0.95)] outline-none transition duration-500 ease-[var(--ease-liquid)] hover:-translate-y-1.5 hover:border-amber-200/25 hover:shadow-[0_0_0_1px_rgba(212,166,74,0.12),0_0_42px_-10px_rgba(212,166,74,0.5),0_30px_60px_-28px_rgba(0,0,0,0.95)] focus-visible:border-amber-200/50 focus-visible:shadow-[0_0_36px_-8px_rgba(212,166,74,0.6)]"
    >
      <div className="relative aspect-[2/3] overflow-hidden">
        {item.poster && !broken ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.poster} alt={`Poster ${item.title}`} loading="lazy" decoding="async" onError={() => setBroken(true)}
            className="size-full object-cover transition duration-700 ease-[var(--ease-liquid)] group-hover:scale-[1.06] group-hover:brightness-[0.55]"
          />
        ) : (
          <div className="grid size-full place-items-center bg-gradient-to-br from-[#2a0f18] via-[#120c16] to-[#07060a] transition group-hover:brightness-75">
            <span className="font-serif text-6xl text-stone-600">{item.title.slice(0, 1)}</span>
          </div>
        )}
        {/* Lop kinh bong + mo ta hien khi hover */}
        <div aria-hidden="true" className="glass-edge opacity-0 transition duration-500 group-hover:opacity-100" />
        <div className="absolute inset-x-0 bottom-0 translate-y-3 bg-gradient-to-t from-black/95 via-black/70 to-transparent p-3 pt-10 opacity-0 transition duration-500 ease-[var(--ease-liquid)] group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">
          <p className="line-clamp-5 text-xs leading-relaxed text-stone-300">{item.overview || "Chưa có mô tả."}</p>
        </div>
        <div className="absolute left-2 top-2 flex flex-wrap gap-1">
          <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-black/60 px-2 py-0.5 text-[10px] text-stone-300 backdrop-blur-md">
            <TypeIcon className="size-3" /> {item.type === "tv" ? "Phim bộ" : "Phim lẻ"}
          </span>
          {badge && <span className="rounded-full border border-amber-200/30 bg-amber-300/15 px-2 py-0.5 text-[10px] text-amber-100 backdrop-blur-md">{badge}</span>}
        </div>
        {item.rating ? (
          <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full border border-white/10 bg-black/60 px-2 py-0.5 font-mono text-[10px] text-amber-100 backdrop-blur-md">
            <Star className="size-3 fill-amber-300 text-amber-300" /> {item.rating.toFixed(1)}
          </span>
        ) : null}
      </div>
      <div className="px-3 pb-3 pt-2.5">
        <p className="line-clamp-2 text-sm font-medium leading-snug text-stone-100 transition group-hover:text-amber-50">{item.title}</p>
        <p className="mt-0.5 font-mono text-[11px] text-stone-500">{item.year || "—"}</p>
      </div>
    </Link>
  );
}

export function PosterSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-white/[0.05] bg-white/[0.02]">
      <div className="skeleton aspect-[2/3] motion-safe:animate-shimmer" />
      <div className="space-y-2 p-3">
        <div className="skeleton h-3 w-4/5 rounded motion-safe:animate-shimmer" />
        <div className="skeleton h-2.5 w-1/3 rounded motion-safe:animate-shimmer" />
      </div>
    </div>
  );
}

/** Thong bao loi / chua cau hinh TMDB (kinh mo). */
export function TmdbNotice({ error }) {
  const unconfigured = error?.configured === false;
  const Icon = unconfigured ? KeyRound : AlertTriangle;
  return (
    <Glass className="p-6 text-center">
      <Icon className={`mx-auto size-7 ${unconfigured ? "text-violet-300" : "text-rose-300"}`} />
      <p className="mt-3 font-serif text-xl text-stone-100">{unconfigured ? "Chưa kết nối TMDB" : "Không tải được dữ liệu phim"}</p>
      <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-stone-400">
        {unconfigured
          ? "Admin cần thêm biến môi trường TMDB_API_KEY (API Key v3 hoặc Read Access Token v4 từ themoviedb.org) vào GitHub Secrets rồi deploy lại. Thư viện đã thêm và “Phát nhanh” vẫn dùng được."
          : error?.message}
      </p>
    </Glass>
  );
}

/** Chip dinh dang link (YouTube / Drive / HLS / MP4 ...) */
export function FormatChip({ info }) {
  if (info.type === "empty") return null;
  const ok = info.type !== "unsupported";
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.15em] ${ok ? "border-emerald-300/25 bg-emerald-400/10 text-emerald-200" : "border-rose-300/25 bg-rose-400/10 text-rose-200"}`}>
      {ok ? info.label : "Không hỗ trợ"}
    </span>
  );
}
