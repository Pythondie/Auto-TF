"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Clapperboard, Film, ListPlus, Loader2, PictureInPicture2, Play, RefreshCw, Search, SkipBack, SkipForward,
  Star, Trash2, TriangleAlert, Tv, Activity,
} from "lucide-react";
import { api } from "../_lib/api";
import { checkSources, healthVersion, pool, sourcesHealth, subscribeHealth } from "../_lib/health";
import { OPEN_MOVIES, loadChannels } from "../_lib/iptv";
import { parseMedia, tiktokId } from "../_lib/media";
import { useStoredState } from "../_lib/storage";
import { putItem, removeItem, useTable } from "../_lib/vault";
import { useDesktop } from "../_desktop/DesktopContext";
import { fadeVariants } from "../_components/motion";
import Player from "./cinema/Player";

const fold = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();
const AUTO_CHECK = 40; // so kenh dau danh sach duoc tu kiem tra
const MAX_SKIP = 5; // tu chuyen toi da 5 kenh lien tiep khi ngoai tuyen

function useHealthVersion() {
  return useSyncExternalStore(subscribeHealth, healthVersion, () => 0);
}

function HealthDot({ sources }) {
  useHealthVersion();
  const h = sourcesHealth(sources);
  const cls = h === "ok" ? "bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]" : h === "dead" ? "bg-[#dc2626]" : "bg-stone-600";
  return <span title={h === "ok" ? "Đang phát được" : h === "dead" ? "Ngoại tuyến / không phát được" : "Chưa kiểm tra"} className={`size-2 shrink-0 rounded-full ${cls}`} />;
}

function Logo({ src, label }) {
  const [bad, setBad] = useState(false);
  if (!src || bad) {
    return <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/[0.05] font-mono text-[10px] text-stone-500">{label.slice(0, 2).toUpperCase()}</span>;
  }
  // Anh logo tai THANG tu CDN nguon (khong qua server)
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)} className="size-8 shrink-0 rounded-lg bg-white/[0.04] object-contain p-0.5" />;
}

function Row({ active, title, subtitle, logo, sources, tags = [], onPlay, starred, onStar, onDelete }) {
  return (
    <li className={`group/row flex items-center gap-2 rounded-xl border p-1.5 transition-colors ${active ? "border-[#d4a64a]/30 bg-[#d4a64a]/[0.06]" : "border-transparent hover:bg-white/[0.04]"}`}>
      <button type="button" onClick={onPlay} className="flex min-w-0 flex-1 items-center gap-2 text-left">
        <Logo src={logo} label={title} />
        <span className="min-w-0 flex-1">
          <span className={`flex items-center gap-1.5 truncate text-xs ${active ? "text-[#e2bd6b]" : "text-stone-200"}`}>
            <HealthDot sources={sources} />
            <span className="truncate">{title}</span>
          </span>
          <span className="block truncate font-mono text-[10px] text-stone-500">
            {[subtitle, sources.length > 1 ? `${sources.length} nguồn` : "", ...tags].filter(Boolean).join(" · ")}
          </span>
        </span>
      </button>
      {onStar && (
        <button type="button" onClick={onStar} aria-label={starred ? `Bỏ lưu ${title}` : `Lưu ${title}`} className={`grid size-6 shrink-0 place-items-center rounded-md transition-colors ${starred ? "text-[#e2bd6b]" : "text-stone-600 opacity-0 hover:text-stone-200 group-hover/row:opacity-100 focus:opacity-100"}`}>
          <Star className="size-3.5" fill={starred ? "currentColor" : "none"} aria-hidden="true" />
        </button>
      )}
      {onDelete && (
        <button type="button" onClick={onDelete} aria-label={`Xóa ${title}`} className="grid size-6 shrink-0 place-items-center rounded-md text-stone-600 opacity-0 transition-opacity hover:text-red-400 group-hover/row:opacity-100 focus:opacity-100">
          <Trash2 className="size-3" aria-hidden="true" />
        </button>
      )}
    </li>
  );
}

const TABS = [
  { id: "tv", label: "Kênh TV", icon: Tv },
  { id: "movies", label: "Phim mở", icon: Film },
  { id: "saved", label: "Đã lưu", icon: Star },
];

export default function Cinema({ payload, mini, onMini }) {
  const { authed } = useDesktop();
  const media = useTable("media_items");
  const saved = useMemo(() => media.filter((m) => m.kind === "movie" || m.kind === "channel"), [media]);

  const [tab, setTab] = useStoredState("cinema.tab", "tv");
  const [autoSkip, setAutoSkip] = useStoredState("cinema.autoskip", true);
  const [hideDead, setHideDead] = useStoredState("cinema.hidedead", false);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const [tv, setTv] = useState({ channels: [], report: [], at: 0, loading: false, error: "" });
  const [checking, setChecking] = useState(false);
  const [current, setCurrent] = useState(null); // { key, title, sources, list, ref }
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const videoRef = useRef(null);
  const skips = useRef(0);
  useHealthVersion(); // ve lai khi co ket qua kiem tra moi (an kenh chet)

  // ------------------------------------------------------------ danh sach kenh (client tai thang tu CDN)
  const refreshChannels = useCallback(async (force = false) => {
    setTv((t) => ({ ...t, loading: true, error: "" }));
    try {
      const data = await loadChannels({ force });
      setTv({ ...data, loading: false, error: data.channels.length ? "" : "Mọi nguồn danh sách kênh đều lỗi – thử lại sau" });
    } catch (err) {
      setTv((t) => ({ ...t, loading: false, error: err.message }));
    }
  }, []);

  useEffect(() => { if (tab === "tv" && !tv.at && !tv.loading) refreshChannels(); }, [tab, tv.at, tv.loading, refreshChannels]);

  const groups = useMemo(() => [...new Set(tv.channels.map((c) => c.group).filter(Boolean))].sort(), [tv.channels]);
  const q = fold(query.trim());
  const channels = tv.channels.filter((c) => (!group || c.group === group)
    && (!q || fold(`${c.name} ${c.group}`).includes(q))
    && (!hideDead || sourcesHealth(c.sources) !== "dead"));
  const movies = OPEN_MOVIES.filter((m) => !q || fold(`${m.title} ${m.note}`).includes(q));
  const savedList = saved.filter((m) => !q || fold(m.title).includes(q));

  // Tu kiem tra suc khoe cac kenh dang hien (gioi han dong thoi 4, timeout 4s / nguon)
  const visibleKey = tab === "tv" ? channels.slice(0, AUTO_CHECK).map((c) => c.id).join(",") : "";
  useEffect(() => {
    if (!visibleKey) return undefined;
    const ctrl = new AbortController();
    const todo = channels.slice(0, AUTO_CHECK).filter((c) => sourcesHealth(c.sources) === "unknown");
    if (!todo.length) return undefined;
    setChecking(true);
    pool(todo, 4, (c) => checkSources(c.sources), ctrl.signal).finally(() => { if (!ctrl.signal.aborted) setChecking(false); });
    return () => { ctrl.abort(); setChecking(false); };
  }, [visibleKey]); // eslint-disable-line react-hooks/exhaustive-deps

  async function recheck() {
    setChecking(true);
    await pool(channels.slice(0, 80), 4, (c) => checkSources(c.sources, { force: true }));
    setChecking(false);
  }

  // ------------------------------------------------------------ phat
  const lists = {
    tv: channels.map((c) => ({ key: `tv:${c.id}`, ref: c.id, title: c.name, sources: c.sources, logo: c.logo, list: "tv" })),
    movies: movies.map((m) => ({ key: `mv:${m.id}`, ref: m.id, title: m.title, sources: m.sources, list: "movies" })),
    saved: savedList.map((m) => ({ key: `sv:${m.id}`, ref: m.id, title: m.title, sources: m.meta?.sources?.length ? m.meta.sources : [m.url], logo: m.meta?.logo, list: "saved" })),
  };

  function playEntry(entry, manual = true) {
    if (manual) skips.current = 0;
    setError("");
    setCurrent(entry);
  }

  const resolveLink = useCallback(async (raw) => {
    const m = parseMedia(raw);
    if (m?.kind === "tiktok-short") {
      if (!authed) throw new Error("Link TikTok rút gọn cần đăng nhập để phân giải – hãy dán link đầy đủ /video/…");
      const { url } = await api(`/api/browse?mode=resolve&url=${encodeURIComponent(m.url)}`);
      if (!tiktokId(new URL(url))) throw new Error("Không tìm thấy video TikTok từ link này");
      return { url, label: parseMedia(url).label };
    }
    let u;
    try {
      u = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`);
    } catch {
      throw new Error("Link không hợp lệ");
    }
    if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("Chỉ nhận link http / https");
    return { url: u.href, label: m?.label || decodeURIComponent(u.pathname.split("/").pop() || u.hostname) };
  }, [authed]);

  const playLink = useCallback(async (raw) => {
    setError("");
    setBusy(true);
    try {
      const { url, label } = await resolveLink(raw);
      playEntry({ key: `link:${url}`, title: label, sources: [url], list: null });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }, [resolveLink]);

  async function saveLink(raw) {
    setError("");
    try {
      const { url, label } = await resolveLink(raw);
      if (saved.some((s) => s.url === url)) throw new Error("Link này đã có trong danh sách đã lưu");
      putItem("media_items", { kind: "movie", title: label.slice(0, 200), url, meta: {} });
      setInput("");
    } catch (err) {
      setError(err.message);
    }
  }

  function toggleSaveChannel(entry) {
    const existing = saved.find((s) => s.meta?.ref === entry.ref);
    if (existing) return removeItem("media_items", existing.id);
    try {
      putItem("media_items", {
        kind: entry.list === "tv" ? "channel" : "movie",
        title: entry.title.slice(0, 200),
        url: entry.sources[0],
        meta: { ref: entry.ref, sources: entry.sources.slice(0, 8), ...(entry.logo ? { logo: entry.logo } : {}) },
      });
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    if (payload?.url) { setInput(payload.url); playLink(payload.url); }
  }, [payload?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = current?.list ? lists[current.list] : [];
  const index = current ? list.findIndex((e) => e.key === current.key) : -1;

  function step(delta, manual = true) {
    if (!list.length) return;
    for (let k = 1; k <= list.length; k += 1) {
      const e = list[(Math.max(index, 0) + delta * k + list.length * k) % list.length];
      if (!manual && sourcesHealth(e.sources) === "dead") continue; // tu chuyen: bo qua kenh da biet chet
      return playEntry(e, manual);
    }
  }

  const onDead = useCallback((reason) => {
    const title = current?.title || "Nguồn";
    if (autoSkip && current?.list && skips.current < MAX_SKIP) {
      skips.current += 1;
      setError(`“${title}” ngoại tuyến (${reason}) → tự chuyển kênh tiếp (${skips.current}/${MAX_SKIP})`);
      setTimeout(() => step(1, false), 900);
    } else {
      setError(`“${title}” ngoại tuyến: ${reason}${skips.current >= MAX_SKIP ? " · đã dừng tự chuyển sau 5 kênh lỗi" : ""}`);
    }
  }, [current, autoSkip]); // eslint-disable-line react-hooks/exhaustive-deps

  const onEnded = useCallback(() => { if (current?.list === "movies" || current?.list === "saved") step(1); }, [current]); // eslint-disable-line react-hooks/exhaustive-deps

  const isVideo = current && /hls|file/.test(current.sources.map((s) => (parseMedia(s)?.kind || "hls")).join());
  const savedRefs = new Set(saved.map((s) => s.meta?.ref).filter(Boolean));

  // ------------------------------------------------------------ giao dien
  return (
    <div className={mini ? "flex flex-col" : "flex h-full flex-col md:flex-row"}>
      <div className={mini ? "flex flex-col" : "flex min-h-0 min-w-0 flex-1 flex-col"}>
        <div className={mini ? "relative aspect-video w-full bg-black" : "relative min-h-[200px] flex-1 bg-black"}>
          {current ? (
            <Player item={current} videoRef={videoRef} onDead={onDead} onEnded={onEnded} />
          ) : mini ? (
            <button type="button" onClick={onMini} className="grid h-full w-full place-items-center text-xs text-stone-500">Chưa phát gì · bấm để mở</button>
          ) : (
            <div className="grid h-full place-items-center p-6 text-center">
              <div>
                <Clapperboard className="mx-auto size-8 text-rose-300/70" strokeWidth={1.25} aria-hidden="true" />
                <p className="mt-2 font-serif text-3xl font-semibold text-stone-300">Rạp phim</p>
                <p className="mt-1 text-sm text-stone-500">Chọn kênh / phim bên cạnh, hoặc dán link YouTube · .m3u8 · .mp4</p>
              </div>
            </div>
          )}
          {busy && (
            <div className="absolute inset-0 grid place-items-center bg-black/60">
              <Loader2 className="size-6 animate-spin text-stone-300" aria-hidden="true" />
            </div>
          )}
        </div>

        <div className={mini ? "hidden" : "shrink-0 space-y-2 border-t border-white/[0.06] p-3"}>
          {current && (
            <p className="truncate text-xs text-stone-400">
              <span className="text-stone-600">Đang phát · </span>
              <span className="text-stone-200">{current.title}</span>
              {current.sources.length > 1 && <span className="font-mono text-stone-600"> · {current.sources.length} nguồn dự phòng</span>}
            </p>
          )}
          <form onSubmit={(e) => { e.preventDefault(); if (input.trim()) playLink(input); }} className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="cinema-url">Link phim / stream</label>
            <input
              id="cinema-url"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Dán link: youtu.be/…  ·  …/index.m3u8  ·  …/phim.mp4"
              spellCheck={false}
              autoComplete="off"
              className="min-w-0 flex-1 rounded-full border border-white/[0.08] bg-black/40 px-4 py-2 font-mono text-xs text-stone-200 outline-none placeholder:font-sans placeholder:text-stone-600 focus:border-white/20"
            />
            <button type="submit" disabled={!input.trim()} className="inline-flex items-center gap-1.5 rounded-full border-t border-rose-100/25 bg-gradient-to-b from-[#a3223a] to-[#3a0811] px-4 py-2 text-xs font-semibold text-rose-50 shadow-[0_0_16px_-6px_rgba(163,34,58,0.8)] disabled:opacity-40">
              <Play className="size-3.5" aria-hidden="true" /> Phát
            </button>
            <button type="button" onClick={() => input.trim() && saveLink(input)} disabled={!input.trim()} className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-stone-300 hover:bg-white/[0.08] disabled:opacity-40">
              <ListPlus className="size-3.5" aria-hidden="true" /> Lưu
            </button>
          </form>
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={() => step(-1)} disabled={index < 0} aria-label="Trước" className="grid size-8 place-items-center rounded-full border border-white/[0.08] text-stone-300 hover:bg-white/10 disabled:opacity-30">
              <SkipBack className="size-3.5" aria-hidden="true" />
            </button>
            <button type="button" onClick={() => step(1)} disabled={index < 0} aria-label="Tiếp" className="grid size-8 place-items-center rounded-full border border-white/[0.08] text-stone-300 hover:bg-white/10 disabled:opacity-30">
              <SkipForward className="size-3.5" aria-hidden="true" />
            </button>
            <label className="ml-1 inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-stone-500">
              <input type="checkbox" checked={autoSkip} onChange={(e) => setAutoSkip(e.target.checked)} className="accent-[#a3223a]" />
              Tự chuyển kênh khi ngoại tuyến
            </label>
            <span className="flex-1" />
            {isVideo && typeof document !== "undefined" && document.pictureInPictureEnabled && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    if (document.pictureInPictureElement) await document.exitPictureInPicture();
                    else await videoRef.current?.requestPictureInPicture();
                  } catch { setError("Trình duyệt không cho bật Picture-in-Picture"); }
                }}
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs text-stone-400 hover:bg-white/10 hover:text-stone-100"
              >
                <PictureInPicture2 className="size-3.5" aria-hidden="true" /> PiP
              </button>
            )}
            <button type="button" onClick={onMini} className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs text-stone-400 hover:bg-white/10 hover:text-stone-100">
              <PictureInPicture2 className="size-3.5" aria-hidden="true" /> Mini player
            </button>
          </div>
          <AnimatePresence>
            {error && (
              <motion.p key={error} variants={fadeVariants} initial="hidden" animate="show" exit="exit" role="alert" className="flex items-start gap-1.5 text-xs text-red-400">
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" /> {error}
              </motion.p>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Bang nguon */}
      {!mini && (
        <aside className="flex max-h-[45%] shrink-0 flex-col border-t border-white/[0.06] md:max-h-none md:w-[300px] md:border-l md:border-t-0">
          <div role="tablist" aria-label="Nguồn phát" className="flex gap-1 p-2 pb-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs transition-colors ${tab === t.id ? "bg-white/[0.08] text-stone-100" : "text-stone-500 hover:text-stone-200"}`}
              >
                <t.icon className="size-3.5" aria-hidden="true" /> {t.label}
                {t.id === "saved" && saved.length > 0 && <span className="font-mono text-[10px] text-stone-500">{saved.length}</span>}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5 px-2 pb-2">
            <label className="relative flex-1">
              <span className="sr-only">Tìm</span>
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3 -translate-y-1/2 text-stone-600" aria-hidden="true" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tìm…" className="w-full rounded-lg border border-white/[0.07] bg-black/30 py-1.5 pl-7 pr-2 text-xs text-stone-200 outline-none placeholder:text-stone-600 focus:border-white/20" />
            </label>
            {tab === "tv" && (
              <>
                <label className="sr-only" htmlFor="cinema-group">Nhóm kênh</label>
                <select id="cinema-group" value={group} onChange={(e) => setGroup(e.target.value)} className="max-w-[96px] rounded-lg border border-white/[0.07] bg-[#0d0a10] py-1.5 pl-2 text-xs text-stone-300 outline-none">
                  <option value="">Mọi nhóm</option>
                  {groups.map((g) => <option key={g} value={g}>{g}</option>)}
                </select>
              </>
            )}
          </div>

          {tab === "tv" && (
            <div className="flex items-center gap-2 px-3 pb-1.5 text-[11px] text-stone-500">
              <span className="font-mono">{channels.length} kênh</span>
              {checking && <span className="inline-flex items-center gap-1 text-[#e2bd6b]/80"><Activity className="size-3 animate-pulse" aria-hidden="true" />đang kiểm tra</span>}
              <span className="flex-1" />
              <label className="inline-flex cursor-pointer items-center gap-1">
                <input type="checkbox" checked={hideDead} onChange={(e) => setHideDead(e.target.checked)} className="accent-[#a3223a]" /> Ẩn kênh chết
              </label>
              <button type="button" onClick={recheck} disabled={checking || !channels.length} title="Kiểm tra lại 80 kênh đầu" className="hover:text-stone-200 disabled:opacity-40">
                <Activity className="size-3.5" aria-hidden="true" /><span className="sr-only">Kiểm tra lại</span>
              </button>
              <button type="button" onClick={() => refreshChannels(true)} disabled={tv.loading} title="Tải lại danh sách kênh" className="hover:text-stone-200 disabled:opacity-40">
                <RefreshCw className={`size-3.5 ${tv.loading ? "animate-spin" : ""}`} aria-hidden="true" /><span className="sr-only">Tải lại danh sách</span>
              </button>
            </div>
          )}

          <ol className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pb-2">
            {tab === "tv" && tv.loading && !tv.channels.length && (
              <li className="flex items-center justify-center gap-2 py-8 text-xs text-stone-500"><Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> Đang tải danh sách kênh…</li>
            )}
            {tab === "tv" && tv.error && <li className="px-2 py-4 text-center text-xs text-red-400">{tv.error}</li>}
            {lists[tab].map((e) => {
              const src = tab === "tv" ? channels.find((c) => `tv:${c.id}` === e.key) : null;
              const mv = tab === "movies" ? OPEN_MOVIES.find((m) => `mv:${m.id}` === e.key) : null;
              const sv = tab === "saved" ? saved.find((m) => `sv:${m.id}` === e.key) : null;
              return (
                <Row
                  key={e.key}
                  active={current?.key === e.key}
                  title={e.title}
                  logo={e.logo}
                  sources={e.sources}
                  subtitle={src ? [src.group, src.quality].filter(Boolean).join(" · ") : mv ? `${mv.year} · ${mv.note}` : sv ? (sv.kind === "channel" ? "Kênh" : "Link cá nhân") : ""}
                  tags={src?.tags || []}
                  onPlay={() => playEntry(e)}
                  starred={tab !== "saved" && savedRefs.has(e.ref)}
                  onStar={tab !== "saved" ? () => toggleSaveChannel(e) : undefined}
                  onDelete={sv ? () => removeItem("media_items", sv.id) : undefined}
                />
              );
            })}
            {tab === "saved" && savedList.length === 0 && (
              <li className="px-2 py-8 text-center text-xs text-stone-600">Chưa lưu gì. Bấm ★ ở kênh / phim hoặc dán link rồi bấm “Lưu”.</li>
            )}
          </ol>

          {tab === "tv" && tv.report?.length > 0 && (
            <div className="space-y-0.5 border-t border-white/[0.05] px-3 py-2 font-mono text-[10px] text-stone-600">
              {tv.report.map((r) => (
                <p key={r.id} className="truncate" title={r.tried?.join("\n")}>
                  <span className={r.ok ? "text-emerald-500/80" : "text-[#dc2626]"}>{r.ok ? "✓" : "✗"}</span> {r.label}
                  {r.ok ? ` · ${r.mirror} · ${r.count}` : " · mọi mirror lỗi"}
                  {r.tried?.length > 0 && r.ok ? ` · dự phòng #${r.tried.length + 1}` : ""}
                </p>
              ))}
              <p>{tv.fromCache ? "Bộ nhớ đệm" : "Cập nhật"} {new Date(tv.at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}{tv.stale ? " · nguồn lỗi, dùng bản cũ" : ""}</p>
            </div>
          )}
        </aside>
      )}
    </div>
  );
}
