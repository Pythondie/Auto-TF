"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, ChevronUp, ExternalLink, ListPlus, Loader2, Shuffle, Trash2, TriangleAlert, X } from "lucide-react";
import { api } from "../_lib/api";
import { parseMedia, tiktokEmbed, tiktokId, youtubeEmbed, youtubeThumb } from "../_lib/media";
import { useStoredState } from "../_lib/storage";
import { clearTable, putItem, removeItem, useTable } from "../_lib/vault";
import { useDesktop } from "../_desktop/DesktopContext";
import { fadeVariants } from "../_components/motion";

const slide = {
  enter: (dir) => ({ y: dir > 0 ? "100%" : "-100%", opacity: 0.4, scale: 0.96 }),
  center: { y: 0, opacity: 1, scale: 1, transition: { type: "spring", stiffness: 260, damping: 32 } },
  exit: (dir) => ({ y: dir > 0 ? "-35%" : "35%", opacity: 0, scale: 0.92, transition: { duration: 0.25 } }),
};

function Clip({ item }) {
  const src = item.kind === "youtube"
    ? youtubeEmbed(item.id, { loop: true, controls: true })
    : tiktokEmbed(item.id);
  return (
    <iframe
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
  const { authed } = useDesktop();
  // Video ngan luu trong kho (Turso media_items kind "short" + cache localStorage)
  const media = useTable("media_items");
  // Thu tu tron chi luu CUC BO (khong ghi DB) – Turso chi ghi khi them / xoa
  const [order, setOrder] = useStoredState("feed.order", []);
  const items = useMemo(() => {
    const list = [];
    for (const row of media) {
      if (row.kind !== "short") continue;
      const m = parseMedia(row.url);
      if (m?.kind !== "youtube" && m?.kind !== "tiktok") continue;
      list.push({ key: `${m.kind}:${m.id}`, kind: m.kind, id: m.id, label: row.title || m.label, url: row.url, dbId: row.id });
    }
    if (order.length) {
      const pos = new Map(order.map((id, i) => [id, i]));
      list.sort((a, b) => (pos.get(a.dbId) ?? 1e9) - (pos.get(b.dbId) ?? 1e9));
    }
    return list;
  }, [media, order]);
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
          if (!authed) throw new Error("cần đăng nhập để mở link rút gọn");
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
  }, [authed, items]);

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
    const a = items.map((x) => x.dbId);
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
        <p className="min-w-0 flex-1 truncate font-mono text-[11px] text-stone-500">
          {count ? `${Math.min(index, count - 1) + 1} / ${count}` : "Chưa có video"}
          {cur && <span className="text-stone-600"> · {cur.label}</span>}
        </p>
        <button type="button" onClick={shuffle} disabled={count < 2} aria-label="Trộn ngẫu nhiên" title="Trộn ngẫu nhiên" className="grid size-7 place-items-center rounded-full text-stone-400 hover:bg-white/10 disabled:opacity-30">
          <Shuffle className="size-3.5" aria-hidden="true" />
        </button>
        <button type="button" onClick={() => { setEditing(true); setReport(null); }} aria-label="Thêm link" title="Thêm link" className="grid size-7 place-items-center rounded-full text-stone-400 hover:bg-white/10">
          <ListPlus className="size-4" aria-hidden="true" />
        </button>
      </div>

      <div ref={rootRef} className="relative min-h-0 flex-1 overflow-hidden bg-black">
        {/* Anh xem truoc video ke tiep (YouTube) - tai truoc thumbnail */}
        {next?.kind === "youtube" && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={youtubeThumb(next.id)} alt="" aria-hidden="true" className="pointer-events-none absolute size-px opacity-0" />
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
                <Clip item={cur} />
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
                    <span className="pointer-events-none absolute inset-x-0 bottom-4 mx-auto w-fit rounded-full border border-white/15 bg-black/60 px-3 py-1 text-[11px] text-stone-300 opacity-0 backdrop-blur-md transition-opacity duration-300 group-hover/ov:opacity-100">
                      Bấm để điều khiển video · lăn để chuyển
                    </span>
                  </button>
                )}
              </div>
            </motion.div>
          ) : (
            <motion.div key="empty" variants={fadeVariants} initial="hidden" animate="show" exit="exit" className="absolute inset-0 grid place-items-center p-6 text-center">
              <div>
                <p className="font-serif text-3xl font-semibold text-stone-300">Short Feed</p>
                <p className="mt-1 text-sm text-stone-500">Dán danh sách link TikTok / YouTube Shorts để lướt</p>
                <button type="button" onClick={() => setEditing(true)} className="mt-4 rounded-full border-t border-rose-100/25 bg-gradient-to-b from-[#a3223a] to-[#3a0811] px-4 py-2 text-xs font-semibold text-rose-50">
                  Thêm link
                </button>
              </div>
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
              onClick={() => { removeItem("media_items", cur.dbId); setIndex((i) => Math.max(0, Math.min(i, count - 2))); }}
              aria-label="Bỏ video này khỏi feed"
              className="grid size-8 place-items-center rounded-full border border-white/15 bg-black/50 text-stone-300 backdrop-blur-md hover:bg-[#dc2626]/70"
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
              animate={{ y: 0, transition: { type: "spring", stiffness: 300, damping: 34 } }}
              exit={{ y: "100%", transition: { duration: 0.2 } }}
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
              className="absolute inset-x-0 bottom-0 z-20 space-y-2 rounded-t-3xl border-t border-white/[0.12] bg-[#0d0a10]/95 p-4 backdrop-blur-2xl"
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
                className="w-full resize-none rounded-xl border border-white/[0.08] bg-black/40 p-3 font-mono text-[11px] leading-relaxed text-stone-200 outline-none placeholder:text-stone-600 focus:border-white/20"
              />
              {report && (
                <div className="space-y-1 text-xs">
                  <p className="text-emerald-400">
                    Đã thêm {report.added} video{report.duplicate > 0 ? ` · ${report.duplicate} video đã có sẵn` : ""}.
                  </p>
                  {report.skipped.length > 0 && (
                    <details className="text-stone-500">
                      <summary className="flex cursor-pointer items-center gap-1 text-[#e2bd6b]">
                        <TriangleAlert className="size-3" aria-hidden="true" /> Bỏ qua {report.skipped.length} link
                      </summary>
                      <ul className="mt-1 max-h-24 space-y-0.5 overflow-y-auto font-mono text-[10px]">
                        {report.skipped.map((s) => <li key={s}>{s}</li>)}
                      </ul>
                    </details>
                  )}
                </div>
              )}
              <div className="flex items-center gap-2">
                <button type="submit" disabled={busy || !text.trim()} className="inline-flex items-center gap-1.5 rounded-full border-t border-rose-100/25 bg-gradient-to-b from-[#a3223a] to-[#3a0811] px-4 py-2 text-xs font-semibold text-rose-50 disabled:opacity-40">
                  {busy && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />} Thêm vào feed
                </button>
                {count > 0 && (
                  <button type="button" onClick={() => { clearTable("media_items", (x) => x.kind === "short"); setOrder([]); setIndex(0); }} className="text-xs text-stone-500 hover:text-red-400">
                    Xóa toàn bộ ({count})
                  </button>
                )}
                <span className="flex-1" />
                <span className="font-mono text-[10px] text-stone-600">↑ ↓ / con lăn để lướt</span>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
