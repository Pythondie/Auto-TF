"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import {
  Activity, Archive, Clapperboard, Layers, ListPlus, Loader2, PictureInPicture2, Play, RefreshCw, Search, SkipBack,
  Shuffle, SkipForward, Star, TriangleAlert, Tv,
} from "lucide-react";
import { api } from "../_lib/api";
import { COLLECTIONS, SORTS, detailsOf, formatLength, resolveArchive, thumbOf } from "../_lib/archive";
import { checkSources, pool, sourcesHealth } from "../_lib/health";
import { OPEN_MOVIES, fold } from "../_lib/iptv";
import { parseMedia, tiktokId } from "../_lib/media";
import { useStoredState } from "../_lib/storage";
import { putItem, removeItem, useTable } from "../_lib/vault";
import { useDesktop } from "../_desktop/DesktopContext";
import { fadeVariants } from "../_components/motion";
import Player from "./cinema/Player";
import SourcePicker from "./cinema/SourcePicker";
import BulkImport from "./cinema/BulkImport";
import { useChannels } from "./cinema/useChannels";
import { useArchive } from "./cinema/useArchive";
import { Chip, Row, VirtualList, inputCls, selectCls, useHealthVersion } from "./cinema/ui";
import Button from "../_ui/Button";
import { LoadingRegion, Skeleton } from "../_ui/Skeleton";
import { EmptyState, ErrorState } from "../_ui/States";
import Tooltip from "../_ui/Tooltip";

const MAX_SKIP = 5; // tu chuyen toi da 5 kenh lien tiep khi ngoai tuyen
const PROBE_LIMIT = 4; // so luong kiem tra dong thoi (spec: 2-6)
const DEAD_SHOWN = 200; // muc "Nguon loi": hien toi da 200 kenh (danh sach thuong, khong ao)

const TABS = [
  { id: "tv", label: "Kênh TV", icon: Tv },
  { id: "open", label: "Kho mở", icon: Archive },
  { id: "saved", label: "Đã lưu", icon: Star },
];

const tokens = (q) => fold(q.trim()).split(/\s+/).filter(Boolean);
const matches = (hay, toks) => toks.every((t) => hay.includes(t));
const compact = (n) => (n >= 1e6 ? `${(n / 1e6).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n));

function countBy(list, pick) {
  const m = new Map();
  for (const x of list) for (const k of pick(x)) if (k) m.set(k, (m.get(k) || 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

export default function Cinema({ payload, mini, onMini }) {
  const { authed } = useDesktop();
  const media = useTable("media_items");
  const saved = useMemo(() => media.filter((m) => m.kind === "movie" || m.kind === "channel"), [media]);

  const [storedTab, setTab] = useStoredState("cinema.tab", "tv");
  const tab = TABS.some((t) => t.id === storedTab) ? storedTab : storedTab === "movies" ? "open" : "tv";
  const [autoSkip, setAutoSkip] = useStoredState("cinema.autoskip", true);
  const [deadOpen, setDeadOpen] = useState(false); // muc "Nguon loi" (kenh 404/410) dong mac dinh
  const [autoCheck, setAutoCheck] = useStoredState("cinema.autocheck", true);
  const [queries, setQueries] = useState({ tv: "", open: "", saved: "" });
  const query = queries[tab];
  const setQuery = (v) => setQueries((q) => ({ ...q, [tab]: v }));
  const [filters, setFilters] = useState({ group: "", origin: "", country: "" });
  const [panel, setPanel] = useState(""); // "sources" | "bulk"
  const [checking, setChecking] = useState(false);
  const [current, setCurrent] = useState(null); // { key, title, sources, list, ref, parts?, partIndex? }
  const [tempList, setTempList] = useState([]);
  const [iaSources, setIaSources] = useState({}); // id Internet Archive -> nguon da phan giai
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [dead, setDead] = useState(false); // het nguon, khong tu chuyen nua -> lop phu trong khung phat
  const [busy, setBusy] = useState(false);
  const videoRef = useRef(null);
  const skips = useRef(0);
  const playToken = useRef(0);
  const skipTimer = useRef(null); // hen tu chuyen kenh khi nguon chet (huy khi doi kenh / dong app)

  const healthTick = useHealthVersion(tab === "tv" && !mini); // kenh 404/410 chuyen xuong muc "Nguon loi"

  // ------------------------------------------------------------ Kenh TV (bo gom nhieu playlist, client tai thang)
  const ch = useChannels(tab === "tv" && !mini);
  const tvQuery = useDeferredValue(queries.tv);
  const facets = useMemo(() => ({
    groups: countBy(ch.channels, (c) => c.groups),
    origins: countBy(ch.channels, (c) => c.origins),
    countries: countBy(ch.channels, (c) => [c.country]),
  }), [ch.channels]);
  const sourceLabel = useMemo(() => Object.fromEntries(ch.sources.map((s) => [s.id, s.label])), [ch.sources]);

  // Kenh khop bo loc -> tach 2 nhom: dang hien (ok / chua kiem / loi tam "warn") va "Nguon loi" (MOI nguon 404/410)
  const [tvChannels, deadChannels] = useMemo(() => {
    const toks = tokens(tvQuery);
    const { group, origin, country } = filters;
    const live = [];
    const gone = [];
    for (const c of ch.channels) {
      if ((group && !c.groups.includes(group)) || (origin && !c.origins.includes(origin)) || (country && c.country !== country) || (toks.length && !matches(c.search, toks))) continue;
      (sourcesHealth(c.sources) === "dead" ? gone : live).push(c);
    }
    return [live, gone];
  }, [ch.channels, tvQuery, filters, healthTick]); // eslint-disable-line react-hooks/exhaustive-deps

  const toEntry = useCallback((c) => ({
    key: `tv:${c.id}`, ref: c.id, title: c.name, sources: c.sources, logo: c.logo, list: "tv",
    subtitle: [c.groups.slice(0, 2).join("/"), c.country, c.quality, c.sources.length > 1 ? `${c.sources.length} nguồn` : "", ...c.tags.slice(0, 2), sourceLabel[c.origins[0]]].filter(Boolean).join(" · "),
  }), [sourceLabel]);
  const tvEntries = useMemo(() => tvChannels.map(toEntry), [tvChannels, toEntry]);
  const deadEntries = useMemo(() => (deadOpen ? deadChannels.slice(0, DEAD_SHOWN).map(toEntry) : []), [deadOpen, deadChannels, toEntry]);

  // Kiem tra suc khoe CHI cac kenh dang hien tren man hinh (bat / tat duoc), toi da 4 cung luc, 4s / nguon
  const [range, setRange] = useState([0, 0]);
  const onRange = useCallback((a, b) => setRange((r) => (r[0] === a && r[1] === b ? r : [a, b])), []);

  // ------------------------------------------------------------ Kho mo: phim chon loc + Internet Archive
  const ia = useArchive(tab === "open" && !mini, queries.open);
  const openEntries = useMemo(() => {
    const toks = tokens(queries.open);
    const curated = OPEN_MOVIES.filter((m) => !toks.length || matches(fold(`${m.title} ${m.note}`), toks)).map((m) => ({
      key: `mv:${m.id}`, ref: m.id, title: m.title, sources: m.sources, list: "open", subtitle: `${m.year} · ${m.note}`,
    }));
    const archive = ia.items.map((it) => ({
      key: `ia:${it.id}`, ref: `ia:${it.id}`, ia: it.id, title: it.title, sources: iaSources[it.id] || [], logo: thumbOf(it.id), wideLogo: true, list: "open",
      subtitle: ["Internet Archive", it.year, it.creator, it.downloads ? `${compact(it.downloads)} lượt` : ""].filter(Boolean).join(" · "),
    }));
    return [...curated, ...archive];
  }, [queries.open, ia.items, iaSources]);

  // ------------------------------------------------------------ Da luu (media_items) + danh sach phat thu
  const savedEntries = useMemo(() => {
    const toks = tokens(queries.saved);
    return saved.filter((m) => !toks.length || matches(fold(m.title), toks)).map((m) => ({
      key: `sv:${m.id}`, ref: m.meta?.ref || m.id, title: m.title, savedId: m.shared ? null : m.id, list: "saved",
      sources: m.meta?.sources?.length ? m.meta.sources : [m.url], logo: m.meta?.logo, wideLogo: Boolean(m.meta?.ia),
      subtitle: [m.shared ? "Dùng chung" : "", m.kind === "channel" ? "Kênh" : m.meta?.ia ? "Internet Archive" : m.meta?.from === "bulk" ? `Nhập hàng loạt · ${m.meta.type || "link"}` : "Link cá nhân"].filter(Boolean).join(" · "),
    }));
  }, [saved, queries.saved]);

  const lists = { tv: tvEntries, open: openEntries, saved: savedEntries, temp: tempList };
  const shown = tab === "saved" && tempList.length && panel === "bulk" ? tempList : lists[tab];

  useEffect(() => {
    if (!autoCheck || mini || (tab !== "tv" && tab !== "saved" && tab !== "open")) return undefined;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      const todo = shown.slice(range[0], range[1]).filter((e) => e.sources.length && sourcesHealth(e.sources) === "unknown");
      if (!todo.length) return;
      setChecking(true);
      pool(todo, PROBE_LIMIT, (e) => checkSources(e.sources), ctrl.signal).finally(() => { if (!ctrl.signal.aborted) setChecking(false); });
    }, 250);
    return () => { clearTimeout(timer); ctrl.abort(); setChecking(false); };
  }, [autoCheck, mini, tab, range, shown]);

  async function recheckVisible() {
    setChecking(true);
    await pool(shown.slice(range[0], range[1]).filter((e) => e.sources.length), PROBE_LIMIT, (e) => checkSources(e.sources, { force: true }));
    setChecking(false);
  }

  // ------------------------------------------------------------ phat
  const playEntry = useCallback(async (entry, manual = true) => {
    if (manual) skips.current = 0;
    setError("");
    setDead(false);
    const token = ++playToken.current;
    if (entry.ia && !entry.parts) {
      setBusy(true);
      try {
        const r = await resolveArchive(entry.ia);
        if (token !== playToken.current) return false;
        setIaSources((m) => ({ ...m, [entry.ia]: r.parts[0].sources }));
        setCurrent({ ...entry, sources: r.parts[0].sources, parts: r.parts, partIndex: 0 });
        return true;
      } catch (err) {
        if (token !== playToken.current) return false;
        setError(`“${entry.title}”: ${err.name === "AbortError" ? "Internet Archive không phản hồi" : err.message}`);
        return false;
      } finally {
        if (token === playToken.current) setBusy(false);
      }
    }
    setBusy(false);
    setCurrent(entry);
    return true;
  }, []);

  const resolveLink = useCallback(async (raw) => {
    const m = parseMedia(raw);
    if (m?.kind === "tiktok-short") {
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
  }, []);

  const playLink = useCallback(async (raw) => {
    setError("");
    setBusy(true);
    try {
      const { url, label } = await resolveLink(raw);
      playEntry({ key: `link:${url}`, title: label, sources: [url], list: null });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }, [resolveLink, playEntry]);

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

  // Luu / bo luu: CHI khi nguoi dung bam (ghi media_items -> dong bo Turso)
  const savedByRef = useMemo(() => new Map(saved.filter((s) => s.meta?.ref).map((s) => [s.meta.ref, s])), [saved]);
  async function toggleSave(entry) {
    const existing = savedByRef.get(entry.ref);
    try {
      if (existing) return removeItem("media_items", existing.id);
      let { sources } = entry;
      if (entry.ia && !sources.length) {
        const r = await resolveArchive(entry.ia);
        sources = r.parts[0].sources;
        setIaSources((m) => ({ ...m, [entry.ia]: sources }));
      }
      putItem("media_items", {
        kind: entry.list === "tv" ? "channel" : "movie",
        title: entry.title.slice(0, 200),
        url: sources[0],
        meta: { ref: entry.ref, sources: sources.slice(0, 8), ...(entry.logo ? { logo: entry.logo } : {}), ...(entry.ia ? { ia: entry.ia } : {}) },
      });
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    if (payload?.url) { setInput(payload.url); playLink(payload.url); }
  }, [payload?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = current?.list ? lists[current.list] || [] : [];
  const index = current ? list.findIndex((e) => e.key === current.key) : -1;

  async function step(delta, manual = true) {
    if (!list.length) return;
    for (let k = 1; k <= Math.min(list.length, 50); k += 1) {
      const e = list[(((Math.max(index, 0) + delta * k) % list.length) + list.length) % list.length];
      if (!manual && e.sources.length && sourcesHealth(e.sources) === "dead") continue; // tu chuyen: bo qua kenh da biet chet
      if (await playEntry(e, manual)) return;
      if (manual) return;
    }
  }

  function playPart(i) {
    if (!current?.parts?.[i]) return;
    setError("");
    setDead(false);
    setCurrent((c) => ({ ...c, partIndex: i, sources: c.parts[i].sources }));
  }

  const onDead = useCallback((reason) => {
    const title = current?.title || "Nguồn";
    if (autoSkip && current?.list && skips.current < MAX_SKIP) {
      skips.current += 1;
      setError(`“${title}” tạm thời không phát được (${reason}) → tự chuyển kênh (${skips.current}/${MAX_SKIP})`);
      clearTimeout(skipTimer.current);
      skipTimer.current = setTimeout(() => step(1, false), 900);
    } else {
      setError(`“${title}” tạm thời không phát được: ${reason}${skips.current >= MAX_SKIP ? " · đã dừng tự chuyển sau 5 lần lỗi" : ""}`);
      setDead(true);
    }
  }, [current, autoSkip]); // eslint-disable-line react-hooks/exhaustive-deps

  // "Thu nguon khac": kenh ke tiep chua biet chet; ca danh sach da biet chet -> van thu kenh ke tiep (thu cong)
  function tryOther() {
    skips.current = 0;
    setDead(false);
    const hasLive = list.some((e) => e.key !== current?.key && e.sources.length && sourcesHealth(e.sources) !== "dead");
    step(1, !hasLive);
  }

  // Nguoi dung tu chon kenh khac / dong app trong 900ms cho -> huy hen tu chuyen (khong nhay de len lua chon moi)
  useEffect(() => () => clearTimeout(skipTimer.current), [current]);

  const onEnded = useCallback(() => {
    if (current?.parts && current.partIndex < current.parts.length - 1) return playPart(current.partIndex + 1);
    if (current?.list && current.list !== "tv") step(1);
    return undefined;
  }, [current]); // eslint-disable-line react-hooks/exhaustive-deps

  const playerItem = useMemo(() => (current ? { ...current, key: current.parts ? `${current.key}#${current.partIndex}` : current.key } : null), [current]);
  const isVideo = current && /hls|file/.test(current.sources.map((s) => (parseMedia(s)?.kind || "hls")).join());

  // ------------------------------------------------------------ giao dien
  const renderRow = (e) => (
    <Row
      key={e.key}
      active={current?.key === e.key}
      title={e.title}
      logo={e.logo}
      wideLogo={e.wideLogo}
      sources={e.sources}
      subtitle={e.subtitle}
      onPlay={() => playEntry(e)}
      starred={e.list !== "saved" && e.list !== "temp" && savedByRef.has(e.ref)}
      onStar={e.list !== "saved" && e.list !== "temp" ? () => toggleSave(e) : undefined}
      onDelete={e.savedId ? () => { try { removeItem("media_items", e.savedId); } catch (err) { setError(err.message); } } : undefined}
    />
  );

  const filterActive = filters.group || filters.origin || filters.country;
  const emptyMsg = (text, extra = {}) => <EmptyState compact icon={Clapperboard} title={extra.title || "Màn chiếu còn tối"} description={text} action={extra.action} />;
  const listSkeleton = (label) => (
    <LoadingRegion label={label} className="space-y-2 px-3 py-2">
      <span aria-hidden="true" className="flex items-center gap-1.5 pb-1 text-xs text-stone-400" data-testid="cinema-loading-label"><Loader2 className="size-3.5 shrink-0 animate-spin" />{label}</span>
      {Array.from({ length: 7 }, (_, i) => (
        <span key={i} className="flex items-center gap-2.5"><Skeleton className="size-10 shrink-0" rounded="rounded-lg" /><span className="flex-1 space-y-1.5"><Skeleton className="h-3 w-3/5" /><Skeleton className="h-2.5 w-2/5" /></span></span>
      ))}
    </LoadingRegion>
  );

  return (
    <div className={mini ? "flex flex-col" : "flex h-full flex-col md:flex-row"}>
      <div className={mini ? "flex flex-col" : "flex min-h-0 min-w-0 flex-1 flex-col max-md:overflow-y-auto"}>
        {/* Man trong (chua phat) khong duoc co nho hon noi dung - 390px CTA tran xuong hang dan link */}
        <div className={mini ? "relative aspect-video w-full bg-black" : `relative flex-1 bg-black ${playerItem ? "min-h-[200px]" : "min-h-max"}`}>
          {playerItem ? (
            <>
              <Player item={playerItem} videoRef={videoRef} onDead={onDead} onEnded={onEnded} />
              {dead && (
                <div data-testid="cinema-dead" className="absolute inset-0 z-10 grid place-items-center lg-scrim bg-black/75 p-4 text-center">
                  <div>
                    <TriangleAlert className="mx-auto size-6 text-stone-400" strokeWidth={1.5} aria-hidden="true" />
                    <p className="mt-2 text-sm text-stone-200">Kênh này đang tạm ngừng phát</p>
                    {list.length > 1 && (
                      <Button size="sm" variant="secondary" icon={Shuffle} className="mt-3" onClick={tryOther} data-testid="tv-try-other">
                        Thử kênh khác
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </>
          ) : mini ? (
            <button type="button" onClick={onMini} className="grid h-full w-full place-items-center text-xs text-stone-500">Chưa phát gì · bấm để mở</button>
          ) : (
            <div className="grid h-full place-items-center p-4 text-center sm:p-6">
              <div>
                <Clapperboard className="mx-auto size-8 text-rose-300/70" strokeWidth={1.25} aria-hidden="true" />
                <p className="mt-2 font-display text-3xl font-semibold text-stone-300">Rạp phim</p>
                <p className="mt-1 text-sm text-stone-500">Hàng nghìn kênh từ iptv-org & Free-TV, kho phim mở Internet Archive, hoặc dán link YouTube · .m3u8 · .mp4</p>
                <Link href="/cinema" prefetch={false} className="mt-4 inline-flex items-center gap-1.5 rounded-control border border-accent-200/25 bg-accent-300/[0.06] px-4 py-2 text-sm text-accent-100/90 transition hover:border-accent-200/45 hover:shadow-[0_0_24px_-8px_color-mix(in_srgb,var(--color-accent-400)_80%,transparent)]">
                  <Clapperboard className="size-4" aria-hidden="true" /> Thư viện phim TMDB & trình phát vạn năng
                </Link>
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
            <div className="flex items-center gap-2 text-xs text-stone-400">
              <p className="min-w-0 flex-1 truncate">
                <span className="text-stone-500">Đang phát · </span>
                <span className="text-stone-200">{current.title}</span>
                {current.sources.length > 1 && <span className="font-mono text-stone-500"> · {current.sources.length} nguồn dự phòng</span>}
              </p>
              {current.parts?.length > 1 && (
                <>
                  <label className="sr-only" htmlFor="cinema-part">Chọn phần</label>
                  <select id="cinema-part" value={current.partIndex} onChange={(e) => playPart(Number(e.target.value))} className="max-w-[180px] rounded-lg border border-white/[0.07] bg-ink-900 py-1 pl-2 text-xs text-stone-300 outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
                    {current.parts.map((p, i) => <option key={p.title + i} value={i}>{`${i + 1}. ${p.title}${p.length ? ` (${formatLength(p.length)})` : ""}`}</option>)}
                  </select>
                </>
              )}
              {current.ia && <a href={detailsOf(current.ia)} target="_blank" rel="noopener noreferrer" className="shrink-0 font-mono text-xs text-stone-500 underline-offset-2 hover:text-stone-200 hover:underline">archive.org</a>}
            </div>
          )}
          <form onSubmit={(e) => { e.preventDefault(); if (input.trim()) playLink(input); }} className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="cinema-url">Link phim / stream</label>
            <input
              id="cinema-url"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Dán link: youtu.be/…  ·  …/index.m3u8  ·  …/video.mp4"
              spellCheck={false}
              autoComplete="off"
              className="min-w-0 flex-1 rounded-full border border-white/[0.08] bg-black/40 px-4 py-2 font-mono text-xs text-stone-200 outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] placeholder:font-sans placeholder:text-stone-500 focus:border-white/20"
            />
            <button type="submit" disabled={!input.trim()} className="inline-flex items-center gap-1.5 rounded-control border-t border-rose-100/25 bg-gradient-to-b from-blood-600 to-blood-900 px-4 py-2 text-xs font-semibold text-rose-50 shadow-[0_0_16px_-6px_color-mix(in_srgb,var(--color-blood-600)_80%,transparent)] disabled:opacity-40">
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
            <label className="ml-1 inline-flex cursor-pointer items-center gap-1.5 text-xs text-stone-500 pointer-coarse:min-h-11">
              <input type="checkbox" checked={autoSkip} onChange={(e) => setAutoSkip(e.target.checked)} className="accent-blood-600" />
              Tự chuyển khi ngoại tuyến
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
            <button type="button" onClick={onMini} className="inline-flex items-center gap-1 rounded-control px-2.5 py-1.5 text-xs text-stone-400 hover:bg-white/10 hover:text-stone-100">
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
        <aside className="flex max-h-[50%] shrink-0 flex-col border-t border-white/[0.06] md:max-h-none md:w-[340px] md:border-l md:border-t-0">
          <div role="tablist" aria-label="Nguồn phát" className="flex gap-1 p-2 pb-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => { setTab(t.id); setPanel(""); setRange([0, 0]); }}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs transition-colors ${tab === t.id ? "bg-white/[0.08] text-stone-100" : "text-stone-500 hover:text-stone-200"}`}
              >
                <t.icon className="size-3.5" aria-hidden="true" /> {t.label}
                {t.id === "saved" && saved.length > 0 && <span className="font-mono text-xs text-stone-500">{saved.length}</span>}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 px-2 pb-1.5">
            <label className="relative flex-1">
              <span className="sr-only">Tìm</span>
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3 -translate-y-1/2 text-stone-500" aria-hidden="true" />
              <input
                id="cinema-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tab === "tv" ? `Tìm trong ${ch.channels.length.toLocaleString("vi-VN")} kênh…` : tab === "open" ? "Tìm phim, tư liệu (Internet Archive)…" : "Tìm trong đã lưu…"}
                className={inputCls}
              />
            </label>
            {tab === "tv" && (
              <button type="button" onClick={() => setPanel((p) => (p === "sources" ? "" : "sources"))} aria-pressed={panel === "sources"} className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs transition-colors ${panel === "sources" ? "border-accent-400/40 text-accent-300" : "border-white/[0.07] text-stone-400 hover:text-stone-100"}`}>
                <Layers className="size-3.5" aria-hidden="true" /> Nguồn <span className="font-mono text-xs text-stone-500">{ch.enabled.size}</span>
              </button>
            )}
            {tab === "saved" && (
              <button type="button" onClick={() => setPanel((p) => (p === "bulk" ? "" : "bulk"))} aria-pressed={panel === "bulk"} className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs transition-colors ${panel === "bulk" ? "border-accent-400/40 text-accent-300" : "border-white/[0.07] text-stone-400 hover:text-stone-100"}`}>
                <ListPlus className="size-3.5" aria-hidden="true" /> Dán nhiều link
              </button>
            )}
          </div>

          {tab === "tv" && panel === "sources" && <SourcePicker ch={ch} onClose={() => setPanel("")} />}

          {tab === "tv" && panel !== "sources" && (
            <>
              <div className="flex gap-1 px-2 pb-1.5">
                <label className="sr-only" htmlFor="cinema-group">Thể loại</label>
                <select id="cinema-group" value={filters.group} onChange={(e) => setFilters((f) => ({ ...f, group: e.target.value }))} className={selectCls}>
                  <option value="">Mọi thể loại</option>
                  {facets.groups.map(([g, n]) => <option key={g} value={g}>{`${g} (${n})`}</option>)}
                </select>
                <label className="sr-only" htmlFor="cinema-origin">Nguồn playlist</label>
                <select id="cinema-origin" value={filters.origin} onChange={(e) => setFilters((f) => ({ ...f, origin: e.target.value }))} className={selectCls}>
                  <option value="">Mọi nguồn</option>
                  {facets.origins.map(([o, n]) => <option key={o} value={o}>{`${sourceLabel[o] || o} (${n})`}</option>)}
                </select>
                <label className="sr-only" htmlFor="cinema-country">Quốc gia</label>
                <select id="cinema-country" value={filters.country} onChange={(e) => setFilters((f) => ({ ...f, country: e.target.value }))} className={`${selectCls} max-w-[72px]`}>
                  <option value="">Nước</option>
                  {facets.countries.map(([c, n]) => <option key={c} value={c}>{`${c} (${n})`}</option>)}
                </select>
              </div>
              <div className="flex items-center gap-1.5 px-3 pb-1.5 text-xs text-stone-500">
                <span className="font-mono" data-testid="tv-count">{tvChannels.length.toLocaleString("vi-VN")} kênh</span>
                {filterActive && <button type="button" onClick={() => setFilters({ group: "", origin: "", country: "" })} className="text-stone-500 hover:text-stone-200">bỏ lọc</button>}
                {/* Trang thai tai nguon (Monetization buoc 7): dang tai / nguon cham khong phai loi -> noi ro, khong de "0 kenh" trong nhu hong */}
                <span role="status" aria-live="polite" className="inline-flex min-w-0 items-center gap-1 truncate text-xs" data-testid="tv-source-status">
                  {ch.loading
                    ? <><Loader2 className="size-3 shrink-0 animate-spin" aria-hidden="true" />đang tải nguồn {ch.progress.done}/{ch.progress.total}</>
                    : ch.progress.failed > 0
                      ? <span className="text-stone-500">· {ch.progress.failed}/{ch.progress.total} nguồn chưa phản hồi</span>
                      : null}
                </span>
                {checking && <Activity className="size-3 animate-pulse text-accent-300/80" aria-label="đang kiểm tra" />}
                <span className="flex-1" />
                <Chip active={autoCheck} onClick={() => setAutoCheck(!autoCheck)} title="Tự kiểm tra kênh đang hiện trên màn hình (4 giây / nguồn)">
                  <Activity className="size-3" aria-hidden="true" /> Kiểm tra
                </Chip>
                <Tooltip label="Kiểm tra lại các kênh đang hiện" side="bottom">
                  <button type="button" onClick={recheckVisible} disabled={checking || !tvChannels.length} className="hover:text-stone-200 disabled:opacity-40">
                    <RefreshCw className="size-3.5" aria-hidden="true" /><span className="sr-only">Kiểm tra lại kênh đang hiện</span>
                  </button>
                </Tooltip>
                <Tooltip label="Tải lại mọi playlist (bỏ qua bộ nhớ đệm)" side="bottom">
                  <button type="button" onClick={ch.reload} disabled={ch.loading} className="hover:text-stone-200 disabled:opacity-40">
                    <Layers className={`size-3.5 ${ch.loading ? "animate-pulse" : ""}`} aria-hidden="true" /><span className="sr-only">Tải lại danh sách</span>
                  </button>
                </Tooltip>
              </div>
              <VirtualList
                label="Danh sách kênh"
                items={tvEntries}
                renderRow={renderRow}
                onRange={onRange}
                resetKey={`${tvQuery}|${filters.group}|${filters.origin}|${filters.country}`}
                empty={ch.loading || !ch.ready
                  ? listSkeleton(`Đang tải nguồn kênh ${ch.progress.done}/${ch.progress.total}… (vài giây, không phải lỗi)`)
                  : ch.channels.length
                    ? emptyMsg("Không có kênh nào khớp từ khóa / bộ lọc.", { title: "Không kênh nào đáp lời", action: <Button size="sm" onClick={() => { setFilters({ group: "", origin: "", country: "" }); setQuery(""); }}>Bỏ lọc</Button> })
                    : ch.enabled.size
                      ? emptyMsg(`${ch.enabled.size} nguồn playlist công khai bên ngoài (iptv-org, Free-TV…) chưa trả danh sách – thường do mạng hoặc nguồn đang bận, không phải lỗi website. Thử lại sau ít phút.`, { title: "Nguồn kênh chưa phản hồi", action: <Button size="sm" icon={RefreshCw} busy={ch.loading} onClick={ch.reload} data-testid="tv-sources-retry">Thử lại</Button> })
                      : emptyMsg("Bật ít nhất một nguồn playlist để xem kênh truyền hình.", { title: "Chưa thắp nguồn nào", action: <Button size="sm" variant="primary" icon={Layers} onClick={() => setPanel("sources")}>Chọn nguồn</Button> })}
              />
              {deadChannels.length > 0 && (
                <details className="mx-2 mb-2 rounded-xl border border-white/[0.07]" open={deadOpen} onToggle={(e) => setDeadOpen(e.currentTarget.open)} data-testid="tv-dead-section">
                  <summary className="flex min-h-11 cursor-pointer select-none items-center gap-2 px-3 text-xs text-stone-400 hover:text-stone-200">
                    <TriangleAlert className="size-3.5" aria-hidden="true" /> Nguồn lỗi
                    <span className="font-mono text-stone-500">{deadChannels.length.toLocaleString("vi-VN")}</span>
                  </summary>
                  {deadOpen && (
                    <ul className="max-h-36 space-y-0.5 overflow-y-auto px-1 pb-1" aria-label="Kênh đã ngừng phát">
                      {deadEntries.map(renderRow)}
                    </ul>
                  )}
                </details>
              )}
            </>
          )}

          {tab === "open" && (
            <>
              <div className="flex items-center gap-1 overflow-x-auto px-2 pb-1.5">
                {COLLECTIONS.map((c) => <Chip key={c.id} active={ia.collection === c.id} onClick={() => ia.setCollection(c.id)}>{c.label}</Chip>)}
              </div>
              <div className="flex items-center gap-1.5 px-3 pb-1.5 text-xs text-stone-500">
                <span className="font-mono" data-testid="ia-count">{ia.loading && !ia.items.length ? "đang tìm…" : `${ia.total.toLocaleString("vi-VN")} mục IA`}</span>
                {ia.loading && <Loader2 className="size-3 animate-spin" aria-hidden="true" />}
                {checking && <Activity className="size-3 animate-pulse text-accent-300/80" aria-label="đang kiểm tra" />}
                <span className="flex-1" />
                <label className="sr-only" htmlFor="cinema-sort">Sắp xếp</label>
                <select id="cinema-sort" value={ia.sort} onChange={(e) => ia.setSort(e.target.value)} className={`${selectCls} max-w-[100px] flex-none`}>
                  {SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </select>
              </div>
              {ia.error && (
                <ErrorState compact title="Kho lưu trữ chưa mở cửa" description="Internet Archive chưa phản hồi." error={ia.error} onRetry={ia.retry} busy={ia.loading} />
              )}
              <VirtualList label="Kho phim mở" items={openEntries} renderRow={renderRow} onRange={onRange} resetKey={`${ia.key}`}
                empty={ia.loading ? listSkeleton("Đang tìm trong kho phim mở…") : ia.error ? null : emptyMsg("Không tìm thấy phim phù hợp – thử từ khóa khác hoặc bộ sưu tập khác.", { title: "Cuộn phim này chưa có ai quay" })} />
              {ia.hasMore && (
                <button type="button" onClick={ia.loadMore} disabled={ia.loading} className="mx-2 mb-2 rounded-lg border border-white/[0.07] py-1.5 text-xs text-stone-400 hover:bg-white/[0.04] hover:text-stone-100 disabled:opacity-40">
                  {ia.loading ? "Đang tải…" : `Tải thêm (${ia.items.length}/${ia.total.toLocaleString("vi-VN")})`}
                </button>
              )}
            </>
          )}

          {tab === "saved" && (
            <>
              {panel === "bulk" && (
                <BulkImport
                  saved={saved}
                  authed={authed}
                  onClose={() => { setPanel(""); setTempList([]); }}
                  onPlayList={(items) => {
                    const entries = items.slice(0, 500).map((it, i) => ({ key: `tmp:${i}:${it.url}`, ref: it.url, title: it.title, sources: [it.url], list: "temp", subtitle: `Phát thử · ${it.kindLabel}${it.upgraded ? " · http→https" : ""}` }));
                    setTempList(entries);
                    if (entries[0]) playEntry(entries[0]);
                  }}
                />
              )}
              {panel === "bulk" && tempList.length > 0 && <p className="px-3 py-1.5 text-xs uppercase tracking-[0.18em] text-stone-500">Phát thử · {tempList.length} link (chưa lưu)</p>}
              <VirtualList
                label={panel === "bulk" && tempList.length ? "Danh sách phát thử" : "Đã lưu"}
                items={shown}
                renderRow={renderRow}
                onRange={onRange}
                resetKey={`${queries.saved}|${panel}|${tempList.length}`}
                empty={emptyMsg("Bấm ★ ở kênh / phim, dán link rồi bấm “Lưu”, hoặc “Dán nhiều link”.", { title: "Rương báu còn trống" })}
              />
              <p className="px-3 pb-2 text-xs text-stone-500">{authed ? "Admin · chỉ lưu khi bạn bấm ★ / Lưu · đồng bộ Turso" : "Khách · mục bạn lưu chỉ nằm trên máy này · mục “Dùng chung” do admin quản lý"}</p>
            </>
          )}
        </aside>
      )}
    </div>
  );
}
