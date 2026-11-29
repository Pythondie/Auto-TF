"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ListPlus, ListVideo, Loader2, PictureInPicture2, Play, SkipBack, SkipForward, Trash2, TriangleAlert,
} from "lucide-react";
import { api } from "../_lib/api";
import { parseMedia, tiktokEmbed, tiktokId, youtubeEmbed, youtubeThumb } from "../_lib/media";
import { useStoredState } from "../_lib/storage";
import { useDesktop } from "../_desktop/DesktopContext";
import { fadeVariants } from "../_components/motion";

const SAMPLE = "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8";

/** Phat file truc tiep / HLS. hls.js chi tai khi can, worker tat (CSP worker-src 'self'). */
function VideoPlayer({ media, onEnded, onError, videoRef }) {
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;
    let hls = null;
    let cancelled = false;

    if (media.kind === "file" || video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = media.src;
      video.play().catch(() => {});
    } else {
      import("hls.js").then(({ default: Hls }) => {
        if (cancelled) return;
        if (!Hls.isSupported()) {
          onError("Trình duyệt không hỗ trợ phát HLS (.m3u8)");
          return;
        }
        hls = new Hls({ enableWorker: false, lowLatencyMode: false });
        hls.on(Hls.Events.ERROR, (_e, data) => {
          if (data.fatal) onError(`Lỗi HLS: ${data.details || data.type}`);
        });
        hls.loadSource(media.src);
        hls.attachMedia(video);
        hls.on(Hls.Events.MANIFEST_PARSED, () => video.play().catch(() => {}));
      }).catch(() => onError("Không tải được bộ phát HLS"));
    }
    return () => {
      cancelled = true;
      hls?.destroy();
      video.removeAttribute("src");
      video.load();
    };
  }, [media, onError, videoRef]);

  return (
    <video
      ref={videoRef}
      controls
      playsInline
      onEnded={onEnded}
      onError={() => media.kind === "file" && onError("Không phát được video (định dạng / CORS / link hỏng)")}
      className="h-full w-full bg-black object-contain"
    />
  );
}

function Player({ media, onEnded, onError, videoRef }) {
  if (media.kind === "youtube") {
    return (
      <iframe
        key={media.id}
        src={youtubeEmbed(media.id, { start: media.start })}
        title={media.label}
        className="h-full w-full"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
    );
  }
  if (media.kind === "tiktok") {
    return (
      <iframe
        key={media.id}
        src={tiktokEmbed(media.id)}
        title={media.label}
        className="h-full w-full"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
    );
  }
  return <VideoPlayer media={media} onEnded={onEnded} onError={onError} videoRef={videoRef} />;
}

export default function Cinema({ payload, mini, onMini }) {
  const { authed } = useDesktop();
  const [playlist, setPlaylist] = useStoredState("cinema.playlist", []);
  const [current, setCurrent] = useState(null); // media dang phat
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showList, setShowList] = useState(true);
  const videoRef = useRef(null);

  /** Link -> media phat duoc (TikTok rut gon can server phan giai). */
  const resolve = useCallback(async (raw) => {
    const media = parseMedia(raw);
    if (!media) throw new Error("Link không hỗ trợ. Dùng YouTube, TikTok hoặc link trực tiếp .mp4 / .webm / .m3u8");
    if (media.kind !== "tiktok-short") return media;
    if (!authed) throw new Error("Link TikTok rút gọn cần đăng nhập để phân giải. Hãy dán link đầy đủ /video/…");
    const { url } = await api(`/api/browse?mode=resolve&url=${encodeURIComponent(media.url)}`);
    const id = tiktokId(new URL(url));
    if (!id) throw new Error("Không tìm thấy video TikTok từ link này");
    return { ...parseMedia(url), url: media.url };
  }, [authed]);

  const play = useCallback(async (raw) => {
    setError("");
    setBusy(true);
    try {
      setCurrent(await resolve(raw));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }, [resolve]);

  async function addToPlaylist(raw, andPlay = false) {
    setError("");
    try {
      const media = await resolve(raw);
      const item = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, url: raw.trim(), label: media.label, kind: media.kind };
      setPlaylist((list) => [...list.filter((x) => x.url !== item.url), item].slice(-100));
      if (andPlay) setCurrent({ ...media, playlistId: item.id });
      setInput("");
    } catch (err) {
      setError(err.message);
    }
  }

  // Mo tu Command Palette
  useEffect(() => {
    if (payload?.url) {
      setInput(payload.url);
      play(payload.url);
    }
  }, [payload?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  const index = current ? playlist.findIndex((x) => x.url === current.url || x.id === current.playlistId) : -1;

  const step = useCallback((delta) => {
    if (playlist.length === 0) return;
    const nextIndex = index < 0 ? 0 : (index + delta + playlist.length) % playlist.length;
    const item = playlist[nextIndex];
    resolve(item.url).then((m) => setCurrent({ ...m, url: item.url, playlistId: item.id })).catch((err) => setError(err.message));
  }, [index, playlist, resolve]);

  const onEnded = useCallback(() => { if (playlist.length > 1) step(1); }, [playlist.length, step]);
  const onError = useCallback((msg) => setError(msg), []);

  async function pip() {
    const v = videoRef.current;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else if (v) await v.requestPictureInPicture();
    } catch {
      setError("Trình duyệt không cho bật Picture-in-Picture");
    }
  }

  const isVideoEl = current && (current.kind === "file" || current.kind === "hls");

  // Mini player: cung mot cay component (chi an phan dieu khien) -> video KHONG phat lai tu dau
  return (
    <div className={mini ? "flex flex-col" : "flex h-full flex-col md:flex-row"}>
      <div className={mini ? "flex flex-col" : "flex min-h-0 min-w-0 flex-1 flex-col"}>
        {/* Man chieu */}
        <div className={mini ? "relative aspect-video w-full bg-black" : "relative min-h-[200px] flex-1 bg-black"}>
          {mini && !current ? (
            <button type="button" onClick={onMini} className="grid h-full w-full place-items-center text-xs text-stone-500">Chưa phát gì · bấm để mở</button>
          ) : current ? (
            <Player media={current} onEnded={onEnded} onError={onError} videoRef={videoRef} />
          ) : (
            <div className="grid h-full place-items-center p-6 text-center">
              <div>
                <p className="font-serif text-3xl font-semibold text-stone-300">Rạp phim</p>
                <p className="mt-1 text-sm text-stone-500">Dán link YouTube, TikTok hoặc .mp4 / .m3u8 bên dưới</p>
                <button type="button" onClick={() => { setInput(SAMPLE); play(SAMPLE); }} className="mt-4 text-xs text-[#e2bd6b] hover:underline">
                  Thử luồng HLS mẫu
                </button>
              </div>
            </div>
          )}
          {busy && (
            <div className="absolute inset-0 grid place-items-center bg-black/60">
              <Loader2 className="size-6 animate-spin text-stone-300" aria-hidden="true" />
            </div>
          )}
        </div>

        {/* Dieu khien */}
        <div className={mini ? "hidden" : "shrink-0 space-y-2 border-t border-white/[0.06] p-3"}>
          <form
            onSubmit={(e) => { e.preventDefault(); if (input.trim()) play(input); }}
            className="flex flex-wrap items-center gap-2"
          >
            <label className="sr-only" htmlFor="cinema-url">Link video</label>
            <input
              id="cinema-url"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="https://youtu.be/…  ·  https://…/video.mp4  ·  https://…/index.m3u8"
              spellCheck={false}
              autoComplete="off"
              className="min-w-0 flex-1 rounded-full border border-white/[0.08] bg-black/40 px-4 py-2 font-mono text-xs text-stone-200 outline-none placeholder:font-sans placeholder:text-stone-600 focus:border-white/20"
            />
            <button type="submit" disabled={!input.trim()} className="inline-flex items-center gap-1.5 rounded-full border-t border-rose-100/25 bg-gradient-to-b from-[#a3223a] to-[#3a0811] px-4 py-2 text-xs font-semibold text-rose-50 shadow-[0_0_16px_-6px_rgba(163,34,58,0.8)] disabled:opacity-40">
              <Play className="size-3.5" aria-hidden="true" /> Phát
            </button>
            <button type="button" onClick={() => input.trim() && addToPlaylist(input)} disabled={!input.trim()} className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-stone-300 hover:bg-white/[0.08] disabled:opacity-40">
              <ListPlus className="size-3.5" aria-hidden="true" /> Lưu
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={() => step(-1)} disabled={playlist.length === 0} aria-label="Video trước" className="grid size-8 place-items-center rounded-full border border-white/[0.08] text-stone-300 hover:bg-white/10 disabled:opacity-30">
              <SkipBack className="size-3.5" aria-hidden="true" />
            </button>
            <button type="button" onClick={() => step(1)} disabled={playlist.length === 0} aria-label="Video tiếp" className="grid size-8 place-items-center rounded-full border border-white/[0.08] text-stone-300 hover:bg-white/10 disabled:opacity-30">
              <SkipForward className="size-3.5" aria-hidden="true" />
            </button>
            {current && current.url && !playlist.some((x) => x.url === current.url) && (
              <button type="button" onClick={() => addToPlaylist(current.url)} className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs text-stone-400 hover:bg-white/10 hover:text-stone-100">
                <ListPlus className="size-3.5" aria-hidden="true" /> Lưu video này
              </button>
            )}
            <span className="flex-1" />
            {isVideoEl && typeof document !== "undefined" && document.pictureInPictureEnabled && (
              <button type="button" onClick={pip} className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs text-stone-400 hover:bg-white/10 hover:text-stone-100">
                <PictureInPicture2 className="size-3.5" aria-hidden="true" /> PiP
              </button>
            )}
            <button type="button" onClick={onMini} className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs text-stone-400 hover:bg-white/10 hover:text-stone-100">
              <PictureInPicture2 className="size-3.5" aria-hidden="true" /> Mini player
            </button>
            <button type="button" onClick={() => setShowList((s) => !s)} aria-pressed={showList} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs hover:bg-white/10 ${showList ? "text-[#e2bd6b]" : "text-stone-400"}`}>
              <ListVideo className="size-3.5" aria-hidden="true" /> {playlist.length}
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

      {/* Danh sach phat */}
      <AnimatePresence initial={false}>
        {showList && !mini && (
          <motion.aside
            key="playlist"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            className="flex max-h-[40%] shrink-0 flex-col border-t border-white/[0.06] md:max-h-none md:w-64 md:border-l md:border-t-0"
          >
            <div className="flex items-center justify-between px-3 py-2">
              <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-stone-500">Danh sách phát</p>
              {playlist.length > 0 && (
                <button type="button" onClick={() => setPlaylist([])} className="text-[11px] text-stone-600 hover:text-red-400">Xóa hết</button>
              )}
            </div>
            <ol className="min-h-0 flex-1 space-y-1 overflow-y-auto px-2 pb-2">
              {playlist.length === 0 && <li className="px-2 py-6 text-center text-xs text-stone-600">Chưa có video. Dán link rồi bấm “Lưu”.</li>}
              {playlist.map((item, i) => {
                const yt = item.kind === "youtube" ? parseMedia(item.url)?.id : null;
                const on = i === index;
                return (
                  <li key={item.id} className={`group/item flex items-center gap-2 rounded-xl border p-1.5 transition-colors ${on ? "border-[#d4a64a]/30 bg-[#d4a64a]/[0.06]" : "border-transparent hover:bg-white/[0.04]"}`}>
                    <button type="button" onClick={() => resolve(item.url).then((m) => setCurrent({ ...m, url: item.url, playlistId: item.id })).catch((e) => setError(e.message))} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                      {yt ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={youtubeThumb(yt)} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-9 w-16 shrink-0 rounded-md object-cover" />
                      ) : (
                        <span className="grid h-9 w-16 shrink-0 place-items-center rounded-md bg-white/[0.05] font-mono text-[10px] uppercase text-stone-500">{item.kind}</span>
                      )}
                      <span className={`min-w-0 truncate text-xs ${on ? "text-[#e2bd6b]" : "text-stone-300"}`}>{item.label}</span>
                    </button>
                    <button type="button" onClick={() => setPlaylist((list) => list.filter((x) => x.id !== item.id))} aria-label={`Xóa ${item.label}`} className="grid size-6 shrink-0 place-items-center rounded-md text-stone-600 opacity-0 transition-opacity hover:text-red-400 group-hover/item:opacity-100 focus:opacity-100">
                      <Trash2 className="size-3" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ol>
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
}
