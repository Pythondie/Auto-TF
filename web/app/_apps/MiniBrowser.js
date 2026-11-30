"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft, ArrowRight, BookOpen, ExternalLink, Globe, Loader2, Lock, MonitorPlay, Plus, RotateCw, Search, ShieldAlert,
  Star, Trash2, X,
} from "lucide-react";
import { api } from "../_lib/api";
import { looksLikeUrl, normalizeUrl } from "../_lib/media";
import { readStore, writeStore } from "../_lib/storage";
import { putItem, removeItem, useTable } from "../_lib/vault";
import { useDesktop } from "../_desktop/DesktopContext";
import { fadeVariants } from "../_components/motion";
import Button from "../_ui/Button";
import { LoadingRegion, Skeleton, SkeletonText } from "../_ui/Skeleton";
import { EmptyState, ErrorState } from "../_ui/States";
import Tooltip from "../_ui/Tooltip";

const QUICK = [
  { title: "Wikipedia", url: "https://vi.wikipedia.org/wiki/Trang_Ch%C3%ADnh", note: "Bách khoa toàn thư" },
  { title: "OpenStreetMap", url: "https://www.openstreetmap.org/export/embed.html?bbox=105.3,18.9,105.9,19.6&layer=mapnik", note: "Bản đồ Nghệ An" },
  { title: "VnExpress", url: "https://vnexpress.net", note: "Tin tức (chế độ đọc)" },
  { title: "Hacker News", url: "https://news.ycombinator.com", note: "Tin công nghệ" },
  { title: "MDN Web Docs", url: "https://developer.mozilla.org/vi/", note: "Tài liệu web" },
  { title: "Auto-TF", url: "https://github.com/Pythondie/Auto-TF", note: "Repo GitHub" },
];

// Tim kiem: URL DuckDuckGo lam "dia chi" cua trang ket qua (mo tab that duoc), noi dung do app tu ve
const SEARCH = (q) => `https://duckduckgo.com/?q=${encodeURIComponent(q)}`;
function searchQuery(url) {
  try {
    const u = new URL(url);
    return u.hostname === "duckduckgo.com" && u.pathname === "/" && u.searchParams.get("q") ? u.searchParams.get("q") : null;
  } catch {
    return null;
  }
}

const WIKI_TIMEOUT = 5000;
/** Wikipedia goi THANG tu trinh duyet (CORS origin=*), khong ton function Vercel. */
async function wikiSearch(q, lang = "vi") {
  const params = new URLSearchParams({
    action: "query", list: "search", srsearch: q, srlimit: "8", format: "json", origin: "*", utf8: "1",
    srprop: "snippet|timestamp",
  });
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), WIKI_TIMEOUT);
  try {
    const res = await fetch(`https://${lang}.wikipedia.org/w/api.php?${params}`, { signal: ctrl.signal, credentials: "omit" });
    if (!res.ok) throw new Error(`Wikipedia HTTP ${res.status}`);
    const data = await res.json();
    // snippet co the chua the <span class="searchmatch"> -> bo the, chi giu chu (khong chen HTML)
    const strip = (h) => String(h || "").replace(/<[^>]*>/g, "").replace(/&quot;/g, "\"").replace(/&amp;/g, "&").replace(/&#0?39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
    return (data?.query?.search || []).map((r) => ({
      title: r.title,
      snippet: strip(r.snippet),
      url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(r.title.replace(/ /g, "_"))}`,
    }));
  } catch (err) {
    throw new Error(err.name === "AbortError" ? "Wikipedia không phản hồi sau 5 giây" : err.message);
  } finally {
    clearTimeout(t);
  }
}
let tabSeq = 0;
const newTab = (url = "") => ({
  id: `t${Date.now().toString(36)}${tabSeq++}`, url, input: url, title: url ? new URL(url).hostname : "Tab mới",
  mode: url ? "loading" : "home", history: url ? [url] : [], idx: url ? 0 : -1, frameKey: 0,
});

// ---------------------------------------------------------------------------
// Che do doc: render cac khoi JSON tu server bang React (khong chen HTML)
// ---------------------------------------------------------------------------
function Segments({ segs, onLink }) {
  return segs.map((s, i) => {
    let node = s.text;
    if (s.code) node = <code className="rounded bg-white/[0.07] px-1 font-mono text-[0.9em] text-stone-200">{node}</code>;
    if (s.b) node = <strong className="font-semibold text-stone-100">{node}</strong>;
    if (s.i) node = <em>{node}</em>;
    if (s.href) {
      node = (
        <a
          href={s.href}
          onClick={(e) => { e.preventDefault(); onLink(s.href); }}
          className="text-accent-300 underline decoration-accent-300/30 underline-offset-2 hover:decoration-accent-300"
        >
          {node}
        </a>
      );
    }
    return <Fragment key={i}>{node}</Fragment>;
  });
}

function Reader({ data, onLink }) {
  return (
    <article className="mx-auto max-w-[720px] px-5 py-8 sm:px-8">
      <p className="font-mono text-xs uppercase tracking-[0.25em] text-stone-500">{data.siteName}</p>
      <h1 className="mt-2 font-display text-4xl font-semibold leading-tight text-stone-100">{data.title}</h1>
      {data.byline && <p className="mt-2 text-sm text-stone-500">{data.byline}</p>}
      <div className="hairline my-6" />
      <div className="space-y-4 text-base leading-relaxed text-stone-300">
        {data.blocks.map((b, i) => {
          switch (b.t) {
            case "h": {
              const size = b.level <= 2 ? "text-2xl" : b.level === 3 ? "text-xl" : "text-lg";
              return <h2 key={i} className={`pt-3 font-display font-semibold text-stone-100 ${size}`}>{b.text}</h2>;
            }
            case "p":
              return <p key={i} className="whitespace-pre-line"><Segments segs={b.segs} onLink={onLink} /></p>;
            case "quote":
              return (
                <blockquote key={i} className="border-l-2 border-blood-700 pl-4 italic text-stone-400">
                  <Segments segs={b.segs} onLink={onLink} />
                </blockquote>
              );
            case "list": {
              const Tag = b.ordered ? "ol" : "ul";
              return (
                <Tag key={i} className={`space-y-1.5 pl-5 ${b.ordered ? "list-decimal" : "list-disc"} marker:text-stone-500`}>
                  {b.items.map((segs, j) => <li key={j}><Segments segs={segs} onLink={onLink} /></li>)}
                </Tag>
              );
            }
            case "pre":
              return (
                <pre key={i} className="overflow-x-auto rounded-xl border border-white/[0.06] bg-black/40 p-4 font-mono text-xs leading-relaxed text-stone-300">
                  {b.text}
                </pre>
              );
            case "img":
              return (
                <figure key={i} className="my-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={b.src} alt={b.alt || ""} loading="lazy" referrerPolicy="no-referrer" className="mx-auto max-h-[480px] rounded-xl border border-white/[0.06] object-contain" />
                  {(b.caption || b.alt) && <figcaption className="mt-1.5 text-center text-xs text-stone-500">{b.caption || b.alt}</figcaption>}
                </figure>
              );
            case "table":
              return (
                <div key={i} className="overflow-x-auto rounded-xl border border-white/[0.06]">
                  <table className="w-full text-left text-sm">
                    <tbody>
                      {b.rows.map((row, r) => (
                        <tr key={r} className="border-b border-white/[0.04] last:border-0">
                          {row.map((cell, c) => <td key={c} className="px-3 py-1.5 align-top">{cell}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            case "hr":
              return <div key={i} className="hairline my-4" />;
            default:
              return null;
          }
        })}
      </div>
    </article>
  );
}

const ResultSkeleton = () => (
  <span aria-hidden="true" className="block space-y-3 p-2.5">
    {[0, 1, 2].map((i) => <span key={i} className="block space-y-1.5"><Skeleton className="h-3.5 w-1/2" /><Skeleton className="h-3 w-full" /></span>)}
  </span>
);

function SearchResults({ data, query, onOpen, onRetry }) {
  const wiki = data?.wiki;
  const ddg = data?.ddg;
  const instant = ddg?.data && (ddg.data.answer || ddg.data.abstract || ddg.data.definition);
  return (
    <div className="mx-auto max-w-[760px] space-y-6 px-5 py-6 sm:px-8">
      <p className="font-mono text-xs uppercase tracking-[0.25em] text-stone-500">Kết quả cho “{query}”</p>

      {instant && (
        <section className="rounded-2xl border border-accent-400/20 bg-accent-400/[0.05] p-4">
          {ddg.data.heading && <h2 className="font-display text-2xl font-semibold text-stone-100">{ddg.data.heading}</h2>}
          {ddg.data.answer && <p className="mt-1 font-mono text-lg text-accent-300">{ddg.data.answer}</p>}
          {ddg.data.abstract && <p className="mt-2 text-sm leading-relaxed text-stone-300">{ddg.data.abstract}</p>}
          {ddg.data.definition && <p className="mt-2 text-sm italic text-stone-400">{ddg.data.definition}</p>}
          {(ddg.data.abstractUrl || ddg.data.definitionUrl) && (
            <button type="button" onClick={() => onOpen(ddg.data.abstractUrl || ddg.data.definitionUrl)} className="mt-2 text-xs text-accent-300 hover:underline">
              {ddg.data.source || "Nguồn"} →
            </button>
          )}
        </section>
      )}

      <section>
        <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-stone-500">
          Wikipedia tiếng Việt {wiki?.loading && <Loader2 className="size-3 animate-spin" aria-hidden="true" />}
        </h3>
        {wiki?.loading && <ResultSkeleton />}
        {wiki?.error && <ErrorState compact title="Thư viện Wikipedia chưa trả lời" description="Có thể mạng chậm – thử lại sau giây lát." error={wiki.error} onRetry={onRetry} />}
        {wiki?.items?.length === 0 && (
          <EmptyState compact icon={Search} title="Trang sách này còn trống" description={`Không có bài viết nào về “${query}”. Thử từ khóa ngắn hơn hoặc không dấu.`} />
        )}
        <ul className="space-y-1">
          {(wiki?.items || []).map((r) => (
            <li key={r.url}>
              <button type="button" onClick={() => onOpen(r.url)} className="w-full rounded-xl border border-transparent p-2.5 text-left transition-colors hover:border-white/[0.07] hover:bg-white/[0.03]">
                <span className="block text-sm text-accent-300">{r.title}</span>
                <span className="line-clamp-2 block text-xs leading-relaxed text-stone-400">{r.snippet}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-stone-500">
          DuckDuckGo {ddg?.loading && <Loader2 className="size-3 animate-spin" aria-hidden="true" />}
        </h3>
        {ddg?.error && <ErrorState compact title="DuckDuckGo im lặng" description="Không lấy được câu trả lời nhanh." error={ddg.error} onRetry={onRetry} />}
        {ddg?.data && !instant && ddg.data.related.length === 0 && <p className="text-xs text-stone-500">Không có câu trả lời nhanh.</p>}
        <ul className="space-y-1">
          {(ddg?.data?.related || []).map((r) => (
            <li key={r.url}>
              <button type="button" onClick={() => onOpen(r.url)} className="w-full truncate rounded-lg px-2.5 py-1.5 text-left text-xs text-stone-300 hover:bg-white/[0.04]">
                {r.text}
              </button>
            </li>
          ))}
        </ul>
        <a href={SEARCH(query)} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs text-stone-500 hover:text-stone-200">
          Mở tìm kiếm đầy đủ trên DuckDuckGo <ExternalLink className="size-3" aria-hidden="true" />
        </a>
      </section>
    </div>
  );
}

function Home({ onOpen, authed }) {
  const bookmarks = useTable("browser_bookmarks");
  return (
    <div className="mx-auto flex h-full max-w-2xl flex-col justify-center px-6 py-10">
      <p className="text-center font-display text-4xl font-semibold text-stone-200">Tộc vinhuni</p>
      <p className="mt-1 text-center text-sm text-stone-500">Nhập địa chỉ hoặc từ khóa ở thanh trên</p>
      <div className="mt-8 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {QUICK.map((q) => (
          <button
            key={q.url}
            type="button"
            onClick={() => onOpen(q.url)}
            className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3 text-left transition-colors hover:border-white/15 hover:bg-white/[0.06]"
          >
            <span className="block text-sm text-stone-100">{q.title}</span>
            <span className="block truncate text-xs text-stone-500">{q.note}</span>
          </button>
        ))}
      </div>
      {bookmarks.length > 0 && (
        <section className="mt-6">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-stone-500">
            <Star className="size-3" aria-hidden="true" /> Dấu trang ({bookmarks.length})
          </p>
          <ul className="grid gap-1 sm:grid-cols-2">
            {bookmarks.map((b) => (
              <li key={b.id} className="group/bm flex items-center gap-1 rounded-xl border border-white/[0.06] bg-white/[0.02] pr-1 hover:bg-white/[0.05]">
                <button type="button" onClick={() => onOpen(b.url)} className="min-w-0 flex-1 px-3 py-2 text-left">
                  <span className="block truncate text-sm text-stone-200">{b.title}</span>
                  <span className="block truncate font-mono text-xs text-stone-500">{b.url.replace(/^https?:\/\//, "")}</span>
                </button>
                <button type="button" onClick={() => removeItem("browser_bookmarks", b.id)} aria-label={`Xóa dấu trang ${b.title}`} className="grid size-6 place-items-center rounded text-stone-500 opacity-0 hover:text-red-400 group-hover/bm:opacity-100 focus:opacity-100">
                  <Trash2 className="size-3" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!authed && (
        <p className="mt-6 flex items-start gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 text-xs text-stone-500">
          <ShieldAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          Chế độ khách: dùng đầy đủ trình duyệt, chế độ đọc và tìm kiếm. Dấu trang chỉ lưu trên trình duyệt này.
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
export default function MiniBrowser({ payload }) {
  const { authed } = useDesktop();
  const [tabs, setTabs] = useState(() => [newTab()]);
  const [activeId, setActiveId] = useState(null);
  const [readers, setReaders] = useState({}); // tabId -> { data | error }
  const [bookmarkNote, setBookmarkNote] = useState(""); // canh bao vuot gioi han bookmark (goi mien phi)
  const restored = useRef(false);
  const tab = tabs.find((t) => t.id === activeId) || tabs[0];

  // Khoi phuc tab da luu
  useEffect(() => {
    const saved = readStore("browser.tabs", null);
    if (Array.isArray(saved) && saved.length) {
      const list = saved.slice(0, 8).map((t) => ({ ...newTab(), ...t, mode: t.url ? "idle" : "home", frameKey: 0 }));
      setTabs(list);
      setActiveId(list[0].id);
    }
    restored.current = true;
  }, []);

  useEffect(() => {
    if (!restored.current) return;
    writeStore("browser.tabs", tabs.map(({ id, url, title, history, idx }) => ({ id, url, input: url, title, history: history.slice(-20), idx: Math.min(idx, 19) })));
  }, [tabs]);

  const patchTab = useCallback((id, fn) => setTabs((list) => list.map((t) => (t.id === id ? { ...t, ...fn(t) } : t))), []);

  const runSearch = useCallback((id, url, q) => {
    patchTab(id, () => ({ mode: "search", url, input: q, title: q.slice(0, 40) }));
    const set = (key, value) => setReaders((r) => (r[id]?.query === q ? { ...r, [id]: { ...r[id], [key]: value } } : r));
    setReaders((r) => ({ ...r, [id]: { query: q, wiki: { loading: true }, ddg: { loading: true } } }));
    wikiSearch(q).then((items) => set("wiki", { items }), (err) => set("wiki", { error: err.message }));
    api(`/api/search?q=${encodeURIComponent(q)}`).then((data) => set("ddg", { data }), (err) => set("ddg", { error: err.message }));
  }, [patchTab]);

  /** Tai trang vao tab: auto = do iframe truoc (HEAD nhe), khong nhung duoc -> che do doc /api/reader. */
  const load = useCallback(async (id, url, preferred = "auto") => {
    const q = searchQuery(url);
    if (q) return runSearch(id, url, q);
    patchTab(id, () => ({ mode: "loading", url, input: url, title: new URL(url).hostname }));

    let mode = preferred;
    if (preferred === "auto") {
      try {
        const res = await api(`/api/browse?mode=probe&url=${encodeURIComponent(url)}`);
        mode = res.frameable ? "frame" : "reader";
      } catch {
        mode = "reader"; // do that bai -> van thu che do doc (co thong bao loi rieng)
      }
    }

    if (mode === "frame") {
      patchTab(id, (t) => ({ mode: "frame", frameKey: t.frameKey + 1 }));
      return;
    }
    try {
      const data = await api(`/api/reader?url=${encodeURIComponent(url)}`);
      setReaders((r) => ({ ...r, [id]: { data } }));
      patchTab(id, () => ({ mode: "reader", title: data.title || new URL(url).hostname }));
    } catch (err) {
      setReaders((r) => ({ ...r, [id]: { error: err.message } }));
      patchTab(id, () => ({ mode: "reader" }));
    }
  }, [patchTab, runSearch]);

  const navigate = useCallback((id, raw, preferred = "auto") => {
    const text = String(raw || "").trim();
    if (!text) return;
    const url = looksLikeUrl(text) ? normalizeUrl(text) : SEARCH(text);
    const mode = looksLikeUrl(text) ? preferred : "search";
    patchTab(id, (t) => {
      const history = [...t.history.slice(0, t.idx + 1), url];
      return { history, idx: history.length - 1 };
    });
    load(id, url, mode);
  }, [load, patchTab]);

  // Tab khoi phuc tu lan truoc: chi tai khi duoc chon (tiet kiem request)
  useEffect(() => {
    if (tab?.mode === "idle" && tab.url) load(tab.id, tab.url);
  }, [tab?.id, tab?.mode, tab?.url, load]);

  // Mo tu Command Palette / app khac
  useEffect(() => {
    if (!payload?.url && !payload?.search) return;
    const t = newTab();
    setTabs((list) => [...list.filter((x) => x.mode !== "home" || x.url), t].slice(-8));
    setActiveId(t.id);
    navigate(t.id, payload.url || payload.search, payload.search ? "search" : "auto");
  }, [payload?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  function go(delta) {
    const idx = tab.idx + delta;
    if (idx < 0 || idx >= tab.history.length) return;
    patchTab(tab.id, () => ({ idx }));
    load(tab.id, tab.history[idx]);
  }

  function addTab() {
    const t = newTab();
    setTabs((list) => [...list, t].slice(-8));
    setActiveId(t.id);
  }

  function closeTab(id) {
    const pos = tabs.findIndex((t) => t.id === id);
    const next = tabs.filter((t) => t.id !== id);
    if (next.length === 0) next.push(newTab());
    setTabs(next);
    if (id === tab.id) setActiveId(next[Math.max(0, pos - 1)]?.id || next[0].id);
    setReaders(({ [id]: _removed, ...rest }) => rest);
  }

  const reader = readers[tab.id];
  const secure = tab.url.startsWith("https://");
  const bookmarks = useTable("browser_bookmarks");
  const bookmark = tab.url && tab.mode !== "search" ? bookmarks.find((b) => b.url === tab.url) : null;

  function toggleBookmark() {
    if (bookmark) return removeItem("browser_bookmarks", bookmark.id);
    try {
      putItem("browser_bookmarks", { title: (tab.title || new URL(tab.url).hostname).slice(0, 200), url: tab.url });
      setBookmarkNote("");
    } catch (err) {
      // Vuot gioi han goi mien phi -> bao cho nguoi dung; URL khong hop le -> bo qua
      if (String(err?.message || "").includes("/pricing")) setBookmarkNote(err.message);
    }
  }

  return (
    <div className="flex h-full flex-col">
      {/* Tabs */}
      <div className="flex items-end gap-1 overflow-x-auto border-b border-white/[0.06] bg-black/20 px-2 pt-1.5 [scrollbar-width:thin]">
        {tabs.map((t) => (
          <div
            key={t.id}
            className={[
              "group/tab flex min-w-0 max-w-[200px] shrink-0 items-center gap-1.5 rounded-t-xl border border-b-0 px-3 py-1.5 text-xs transition-colors",
              t.id === tab.id ? "border-white/[0.09] bg-white/[0.06] text-stone-100" : "border-transparent text-stone-500 hover:bg-white/[0.03] hover:text-stone-300",
            ].join(" ")}
          >
            <button type="button" onClick={() => setActiveId(t.id)} className="flex min-w-0 items-center gap-1.5">
              {t.mode === "loading"
                ? <Loader2 className="size-3 shrink-0 animate-spin" aria-hidden="true" />
                : t.mode === "reader" ? <BookOpen className="size-3 shrink-0" aria-hidden="true" />
                  : t.mode === "search" ? <Search className="size-3 shrink-0" aria-hidden="true" />
                    : <Globe className="size-3 shrink-0" aria-hidden="true" />}
              <span className="truncate">{t.title}</span>
            </button>
            <button type="button" onClick={() => closeTab(t.id)} aria-label={`Đóng tab ${t.title}`} className="grid size-4 place-items-center rounded text-stone-500 hover:bg-white/10 hover:text-stone-200">
              <X className="size-3" aria-hidden="true" />
            </button>
          </div>
        ))}
        <button type="button" onClick={addTab} aria-label="Tab mới" className="mb-1 grid size-6 shrink-0 place-items-center rounded-lg text-stone-500 hover:bg-white/10 hover:text-stone-200">
          <Plus className="size-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Thanh dia chi */}
      <form
        onSubmit={(e) => { e.preventDefault(); navigate(tab.id, tab.input); }}
        className="flex items-center gap-1.5 border-b border-white/[0.06] px-2 py-1.5"
      >
        <button type="button" onClick={() => go(-1)} disabled={tab.idx <= 0} aria-label="Quay lại" className="grid size-7 place-items-center rounded-full text-stone-400 hover:bg-white/10 disabled:opacity-30">
          <ArrowLeft className="size-4" aria-hidden="true" />
        </button>
        <button type="button" onClick={() => go(1)} disabled={tab.idx >= tab.history.length - 1} aria-label="Tiến tới" className="grid size-7 place-items-center rounded-full text-stone-400 hover:bg-white/10 disabled:opacity-30">
          <ArrowRight className="size-4" aria-hidden="true" />
        </button>
        <button type="button" onClick={() => tab.url && load(tab.id, tab.url, tab.mode === "reader" ? "reader" : "frame")} disabled={!tab.url} aria-label="Tải lại" className="grid size-7 place-items-center rounded-full text-stone-400 hover:bg-white/10 disabled:opacity-30">
          <RotateCw className="size-3.5" aria-hidden="true" />
        </button>
        <label className="relative flex min-w-0 flex-1 items-center">
          <span className="sr-only">Địa chỉ</span>
          {tab.url && (secure
            ? <Lock className="pointer-events-none absolute left-3 z-10 size-3 text-emerald-500/80" aria-hidden="true" />
            : <ShieldAlert className="pointer-events-none absolute left-3 z-10 size-3 text-accent-300" aria-hidden="true" />)}
          <input
            value={tab.input}
            onChange={(e) => patchTab(tab.id, () => ({ input: e.target.value }))}
            onFocus={(e) => e.target.select()}
            placeholder="Nhập URL hoặc từ khóa tìm kiếm"
            spellCheck={false}
            autoComplete="off"
            className="w-full rounded-full border border-white/[0.07] bg-black/40 py-1.5 pl-8 pr-3 font-mono text-xs text-stone-200 outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] transition-colors placeholder:font-sans placeholder:text-stone-500 focus:border-white/20"
          />
        </label>
        {tab.url && tab.mode !== "search" && (
          <Tooltip label={bookmark ? "Bỏ dấu trang" : "Thêm dấu trang (đồng bộ)"} side="bottom">
            <button
              type="button"
              onClick={toggleBookmark}
              aria-label={bookmark ? "Bỏ dấu trang" : "Thêm dấu trang"}
              className={`grid size-7 place-items-center rounded-full hover:bg-white/10 ${bookmark ? "text-accent-300" : "text-stone-400"}`}
            >
              <Star className="size-3.5" fill={bookmark ? "currentColor" : "none"} aria-hidden="true" />
            </button>
          </Tooltip>
        )}
        {tab.url && (
          <>
            {tab.mode !== "search" && <Tooltip label={tab.mode === "reader" ? "Xem trang gốc (iframe)" : "Chế độ đọc / proxy"} side="bottom">
              <button
                type="button"
                onClick={() => load(tab.id, tab.url, tab.mode === "reader" ? "frame" : "reader")}
                aria-label={tab.mode === "reader" ? "Xem trang gốc (iframe)" : "Chế độ đọc"}
                className={`grid size-7 place-items-center rounded-full hover:bg-white/10 ${tab.mode === "reader" ? "text-accent-300" : "text-stone-400"}`}
              >
                {tab.mode === "reader" ? <MonitorPlay className="size-3.5" aria-hidden="true" /> : <BookOpen className="size-3.5" aria-hidden="true" />}
              </button>
            </Tooltip>}
            <Tooltip label="Mở trong tab thật" side="bottom">
              <a href={tab.url} target="_blank" rel="noopener noreferrer" aria-label="Mở trong tab thật" className="grid size-7 place-items-center rounded-full text-stone-400 hover:bg-white/10">
                <ExternalLink className="size-3.5" aria-hidden="true" />
              </a>
            </Tooltip>
          </>
        )}
      </form>
      {bookmarkNote && (
        <p role="status" className="flex items-center justify-between gap-2 border-b border-accent-400/20 bg-accent-400/[0.07] px-3 py-1.5 text-xs text-accent-300">
          <span className="min-w-0">{bookmarkNote} <a href="/pricing" className="underline underline-offset-2 hover:text-accent-100">Xem gói VIP</a></span>
          <button type="button" onClick={() => setBookmarkNote("")} className="shrink-0 text-stone-400 hover:text-white" aria-label="Đóng thông báo">✕</button>
        </p>
      )}

      {/* Noi dung */}
      <div className="relative min-h-0 flex-1 bg-black/30">
        <AnimatePresence mode="wait" initial={false}>
          {tab.mode === "home" && (
            <motion.div key={`home-${tab.id}`} variants={fadeVariants} initial="hidden" animate="show" exit="exit" className="h-full overflow-y-auto">
              <Home authed={authed} onOpen={(u) => navigate(tab.id, u)} />
            </motion.div>
          )}
          {(tab.mode === "loading" || tab.mode === "idle") && (
            <motion.div key={`loading-${tab.id}`} variants={fadeVariants} initial="hidden" animate="show" exit="exit" className="h-full overflow-hidden">
              <LoadingRegion label={`Đang mở ${tab.title}…`} className="mx-auto max-w-2xl space-y-4 p-6">
                <Skeleton className="h-8 w-3/4" />
                <Skeleton className="h-3 w-40" />
                <SkeletonText lines={5} />
                <Skeleton className="aspect-video w-full" rounded="rounded-xl" />
                <SkeletonText lines={3} />
              </LoadingRegion>
            </motion.div>
          )}
          {tab.mode === "frame" && (
            <motion.div key={`frame-${tab.id}-${tab.frameKey}`} variants={fadeVariants} initial="hidden" animate="show" exit="exit" className="flex h-full flex-col">
              <iframe
                src={tab.url}
                title={tab.title}
                className="min-h-0 w-full flex-1 bg-white"
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation"
                referrerPolicy="strict-origin-when-cross-origin"
                allow="fullscreen; autoplay; encrypted-media; picture-in-picture; clipboard-write"
                loading="eager"
              />
              <p className="flex shrink-0 items-center justify-between gap-3 border-t border-white/[0.06] px-3 py-1.5 text-xs text-stone-500">
                <span className="truncate">Trang trắng / “từ chối kết nối”? Trang này chặn nhúng iframe.</span>
                <button type="button" onClick={() => load(tab.id, tab.url, "reader")} className="shrink-0 text-accent-300 hover:underline">
                  Chuyển sang chế độ đọc
                </button>
              </p>
            </motion.div>
          )}
          {tab.mode === "search" && (
            <motion.div key={`search-${tab.id}-${tab.url}`} variants={fadeVariants} initial="hidden" animate="show" exit="exit" className="h-full overflow-y-auto">
              <SearchResults data={reader} query={reader?.query || tab.input} onOpen={(u) => navigate(tab.id, u)} onRetry={() => runSearch(tab.id, tab.url, reader?.query || tab.input)} />
            </motion.div>
          )}
          {tab.mode === "reader" && (
            <motion.div key={`reader-${tab.id}-${tab.url}`} variants={fadeVariants} initial="hidden" animate="show" exit="exit" className="h-full overflow-y-auto">
              {reader?.error ? (
                <div className="grid h-full place-items-center p-6">
                  <div className="flex flex-col items-center">
                    <ErrorState
                      title="Trang này khép cửa với lữ khách"
                      description="Không đọc được nội dung trang. Có thể trang chặn truy cập hoặc mạng đang chập chờn."
                      error={reader.error}
                      onRetry={() => load(tab.id, tab.url, "reader")}
                    />
                    <Button variant="ghost" size="sm" icon={ShieldAlert} onClick={() => load(tab.id, tab.url, "frame")}>Thử mở trang gốc (iframe)</Button>
                  </div>
                </div>
              ) : reader?.data ? (
                <Reader data={reader.data} onLink={(href) => navigate(tab.id, href, "reader")} />
              ) : null}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
