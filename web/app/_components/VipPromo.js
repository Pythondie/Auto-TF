"use client";

import { useEffect, useState } from "react";
import { Gem, X } from "lucide-react";
import { usePlan } from "../_lib/plan";
import { readStore, writeStore } from "../_lib/storage";

const HIDE_KEY = "promo.hiddenUntil";
const HIDE_MS = 3 * 86_400_000;

/**
 * Banner gioi thieu VIP (quang cao noi bo duy nhat cua trang - khong co script quang cao ben thu ba).
 * An voi VIP / admin; khach bam X -> an 3 ngay. Chi render sau khi mount (khong nhay banner voi VIP).
 */
export default function VipPromo({ className = "" }) {
  const plan = usePlan();
  const [ready, setReady] = useState(false);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    setHidden(Number(readStore(HIDE_KEY, 0)) > Date.now());
    setReady(true);
  }, []);

  if (!ready || hidden || plan.vip) return null;
  function dismiss() {
    writeStore(HIDE_KEY, Date.now() + HIDE_MS);
    setHidden(true);
  }
  return (
    <aside aria-label="Giới thiệu gói VIP"
      className={`relative flex items-center gap-3 overflow-hidden rounded-2xl border border-accent-400/25 bg-gradient-to-r from-accent-400/[0.10] via-accent-950/60 to-transparent px-4 py-3 backdrop-blur-md motion-safe:animate-rise ${className}`}>
      <Gem className="size-5 shrink-0 text-accent-400" aria-hidden="true" />
      <p className="min-w-0 flex-1 text-sm text-stone-300">
        <b className="text-accent-200">Tộc vinhuni VIP</b> – sao lưu Cloud, lưu nhiều phim hơn, theme Hoàng kim và ẩn banner này.
      </p>
      <a href="/pricing" className="inline-flex min-h-11 shrink-0 items-center rounded-control border border-accent-400/40 bg-accent-400/10 px-3 py-1.5 text-xs font-medium text-accent-200 transition hover:border-accent-400/70 hover:shadow-[0_0_20px_-6px_color-mix(in_srgb,var(--color-accent-400)_80%,transparent)]">
        Xem gói
      </a>
      <button type="button" onClick={dismiss} aria-label="Ẩn banner VIP" className="-m-3 grid size-11 shrink-0 place-items-center rounded-full text-stone-500 hover:text-white">
        <X className="size-4" aria-hidden="true" />
      </button>
    </aside>
  );
}
