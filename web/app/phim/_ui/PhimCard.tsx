// The phim + khung xuong cung kich thuoc (poster 2/3 + tieu de 2 dong + dong phu) -> thay the khong dich bo cuc (CLS ~ 0).
// Anh: next/image `unoptimized` - width/height co dinh + sizes, lazy duoi man hinh dau, 3 poster dau preload.
// unoptimized = trinh duyet tai TRUC TIEP ban webp cua nguon (KHONG qua /_next/image -> khong proxy anh qua server).
// Referrer mac dinh (chi gui origin) nhu moi trang nhung anh binh thuong.
import Image from "next/image";
import Link from "next/link";
import type { PhimListItem } from "@/lib/phim/types";

/** Do rong hien thi thuc te cua the theo luoi 2/3/4/6 cot (390/640/1024/1440). */
const CARD_SIZES = "(min-width: 90rem) 16vw, (min-width: 64rem) 25vw, (min-width: 40rem) 33vw, 50vw";

export const GRID = "grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 min-[90rem]:grid-cols-6";

const BADGE = "rounded-md border border-white/10 bg-black/70 px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none text-stone-100 backdrop-blur-sm";

export function PhimCard({ item, priority = false }: { item: PhimListItem; priority?: boolean }) {
  return (
    <Link
      href={`/phim/${item.slug}`}
      prefetch={false}
      className="group relative block min-w-0 overflow-hidden rounded-2xl border border-white/[0.07] bg-ink-900/70 outline-none transition duration-300 ease-[var(--ease-liquid)] hover:-translate-y-1 hover:border-accent-200/25 focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-black"
    >
      <div className="relative aspect-[2/3] overflow-hidden bg-gradient-to-br from-ink-800 via-ink-900 to-black">
        <span aria-hidden="true" className="absolute inset-0 grid place-items-center font-display text-5xl text-stone-600">{item.title.slice(0, 1)}</span>
        {item.poster ? (
          <Image
            src={item.poster}
            alt=""
            width={300}
            height={450}
            sizes={CARD_SIZES}
            unoptimized
            preload={priority}
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : "low"}
            decoding="async"
            className="relative size-full object-cover transition duration-300 ease-[var(--ease-liquid)] group-hover:scale-[1.04]"
          />
        ) : null}
        <div className="absolute left-2 top-2 flex flex-wrap gap-1">
          {item.quality && <span className={BADGE}>{item.quality}</span>}
          {item.lang && <span className={BADGE}>{item.lang}</span>}
        </div>
        {item.year ? <span className={`${BADGE} absolute bottom-2 right-2`}>{item.year}</span> : null}
      </div>
      <div className="px-3 pb-3 pt-2.5">
        <h2 className="line-clamp-2 min-h-[2lh] text-sm font-medium leading-snug text-stone-100 group-hover:text-accent-50">{item.title}</h2>
        <p className="mt-0.5 h-[1lh] truncate text-xs text-stone-400">
          {item.episodeCount && item.episodeCount > 1 ? `${item.episodeCount} tập` : item.originalTitle || "Phim lẻ"}
        </p>
      </div>
    </Link>
  );
}

export function PhimCardSkeleton() {
  return (
    <div aria-hidden="true" className="overflow-hidden rounded-2xl border border-white/[0.05] bg-white/[0.02]">
      <div className="skeleton aspect-[2/3] motion-safe:animate-shimmer" />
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

export function PhimGridSkeleton({ count = 12 }: { count?: number }) {
  return (
    <div role="status" aria-label="Đang tải danh sách phim" className={GRID}>
      {Array.from({ length: count }, (_, i) => <PhimCardSkeleton key={i} />)}
    </div>
  );
}

/** Khung xuong ca trang /phim (thanh tim kiem + bo loc + luoi) - cung bo cuc PhimBrowser de khong nhay khi stream xong. */
export function PhimBrowserSkeleton() {
  const field = (
    <div className="min-w-0">
      <div className="mb-1 h-4 text-xs"><div className="skeleton h-3 w-16 rounded" /></div>
      <div className="skeleton h-11 rounded-xl" />
    </div>
  );
  return (
    <div className="min-w-0">
      <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-end">
        <div className="min-w-0 flex-1">{field}</div>
        <div className="hidden min-w-0 grid-cols-3 gap-3 sm:grid lg:w-[34rem]">{field}{field}{field}</div>
        <div className="skeleton h-10 rounded-xl sm:hidden" />
      </div>
      <div className="pt-6"><PhimGridSkeleton count={12} /></div>
    </div>
  );
}
