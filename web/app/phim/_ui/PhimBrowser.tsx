"use client";

// Duyet phim /phim: URL la nguon su that (?q=&cat=&country=&year=&page=) -> chia se link / Back-Forward giu nguyen trang thai.
// Doi trang / bo loc = history.pushState (Next dong bo useSearchParams) + goi /api/phim/list; tim kiem debounce 400ms (replaceState).
// Ket qua tung URL nho trong bo nho -> quay lai trang cu hien ngay. Trang dau do server render san (LCP, SEO).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, CloudOff, RotateCw, Search, SearchX, SlidersHorizontal, Wrench, X } from "lucide-react";
import type { PhimFilters, PhimList, PhimListParams } from "@/lib/phim/types";
import { hasFilters, parseListParams, Q_MAX, toSearch } from "@/lib/phim/params";
import { fetchPhimList, FRIENDLY, PhimFetchError, type PhimFetchErrorKind } from "@/lib/phim/client";
import { GRID, PhimCard, PhimGridSkeleton } from "./PhimCard";

const DEBOUNCE_MS = 400;
const SELECT_COLS = ["", "grid-cols-1 lg:w-44", "grid-cols-2 lg:w-[23rem]", "grid-cols-3 lg:w-[34rem]"];
const FIELD = "h-11 w-full min-w-0 rounded-xl border border-white/10 bg-black/40 px-3 text-sm text-stone-100 outline-none transition focus:border-accent-200/40 focus-visible:ring-2 focus-visible:ring-[var(--ring)]";
const PILL = "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border px-3 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-[var(--ring)]";
const PILL_IDLE = "border-white/10 bg-white/[0.04] text-stone-200 hover:border-white/25 hover:bg-white/[0.08]";

type View = { key: string; data: PhimList | null; error: PhimFetchErrorKind | null };

export interface PhimBrowserProps {
  filters: PhimFilters;
  initialKey: string;
  initialData: PhimList | null;
  initialError: PhimFetchErrorKind | null;
}

/** Day so trang gon: 1 … 4 5 6 … 20 (null = dau ba cham). */
export function pageWindow(page: number, total: number): (number | null)[] {
  const set = new Set([1, total, page - 1, page, page + 1].filter((p) => p >= 1 && p <= total));
  const sorted = [...set].sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((p, i) => {
    if (i && p - sorted[i - 1] > 1) out.push(null);
    out.push(p);
  });
  return out;
}

function Selects({ filters, params, onChange, idPrefix }: { filters: PhimFilters; params: PhimListParams; onChange: (p: Partial<PhimListParams>) => void; idPrefix: string }) {
  return (
    <>
      {filters.categories.length > 0 && <label className="min-w-0" htmlFor={`${idPrefix}-cat`}>
        <span className="mb-1 block text-xs font-medium text-stone-300">Thể loại</span>
        <select id={`${idPrefix}-cat`} className={FIELD} value={params.cat} onChange={(e) => onChange({ cat: e.target.value })}>
          <option value="">Tất cả thể loại</option>
          {filters.categories.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </label>}
      {filters.countries.length > 0 && <label className="min-w-0" htmlFor={`${idPrefix}-country`}>
        <span className="mb-1 block text-xs font-medium text-stone-300">Quốc gia</span>
        <select id={`${idPrefix}-country`} className={FIELD} value={params.country} onChange={(e) => onChange({ country: e.target.value })}>
          <option value="">Tất cả quốc gia</option>
          {filters.countries.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </label>}
      <label className="min-w-0" htmlFor={`${idPrefix}-year`}>
        <span className="mb-1 block text-xs font-medium text-stone-300">Năm</span>
        <select id={`${idPrefix}-year`} className={FIELD} value={params.year ? String(params.year) : ""} onChange={(e) => onChange({ year: e.target.value ? Number(e.target.value) : null })}>
          <option value="">Mọi năm</option>
          {filters.years.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </label>
    </>
  );
}

function Pagination({ page, total, hrefFor, onGo }: { page: number; total: number; hrefFor: (p: number) => string; onGo: (p: number) => void }) {
  if (total <= 1) return null;
  const go = (p: number) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // mo tab moi: de trinh duyet tu xu ly
    e.preventDefault();
    onGo(p);
  };
  const edge = (p: number, label: string, Icon: typeof ChevronLeft, disabled: boolean, iconRight = false) => disabled ? (
    <span aria-disabled="true" className={`${PILL} cursor-not-allowed border-white/5 text-stone-600`}>
      {!iconRight && <Icon className="size-4" aria-hidden="true" />}{label}{iconRight && <Icon className="size-4" aria-hidden="true" />}
    </span>
  ) : (
    <a href={hrefFor(p)} onClick={go(p)} rel={iconRight ? "next" : "prev"} className={`${PILL} ${PILL_IDLE}`}>
      {!iconRight && <Icon className="size-4" aria-hidden="true" />}{label}{iconRight && <Icon className="size-4" aria-hidden="true" />}
    </a>
  );
  return (
    <nav aria-label="Phân trang" className="mt-8 flex flex-wrap items-center justify-center gap-2">
      {edge(page - 1, "Trước", ChevronLeft, page <= 1)}
      <ul className="flex flex-wrap items-center justify-center gap-1.5">
        {pageWindow(page, total).map((p, i) => (
          <li key={p ?? `gap-${i}`}>
            {p === null ? <span aria-hidden="true" className="px-1 text-stone-500">…</span> : p === page ? (
              <span aria-current="page" className={`${PILL} min-w-10 border-accent-200/50 bg-accent-300/20 font-semibold text-accent-50`}>{p}</span>
            ) : (
              <a href={hrefFor(p)} onClick={go(p)} aria-label={`Trang ${p}`} className={`${PILL} ${PILL_IDLE} min-w-10`}>{p}</a>
            )}
          </li>
        ))}
      </ul>
      {edge(page + 1, "Sau", ChevronRight, page >= total, true)}
    </nav>
  );
}

export default function PhimBrowser({ filters, initialKey, initialData, initialError }: PhimBrowserProps) {
  const sp = useSearchParams();
  const params = useMemo(() => parseListParams(sp), [sp]);
  const key = toSearch(params);

  const cache = useRef(new Map<string, PhimList>(initialData ? [[initialKey, initialData]] : []));
  const [view, setView] = useState<View>({ key: initialKey, data: initialData, error: initialError });
  const [nonce, setNonce] = useState(0); // tang -> tai lai (nut Thu lai / co mang tro lai)
  const gridTop = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDialogElement>(null);

  // Tai du lieu cho URL hien tai (bo qua neu da co trong bo nho)
  useEffect(() => {
    const hit = cache.current.get(key);
    if (hit) {
      setView({ key, data: hit, error: null });
      return undefined;
    }
    if (nonce === 0 && key === initialKey && initialError) return undefined; // server da bao loi -> cho nguoi dung bam Thu lai
    const ctrl = new AbortController();
    setView((v) => (v.key === key && v.data ? v : { key, data: null, error: null }));
    fetchPhimList(key, ctrl.signal)
      .then((data) => {
        cache.current.set(key, data);
        setView({ key, data, error: null });
      })
      .catch((err: unknown) => {
        if ((err as { name?: string })?.name === "AbortError") return;
        setView({ key, data: null, error: err instanceof PhimFetchError ? err.kind : "unknown" });
      });
    return () => ctrl.abort();
  }, [key, nonce, initialKey, initialError]);

  // Co mang tro lai sau loi offline -> tu thu lai
  useEffect(() => {
    if (view.error !== "offline") return undefined;
    const retry = () => setNonce((n) => n + 1);
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [view.error]);

  const navigate = useCallback((patch: Partial<PhimListParams>, mode: "push" | "replace" = "push") => {
    const next = { ...params, page: 1, ...patch };
    const url = `/phim${toSearch(next)}`;
    if (mode === "replace") window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
  }, [params]);

  // O tim kiem: gia tri go tay, day len URL sau 400ms; URL doi tu ben ngoai (Back) -> dong bo lai o nhap
  const [q, setQ] = useState(params.q);
  const lastQ = useRef(params.q);
  useEffect(() => {
    if (params.q !== lastQ.current) {
      lastQ.current = params.q;
      setQ(params.q);
    }
  }, [params.q]);
  useEffect(() => {
    const clean = q.replace(/\s+/g, " ").trim();
    if (clean === lastQ.current) return undefined;
    const t = setTimeout(() => {
      lastQ.current = clean;
      navigate({ q: clean }, params.q ? "replace" : "push");
    }, DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [q, navigate, params.q]);

  const goPage = (p: number) => {
    navigate({ page: p });
    const el = gridTop.current;
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  const selectCount = 1 + (filters.categories.length ? 1 : 0) + (filters.countries.length ? 1 : 0);
  const active = hasFilters(params);
  const filterCount = [params.cat, params.country, params.year].filter(Boolean).length;
  const clearAll = () => {
    lastQ.current = "";
    setQ("");
    navigate({ q: "", cat: "", country: "", year: null });
  };

  const { data, error } = view.key === key ? view : { data: null, error: null };
  const loading = !data && !error;
  const total = data?.pagination.totalPages ?? 1;

  if (error === "maintenance") {
    return (
      <div role="status" className="flex flex-col items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-6 py-14 text-center">
        <Wrench className="size-8 text-stone-400" strokeWidth={1.5} aria-hidden="true" />
        <p className="font-display text-xl text-stone-100">{FRIENDLY.maintenance}</p>
        <Link href="/phim" className={`${PILL} ${PILL_IDLE} mt-1`}>Về trang Phim</Link>
      </div>
    );
  }

  return (
    <div className="min-w-0">
      {/* Thanh tim kiem + bo loc */}
      <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-end">
        <form role="search" onSubmit={(e) => e.preventDefault()} className="min-w-0 flex-1">
          <label htmlFor="phim-q" className="mb-1 block text-xs font-medium text-stone-300">Tìm phim</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-stone-400" aria-hidden="true" />
            <input id="phim-q" type="search" value={q} maxLength={Q_MAX} onChange={(e) => setQ(e.target.value)}
              placeholder="Tên phim, đạo diễn, diễn viên…" autoComplete="off" enterKeyHint="search"
              className={`${FIELD} pl-10 pr-10 text-base sm:text-sm`} />
            {q && (
              <button type="button" onClick={() => setQ("")} aria-label="Xoá từ khoá"
                className="absolute right-1 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-lg text-stone-400 outline-none hover:text-stone-100 focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
                <X className="size-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </form>
        <div className={`hidden min-w-0 gap-3 sm:grid ${SELECT_COLS[selectCount]}`}>
          <Selects filters={filters} params={params} onChange={(p) => navigate(p)} idPrefix="f" />
        </div>
        <div className="flex gap-2 sm:hidden">
          <button type="button" onClick={() => sheet.current?.showModal()} aria-haspopup="dialog" className={`${PILL} ${PILL_IDLE} flex-1`}>
            <SlidersHorizontal className="size-4" aria-hidden="true" /> Bộ lọc{filterCount ? ` (${filterCount})` : ""}
          </button>
          {active && <button type="button" onClick={clearAll} className={`${PILL} ${PILL_IDLE}`}>Xoá lọc</button>}
        </div>
      </div>

      {/* Bo loc dang bottom-sheet tren dien thoai (<dialog> goc: bay focus, Esc de dong) */}
      <dialog ref={sheet} aria-labelledby="phim-sheet-title"
        onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
        className="fixed inset-x-0 bottom-0 top-auto m-0 mt-auto max-h-[72dvh] w-full max-w-none overflow-y-auto rounded-t-3xl border border-b-0 border-white/10 bg-ink-950/95 p-0 text-stone-100 shadow-2xl backdrop-blur-xl backdrop:bg-black/60 sm:hidden">
        <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div aria-hidden="true" className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/20" />
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 id="phim-sheet-title" className="font-display text-xl">Bộ lọc</h2>
            <button type="button" onClick={() => sheet.current?.close()} aria-label="Đóng bộ lọc"
              className="grid size-10 place-items-center rounded-xl text-stone-300 outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>
          <div className="grid gap-3">
            <Selects filters={filters} params={params} onChange={(p) => navigate(p)} idPrefix="s" />
          </div>
          <div className="mt-5 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => navigate({ cat: "", country: "", year: null })} className={`${PILL} ${PILL_IDLE}`}>Bỏ chọn</button>
            <button type="button" onClick={() => sheet.current?.close()} className={`${PILL} border-accent-300/40 bg-accent-400 font-semibold text-black`}>Xem kết quả</button>
          </div>
        </div>
      </dialog>

      <div ref={gridTop} className="scroll-mt-6 pt-6">
        <p className="sr-only" aria-live="polite">
          {loading ? "Đang tải danh sách phim" : data ? `Trang ${params.page}, ${data.items.length} phim` : ""}
        </p>
        {error ? (
          <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-6 py-14 text-center">
            <CloudOff className="size-8 text-stone-400" strokeWidth={1.5} aria-hidden="true" />
            <p className="font-display text-xl text-stone-100">{error === "offline" ? "Bạn đang ngoại tuyến" : "Chưa tải được danh sách phim"}</p>
            <p className="max-w-sm text-sm leading-relaxed text-stone-300">{FRIENDLY[error]}</p>
            <button type="button" onClick={() => setNonce((n) => n + 1)} className={`${PILL} ${PILL_IDLE} mt-1`}>
              <RotateCw className="size-4" aria-hidden="true" /> Thử lại
            </button>
          </div>
        ) : loading ? (
          <PhimGridSkeleton count={12} />
        ) : data && data.items.length ? (
          <>
            <ul className={GRID}>
              {data.items.map((item, i) => (
                <li key={item.slug} className="min-w-0"><PhimCard item={item} priority={params.page === 1 && i < 3} /></li>
              ))}
            </ul>
            <Pagination page={params.page} total={total} hrefFor={(p) => `/phim${toSearch({ ...params, page: p })}`} onGo={goPage} />
          </>
        ) : (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-6 py-14 text-center">
            <SearchX className="size-8 text-stone-400" strokeWidth={1.5} aria-hidden="true" />
            <p className="font-display text-xl text-stone-100">Không có phim nào khớp</p>
            <p className="max-w-sm text-sm leading-relaxed text-stone-300">
              {params.page > 1
                ? "Trang này không còn phim – quay về trang đầu nhé."
                : filters.categories.length
                  ? "Thử từ khoá ngắn hơn, bỏ bớt bộ lọc hoặc chọn một thể loại gợi ý bên dưới."
                  : "Thử từ khoá ngắn hơn hoặc bỏ bớt bộ lọc."}
            </p>
            <div className="mt-1 flex flex-wrap justify-center gap-2">
              {active && <button type="button" onClick={clearAll} className={`${PILL} ${PILL_IDLE}`}>Xoá bộ lọc</button>}
              {params.page > 1 && <button type="button" onClick={() => goPage(1)} className={`${PILL} ${PILL_IDLE}`}>Về trang 1</button>}
              {filters.categories.slice(0, 4).map((c) => (
                <button key={c.value} type="button" onClick={() => { lastQ.current = ""; setQ(""); navigate({ q: "", country: "", year: null, cat: c.value }); }} className={`${PILL} ${PILL_IDLE}`}>{c.label}</button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
