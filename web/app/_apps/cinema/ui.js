"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Star, Trash2 } from "lucide-react";
import { healthVersion, sourcesHealth, subscribeHealth } from "../../_lib/health";
import Tooltip from "../../_ui/Tooltip";

const noopSubscribe = () => () => {};
const zero = () => 0;

/** Ve lai khi co ket qua kiem tra moi. `active=false` -> khong dang ky (danh sach lon khong render lai vo ich). */
export function useHealthVersion(active = true) {
  return useSyncExternalStore(active ? subscribeHealth : noopSubscribe, active ? healthVersion : zero, zero);
}

export function HealthDot({ sources }) {
  useHealthVersion();
  const h = sourcesHealth(sources);
  const cls = h === "ok" ? "bg-emerald-400 shadow-[0_0_6px_color-mix(in_srgb,var(--color-emerald-400)_80%,transparent)]" : h === "dead" ? "bg-blood-500" : h === "warn" ? "bg-amber-400/80" : "bg-stone-600";
  const label = h === "ok" ? "Đang phát được" : h === "dead" ? "Kênh đã ngừng phát" : h === "warn" ? "Chưa chắc phát được – bấm để thử" : "Chưa kiểm tra";
  return (
    <Tooltip label={label}>
      <span role="img" aria-label={label} data-health={h} className={`size-2 shrink-0 rounded-full ${cls}`} />
    </Tooltip>
  );
}

// Host hay tra 429 khi tai hang loat logo -> dung avatar chu cai, khong goi mang
const LOGO_SKIP_HOSTS = /(^|\.)imgur\.com$/i;
function logoAllowed(src) {
  try { return !LOGO_SKIP_HOSTS.test(new URL(src, "https://local.invalid").hostname); } catch { return false; }
}

export function Logo({ src, label, wide = false }) {
  const [bad, setBad] = useState(false);
  const size = wide ? "h-8 w-12" : "size-8";
  if (!src || bad || !logoAllowed(src)) {
    return <span className={`grid ${size} shrink-0 place-items-center rounded-lg bg-white/[0.05] font-mono text-xs text-stone-500`}>{label.slice(0, 2).toUpperCase()}</span>;
  }
  // Anh tai THANG tu CDN nguon (khong qua server)
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" width={40} height={40} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBad(true)} className={`${size} shrink-0 rounded-lg bg-white/[0.04] ${wide ? "object-cover" : "object-contain p-0.5"}`} />;
}

export const ROW_HEIGHT = 48;

/** 1 dong co dinh cao 48px (bat buoc cho danh sach ao). */
export function Row({ active, title, subtitle, logo, wideLogo, sources, onPlay, starred, onStar, onDelete }) {
  return (
    <li className={`group/row flex h-12 items-center gap-2 rounded-xl border px-1.5 transition-colors ${active ? "border-accent-400/30 bg-accent-400/[0.06]" : "border-transparent hover:bg-white/[0.04]"}`}>
      <button type="button" onClick={onPlay} className="flex min-w-0 flex-1 items-center gap-2 text-left">
        <Logo src={logo} label={title} wide={wideLogo} />
        <span className="min-w-0 flex-1">
          <span className={`flex items-center gap-1.5 truncate text-xs ${active ? "text-accent-300" : "text-stone-200"}`}>
            {sources?.length > 0 && <HealthDot sources={sources} />}
            <span className="truncate">{title}</span>
          </span>
          <span className="block truncate font-mono text-xs text-stone-500">{subtitle}</span>
        </span>
      </button>
      {onStar && (
        <button type="button" onClick={onStar} aria-label={starred ? `Bỏ lưu ${title}` : `Lưu ${title}`} className={`grid size-6 shrink-0 place-items-center rounded-md transition-colors ${starred ? "text-accent-300" : "text-stone-500 opacity-0 hover:text-stone-200 group-hover/row:opacity-100 focus:opacity-100"}`}>
          <Star className="size-3.5" fill={starred ? "currentColor" : "none"} aria-hidden="true" />
        </button>
      )}
      {onDelete && (
        <button type="button" onClick={onDelete} aria-label={`Xóa ${title}`} className="grid size-6 shrink-0 place-items-center rounded-md text-stone-500 opacity-0 transition-opacity hover:text-red-400 group-hover/row:opacity-100 focus:opacity-100">
          <Trash2 className="size-3" aria-hidden="true" />
        </button>
      )}
    </li>
  );
}

/**
 * Danh sach ao: chi render cac dong dang thay (+ dem 6 dong) -> 5.000 kenh van muot.
 * onRange(start, end) bao vung DANG THAY (dung de chi kiem tra suc khoe kenh tren man hinh).
 * Chi dung o component client (ssr:false) nen style dong khong vi pham CSP nonce.
 */
export function VirtualList({ items, renderRow, onRange, resetKey, empty, label }) {
  const ref = useRef(null);
  const [view, setView] = useState({ top: 0, height: 480 });

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => setView((v) => (v.height === el.clientHeight ? v : { ...v, height: el.clientHeight }));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (ref.current) ref.current.scrollTop = 0;
    setView((v) => ({ ...v, top: 0 }));
  }, [resetKey]);

  const first = Math.floor(view.top / ROW_HEIGHT);
  const last = Math.min(items.length, Math.ceil((view.top + view.height) / ROW_HEIGHT));
  const start = Math.max(0, first - 6);
  const end = Math.min(items.length, last + 6);

  const rangeCb = useRef(onRange);
  rangeCb.current = onRange;
  useEffect(() => { rangeCb.current?.(first, last); }, [first, last, items]);

  return (
    <div
      ref={ref}
      onScroll={(e) => { const top = e.currentTarget.scrollTop; setView((v) => (v.top === top ? v : { ...v, top })); }}
      className="min-h-36 flex-1 overflow-y-auto px-2 pb-2"
    >
      {items.length === 0 ? empty : (
        <div className="relative" style={{ height: items.length * ROW_HEIGHT }}>
          <ol aria-label={label} className="absolute inset-x-0 top-0" style={{ transform: `translateY(${start * ROW_HEIGHT}px)` }}>
            {items.slice(start, end).map((item, i) => renderRow(item, start + i))}
          </ol>
        </div>
      )}
    </div>
  );
}

export function Chip({ active, onClick, children, title }) {
  return (
    <Tooltip label={title} className="shrink-0">
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        className={`inline-flex shrink-0 items-center gap-1 rounded-control border px-2 py-0.5 text-xs transition-colors ${active ? "border-accent-400/40 bg-accent-400/10 text-accent-300" : "border-white/[0.07] text-stone-500 hover:text-stone-200"}`}
      >
        {children}
      </button>
    </Tooltip>
  );
}

export const selectCls = "min-w-0 flex-1 rounded-lg border border-white/[0.07] bg-ink-900 py-1 pl-1.5 text-xs text-stone-300 outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus:border-white/20";
export const inputCls = "w-full rounded-lg border border-white/[0.07] bg-black/30 py-1.5 pl-7 pr-2 text-xs text-stone-200 outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] placeholder:text-stone-500 focus:border-white/20";
