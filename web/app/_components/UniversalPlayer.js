"use client";

import { Component, useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle, Captions, Check, ExternalLink, FileUp, FileWarning, Gauge, Loader2, Maximize, Minimize,
  Pause, Play, RotateCcw, RotateCw, Volume1, Volume2, VolumeX,
} from "lucide-react";
import { analyzeUrl, formatTime, resolutionLabel } from "../_lib/universal";
import { fetchSubtitle, readSubtitleFile, vttBlobUrl } from "../_lib/subtitles";
import { fadeVariants, popVariants } from "./motion";

const noopSubscribe = () => () => {};
const START_TIMEOUT = 15_000; // 15s khong co hinh -> bao loi (khong de man hinh den vo han)
const IDLE_MS = 2800; // dang phat + khong dong chuot 2.8s -> an thanh dieu khien

const FRAME = "relative isolate aspect-video w-full overflow-hidden rounded-2xl border border-white/10 bg-black shadow-[0_30px_80px_-30px_rgba(0,0,0,0.95),0_0_0_1px_rgba(212,166,74,0.06)]";

const MEDIA_ERRORS = {
  1: "Đã dừng tải video.",
  2: "Lỗi mạng khi tải video (mất kết nối hoặc máy chủ nguồn ngắt).",
  3: "Video hỏng hoặc dùng codec trình duyệt không giải mã được.",
  4: "Không mở được link: link die / hết hạn, sai định dạng, hoặc máy chủ nguồn chặn (CORS / hotlink).",
};

function hlsMessage(data) {
  const d = String(data?.details || "");
  if (/manifestLoad|manifestParsing|levelLoad|levelEmpty/i.test(d)) {
    const code = data?.response?.code;
    return `Không đọc được playlist .m3u8${code ? ` (HTTP ${code})` : ""} – link die, hết hạn hoặc máy chủ chặn CORS.`;
  }
  if (/fragLoad|keyLoad/i.test(d)) return "Không tải được các đoạn video – máy chủ nguồn chậm hoặc chặn CORS.";
  if (/bufferAppend|bufferAdd|codec|incompatible/i.test(d)) return "Trình duyệt không giải mã được luồng này (codec không hỗ trợ).";
  return `Luồng HLS lỗi (${d || data?.type || "không rõ"}).`;
}

// ============================================================================ panel kinh (loi / thong bao)
function GlassNotice({ tone = "error", title, message, src, onRetry, children }) {
  const error = tone === "error";
  const Icon = error ? AlertTriangle : FileWarning;
  return (
    <motion.div variants={fadeVariants} initial="hidden" animate="show" exit="exit" role={error ? "alert" : "status"}
      className={`absolute inset-0 z-40 grid place-items-center overflow-y-auto p-4 backdrop-blur-xl ${error ? "bg-[radial-gradient(ellipse_at_center,rgba(58,8,17,0.55),rgba(5,4,6,0.94)_70%)]" : "bg-[radial-gradient(ellipse_at_center,rgba(46,32,70,0.5),rgba(5,4,6,0.94)_70%)]"}`}
    >
      <div className={`relative w-full max-w-md overflow-hidden rounded-2xl border bg-gradient-to-b p-5 text-center sm:p-6 ${error
        ? "border-rose-200/10 from-[#1a0d12]/80 to-[#0a0608]/85 shadow-[0_0_60px_-18px_rgba(220,38,38,0.55),inset_0_1px_0_rgba(255,255,255,0.07)]"
        : "border-violet-200/10 from-[#14101c]/80 to-[#08060b]/85 shadow-[0_0_60px_-18px_rgba(167,139,250,0.45),inset_0_1px_0_rgba(255,255,255,0.07)]"}`}
      >
        <div aria-hidden="true" className="glass-edge" />
        <div className={`relative mx-auto grid size-11 place-items-center rounded-full border ${error ? "border-rose-300/25 bg-rose-500/10 text-rose-300 shadow-[0_0_24px_-6px_rgba(244,63,94,0.7)]" : "border-violet-300/25 bg-violet-500/10 text-violet-200 shadow-[0_0_24px_-6px_rgba(167,139,250,0.7)]"}`}>
          <Icon className="size-5" />
        </div>
        <p className="relative mt-3 font-serif text-xl text-stone-50">{title}</p>
        {message && <p className="relative mt-2 text-sm leading-relaxed text-stone-400">{message}</p>}
        {children}
        {(onRetry || /^https:\/\//.test(src || "")) && (
          <div className="relative mt-5 flex flex-wrap justify-center gap-2">
            {onRetry && (
              <button type="button" onClick={onRetry}
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-200/30 bg-amber-300/10 px-4 py-2 text-sm text-amber-100 transition hover:bg-amber-300/20 hover:shadow-[0_0_22px_-6px_rgba(212,166,74,0.8)]"
              >
                <RotateCcw className="size-4" /> Thử lại
              </button>
            )}
            {/^https:\/\//.test(src || "") && (
              <a href={src} target="_blank" rel="noopener noreferrer nofollow"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-sm text-stone-300 transition hover:bg-white/[0.08]"
              >
                <ExternalLink className="size-4" /> Mở link gốc
              </a>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
}

// ============================================================================ Error Boundary
/** Loi render bat ngo trong trinh phat -> panel kinh + "Thu lai", khong lam sap ca trang. Doi link -> tu reset. */
class PlayerErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null, url: props.url };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  static getDerivedStateFromProps(props, state) {
    return props.url !== state.url ? { error: null, url: props.url } : null;
  }

  componentDidCatch(error) {
    console.error("[UniversalPlayer]", error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className={`${FRAME} ${this.props.className || ""}`}>
        <GlassNotice title="Trình phát gặp sự cố" message={String(this.state.error?.message || "Lỗi không xác định").slice(0, 200)}
          src={this.props.url} onRetry={() => { this.setState({ error: null }); this.props.onReset?.(); }}
        />
      </div>
    );
  }
}

// ============================================================================ nut / menu nho
function CtrlButton({ label, onClick, active = false, children, ...props }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} {...props}
      className={`grid size-9 shrink-0 place-items-center rounded-full transition hover:bg-white/10 focus-visible:outline focus-visible:outline-1 focus-visible:outline-amber-200/60 ${active ? "text-amber-200 drop-shadow-[0_0_8px_rgba(212,166,74,0.8)]" : "text-stone-100"}`}
    >
      {children}
    </button>
  );
}

function Menu({ id, title, children }) {
  return (
    <motion.div id={id} role="menu" aria-label={title} variants={popVariants} initial="hidden" animate="show" exit="exit"
      className="absolute bottom-full right-0 z-50 mb-2 max-h-72 w-60 overflow-y-auto rounded-xl border border-white/10 bg-[#0d0a10]/95 p-1.5 text-sm shadow-[0_20px_50px_-15px_rgba(0,0,0,0.9)] backdrop-blur-xl"
    >
      <p className="px-3 pb-1 pt-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-stone-500">{title}</p>
      {children}
    </motion.div>
  );
}

function MenuItem({ checked, onClick, children }) {
  return (
    <button type="button" role="menuitemradio" aria-checked={checked} onClick={onClick}
      className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-stone-300 hover:bg-white/[0.06]"
    >
      <span className="truncate">{children}</span>
      {checked && <Check className="size-4 shrink-0 text-amber-200" />}
    </button>
  );
}

/** Ghi --p / --b cua thanh truot qua CSSOM (khong style inline -> hop CSP nonce). */
function useRangeFill(ref, value, max, buffered = 0) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
    el.style.setProperty("--p", `${pct}%`);
    el.style.setProperty("--b", `${max > 0 ? Math.min(100, (buffered / max) * 100) : 0}%`);
  }, [ref, value, max, buffered]);
}

// ============================================================================ iframe (YouTube / Drive)
function EmbedPlayer({ info, title, className }) {
  return (
    <div className={`${FRAME} ${className}`}>
      <iframe
        key={info.embed}
        src={info.embed}
        title={title || info.label}
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        className="absolute inset-0 size-full"
      />
      <span className="pointer-events-none absolute bottom-3 right-3 z-10 rounded-full border border-white/10 bg-black/60 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-stone-300 backdrop-blur-md">
        {info.label}
      </span>
    </div>
  );
}

// ============================================================================ <video> + hls.js + dieu khien rieng
function NativePlayer({ info, title, poster, subtitles, autoPlay, onEnded, className }) {
  const src = info.src;
  const isHls = info.type === "hls";
  const boxRef = useRef(null);
  const videoRef = useRef(null);
  const hlsRef = useRef(null);
  const fileRef = useRef(null);
  const seekRef = useRef(null);
  const volRef = useRef(null);
  const idleTimer = useRef(null);
  const endedRef = useRef(onEnded);
  endedRef.current = onEnded;
  const subMenuId = useId();
  const qualityMenuId = useId();

  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [blockedSound, setBlockedSound] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [idle, setIdle] = useState(false);
  const [menu, setMenu] = useState(null); // null | "subs" | "quality"
  const [levels, setLevels] = useState([]); // HLS: [{ index, height, width, bitrate, label }]
  const [level, setLevel] = useState(-1); // -1 = tu dong (ABR)
  const [activeLevel, setActiveLevel] = useState(-1); // muc dang phat thuc te
  const [frameRes, setFrameRes] = useState(""); // nhan tu videoWidth/videoHeight
  const [tracks, setTracks] = useState([]); // phu de [{ id, label, lang, src(blob:) }]
  const [activeSub, setActiveSub] = useState(null);
  const lastSub = useRef(null);
  const [subNote, setSubNote] = useState(null); // { ok, text }

  // ------------------------------------------------------------------ nap nguon
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;
    let cancelled = false;
    let hls = null;
    let recovered = false;
    setStatus("loading");
    setError("");
    setLevels([]);
    setLevel(-1);
    setActiveLevel(-1);
    setFrameRes("");
    setTime(0);
    setDuration(0);
    setBuffered(0);
    setBlockedSound(false);

    const fail = (message) => {
      if (cancelled) return;
      cancelled = true;
      clearTimeout(watchdog);
      hls?.destroy();
      hlsRef.current = null;
      setError(message);
      setStatus("error");
    };
    const ready = () => {
      if (cancelled) return;
      clearTimeout(watchdog);
      setStatus("ready");
    };
    const watchdog = setTimeout(() => fail("Nguồn không phản hồi sau 15 giây – máy chủ chậm, link hết hạn hoặc bị chặn."), START_TIMEOUT);
    const play = () => {
      if (!autoPlay || cancelled) return;
      video.play().catch((err) => {
        if (err?.name !== "NotAllowedError" || cancelled) return;
        // Trinh duyet chan tu phat co tieng -> phat tat tieng + nut "Bat tieng"
        video.muted = true;
        setBlockedSound(true);
        video.play().catch(() => {});
      });
    };
    const onError = () => {
      const base = MEDIA_ERRORS[video.error?.code] || MEDIA_ERRORS[4];
      fail(info.ext === "mkv" && video.error?.code >= 3
        ? `${base} File .mkv chỉ phát được khi chứa H.264/VP9/AV1 + AAC/Opus.`
        : base);
    };
    video.addEventListener("loadeddata", ready);
    video.addEventListener("canplay", ready);
    video.addEventListener("error", onError);

    const hasMse = Boolean(window.MediaSource || window.ManagedMediaSource);
    if (!isHls || (!hasMse && video.canPlayType("application/vnd.apple.mpegurl"))) {
      video.src = src; // file truc tiep, hoac HLS goc tren iOS khong co MSE
      play();
    } else {
      import("hls.js").then(({ default: Hls }) => {
        if (cancelled) return;
        if (!Hls.isSupported()) return fail("Trình duyệt không hỗ trợ phát HLS (.m3u8).");
        hls = new Hls({
          enableWorker: false, // CSP worker-src 'self'
          manifestLoadingTimeOut: 8000,
          manifestLoadingMaxRetry: 1,
          levelLoadingTimeOut: 10000,
          fragLoadingTimeOut: 20000,
          capLevelToPlayerSize: false,
        });
        hlsRef.current = hls;
        hls.on(Hls.Events.ERROR, (_e, data) => {
          if (!data.fatal) return;
          if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !recovered) {
            recovered = true; // cuu loi buffer 1 lan truoc khi bao loi
            hls.recoverMediaError();
            return;
          }
          fail(hlsMessage(data));
        });
        hls.on(Hls.Events.MANIFEST_PARSED, (_e, data) => {
          const list = (data.levels || hls.levels || []).map((l, index) => ({
            index,
            width: l.width || 0,
            height: l.height || 0,
            bitrate: l.bitrate || 0,
            label: l.height ? resolutionLabel(l.width || l.height * (16 / 9), l.height) : l.bitrate ? `${Math.round(l.bitrate / 1000)} kbps` : `Mức ${index + 1}`,
          }));
          setLevels(list);
          // Bat dau o muc CAO NHAT, van de ABR tu ha xuong neu mang yeu
          if (list.length > 1) {
            const top = list.reduce((best, l) => ((l.height || l.bitrate) > (best.height || best.bitrate) ? l : best), list[0]);
            hls.startLevel = top.index;
          }
          play();
        });
        hls.on(Hls.Events.LEVEL_SWITCHED, (_e, data) => setActiveLevel(data.level));
        hls.loadSource(src);
        hls.attachMedia(video);
      }).catch(() => fail("Không tải được bộ phát HLS – kiểm tra kết nối rồi thử lại."));
    }

    return () => {
      cancelled = true;
      clearTimeout(watchdog);
      video.removeEventListener("loadeddata", ready);
      video.removeEventListener("canplay", ready);
      video.removeEventListener("error", onError);
      hls?.destroy();
      hlsRef.current = null;
      video.removeAttribute("src");
      video.load();
    };
  }, [src, isHls, info.ext, attempt, autoPlay]);

  // ------------------------------------------------------------------ trang thai video -> UI
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return undefined;
    const sync = () => {
      setPlaying(!v.paused && !v.ended);
      setVolume(v.volume);
      setMuted(v.muted);
    };
    const onTime = () => {
      setTime(v.currentTime);
      if (v.buffered.length) setBuffered(v.buffered.end(v.buffered.length - 1));
    };
    const onDur = () => setDuration(v.duration);
    const onMeta = () => setFrameRes(resolutionLabel(v.videoWidth, v.videoHeight)); // onLoadedMetadata + "resize" (doi muc HLS)
    const onWait = () => setWaiting(true);
    const onPlaying = () => setWaiting(false);
    const ended = () => { sync(); endedRef.current?.(); };
    const events = { play: sync, pause: sync, volumechange: sync, timeupdate: onTime, progress: onTime, durationchange: onDur, loadedmetadata: onMeta, resize: onMeta, waiting: onWait, playing: onPlaying, canplay: onPlaying, ended };
    Object.entries(events).forEach(([k, fn]) => v.addEventListener(k, fn));
    return () => Object.entries(events).forEach(([k, fn]) => v.removeEventListener(k, fn));
  }, []);

  useEffect(() => {
    const onFs = () => setFullscreen(document.fullscreenElement === boxRef.current);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const live = !Number.isFinite(duration) && duration > 0; // luong truc tiep (duration = Infinity)
  useRangeFill(seekRef, time, Number.isFinite(duration) ? duration : 0, buffered);
  useRangeFill(volRef, muted ? 0 : volume, 1);

  // ------------------------------------------------------------------ phu de tu link (.vtt / .srt)
  const subKey = JSON.stringify((subtitles || []).map((s) => s.url));
  useEffect(() => {
    let cancelled = false;
    const made = [];
    setTracks([]);
    setActiveSub(null);
    setSubNote(null);
    if (!subtitles?.length) return undefined;
    (async () => {
      const loaded = [];
      const failed = [];
      for (const [i, s] of subtitles.entries()) {
        try {
          const vtt = await fetchSubtitle(s.url);
          if (cancelled) return;
          const url = vttBlobUrl(vtt);
          made.push(url);
          loaded.push({ id: `url-${i}`, label: s.label || `Phụ đề ${i + 1}`, lang: s.lang || "vi", src: url });
        } catch (err) {
          failed.push(`${s.label || `Phụ đề ${i + 1}`}: ${err.message}`);
        }
      }
      if (cancelled) return;
      setTracks(loaded);
      const pick = loaded.find((t) => t.lang.startsWith("vi")) || loaded[0];
      setActiveSub(pick?.id ?? null);
      if (failed.length) setSubNote({ ok: false, text: failed.join(" · ") });
    })();
    return () => {
      cancelled = true;
      made.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [subKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const localUrls = useRef([]);
  useEffect(() => () => localUrls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  // Bat / tat <track> theo lua chon
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;
    if (activeSub) lastSub.current = activeSub;
    const els = Array.from(video.querySelectorAll("track"));
    const apply = () => {
      for (const t of Array.from(video.textTracks)) {
        const id = els.find((el) => el.track === t)?.dataset.id;
        t.mode = id && id === activeSub ? "showing" : "disabled";
        // Nang dong phu de len tren thanh dieu khien (cue mac dinh nam sat day)
        for (const cue of Array.from(t.cues || [])) if (cue.line === "auto") cue.line = -3;
      }
    };
    apply();
    video.textTracks.addEventListener?.("addtrack", apply);
    els.forEach((el) => el.addEventListener("load", apply));
    return () => {
      video.textTracks.removeEventListener?.("addtrack", apply);
      els.forEach((el) => el.removeEventListener("load", apply));
    };
  }, [activeSub, tracks]);

  useEffect(() => {
    if (!subNote?.ok) return undefined;
    const t = setTimeout(() => setSubNote(null), 4000);
    return () => clearTimeout(t);
  }, [subNote]);

  async function onSubFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    setMenu(null);
    if (!file) return;
    try {
      const vtt = await readSubtitleFile(file); // FileReader -> (SRT -> VTT) ngay tren trinh duyet
      const url = vttBlobUrl(vtt);
      localUrls.current.push(url);
      const id = `file-${Date.now()}`;
      setTracks((list) => [...list, { id, label: file.name.replace(/\.(srt|vtt)$/i, "").slice(0, 40) || "Từ máy", lang: "vi", src: url }]);
      setActiveSub(id);
      setSubNote({ ok: true, text: `Đã nạp phụ đề “${file.name}”${/\.srt$/i.test(file.name) ? " (đã đổi SRT → VTT)" : ""}` });
    } catch (err) {
      setSubNote({ ok: false, text: err.message });
    }
  }

  // ------------------------------------------------------------------ hanh dong
  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v || status === "error") return;
    if (v.paused || v.ended) v.play().catch(() => {});
    else v.pause();
  }, [status]);

  const seekBy = useCallback((delta) => {
    const v = videoRef.current;
    if (!v || !Number.isFinite(v.duration)) return;
    v.currentTime = Math.max(0, Math.min(v.duration, v.currentTime + delta));
  }, []);

  const setVol = useCallback((value) => {
    const v = videoRef.current;
    if (!v) return;
    v.volume = Math.max(0, Math.min(1, value));
    v.muted = v.volume === 0;
    setBlockedSound(false);
  }, []);

  const toggleMute = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    if (!v.muted && v.volume === 0) v.volume = 0.6;
    setBlockedSound(false);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const box = boxRef.current;
    const v = videoRef.current;
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    else if (box?.requestFullscreen) box.requestFullscreen().catch(() => v?.webkitEnterFullscreen?.());
    else v?.webkitEnterFullscreen?.(); // iOS Safari: chi video moi vao toan man hinh duoc
  }, []);

  const toggleSubs = useCallback(() => {
    if (activeSub) return setActiveSub(null);
    const next = tracks.find((t) => t.id === lastSub.current) || tracks[0];
    if (next) setActiveSub(next.id);
    else setMenu("subs"); // chua co phu de -> mo menu de chon file
  }, [activeSub, tracks]);

  const chooseLevel = useCallback((index) => {
    const hls = hlsRef.current;
    setLevel(index);
    setMenu(null);
    if (hls) hls.currentLevel = index; // -1 = tu dong theo mang
  }, []);

  // An / hien thanh dieu khien
  const wake = useCallback(() => {
    setIdle(false);
    clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => setIdle(true), IDLE_MS);
  }, []);
  useEffect(() => () => clearTimeout(idleTimer.current), []);
  const controlsShown = !playing || !idle || menu !== null || status !== "ready";

  function onKey(e) {
    if (e.target.closest("input, [role=menu]") && e.key !== "Escape") return;
    const map = {
      " ": togglePlay, k: togglePlay, ArrowLeft: () => seekBy(-5), ArrowRight: () => seekBy(5),
      ArrowUp: () => setVol(volume + 0.1), ArrowDown: () => setVol(volume - 0.1),
      m: toggleMute, f: toggleFullscreen, c: toggleSubs, Escape: () => setMenu(null),
    };
    const fn = map[e.key] || map[e.key.toLowerCase?.()];
    if (!fn) return;
    e.preventDefault();
    wake();
    fn();
  }

  // ------------------------------------------------------------------ nhan do phan giai (goc duoi phai)
  const playingLevel = levels.find((l) => l.index === (level >= 0 ? level : activeLevel));
  const resLabel = playingLevel?.label || frameRes;
  const badge = resLabel ? (isHls && levels.length > 1 && level < 0 ? `Auto · ${resLabel}` : resLabel) : "";
  const hd = /^(720p|1080p|1440p|4K|8K)$/.test(resLabel);
  const VolIcon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  return (
    <div
      ref={boxRef}
      tabIndex={0}
      onKeyDown={onKey}
      onPointerMove={wake}
      onPointerDown={wake}
      onPointerLeave={() => playing && setIdle(true)}
      aria-label={title ? `Trình phát: ${title}` : "Trình phát video"}
      className={`group/player ${FRAME} outline-none focus-visible:ring-1 focus-visible:ring-amber-200/40 ${fullscreen ? "rounded-none border-0" : ""} ${!controlsShown ? "player-idle" : ""} ${className}`}
    >
      <video
        ref={videoRef}
        playsInline
        preload="metadata"
        poster={poster || undefined}
        onClick={togglePlay}
        onDoubleClick={toggleFullscreen}
        className="absolute inset-0 size-full bg-black object-contain"
      >
        {tracks.map((t) => (
          <track key={t.id} data-id={t.id} kind="subtitles" src={t.src} srcLang={t.lang} label={t.label} />
        ))}
      </video>

      {/* Dang nap / dang dem */}
      <AnimatePresence>
        {(status === "loading" || (waiting && playing)) && status !== "error" && (
          <motion.div key="spin" variants={fadeVariants} initial="hidden" animate="show" exit="exit"
            className={`pointer-events-none absolute inset-0 z-10 grid place-items-center ${status === "loading" ? "bg-black/50 backdrop-blur-[2px]" : ""}`}
          >
            <div className="flex flex-col items-center gap-3">
              <Loader2 className="size-9 animate-spin text-amber-200/85 drop-shadow-[0_0_12px_rgba(212,166,74,0.7)]" />
              {status === "loading" && (
                <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-stone-400">Đang nạp {isHls ? "luồng HLS" : info.label}</span>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Nut phat lon o giua khi dang dung */}
      <AnimatePresence>
        {status === "ready" && !playing && !waiting && (
          <motion.button key="big" type="button" aria-label="Phát" onClick={togglePlay} variants={popVariants} initial="hidden" animate="show" exit="exit"
            className="absolute left-1/2 top-1/2 z-20 grid size-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-amber-100/30 bg-gradient-to-b from-[#f0d290]/25 to-[#7a5716]/30 text-amber-50 shadow-[0_0_40px_-6px_rgba(212,166,74,0.75),inset_0_1px_0_rgba(255,255,255,0.35)] backdrop-blur-md transition hover:scale-105"
          >
            <Play className="ml-1 size-7 fill-current" />
          </motion.button>
        )}
      </AnimatePresence>

      {blockedSound && status === "ready" && (
        <button type="button" onClick={toggleMute}
          className="absolute left-3 top-3 z-30 inline-flex items-center gap-1.5 rounded-full border border-amber-200/30 bg-black/60 px-3 py-1.5 text-xs text-amber-100 backdrop-blur-md hover:bg-black/80"
        >
          <Volume2 className="size-3.5" /> Bật tiếng
        </button>
      )}

      {/* Nhan do phan giai: goc duoi phai (nhich len khi thanh dieu khien hien) */}
      {badge && status !== "error" && (
        <span
          data-testid="resolution-badge"
          className={`pointer-events-none absolute right-3 z-30 rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold tracking-[0.12em] backdrop-blur-md transition-all duration-300 ${controlsShown ? "bottom-[4.75rem]" : "bottom-3"} ${hd
            ? "border-amber-200/40 bg-amber-300/15 text-amber-100 shadow-[0_0_14px_-3px_rgba(212,166,74,0.8)]"
            : "border-white/15 bg-black/55 text-stone-300"}`}
        >
          {badge}
        </span>
      )}

      {/* Thanh dieu khien */}
      {status !== "error" && (
        <div
          className={`absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-3 pb-2 pt-10 transition-opacity duration-300 sm:px-4 ${controlsShown ? "opacity-100" : "pointer-events-none opacity-0"}`}
        >
          {live ? (
            <div className="mb-1 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.25em] text-rose-300">
              <span className="size-1.5 animate-pulse rounded-full bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.9)]" /> Trực tiếp
            </div>
          ) : (
            <input
              ref={seekRef}
              type="range"
              aria-label="Tua video"
              min={0}
              max={Number.isFinite(duration) && duration > 0 ? duration : 0}
              step={0.1}
              value={Math.min(time, Number.isFinite(duration) ? duration : 0)}
              disabled={!(duration > 0)}
              onChange={(e) => { const v = videoRef.current; if (v) v.currentTime = Number(e.target.value); setTime(Number(e.target.value)); }}
              className="player-range block w-full"
            />
          )}

          <div className="flex items-center gap-0.5 sm:gap-1">
            <CtrlButton label={playing ? "Tạm dừng (k)" : "Phát (k)"} onClick={togglePlay}>
              {playing ? <Pause className="size-5 fill-current" /> : <Play className="size-5 fill-current" />}
            </CtrlButton>
            {!live && (
              <>
                <CtrlButton label="Lùi 10 giây" onClick={() => seekBy(-10)}><RotateCcw className="size-4" /></CtrlButton>
                <CtrlButton label="Tới 10 giây" onClick={() => seekBy(10)}><RotateCw className="size-4" /></CtrlButton>
              </>
            )}
            <div className="group/vol flex items-center">
              <CtrlButton label={muted ? "Bật tiếng (m)" : "Tắt tiếng (m)"} onClick={toggleMute}><VolIcon className="size-5" /></CtrlButton>
              <input
                ref={volRef}
                type="range"
                aria-label="Âm lượng"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={(e) => setVol(Number(e.target.value))}
                className="player-range hidden w-0 opacity-0 transition-all duration-300 group-hover/vol:w-20 group-hover/vol:opacity-100 focus-visible:w-20 focus-visible:opacity-100 sm:block"
              />
            </div>
            {!live && (
              <span className="ml-1 whitespace-nowrap font-mono text-[11px] tabular-nums text-stone-300">
                {formatTime(time)} <span className="text-stone-500">/ {formatTime(duration)}</span>
              </span>
            )}

            <div className="ml-auto flex items-center gap-0.5 sm:gap-1">
              <div className="relative">
                <CtrlButton label="Bật/tắt phụ đề (c)" active={Boolean(activeSub)} onClick={toggleSubs}>
                  <Captions className="size-5" />
                </CtrlButton>
              </div>
              <div className="relative">
                <CtrlButton label="Chọn phụ đề" aria-haspopup="menu" aria-expanded={menu === "subs"} aria-controls={subMenuId}
                  onClick={() => setMenu((m) => (m === "subs" ? null : "subs"))}
                >
                  <FileUp className="size-4" />
                </CtrlButton>
                <AnimatePresence>
                  {menu === "subs" && (
                    <Menu id={subMenuId} title="Phụ đề">
                      {[{ id: null, label: "Tắt" }, ...tracks].map((t) => (
                        <MenuItem key={t.id ?? "off"} checked={activeSub === t.id} onClick={() => { setActiveSub(t.id); setMenu(null); }}>{t.label}</MenuItem>
                      ))}
                      <div className="my-1 h-px bg-white/10" />
                      <button type="button" role="menuitem" onClick={() => fileRef.current?.click()}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-amber-100/90 hover:bg-amber-300/10"
                      >
                        <FileUp className="size-4" /> Chọn file .srt / .vtt từ máy
                      </button>
                    </Menu>
                  )}
                </AnimatePresence>
                <input ref={fileRef} type="file" accept=".srt,.vtt,text/vtt,application/x-subrip" className="hidden" onChange={onSubFile} data-testid="subtitle-file" />
              </div>

              {levels.length > 1 && (
                <div className="relative">
                  <CtrlButton label="Chất lượng" aria-haspopup="menu" aria-expanded={menu === "quality"} aria-controls={qualityMenuId}
                    active={level >= 0} onClick={() => setMenu((m) => (m === "quality" ? null : "quality"))}
                  >
                    <Gauge className="size-5" />
                  </CtrlButton>
                  <AnimatePresence>
                    {menu === "quality" && (
                      <Menu id={qualityMenuId} title="Chất lượng">
                        <MenuItem checked={level < 0} onClick={() => chooseLevel(-1)}>
                          Tự động{level < 0 && playingLevel ? ` (${playingLevel.label})` : ""}
                        </MenuItem>
                        {[...levels].sort((a, b) => (b.height || b.bitrate) - (a.height || a.bitrate)).map((l) => (
                          <MenuItem key={l.index} checked={level === l.index} onClick={() => chooseLevel(l.index)}>
                            {l.label}{l.bitrate ? <span className="ml-2 text-xs text-stone-500">{(l.bitrate / 1e6).toFixed(1)} Mbps</span> : null}
                          </MenuItem>
                        ))}
                      </Menu>
                    )}
                  </AnimatePresence>
                </div>
              )}

              <CtrlButton label={fullscreen ? "Thoát toàn màn hình (f)" : "Toàn màn hình (f)"} onClick={toggleFullscreen}>
                {fullscreen ? <Minimize className="size-5" /> : <Maximize className="size-5" />}
              </CtrlButton>
            </div>
          </div>
        </div>
      )}

      <AnimatePresence>
        {subNote && status !== "error" && (
          <motion.button key={subNote.text} type="button" variants={fadeVariants} initial="hidden" animate="show" exit="exit" onClick={() => setSubNote(null)}
            title="Bấm để ẩn"
            className={`absolute left-1/2 top-3 z-40 max-w-[90%] -translate-x-1/2 truncate rounded-full border px-3 py-1.5 text-xs backdrop-blur-md ${subNote.ok ? "border-emerald-300/25 bg-emerald-950/70 text-emerald-100" : "border-rose-300/25 bg-rose-950/70 text-rose-100"}`}
          >
            {subNote.text}
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {status === "error" && <GlassNotice key="err" title="Không phát được video" message={error} src={src} onRetry={() => setAttempt((n) => n + 1)} />}
      </AnimatePresence>
    </div>
  );
}

// ============================================================================ <UniversalPlayer />
/**
 * Trinh phat van nang: dan link la phat.
 *   YouTube -> iframe nhung · Google Drive -> iframe /preview · .m3u8 -> hls.js (chon do phan giai)
 *   .mp4 / .webm / .mkv -> <video> goc · link khac -> "Dinh dang khong ho tro".
 * Trinh duyet tai THANG tu nguon (khong qua Vercel). Doi `url` (chuyen tap) -> khong tai lai trang.
 * @param {{ url: string, title?: string, poster?: string, subtitles?: {url:string,label?:string,lang?:string}[],
 *           autoPlay?: boolean, onEnded?: () => void, className?: string }} props
 */
export default function UniversalPlayer({ url, title = "", poster, subtitles = [], autoPlay = true, onEnded, className = "" }) {
  const info = useMemo(() => analyzeUrl(url), [url]);
  const [resetKey, setResetKey] = useState(0);
  // Chi dung trinh phat sau khi mount: HTML tu server khong co style inline cua framer-motion (CSP nonce)
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);

  let body;
  if (!mounted) {
    body = <div className={`${FRAME} ${className}`} />;
  } else if (info.type === "empty") {
    body = (
      <div className={`${FRAME} grid place-items-center ${className}`}>
        <div className="text-center">
          <Play className="mx-auto size-8 text-stone-600" />
          <p className="mt-3 text-sm text-stone-500">Chưa có nguồn phát.</p>
        </div>
      </div>
    );
  } else if (info.type === "unsupported") {
    body = (
      <div className={`${FRAME} ${className}`}>
        <GlassNotice tone="notice" title="Định dạng không hỗ trợ" message={info.reason} src={/^https:/.test(url || "") ? url : ""}>
          <p className="relative mt-3 font-mono text-[10px] uppercase tracking-[0.2em] text-stone-500">YouTube · Google Drive · .m3u8 · .mp4 · .webm · .mkv</p>
        </GlassNotice>
      </div>
    );
  } else if (info.type === "youtube" || info.type === "drive") {
    body = <EmbedPlayer info={info} title={title} className={className} />;
  } else {
    body = <NativePlayer key={resetKey} info={info} title={title} poster={poster} subtitles={subtitles} autoPlay={autoPlay} onEnded={onEnded} className={className} />;
  }

  return (
    <PlayerErrorBoundary url={url} className={className} onReset={() => setResetKey((k) => k + 1)}>
      {body}
    </PlayerErrorBoundary>
  );
}
