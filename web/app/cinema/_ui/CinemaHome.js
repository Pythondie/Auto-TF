"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Clapperboard, Library, Link2, Loader2, Play, Search, Sparkles, X } from "lucide-react";
import UniversalPlayer, { prefetchPlayer } from "../../_components/LazyPlayer";
import { usePlan } from "../../_lib/plan";
import { analyzeUrl } from "../../_lib/universal";
import { fetchTmdb, useCinemaSession, useEpisodes } from "./hooks";
import { useVaultStatus } from "../../_lib/vault";
import { FormatChip, Glass, PosterCard, PosterSkeleton, TmdbNotice } from "./ui";
import { libraryTitles } from "./library";
import Button from "../../_ui/Button";
import { EmptyState } from "../../_ui/States";
import GlassThumb from "../../_components/glass/GlassThumb";

const TYPES = [
  { id: "all", label: "Tất cả" },
  { id: "movie", label: "Phim lẻ" },
  { id: "tv", label: "Phim bộ" },
];

/** Phat nhanh: dan bat ky link nao (YouTube / Drive / m3u8 / mp4 / webm / mkv) -> phat ngay, khong luu. */
function QuickPlay() {
  const { admin } = useCinemaSession();
  const plan = usePlan();
  const userRole = admin ? "admin" : plan.role;
  const [input, setInput] = useState("");
  const [url, setUrl] = useState("");
  const info = useMemo(() => analyzeUrl(input), [input]);
  return (
    <Glass className="p-4 sm:p-5">
      <form onSubmit={(e) => { e.preventDefault(); setUrl(input.trim()); }} className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2 text-stone-300">
          <Link2 className="size-4 text-accent-200/80" />
          <span className="whitespace-nowrap text-sm font-medium">Phát nhanh</span>
        </div>
        <label className="relative flex-1">
          <span className="sr-only">Link video</span>
          <input id="quickplay-url" value={input} onChange={(e) => setInput(e.target.value)} onFocus={prefetchPlayer} inputMode="url" placeholder="Dán link YouTube, Google Drive, .m3u8, .mp4, .webm, .mkv…"
            className="w-full rounded-xl border border-white/10 bg-black/40 py-2.5 pl-3 pr-28 text-sm text-stone-100 placeholder:text-stone-500 focus:border-accent-200/40 outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          />
          <span className="absolute right-2 top-1/2 -translate-y-1/2"><FormatChip info={info} /></span>
        </label>
        <div className="flex gap-2">
          <button type="submit" disabled={!input.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-accent-100/30 bg-gradient-to-b from-accent-500 to-accent-700 px-4 py-2.5 text-sm font-medium text-accent-950 shadow-[0_0_20px_-6px_color-mix(in_srgb,var(--color-accent-400)_80%,transparent)] transition hover:shadow-[0_0_30px_-4px_color-mix(in_srgb,var(--color-accent-400)_95%,transparent)] disabled:opacity-40"
          >
            <Play className="size-4 fill-current" /> Phát
          </button>
          {url && (
            <button type="button" onClick={() => { setUrl(""); setInput(""); }} aria-label="Đóng trình phát"
              className="grid size-10 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-stone-400 hover:text-stone-100"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
      </form>
      {url && <UniversalPlayer url={url} title="Phát nhanh" className="mt-4" userRole={userRole} />}
    </Glass>
  );
}

const PRIORITY_POSTERS = 2;

/** Thu vien: cac tua da co link do admin them (nhom theo ma TMDB), van hien khi TMDB loi. */
function LibraryRow({ initial = null }) {
  const episodes = useEpisodes(null);
  const { sharedReady: ready } = useVaultStatus();
  const fromVault = useMemo(() => libraryTitles(episodes), [episodes]);
  // Kho chua tai xong -> dung danh sach server render san (poster thu vien la LCP khi co): khong cho JS + /api/sync
  const titles = fromVault.length || ready ? fromVault : initial || [];
  if (!titles.length) {
    // Danh sach dung chung tai SAU khi hien trang. Muc nay luon chiem dung 1 hang poster (dang tai: skeleton,
    // rong: thong diep + CTA) -> du lieu ve khong day muc "Thinh hanh" xuong (CLS mobile 0.12 tren production).
    return (
      <section className="mt-10" aria-labelledby="lib-h" aria-busy={!ready}>
        <h2 id="lib-h" className="mb-4 flex items-center gap-2 font-display text-2xl text-stone-100">
          <Library className="size-5 text-accent-200/80" /> Thư viện của Trọng Đại
        </h2>
        {ready ? (
          <div className="relative grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {/* o vo hinh giu dung chieu cao 1 hang poster o moi kich thuoc man hinh */}
            <div aria-hidden="true" className="invisible"><PosterSkeleton /></div>
            <div className="absolute inset-0">
              <Glass as="div" className="grid h-full place-items-center">
                <EmptyState compact icon={Library} testId="library-empty"
                  title="Kệ phim còn phủ bụi"
                  description="Chưa có tựa nào được thắp nến trong thư viện. Dán một liên kết vào Phát nhanh để xem ngay."
                  action={<Button size="sm" icon={Link2} onClick={() => document.getElementById("quickplay-url")?.focus()}>Phát nhanh</Button>}
                />
              </Glass>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className={i >= 4 ? "hidden lg:block" : i === 3 ? "hidden md:block" : i === 2 ? "hidden sm:block" : ""}><PosterSkeleton /></div>
            ))}
          </div>
        )}
      </section>
    );
  }
  return (
    <section className="mt-10" aria-labelledby="lib-h">
      <h2 id="lib-h" className="mb-4 flex items-center gap-2 font-display text-2xl text-stone-100">
        <Library className="size-5 text-accent-200/80" /> Thư viện của Trọng Đại
        <span className="font-mono text-xs text-stone-500">{titles.length} tựa</span>
      </h2>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {/* 2 poster dau = hang dau tren mobile (2 cot) -> uu tien tai (LCP) */}
        {titles.map((t, i) => <PosterCard key={t.id} item={t} badge={`${t.count} nguồn`} priority={i < PRIORITY_POSTERS} />)}
      </div>
    </section>
  );
}

const TRENDING_KEY = "|all";

export default function CinemaHome({ initialTrending = null, initialLibrary = null }) {
  const { sharedReady } = useVaultStatus();
  const hasLibrary = useEpisodes(null).length > 0 || (!sharedReady && Boolean(initialLibrary?.length));
  useCinemaSession();
  const [query, setQuery] = useState("");
  const [type, setType] = useState("all");
  const [debounced, setDebounced] = useState("");
  const [retryTick, setRetryTick] = useState(0);
  // Server da gui san "Thinh hanh" -> hien poster ngay tu HTML (LCP), bo qua lan fetch dau tien trung lap
  const seeded = useRef(Boolean(initialTrending?.results?.length));
  const [state, setState] = useState(() => (seeded.current
    ? { loading: false, error: null, results: initialTrending.results, page: 1, totalPages: 1, total: initialTrending.total || initialTrending.results.length, key: TRENDING_KEY }
    : { loading: true, error: null, results: [], page: 1, totalPages: 1, total: 0, key: "" }));
  const [moreLoading, setMoreLoading] = useState(false);
  const inputRef = useRef(null);
  const [ready, setReady] = useState(false); // da doc ?q= tu URL -> moi bat dau tai

  // ?q= tren URL (chia se link tim kiem) - doc 1 lan khi mount
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q") || "";
    const t = new URLSearchParams(window.location.search).get("type");
    if (q) { setQuery(q); setDebounced(q.trim()); }
    if (t === "movie" || t === "tv") setType(t);
    setReady(true);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim().length >= 2 ? query.trim() : ""), 450);
    return () => clearTimeout(t);
  }, [query]);

  const key = `${debounced}|${type}`;
  useEffect(() => {
    if (!ready) return undefined;
    if (seeded.current) {
      seeded.current = false;
      if (key === TRENDING_KEY && retryTick === 0) return undefined;
    }
    let alive = true;
    const qs = new URLSearchParams({ ...(debounced ? { q: debounced } : {}), ...(type !== "all" ? { type } : {}) });
    window.history.replaceState(window.history.state, "", `/cinema${qs.toString() ? `?${qs}` : ""}`);
    setState((s) => ({ ...s, loading: true, error: null, key }));
    fetchTmdb(`/api/movies?${qs}`).then(
      (d) => alive && setState({ loading: false, error: null, results: d.results || [], page: d.page || 1, totalPages: d.totalPages || 1, total: d.total || 0, key }),
      (error) => alive && setState({ loading: false, error, results: [], page: 1, totalPages: 1, total: 0, key }),
    );
    return () => { alive = false; };
  }, [ready, debounced, type, key, retryTick]);

  async function loadMore() {
    if (moreLoading || state.page >= state.totalPages || !debounced) return;
    setMoreLoading(true);
    try {
      const qs = new URLSearchParams({ q: debounced, page: String(state.page + 1), ...(type !== "all" ? { type } : {}) });
      const d = await fetchTmdb(`/api/movies?${qs}`);
      setState((s) => (s.key !== key ? s : {
        ...s,
        page: d.page,
        results: [...s.results, ...(d.results || []).filter((r) => !s.results.some((x) => x.id === r.id))],
      }));
    } catch (error) {
      setState((s) => ({ ...s, error }));
    } finally {
      setMoreLoading(false);
    }
  }

  const searching = Boolean(debounced);
  return (
    <>
      {/* Thanh tim kiem kinh */}
      <Glass className="p-2 sm:p-2.5">
        <form onSubmit={(e) => { e.preventDefault(); setDebounced(query.trim().length >= 2 ? query.trim() : ""); }} role="search" className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label className="relative flex-1">
            <span className="sr-only">Tìm phim</span>
            <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-stone-500" />
            <input ref={inputRef} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tìm phim, phim bộ… vd. Harry Potter" autoComplete="off" enterKeyHint="search"
              className="w-full rounded-xl border border-transparent bg-black/30 py-3.5 pl-12 pr-10 text-base text-stone-100 placeholder:text-stone-500 focus:border-accent-200/30 focus:bg-black/45 outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            />
            {state.loading && <Loader2 className="absolute right-4 top-1/2 size-4 -translate-y-1/2 animate-spin text-accent-200/70" />}
          </label>
          <div role="tablist" aria-label="Loại phim" className="lg-seg flex gap-1 rounded-xl bg-black/30 p-1">
            <GlassThumb />
            {TYPES.map((t) => (
              <button key={t.id} type="button" role="tab" aria-selected={type === t.id} onClick={() => setType(t.id)}
                className={`min-h-11 flex-1 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm transition sm:flex-none ${type === t.id ? "bg-gradient-to-b from-white/[0.12] to-white/[0.04] text-accent-50 shadow-[inset_0_1px_0_color-mix(in_srgb,var(--color-white)_12%,transparent),0_0_18px_-8px_color-mix(in_srgb,var(--color-accent-400)_80%,transparent)]" : "text-stone-400 hover:text-stone-200"}`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </form>
      </Glass>

      <div className="mt-5"><QuickPlay /></div>

      <LibraryRow initial={initialLibrary} />

      <section className="mt-10" aria-labelledby="res-h" aria-busy={state.loading}>
        <h2 id="res-h" className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-1 font-display text-2xl text-stone-100">
          {searching ? <Search className="size-5 self-center text-accent-200/80" /> : <Sparkles className="size-5 self-center text-accent-200/80" />}
          {searching ? <>Kết quả cho “{debounced}”</> : "Thịnh hành tuần này"}
          {searching && !state.loading && !state.error && <span className="font-mono text-xs text-stone-500">{state.total} kết quả · TMDB</span>}
        </h2>

        {state.error ? (
          <TmdbNotice error={state.error} onRetry={() => setRetryTick((t) => t + 1)} />
        ) : state.loading && !state.results.length ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {Array.from({ length: 12 }, (_, i) => <PosterSkeleton key={i} />)}
          </div>
        ) : state.results.length ? (
          <>
            <div className={`grid grid-cols-2 gap-4 transition-opacity sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 ${state.loading ? "opacity-50" : ""}`}>
              {/* Thu vien rong -> luoi nay la noi dung dau tien co anh: uu tien 2 poster dau */}
              {state.results.map((r, i) => <PosterCard key={r.id} item={r} priority={!hasLibrary && i < PRIORITY_POSTERS} />)}
            </div>
            {searching && state.page < state.totalPages && (
              <div className="mt-8 text-center">
                <button type="button" onClick={loadMore} disabled={moreLoading}
                  className="inline-flex items-center gap-2 lg lg-i rounded-full px-5 py-2.5 text-sm text-stone-200 transition-colors hover:text-accent-100"
                >
                  {moreLoading && <Loader2 className="size-4 animate-spin" />} Xem thêm
                </button>
              </div>
            )}
          </>
        ) : (
          <Glass>
            <EmptyState
              icon={Clapperboard}
              title="Không thước phim nào đáp lời"
              description={debounced ? `Không tìm thấy phim nào cho “${debounced}”. Thử tên gốc tiếng Anh hoặc từ khóa ngắn hơn.` : "Chưa có phim để hiển thị."}
              action={debounced ? <Button size="sm" icon={X} onClick={() => { setQuery(""); setDebounced(""); }}>Xóa tìm kiếm</Button> : null}
            />
          </Glass>
        )}
        <p className="mt-8 text-center text-xs text-stone-500">
          Dữ liệu phim từ TMDB. Sản phẩm này sử dụng API TMDB nhưng không được TMDB xác nhận hay chứng nhận.
        </p>
        <p className="mx-auto mt-2 max-w-2xl text-center text-xs leading-relaxed text-stone-400" data-testid="cinema-external-note">
          Video phát từ liên kết bên ngoài (do bạn dán hoặc quản trị viên thêm). Website không lưu trữ phim và không kiểm soát nội dung, chất lượng hay độ phân giải của nguồn ngoài. “Thịnh hành” chỉ hiện các tựa được chấm từ 6/10 trên TMDB.
        </p>
      </section>
    </>
  );
}
