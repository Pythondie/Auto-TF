"use client";

import { Search, X } from "lucide-react";

export const FILTERS = [
  { id: "all", label: "Tất cả" },
  { id: "active", label: "Đang chạy" },
  { id: "failed", label: "Thất bại" },
];

/** Loc theo trang thai + tim theo ten workflow. Phan tu HTML thuong (an toan SSR/CSP). */
export default function Toolbar({ filter, onFilter, counts, query, onQuery }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div
        role="radiogroup"
        aria-label="Lọc theo trạng thái"
        className="inline-flex w-full rounded-full border border-white/[0.07] bg-black/30 p-1 shadow-[inset_0_2px_6px_rgb(var(--shade)/0.6)] backdrop-blur-xl sm:w-auto"
      >
        {FILTERS.map((f) => {
          const on = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onFilter(f.id)}
              className={[
                "relative flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1.5 text-sm sm:gap-2 sm:px-4 transition-[color,background-color,box-shadow] duration-300 ease-liquid sm:flex-none",
                on
                  ? "bg-gradient-to-b from-white/[0.12] to-white/[0.04] text-stone-100 shadow-[inset_0_1px_0_color-mix(in_srgb,var(--color-white)_18%,transparent),0_4px_14px_-6px_rgb(var(--shade)/0.9)]"
                  : "text-stone-500 hover:text-stone-200",
              ].join(" ")}
            >
              {f.label}
              <span
                className={[
                  "min-w-5 rounded-full px-1.5 font-mono text-xs leading-5",
                  on ? "bg-black/40 text-stone-300" : "bg-white/[0.04] text-stone-500",
                  f.id === "failed" && counts.failed > 0 ? "text-red-400" : "",
                  f.id === "active" && counts.active > 0 ? "text-accent-300" : "",
                ].join(" ")}
              >
                {counts[f.id] ?? 0}
              </span>
            </button>
          );
        })}
      </div>

      <label className="group relative block w-full sm:w-72">
        <span className="sr-only">Tìm theo tên workflow</span>
        <Search
          className="pointer-events-none absolute left-4 top-1/2 z-10 size-4 -translate-y-1/2 text-stone-500 transition-colors group-focus-within:text-stone-300"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="Tìm workflow…"
          spellCheck={false}
          autoComplete="off"
          className={[
            "w-full rounded-full border border-white/[0.07] bg-black/30 py-2 pl-10 pr-10 text-sm text-stone-100 outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] backdrop-blur-xl",
            "placeholder:text-stone-500 shadow-[inset_0_2px_6px_rgb(var(--shade)/0.6)]",
            "transition-[border-color,box-shadow] duration-300 focus:border-white/20 focus:shadow-[inset_0_2px_6px_rgb(var(--shade)/0.6),0_0_0_4px_color-mix(in_srgb,var(--color-white)_5%,transparent)]",
            "[&::-webkit-search-cancel-button]:hidden",
          ].join(" ")}
        />
        {query && (
          <button
            type="button"
            onClick={() => onQuery("")}
            aria-label="Xóa tìm kiếm"
            className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-stone-500 transition-colors hover:bg-white/10 hover:text-stone-200"
          >
            <X className="size-3.5" strokeWidth={2} aria-hidden="true" />
          </button>
        )}
      </label>
    </div>
  );
}
