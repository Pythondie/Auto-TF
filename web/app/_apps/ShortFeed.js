"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, ChevronUp, ExternalLink, ListPlus, Loader2, Repeat, Repeat1, Rss, RefreshCw, Shuffle, Trash2, TriangleAlert, X } from "lucide-react";
import { api } from "../_lib/api";
import { parseMedia, tiktokEmbed, tiktokId, youtubeEmbed, youtubeThumb } from "../_lib/media";
import { useStoredState } from "../_lib/storage";
import { clearTable, putItem, removeItem, useTable } from "../_lib/vault";
import { fadeVariants } from "../_components/motion";
import Button from "../_ui/Button";
import { EmptyState } from "../_ui/States";
import Tooltip from "../_ui/Tooltip";

const slide = {
  enter: (dir) => ({ y: dir > 0 ? "100%" : "-100%", opacity: 0.4, scale: 0.96 }),
  center: { y: 0, opacity: 1, scale: 1, transition: { type: "tween", duration: 0.3, ease: [0.4, 0, 0.2, 1] } },
  exit: (dir) => ({ y: dir > 0 ? "-35%" : "35%", opacity: 0, scale: 0.92, transition: { type: "tween", duration: 0.22, ease: [0.4, 0, 0.2, 1] } }),
};

const FEED_REFRESH_MS = 30 * 60_000; // = chu ky cache CDN cua /api/feed/youtube
const RSS_MAX_SOURCES = 12;
const YT_ORIGINS = new Set(["https://www.youtube-nocookie.com", "https://www.youtube.com"]);

/**
 * Nhan su kien "het video" tu player nhung (postMessage, khong tai script ngoai):
 *  - YouTube (enablejsapi=1): gui {event:"listening"} -> player bao onStateChange / infoDelivery.playerState (0 = ended)
 *  - TikTok player v1: {"x-tiktok-player": true, type: "onStateChange", value: 0}
 */
function useClipEnded(frameRef, item, enabled, onEnded) {
  const endedRef = useRef(onEnded);
  endedRef.current = onEnded;
  useEffect(() => {
    if (!enabled || !item) return undefined;
    const frame = frameRef.current;
    let fired = false;
    const fire = () => {
      if (fired) return;
      fired = true;
      endedRef.current?.();
    };
    const hello = () => {
      if (item.kind !== "youtube") return;
      try {
        // Gui dung origin cua player YouTube (khong "*"): iframe bi dieu huong sang trang khac thi khong nhan duoc tin
        const origin = new URL(frame?.src || "").origin;
        if (YT_ORIGINS.has(origin)) frame.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: item.key, channel: "widget" }), origin);
      } catch { /* iframe chua san sang */ }
    };
    function onMessage(e) {
      if (!frame || e.source !== frame.contentWindow) return;
      let data = e.data;
      if (typeof data === "string") {
        try { data = JSON.parse(data); } catch { return; }
      }
      if (!data || typeof data !== "object") return;
      if (item.kind === "youtube" && YT_ORIGINS.has(e.origin)) {
        if ((data.event === "onStateChange" && data.info === 0) || (data.event === "infoDelivery" && data.info?.playerState === 0)) fire();
      } else if (item.kind === "tiktok" && data["x-tiktok-player"] && data.type === "onStateChange" && data.value === 0) {
        fire();
      }
    }
    window.addEventListener("message", onMessage);
    frame?.addEventListener("load", hello);
    const t = setTimeout(hello, 1500); // phong khi su kien load da qua
    return () => {
      window.removeEventListener("message", onMessage);
      frame?.removeEventListener("load", hello);
      clearTimeout(t);
    };
  }, [frameRef, item, enabled]);
}

function Clip({ item, autoNext, onEnded }) {
  const frameRef = useRef(null);
  // Tu phat tiep: tat lap lai de player bao "het video"; tat -> lap lai video hien tai nhu cu
  const src = item.kind === "youtube"
    ? youtubeEmbed(item.id, { loop: !autoNext, controls: true, jsapi: autoNext })
    : tiktokEmbed(item.id, { loop: !autoNext });
  useClipEnded(frameRef, item, autoNext, onEnded);
  return (
    <iframe
      ref={frameRef}
      src={src}
      title={item.label}
      className="h-full w-full"
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write"
      allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin"
    />
  );
}

/**
 * Feed doc kieu TikTok. Chi nhung player CHINH THUC (TikTok player/v1, youtube-nocookie).
 * Chi 1 iframe duoc render (video dang xem) -> nhe, khong phat nhieu tieng cung luc.
 */
export default function ShortFeed({ payload, active }) {
  // Video ngan luu trong kho (Turso media_items kind "short" + cache localStorage)
  const media = useTable("media_items");
  // Thu tu tron chi luu CUC BO (khong ghi DB) – Turso chi ghi khi them / xoa
  const [order, setOrder] = useStoredState("feed.order", []);
  // Nguon RSS YouTube (luu tren may): danh sach nguon + ban sao video moi nhat cua tung nguon + video da an
  const [rss, setRss] = useStoredState("feed.rss", []); // [{ src, label }]
  const [rssCache, setRssCache] = useStoredState("feed.rssCache", {}); // { [src]: { at, entries, error? } }
  const [hidden, setHidden] = useStoredState("feed.hidden", []); // key video RSS da bo khoi feed
  const [autoNext, setAutoNext] = useStoredState("feed.autonext", true);
  const items = useMemo(() => {
    const list = [];
    const seen = new Set();
    for (const row of media) {
      if (row.kind !== "short") continue;
      const m = parseMedia(row.url);
      if (m?.kind !== "youtube" && m?.kind !== "tiktok") continue;
      const key = `${m.kind}:${m.id}`;
      seen.add(key);
      list.push({ key, oid: row.id, kind: m.kind, id: m.id, label: row.title || m.label, url: row.url, dbId: row.id });
    }
    const hide = new Set(hidden);
    for (const s of rss) {
      for (const e of rssCache[s.src]?.entries || []) {
        const key = `youtube:${e.id}`;
        if (seen.has(key) || hide.has(key)) continue;
        seen.add(key);
        list.push({ key, oid: key, kind: "youtube", id: e.id, label: e.title, url: `https://www.youtube.com/${e.short ? "shorts/" : "watch?v="}${e.id}`, rss: s.label || e.author || "RSS" });
      }
    }
    if (order.length) {
      const pos = new Map(order.map((id, i) => [id, i]));
      list.sort((a, b) => (pos.get(a.oid) ?? 1e9) - (pos.get(b.oid) ?? 1e9));
    }
    return list;
  }, [media, order, rss, rssCache, hidden]);
  const [index, setIndex] = useStoredState("feed.index", 0);
  const [dir, setDir] = useState(1);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(false);
  const rootRef = useRef(null);
  const wheelLock = useRef(0);
  const swipe = useRef(null);
  // Iframe khac nguon "nuot" wheel / touch -> lop phu trong suot bat cu chi; bam 1 lan de tuong tac voi player
  const [interact, setInteract] = useState(false);

  const count = items.length;
  const cur = count ? items[Math.min(index, count - 1)] : null;

  const go = useCallback((delta) => {
    if (count < 2) return;
    setDir(delta);
    setIndex((i) => (Math.min(i, count - 1) + delta + count) % count);
  }, [count, setIndex]);

  // ---------------------------------------------------------------- RSS YouTube
  const [rssInput, setRssInput] = useState("");
  const [rssBusy, setRssBusy] = useState(false);
  const [rssNote, setRssNote] = useState(null); // { ok, text }

  const fetchRss = useCallback(async (src) => {
    try {
      const data = await api(`/api/feed/youtube?src=${encodeURIComponent(src)}`);
      setRssCache((c) => ({ ...c, [src]: { at: Date.now(), entries: data.entries || [], title: data.title || "" } }));
      return data;
    } catch (err) {
      setRssCache((c) => ({ ...c, [src]: { ...(c[src] || { entries: [] }), at: Date.now(), error: err.message } }));
      throw err;
    }
  }, [setRssCache]);

  /** Lam moi cac nguon da cu hon 1 chu ky cache (force = tat ca). Tuan tu - nhe cho may chu. */
  const refreshRss = useCallback(async (force = false) => {
    const stale = rss.filter((s) => force || Date.now() - (rssCache[s.src]?.at || 0) > FEED_REFRESH_MS);
    if (!stale.length) return;
    setRssBusy(true);
    for (const s of stale) await fetchRss(s.src).catch(() => {});
    setRssBusy(false);
  }, [rss, rssCache, fetchRss]);

  // Tu lam moi theo chu ky cache khi cua so dang mo va tab dang hien (an tab -> khong goi mang)
  const refreshRef = useRef(refreshRss);
  refreshRef.current = refreshRss;
  useEffect(() => {
    if (!rss.length) return undefined;
    const tick = () => { if (!document.hidden) refreshRef.current(false); };
    tick();
    const t = setInterval(tick, 5 * 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [rss.length]);

  async function addRss(e) {
    e.preventDefault();
    const src = rssInput.trim();
    if (!src) return;
    if (rss.some((s) => s.src === src)) return setRssNote({ ok: false, text: "Nguồn này đã có." });
    if (rss.length >= RSS_MAX_SOURCES) return setRssNote({ ok: false, text: `Tối đa ${RSS_MAX_SOURCES} nguồn RSS.` });
    setRssBusy(true);
    setRssNote(null);
    try {
      const data = await fetchRss(src);
      setRss((list) => [...list, { src, label: (data.title || src).slice(0, 60) }]);
      setRssInput("");
      setRssNote({ ok: true, text: `Đã theo dõi “${data.title || src}” · ${data.entries?.length || 0} video mới nhất` });
    } catch (err) {
      setRssNote({ ok: false, text: err.message });
    } finally {
      setRssBusy(false);
    }
  }

  function removeRss(src) {
    setRss((list) => list.filter((s) => s.src !== src));
    setRssCache((c) => {
      const next = { ...c };
      delete next[src];
      return next;
    });
  }

  /** Phan tich danh sach link (moi dong / cach nhau boi khoang trang, dau phay). */
  const importLinks = useCallback(async (raw) => {
    const tokens = [...new Set(String(raw).split(/[\s,;]+/).map((t) => t.trim()).filter(Boolean))].slice(0, 60);
    const added = [];
    const skipped = [];
    setBusy(true);
    for (const token of tokens) {
      let m = parseMedia(token);
      try {
        if (m?.kind === "tiktok-short") {
          const { url } = await api(`/api/browse?mode=resolve&url=${encodeURIComponent(m.url)}`);
          const id = tiktokId(new URL(url));
          m = id ? parseMedia(url) : null;
          if (!m) throw new Error("không tìm thấy video");
        }
        if (!m || (m.kind !== "tiktok" && m.kind !== "youtube")) throw new Error("không phải TikTok / YouTube");
        added.push({ key: `${m.kind}:${m.id}`, kind: m.kind, id: m.id, label: m.label, url: m.url });
      } catch (err) {
        skipped.push(`${token.slice(0, 48)} — ${err.message}`);
      }
    }
    setBusy(false);
    const seen = new Set(items.map((x) => x.key));
    const unique = added.filter((a) => !seen.has(a.key) && seen.add(a.key));
    for (const a of unique) {
      try {
        putItem("media_items", { kind: "short", title: a.label.slice(0, 200), url: a.url, meta: { platform: a.kind, vid: a.id } });
      } catch (err) {
        skipped.push(`${a.url.slice(0, 48)} — ${err.message}`);
      }
    }
    setReport({ added: unique.length, skipped, duplicate: added.length - unique.length });
    return { fresh: unique.length, firstNew: items.length };
  }, [items]);

  // Mo tu Command Palette
  useEffect(() => {
    if (payload?.urls?.length) importLinks(payload.urls.join("\n"));
  }, [payload?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  // Phim mui ten (chi khi cua so dang duoc chon va khong go chu)
  useEffect(() => {
    if (!active || editing) return undefined;
    function onKey(e) {
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || e.target?.isContentEditable) return;
      if (e.key === "ArrowDown" || e.key === "PageDown" || e.key === "j") { e.preventDefault(); go(1); }
      if (e.key === "ArrowUp" || e.key === "PageUp" || e.key === "k") { e.preventDefault(); go(-1); }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, editing, go]);

  // Con lan chuot: 1 cu lan = 1 video (khoa 650ms chong touchpad troi). Listener non-passive de chan cuon trang.
  useEffect(() => {
    const el = rootRef.current;
    if (!el || editing) return undefined;
    function onWheel(e) {
      if (Math.abs(e.deltaY) < 12) return;
      e.preventDefault();
      const now = performance.now();
      if (now - wheelLock.current < 650) return;
      wheelLock.current = now;
      go(e.deltaY > 0 ? 1 : -1);
    }
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [editing, go]);

  function shuffle() {
    const a = items.map((x) => x.oid);
    for (let i = a.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    setOrder(a);
    setIndex(0);
  }

  const next = count > 1 ? items[(Math.min(index, count - 1) + 1) % count] : null;

  // Doi video -> bat lai lop phu cu chi
  useEffect(() => { setInteract(false); }, [cur?.key]);

  function onSwipeStart(e) {
    if (e.pointerType === "mouse") return;
    swipe.current = { y: e.clientY, t: performance.now() };
  }
  function onSwipeEnd(e) {
    const s0 = swipe.current;
    swipe.current = null;
    if (!s0) return;
    const dy = e.clientY - s0.y;
    if (Math.abs(dy) > 50 && performance.now() - s0.t < 800) go(dy < 0 ? 1 : -1);
    else setInteract(true); // cham nhe = tuong tac voi player
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center gap-1.5 border-b border-white/[0.06] px-3 py-1.5">
        <p className="min-w-0 flex-1 truncate font-mono text-xs text-stone-500">
          {count ? `${Math.min(index, count - 1) + 1} / ${count}` : "Chưa có video"}
          {cur && <span className="text-stone-500"> · {cur.rss ? `${cur.rss} · ` : ""}{cur.label}</span>}
        </p>
        <Tooltip label={autoNext ? "Đang tự phát video tiếp theo · bấm để lặp lại 1 video" : "Đang lặp lại 1 video · bấm để tự phát tiếp"} side="bottom">
          <button type="button" onClick={() => setAutoNext((v) => !v)} aria-pressed={autoNext} aria-label="Tự phát video tiếp theo"
            className={`grid size-7 place-items-center rounded-full hover:bg-white/10 ${autoNext ? "text-accent-300" : "text-stone-400"}`}
          >
            {autoNext ? <Repeat className="size-3.5" aria-hidden="true" /> : <Repeat1 className="size-3.5" aria-hidden="true" />}
          </button>
        </Tooltip>
        <Tooltip label="Trộn ngẫu nhiên" side="bottom">
          <button type="button" onClick={shuffle} disabled={count < 2} aria-label="Trộn ngẫu nhiên" className="grid size-7 place-items-center rounded-full text-stone-400 hover:bg-white/10 disabled:opacity-30">
            <Shuffle className="size-3.5" aria-hidden="true" />
          </button>
        </Tooltip>
        <Tooltip label="Thêm link" side="bottom">
          <button type="button" onClick={() => { setEditing(true); setReport(null); }} aria-label="Thêm link" className="grid size-7 place-items-center rounded-full text-stone-400 hover:bg-white/10">
            <ListPlus className="size-4" aria-hidden="true" />
          </button>
        </Tooltip>
      </div>

      <div ref={rootRef} className="relative min-h-0 flex-1 overflow-hidden bg-black">
        {/* Anh xem truoc video ke tiep (YouTube) - tai truoc thumbnail */}
        {next?.kind === "youtube" && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={youtubeThumb(next.id)} alt="" aria-hidden="true" width={1} height={1} loading="lazy" className="pointer-events-none absolute size-px opacity-0" />
        )}

        <AnimatePresence initial={false} custom={dir}>
          {cur ? (
            <motion.div
              key={cur.key}
              custom={dir}
              variants={slide}
              initial="enter"
              animate="center"
              exit="exit"
              className="absolute inset-0 flex items-center justify-center"
            >
              <div
                className="relative mx-auto h-full max-w-full [aspect-ratio:9/16]"
                onPointerLeave={(e) => {
                  if (e.pointerType !== "mouse") return;
                  setInteract(false);
                  // tra focus ve trang de phim mui ten hoat dong tiep
                  if (document.activeElement?.tagName === "IFRAME") document.activeElement.blur();
                }}
              >
                <Clip item={cur} autoNext={autoNext && count > 1} onEnded={() => go(1)} />
                {!interact && (
                  <button
                    type="button"
                    aria-label="Bấm để tương tác với video · lăn chuột hoặc vuốt để chuyển"
                    onClick={(e) => { if (e.detail === 0 || e.nativeEvent.pointerType !== "touch") setInteract(true); }}
                    onPointerDown={onSwipeStart}
                    onPointerUp={onSwipeEnd}
                    onPointerCancel={() => { swipe.current = null; }}
                    className="group/ov absolute inset-0 z-[1] cursor-pointer touch-none"
                  >
                    <span className="pointer-events-none absolute inset-x-0 bottom-4 mx-auto w-fit rounded-full border border-white/15 bg-black/60 px-3 py-1 text-xs text-stone-300 opacity-0 backdrop-blur-md transition-opacity duration-300 group-hover/ov:opacity-100">
                      Bấm để điều khiển video · lăn để chuyển
                    </span>
                  </button>
                )}
              </div>
            </motion.div>
          ) : (
            <motion.div key="empty" variants={fadeVariants} initial="hidden" animate="show" exit="exit" className="absolute inset-0 grid place-items-center p-6 text-center">
              <EmptyState
                icon={ListPlus}
                title="Cuộn phim đêm nay còn trống"
                description="Dán danh sách link TikTok / YouTube Shorts – mỗi dòng một link – rồi vuốt lên để lướt."
                action={<Button variant="primary" icon={ListPlus} onClick={() => setEditing(true)}>Thêm link</Button>}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Nut chuyen video */}
        {count > 1 && (
          <div className="absolute right-2 top-1/2 z-10 flex -translate-y-1/2 flex-col gap-2">
            <button type="button" onClick={() => go(-1)} aria-label="Video trước (↑)" className="grid size-9 place-items-center rounded-full border border-white/15 bg-black/50 text-stone-200 backdrop-blur-md hover:bg-black/70">
              <ChevronUp className="size-4" aria-hidden="true" />
            </button>
            <button type="button" onClick={() => go(1)} aria-label="Video tiếp (↓)" className="grid size-9 place-items-center rounded-full border border-white/15 bg-black/50 text-stone-200 backdrop-blur-md hover:bg-black/70">
              <ChevronDown className="size-4" aria-hidden="true" />
            </button>
          </div>
        )}
        {cur && (
          <div className="absolute left-2 top-2 z-10 flex gap-1.5">
            <a href={cur.url} target="_blank" rel="noopener noreferrer" aria-label="Mở link gốc" className="grid size-8 place-items-center rounded-full border border-white/15 bg-black/50 text-stone-300 backdrop-blur-md hover:bg-black/70">
              <ExternalLink className="size-3.5" aria-hidden="true" />
            </a>
            <button
              type="button"
              onClick={() => {
                if (cur.dbId) removeItem("media_items", cur.dbId);
                else setHidden((h) => [...h, cur.key].slice(-500)); // video tu RSS: chi an tren may nay
                setIndex((i) => Math.max(0, Math.min(i, count - 2)));
              }}
              aria-label="Bỏ video này khỏi feed"
              className="grid size-8 place-items-center rounded-full border border-white/15 bg-black/50 text-stone-300 backdrop-blur-md hover:bg-blood-500/70"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Bang nhap link */}
        <AnimatePresence>
          {editing && (
            <motion.form
              key="editor"
              initial={{ y: "100%" }}
              animate={{ y: 0, transition: { type: "tween", duration: 0.28, ease: [0.4, 0, 0.2, 1] } }}
              exit={{ y: "100%", transition: { type: "tween", duration: 0.2, ease: [0.4, 0, 0.2, 1] } }}
              onSubmit={async (e) => {
                e.preventDefault();
                if (!text.trim()) return;
                const { fresh, firstNew } = await importLinks(text);
                if (fresh > 0) {
                  setText("");
                  setDir(1);
                  setIndex(firstNew);
                }
              }}
              className="absolute inset-x-0 bottom-0 z-20 space-y-2 rounded-t-3xl border-t border-white/[0.12] bg-ink-900/95 p-4 backdrop-blur-2xl"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-stone-200">Thêm video</p>
                <button type="button" onClick={() => setEditing(false)} aria-label="Đóng" className="grid size-7 place-items-center rounded-full text-stone-400 hover:bg-white/10">
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>
              <label className="sr-only" htmlFor="feed-links">Danh sách link</label>
              <textarea
                id="feed-links"
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={5}
                spellCheck={false}
                placeholder={"Mỗi dòng một link:\nhttps://www.tiktok.com/@user/video/7234567890123456789\nhttps://youtube.com/shorts/xxxxxxxxxxx\nhttps://vm.tiktok.com/ZM…"}
                className="w-full resize-none rounded-xl border border-white/[0.08] bg-black/40 p-3 font-mono text-xs leading-relaxed text-stone-200 outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] placeholder:text-stone-500 focus:border-white/20"
              />
              <div className="space-y-1.5 rounded-xl border border-white/[0.08] bg-black/30 p-2.5">
                <div className="flex items-center gap-2">
                  <Rss className="size-3.5 shrink-0 text-accent-300" aria-hidden="true" />
                  <p className="min-w-0 flex-1 text-xs font-medium text-stone-300">Nguồn RSS YouTube · tự làm mới mỗi 30 phút</p>
                  {rss.length > 0 && (
                    <Tooltip label="Làm mới ngay" side="left">
                      <button type="button" onClick={() => refreshRss(true)} disabled={rssBusy} aria-label="Làm mới nguồn RSS" className="grid size-7 place-items-center rounded-full text-stone-400 hover:bg-white/10 disabled:opacity-40">
                        <RefreshCw className={`size-3.5 ${rssBusy ? "animate-spin" : ""}`} aria-hidden="true" />
                      </button>
                    </Tooltip>
                  )}
                </div>
                <div className="flex gap-1.5">
                  <label className="sr-only" htmlFor="feed-rss">Kênh hoặc danh sách phát YouTube</label>
                  <input id="feed-rss" value={rssInput} onChange={(e) => setRssInput(e.target.value)} spellCheck={false}
                    onKeyDown={(e) => { if (e.key === "Enter") addRss(e); }}
                    placeholder="@kenh · UC… · link danh sách phát"
                    className="h-8 min-w-0 flex-1 rounded-lg border border-white/[0.08] bg-black/40 px-2.5 font-mono text-xs text-stone-200 outline-none placeholder:text-stone-500 focus:border-white/20 focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                  />
                  <button type="button" onClick={addRss} disabled={rssBusy || !rssInput.trim()} className="h-8 shrink-0 rounded-lg border border-white/12 bg-white/[0.06] px-3 text-xs text-stone-200 hover:bg-white/[0.1] disabled:opacity-40">
                    Theo dõi
                  </button>
                </div>
                {rssNote && <p role="status" className={`text-xs ${rssNote.ok ? "text-emerald-400" : "text-red-300"}`}>{rssNote.text}</p>}
                {rss.length > 0 && (
                  <ul className="max-h-20 space-y-0.5 overflow-y-auto">
                    {rss.map((s) => {
                      const c = rssCache[s.src];
                      return (
                        <li key={s.src} className="flex items-center gap-2 text-xs text-stone-400">
                          <span className="min-w-0 flex-1 truncate">{s.label}</span>
                          <span className={`shrink-0 font-mono ${c?.error ? "text-red-300" : "text-stone-500"}`}>{c?.error ? "lỗi" : `${c?.entries?.length || 0} video`}</span>
                          <button type="button" onClick={() => removeRss(s.src)} aria-label={`Bỏ nguồn ${s.label}`} className="grid size-6 place-items-center rounded-full hover:bg-white/10 hover:text-red-300">
                            <X className="size-3" aria-hidden="true" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
              {report && (
                <div className="space-y-1 text-xs">
                  <p className="text-emerald-400">
                    Đã thêm {report.added} video{report.duplicate > 0 ? ` · ${report.duplicate} video đã có sẵn` : ""}.
                  </p>
                  {report.skipped.length > 0 && (
                    <details className="text-stone-500">
                      <summary className="flex cursor-pointer items-center gap-1 text-accent-300">
                        <TriangleAlert className="size-3" aria-hidden="true" /> Bỏ qua {report.skipped.length} link
                      </summary>
                      <ul className="mt-1 max-h-24 space-y-0.5 overflow-y-auto font-mono text-xs">
                        {report.skipped.map((s) => <li key={s}>{s}</li>)}
                      </ul>
                    </details>
                  )}
                </div>
              )}
              <div className="flex items-center gap-2">
                <button type="submit" disabled={busy || !text.trim()} className="inline-flex items-center gap-1.5 rounded-control border-t border-rose-100/25 bg-gradient-to-b from-blood-600 to-blood-900 px-4 py-2 text-xs font-semibold text-rose-50 disabled:opacity-40">
                  {busy && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />} Thêm vào feed
                </button>
                {count > 0 && (
                  <button type="button" onClick={() => { clearTable("media_items", (x) => x.kind === "short"); setOrder([]); setIndex(0); }} className="text-xs text-stone-500 hover:text-red-400">
                    Xóa toàn bộ ({count})
                  </button>
                )}
                <span className="flex-1" />
                <span className="font-mono text-xs text-stone-500">↑ ↓ / con lăn để lướt</span>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
