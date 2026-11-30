"use client";

import { Component, useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  AlertTriangle, Captions, Check, ExternalLink, FileUp, FileWarning, Gauge, Loader2, Lock, Maximize, Minimize,
  Pause, PictureInPicture2, Play, RotateCcw, RotateCw, Users, Volume1, Volume2, VolumeX,
} from "lucide-react";
import { api } from "../_lib/api";
import { analyzeUrl, formatTime, resolutionLabel } from "../_lib/universal";
import { fetchSubtitle, readSubtitleFile, vttBlobUrl } from "../_lib/subtitles";
import { DONE_TAIL_S, clearProgress, readProgress, resumePoint, saveProgress } from "../_lib/progress";
import { fadeVariants, popVariants } from "./motion";
import Tooltip from "../_ui/Tooltip";

const noopSubscribe = () => () => {};
const START_TIMEOUT = 15_000; // 15s khong co hinh -> bao loi (khong de man hinh den vo han)
const IDLE_MS = 2800; // dang phat + khong dong chuot 2.8s -> an thanh dieu khien
const FREE_MAX_HEIGHT = 720; // goi mien phi: toi da 720p
const FREE_MAX_BITRATE = 3_000_000; // luong khong khai bao do phan giai: coi <= 3 Mbps la ~720p
const PARTY_TICK_MS = 5000; // phong xem chung: host day / nguoi xem hoi moi 5 giay
const PARTY_DRIFT_S = 2; // lech qua 2 giay so voi host -> tua lai
const PROGRESS_SAVE_MS = 5000; // luu vi tri xem toi da 1 lan / 5 giay

/** VIP / admin mo khoa do phan giai cao + PiP. */
export const isPremiumRole = (role) => role === "vip" || role === "admin";

/** Muc HLS goi mien phi duoc xem (<= 720p). Khong co muc nao -> cho muc thap nhat. */
function allowedLevels(list) {
  const ok = list.filter((l) => (l.height ? l.height <= FREE_MAX_HEIGHT : l.bitrate ? l.bitrate <= FREE_MAX_BITRATE : true));
  if (ok.length) return ok;
  const low = list.reduce((m, l) => ((l.height || l.bitrate) < (m.height || m.bitrate) ? l : m), list[0]);
  return low ? [low] : [];
}

const FRAME = "relative isolate aspect-video w-full overflow-hidden rounded-2xl border border-white/10 bg-black shadow-[0_30px_80px_-30px_rgb(var(--shade)/0.95),0_0_0_1px_color-mix(in_srgb,var(--color-accent-400)_6%,transparent)]";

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
      className={`absolute inset-0 z-40 grid place-items-center overflow-y-auto p-4 backdrop-blur-xl ${error ? "bg-[radial-gradient(ellipse_at_center,color-mix(in_srgb,var(--color-blood-900)_55%,transparent),color-mix(in_srgb,var(--color-ink-950)_94%,transparent)_70%)]" : "bg-[radial-gradient(ellipse_at_center,color-mix(in_srgb,var(--color-ink-800)_50%,transparent),color-mix(in_srgb,var(--color-ink-950)_94%,transparent)_70%)]"}`}
    >
      <div className={`relative w-full max-w-md overflow-hidden rounded-2xl border bg-gradient-to-b p-5 text-center sm:p-6 ${error
        ? "border-rose-200/10 from-blood-950/80 to-ink-900/85 shadow-[0_0_60px_-18px_color-mix(in_srgb,var(--color-blood-500)_55%,transparent),inset_0_1px_0_color-mix(in_srgb,var(--color-white)_7%,transparent)]"
        : "border-violet-200/10 from-ink-800/80 to-ink-950/85 shadow-[0_0_60px_-18px_color-mix(in_srgb,var(--color-violet-400)_45%,transparent),inset_0_1px_0_color-mix(in_srgb,var(--color-white)_7%,transparent)]"}`}
      >
        <div aria-hidden="true" className="glass-edge" />
        <div className={`relative mx-auto grid size-11 place-items-center rounded-full border ${error ? "border-rose-300/25 bg-rose-500/10 text-rose-300 shadow-[0_0_24px_-6px_color-mix(in_srgb,var(--color-rose-500)_70%,transparent)]" : "border-violet-300/25 bg-violet-500/10 text-violet-200 shadow-[0_0_24px_-6px_color-mix(in_srgb,var(--color-violet-400)_70%,transparent)]"}`}>
          <Icon className="size-5" />
        </div>
        <p className="relative mt-3 font-display text-xl text-stone-50">{title}</p>
        {message && <p className="relative mt-2 text-sm leading-relaxed text-stone-400">{message}</p>}
        {children}
        {(onRetry || /^https:\/\//.test(src || "")) && (
          <div className="relative mt-5 flex flex-wrap justify-center gap-2">
            {onRetry && (
              <button type="button" onClick={onRetry}
                className="inline-flex items-center gap-1.5 rounded-control border border-accent-200/30 bg-accent-300/10 px-4 py-2 text-sm text-accent-100 transition hover:bg-accent-300/20 hover:shadow-[0_0_22px_-6px_color-mix(in_srgb,var(--color-accent-400)_80%,transparent)]"
              >
                <RotateCcw className="size-4" /> Thử lại
              </button>
            )}
            {/^https:\/\//.test(src || "") && (
              <a href={src} target="_blank" rel="noopener noreferrer nofollow"
                className="inline-flex items-center gap-1.5 rounded-control border border-white/10 bg-white/[0.04] px-4 py-2 text-sm text-stone-300 transition hover:bg-white/[0.08]"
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
    <Tooltip label={label} className="shrink-0">
      <button type="button" aria-label={label} onClick={onClick} {...props}
        className={`grid size-9 shrink-0 place-items-center rounded-full transition hover:bg-white/10 focus-visible:outline focus-visible:outline-1 focus-visible:outline-accent-200/60 ${active ? "text-accent-200 drop-shadow-[0_0_8px_color-mix(in_srgb,var(--color-accent-400)_80%,transparent)]" : "text-stone-100"}`}
      >
        {children}
      </button>
    </Tooltip>
  );
}

function Menu({ id, title, children }) {
  return (
    <motion.div id={id} role="menu" aria-label={title} variants={popVariants} initial="hidden" animate="show" exit="exit"
      className="absolute bottom-full right-0 z-50 mb-2 max-h-72 w-60 overflow-y-auto rounded-xl border border-white/10 bg-ink-900/95 p-1.5 text-sm shadow-[0_20px_50px_-15px_rgb(var(--shade)/0.9)] backdrop-blur-xl"
    >
      <p className="px-3 pb-1 pt-1.5 font-mono text-xs uppercase tracking-[0.25em] text-stone-500">{title}</p>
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
      {checked && <Check className="size-4 shrink-0 text-accent-200" />}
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
function EmbedPlayer({ info, title, className, premium }) {
  return (
    <div className={`${FRAME} ${className}`}>
      <iframe
        key={info.embed}
        src={info.embed}
        title={title || info.label}
        allow={premium ? "autoplay; encrypted-media; picture-in-picture; fullscreen" : "autoplay; encrypted-media; fullscreen"}
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        className="absolute inset-0 size-full"
      />
      <span className="pointer-events-none absolute bottom-3 right-3 z-10 rounded-full border border-white/10 bg-black/60 px-2.5 py-1 font-mono text-xs uppercase tracking-[0.2em] text-stone-300 backdrop-blur-md">
        {info.label}
      </span>
    </div>
  );
}

// ============================================================================ <video> + hls.js + dieu khien rieng
function NativePlayer({ info, title, poster, subtitles, autoPlay, onEnded, onFatal, resumeKey, className, premium, party, onPartyLink, onPartyEnd }) {
  const src = info.src;
  const isHls = info.type === "hls";
  const premiumRef = useRef(premium);
  premiumRef.current = premium;
  const capRef = useRef(-1); // chi so muc HLS cao nhat goi mien phi duoc xem (-1 = khong gioi han)
  const boxRef = useRef(null);
  const videoRef = useRef(null);
  const hlsRef = useRef(null);
  const fileRef = useRef(null);
  const seekRef = useRef(null);
  const volRef = useRef(null);
  const idleTimer = useRef(null);
  const endedRef = useRef(onEnded);
  endedRef.current = onEnded;
  const fatalRef = useRef(onFatal);
  fatalRef.current = onFatal;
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
  const [cap, setCap] = useState(-1); // muc HLS toi da (goi mien phi), -1 = khong gioi han
  const [pip, setPip] = useState(false);
  const [partyInfo, setPartyInfo] = useState(null); // { text, tone, needTap }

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
    setCap(-1);
    capRef.current = -1;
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
      // Con nguon du phong -> trinh phat cha tu chuyen nguon (khong hien man hinh loi)
      if (fatalRef.current?.(message)) return;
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
          // Goi mien phi: chan cac muc > 720p (ABR khong bao gio nang len, menu khoa cac muc do)
          const allowed = allowedLevels(list);
          const capIndex = allowed.length < list.length ? Math.max(...allowed.map((l) => l.index)) : -1;
          capRef.current = capIndex;
          setCap(capIndex);
          if (!premiumRef.current && capIndex >= 0) hls.autoLevelCapping = capIndex;
          // Bat dau o muc CAO NHAT duoc phep, van de ABR tu ha xuong neu mang yeu
          if (list.length > 1) {
            const pool = premiumRef.current ? list : allowed;
            const top = pool.reduce((best, l) => ((l.height || l.bitrate) > (best.height || best.bitrate) ? l : best), pool[0]);
            hls.startLevel = top.index;
          }
          play();
        });
        hls.on(Hls.Events.LEVEL_SWITCHED, (_e, data) => {
          setActiveLevel(data.level);
          // Phong ho: muc vuot gioi han (vd. doi goi giua chung) -> ha ve muc cho phep
          const capIndex = capRef.current;
          if (!premiumRef.current && capIndex >= 0 && data.level > capIndex) hls.currentLevel = capIndex;
        });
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

  // ------------------------------------------------------------------ xem tiep (localStorage)
  // Nho vi tri phat theo resumeKey (phim + tap / kenh). Mo lai -> tua toi cho dang xem + thong bao "Xem tu dau".
  // Bo qua: luong truc tiep (duration vo han), nguoi xem trong phong xem chung (vi tri do chu phong quyet dinh).
  const [resumed, setResumed] = useState(null); // { t } vua tua toi
  const followParty = Boolean(party && !party.host);
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !resumeKey || followParty) return undefined;
    let lastSave = 0;
    let applied = false;
    const finite = () => Number.isFinite(v.duration) && v.duration > 0;
    const apply = () => {
      if (applied || !finite()) return;
      applied = true;
      const t = resumePoint(readProgress(resumeKey), v.duration);
      if (t > 0) {
        v.currentTime = t;
        setResumed({ t });
      }
    };
    const save = (force = false) => {
      if (!applied || !finite() || v.seeking) return;
      const now = Date.now();
      if (!force && now - lastSave < PROGRESS_SAVE_MS) return;
      lastSave = now;
      if (v.currentTime >= v.duration - DONE_TAIL_S) clearProgress(resumeKey); // xem xong -> lan sau xem tu dau
      else if (v.currentTime > 1) saveProgress(resumeKey, { t: Math.floor(v.currentTime), d: Math.floor(v.duration) });
    };
    const onTick = () => save(false);
    const onPause = () => save(true);
    const onDone = () => clearProgress(resumeKey);
    // Nguon bi nap lai (vd. bat autoPlay khi nguoi dung bam "Xem tiep", hay "Thu lai") -> video ve 0:
    // ap dung lai vi tri da luu o lan loadedmetadata ke tiep
    const onEmptied = () => { applied = false; };
    const onHide = () => { if (document.visibilityState === "hidden") save(true); };
    if (v.readyState >= 1) apply();
    v.addEventListener("loadedmetadata", apply);
    v.addEventListener("durationchange", apply);
    v.addEventListener("timeupdate", onTick);
    v.addEventListener("pause", onPause);
    v.addEventListener("ended", onDone);
    v.addEventListener("emptied", onEmptied);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onPause);
    return () => {
      save(true);
      v.removeEventListener("loadedmetadata", apply);
      v.removeEventListener("durationchange", apply);
      v.removeEventListener("timeupdate", onTick);
      v.removeEventListener("pause", onPause);
      v.removeEventListener("ended", onDone);
      v.removeEventListener("emptied", onEmptied);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onPause);
    };
  }, [src, attempt, resumeKey, followParty]);
  useEffect(() => {
    if (!resumed) return undefined;
    const t = setTimeout(() => setResumed(null), 7000);
    return () => clearTimeout(t);
  }, [resumed]);

  useEffect(() => {
    const onFs = () => setFullscreen(document.fullscreenElement === boxRef.current);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  // ------------------------------------------------------------------ goi VIP <-> mien phi (doi giua chung, khong tai lai video)
  useEffect(() => {
    const v = videoRef.current;
    const hls = hlsRef.current;
    if (hls) {
      hls.autoLevelCapping = premium ? -1 : capRef.current;
      if (!premium && capRef.current >= 0 && hls.currentLevel > capRef.current) {
        hls.currentLevel = capRef.current;
        setLevel(-1);
      }
    }
    if (v) {
      v.disablePictureInPicture = !premium; // an nut PiP goc cua trinh duyet voi goi mien phi
      if (!premium && document.pictureInPictureElement === v) document.exitPictureInPicture?.().catch(() => {});
    }
  }, [premium]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return undefined;
    const on = () => setPip(true);
    const off = () => setPip(false);
    v.addEventListener("enterpictureinpicture", on);
    v.addEventListener("leavepictureinpicture", off);
    return () => {
      v.removeEventListener("enterpictureinpicture", on);
      v.removeEventListener("leavepictureinpicture", off);
    };
  }, []);

  // ------------------------------------------------------------------ phong xem chung (Watch Party)
  // Host: 5 giay / lan (va ngay khi play / pause / tua / doi nguon) day vi tri phat len /api/watch-party.
  // Nguoi xem: 5 giay / lan hoi trang thai, tu tua (lech > 2 giay) va play / pause theo host.
  const partyRoom = party?.room || null;
  const partyHost = Boolean(party?.host);
  const partyLinkRef = useRef(party?.linkId);
  partyLinkRef.current = party?.linkId;
  const partyCb = useRef({ onPartyLink, onPartyEnd });
  partyCb.current = { onPartyLink, onPartyEnd };
  const readyRef = useRef(false);
  readyRef.current = status === "ready";

  useEffect(() => {
    if (!partyRoom) {
      setPartyInfo(null);
      return undefined;
    }
    const v = videoRef.current;
    if (!v) return undefined;
    let alive = true;
    let timer = null;
    let debounce = null;
    let busy = false;

    const end = (message) => {
      if (!alive) return;
      alive = false;
      clearInterval(timer);
      clearTimeout(debounce);
      setPartyInfo(null);
      partyCb.current.onPartyEnd?.(message);
    };

    const push = async () => {
      if (!alive || busy || !readyRef.current) return;
      busy = true;
      try {
        await api("/api/watch-party", {
          method: "POST",
          body: JSON.stringify({ action: "update", room: partyRoom, currentTime: v.currentTime, isPlaying: !v.paused && !v.ended, linkId: partyLinkRef.current }),
        });
        if (alive) setPartyInfo({ tone: "host", text: `Đang phát cho phòng · ${formatTime(v.currentTime)}` });
      } catch (err) {
        if (err.status === 404 || err.status === 403) end(err.message);
        else if (alive) setPartyInfo({ tone: "warn", text: "Mất kết nối phòng – đang thử lại…" });
      } finally {
        busy = false;
      }
    };

    const pull = async () => {
      if (!alive || busy) return;
      busy = true;
      try {
        const sentAt = Date.now();
        const { room } = await api(`/api/watch-party?room=${encodeURIComponent(partyRoom)}`);
        if (!alive || !room) return;
        if (room.linkId && room.linkId !== partyLinkRef.current) {
          partyCb.current.onPartyLink?.(room.linkId); // host doi tap -> doi nguon, lan hoi sau se tua
          return;
        }
        if (!readyRef.current) return;
        const latency = (Date.now() - sentAt) / 2000;
        const target = room.currentTime + (room.isPlaying ? Math.max(0, (room.serverNow - room.updatedAt) / 1000) + latency : 0);
        const max = Number.isFinite(v.duration) ? v.duration : target;
        const drift = v.currentTime - target;
        if (Math.abs(drift) > PARTY_DRIFT_S) v.currentTime = Math.max(0, Math.min(max, target));
        let needTap = false;
        if (room.isPlaying && v.paused) {
          await v.play().catch((err) => { needTap = err?.name === "NotAllowedError"; });
        } else if (!room.isPlaying && !v.paused) v.pause();
        if (alive) {
          setPartyInfo({
            tone: needTap ? "warn" : "guest",
            needTap,
            text: needTap ? "Bấm để bắt đầu xem cùng phòng" : room.isPlaying ? `Đồng bộ với chủ phòng · lệch ${Math.abs(drift).toFixed(1)}s` : "Chủ phòng đang tạm dừng",
          });
        }
      } catch (err) {
        if (err.status === 404 || err.status === 401) end(err.message);
        else if (alive) setPartyInfo({ tone: "warn", text: "Mất kết nối phòng – đang thử lại…" });
      } finally {
        busy = false;
      }
    };

    const tick = partyHost ? push : pull;
    setPartyInfo({ tone: partyHost ? "host" : "guest", text: partyHost ? "Phòng xem chung đã mở" : "Đang vào phòng xem chung…" });
    timer = setInterval(tick, PARTY_TICK_MS);
    const first = setTimeout(tick, 600);

    // Host: bao ngay khi play / pause / tua (gom 400ms)
    const instant = () => {
      clearTimeout(debounce);
      debounce = setTimeout(push, 400);
    };
    const hostEvents = ["play", "pause", "seeked"];
    if (partyHost) hostEvents.forEach((e) => v.addEventListener(e, instant));
    return () => {
      alive = false;
      clearInterval(timer);
      clearTimeout(first);
      clearTimeout(debounce);
      if (partyHost) hostEvents.forEach((e) => v.removeEventListener(e, instant));
    };
  }, [partyRoom, partyHost]);

  // Host doi nguon (tap khac) -> bao phong ngay khi nguon moi san sang
  useEffect(() => {
    if (!partyRoom || !partyHost || status !== "ready") return;
    const v = videoRef.current;
    api("/api/watch-party", {
      method: "POST",
      body: JSON.stringify({ action: "update", room: partyRoom, currentTime: v?.currentTime || 0, isPlaying: Boolean(v && !v.paused), linkId: party?.linkId }),
    }).catch(() => {});
  }, [partyRoom, partyHost, party?.linkId, status]);

  const partyTap = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = false;
    v.play().then(() => setPartyInfo((p) => (p ? { ...p, needTap: false, tone: "guest", text: "Đang đồng bộ với chủ phòng…" } : p))).catch(() => {});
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

  const togglePip = useCallback(async () => {
    const v = videoRef.current;
    if (!v) return;
    if (!premiumRef.current) {
      setSubNote({ ok: false, text: "Picture-in-Picture dành cho VIP – nâng cấp tại /pricing" });
      return;
    }
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await v.requestPictureInPicture();
    } catch {
      setSubNote({ ok: false, text: "Trình duyệt không hỗ trợ Picture-in-Picture cho video này" });
    }
  }, []);

  const toggleSubs = useCallback(() => {
    if (activeSub) return setActiveSub(null);
    const next = tracks.find((t) => t.id === lastSub.current) || tracks[0];
    if (next) setActiveSub(next.id);
    else setMenu("subs"); // chua co phu de -> mo menu de chon file
  }, [activeSub, tracks]);

  const chooseLevel = useCallback((index) => {
    const hls = hlsRef.current;
    if (!premiumRef.current && capRef.current >= 0 && index > capRef.current) return; // muc VIP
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
      m: toggleMute, f: toggleFullscreen, c: toggleSubs, p: togglePip, Escape: () => setMenu(null),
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
  const capped = !premium && cap >= 0;
  const badge = resLabel ? `${isHls && levels.length > 1 && level < 0 ? `Auto · ${resLabel}` : resLabel}${capped ? " · Free" : ""}` : "";
  const pipSupported = typeof document !== "undefined" && Boolean(document.pictureInPictureEnabled);
  const hd = /^(720p|1080p|1440p|4K|8K)$/.test(resLabel);
  const VolIcon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  return (
    // Khung trinh phat nhan phim tat (Space, mui ten, F, M...) giong <video> goc -> can focus duoc
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      ref={boxRef}
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
      onKeyDown={onKey}
      onPointerMove={wake}
      onPointerDown={wake}
      onPointerLeave={() => playing && setIdle(true)}
      aria-label={title ? `Trình phát: ${title}` : "Trình phát video"}
      className={`group/player ${FRAME} outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] ${fullscreen ? "rounded-none border-0" : ""} ${!controlsShown ? "player-idle" : ""} ${className}`}
    >
      {/* <track> phu de render dong ben duoi (tracks.map) - luat tinh khong nhan ra */}
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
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
              <Loader2 className="size-9 animate-spin text-accent-200/85 drop-shadow-[0_0_12px_color-mix(in_srgb,var(--color-accent-400)_70%,transparent)]" />
              {status === "loading" && (
                <span className="font-mono text-xs uppercase tracking-[0.3em] text-stone-400">Đang nạp {isHls ? "luồng HLS" : info.label}</span>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Nut phat lon o giua khi dang dung */}
      <AnimatePresence>
        {status === "ready" && !playing && !waiting && (
          <motion.button key="big" type="button" aria-label="Phát" onClick={togglePlay} variants={popVariants} initial="hidden" animate="show" exit="exit"
            className="absolute left-1/2 top-1/2 z-20 grid size-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-accent-100/30 bg-gradient-to-b from-accent-200/25 to-accent-700/30 text-accent-50 shadow-[0_0_40px_-6px_color-mix(in_srgb,var(--color-accent-400)_75%,transparent),inset_0_1px_0_color-mix(in_srgb,var(--color-white)_35%,transparent)] backdrop-blur-md transition hover:scale-105"
          >
            <Play className="ml-1 size-7 fill-current" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Phong xem chung: trang thai dong bo (goc tren trai) */}
      {partyInfo && status !== "error" && (
        partyInfo.needTap ? (
          <button type="button" onClick={partyTap} data-testid="party-tap"
            className="absolute inset-0 z-30 grid place-items-center bg-black/55 backdrop-blur-sm"
          >
            <span className="inline-flex items-center gap-2 rounded-full border border-accent-200/40 bg-accent-300/15 px-5 py-2.5 text-sm text-accent-50 shadow-[0_0_30px_-6px_color-mix(in_srgb,var(--color-accent-400)_80%,transparent)]">
              <Users className="size-4" /> {partyInfo.text}
            </span>
          </button>
        ) : (
          <span data-testid="party-status"
            className={`pointer-events-none absolute left-3 top-3 z-30 inline-flex max-w-[70%] items-center gap-1.5 truncate rounded-full border px-3 py-1 text-xs backdrop-blur-md ${partyInfo.tone === "warn"
              ? "border-rose-300/30 bg-rose-950/60 text-rose-100"
              : "border-accent-200/30 bg-black/60 text-accent-100 shadow-[0_0_16px_-6px_color-mix(in_srgb,var(--color-accent-400)_80%,transparent)]"}`}
          >
            <Users className="size-3.5 shrink-0" />
            <span className="truncate">{partyHost ? "Chủ phòng · " : ""}{partyInfo.text}</span>
          </span>
        )
      )}

      {blockedSound && status === "ready" && !partyInfo && (
        <button type="button" onClick={toggleMute}
          className="absolute left-3 top-3 z-30 inline-flex items-center gap-1.5 rounded-control border border-accent-200/30 bg-black/60 px-3 py-1.5 text-xs text-accent-100 backdrop-blur-md hover:bg-black/80"
        >
          <Volume2 className="size-3.5" /> Bật tiếng
        </button>
      )}

      {/* Nhan do phan giai: goc duoi phai (nhich len khi thanh dieu khien hien) */}
      {badge && status !== "error" && (
        <span
          data-testid="resolution-badge"
          className={`pointer-events-none absolute right-3 z-30 rounded-md border px-2 py-0.5 font-mono text-xs font-semibold tracking-[0.12em] backdrop-blur-md transition-all duration-300 ${controlsShown ? "bottom-[4.75rem]" : "bottom-3"} ${hd
            ? "border-accent-200/40 bg-accent-300/15 text-accent-100 shadow-[0_0_14px_-3px_color-mix(in_srgb,var(--color-accent-400)_80%,transparent)]"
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
            <div className="mb-1 flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em] text-rose-300">
              <span className="size-1.5 animate-pulse rounded-full bg-rose-400 shadow-[0_0_8px_color-mix(in_srgb,var(--color-rose-400)_90%,transparent)]" /> Trực tiếp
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
              <span className="ml-1 whitespace-nowrap font-mono text-xs tabular-nums text-stone-300">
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
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-accent-100/90 hover:bg-accent-300/10"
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
                          capped && l.index > cap ? (
                            <a key={l.index} href="/pricing" role="menuitem" data-testid="locked-level"
                              className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-stone-500 hover:bg-accent-300/[0.06] hover:text-accent-100"
                            >
                              <span className="truncate">{l.label}</span>
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-accent-200/30 px-1.5 py-0.5 font-mono text-xs tracking-[0.15em] text-accent-200">
                                <Lock className="size-2.5" /> VIP
                              </span>
                            </a>
                          ) : (
                            <MenuItem key={l.index} checked={level === l.index} onClick={() => chooseLevel(l.index)}>
                              {l.label}{l.bitrate ? <span className="ml-2 text-xs text-stone-500">{(l.bitrate / 1e6).toFixed(1)} Mbps</span> : null}
                            </MenuItem>
                          )
                        ))}
                        {capped && <p className="px-3 pb-1 pt-1.5 text-xs leading-snug text-stone-500">Gói miễn phí tối đa 720p · VIP mở khoá 1080p / 4K.</p>}
                      </Menu>
                    )}
                  </AnimatePresence>
                </div>
              )}

              {pipSupported && (
                <CtrlButton label={premium ? "Picture-in-Picture (p)" : "Picture-in-Picture – dành cho VIP"} onClick={togglePip} active={pip}
                  aria-disabled={!premium} data-testid="pip-button"
                >
                  <span className="relative">
                    <PictureInPicture2 className={`size-5 ${premium ? "" : "opacity-45"}`} />
                    {!premium && <Lock className="absolute -bottom-1 -right-1.5 size-3 text-accent-200" />}
                  </span>
                </CtrlButton>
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
            className={`absolute left-1/2 top-3 z-40 max-w-[90%] -translate-x-1/2 truncate rounded-full border px-3 py-1.5 text-xs backdrop-blur-md ${subNote.ok ? "border-emerald-300/25 bg-emerald-950/70 text-emerald-100" : "border-rose-300/25 bg-rose-950/70 text-rose-100"}`}
          >
            {subNote.text}<span className="sr-only"> (bấm để ẩn)</span>
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {resumed && status === "ready" && (
          <motion.div key="resume" variants={fadeVariants} initial="hidden" animate="show" exit="exit" role="status"
            className="absolute bottom-20 left-3 z-40 flex max-w-[90%] items-center gap-2 rounded-full border border-white/15 bg-black/70 py-1 pl-3 pr-1 text-xs text-stone-200 backdrop-blur-md"
          >
            <span className="truncate">Xem tiếp từ {formatTime(resumed.t)}</span>
            <button type="button" onClick={() => { const v = videoRef.current; if (v) v.currentTime = 0; clearProgress(resumeKey); setResumed(null); }}
              className="min-h-8 shrink-0 rounded-full border border-white/15 px-2.5 font-medium text-accent-200 hover:bg-white/10"
            >
              Xem từ đầu
            </button>
          </motion.div>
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
 *
 * Phan quyen (`userRole`: guest | user | vip | admin):
 *   - guest / user: HLS toi da 720p (cac muc cao hon bi khoa), tat Picture-in-Picture.
 *   - vip / admin : mo khoa moi do phan giai (1080p / 4K) + PiP.
 * Phong xem chung (`party`: { room, host, linkId }): host day vi tri phat, nguoi xem tu dong bo (chi <video>).
 * Nguon du phong (`fallbacks`): nguon chinh loi (timeout 15 giay / loi mang / loi giai ma) -> tu chuyen sang nguon ke tiep.
 * Xem tiep (`resumeKey`): nho vi tri phat trong localStorage, mo lai tu tua toi cho dang xem.
 * @param {{ url: string, title?: string, poster?: string, subtitles?: {url:string,label?:string,lang?:string}[],
 *           fallbacks?: string[], resumeKey?: string, onSourceChange?: (url: string, index: number) => void,
 *           autoPlay?: boolean, onEnded?: () => void, className?: string, userRole?: string,
 *           party?: { room: string, host: boolean, linkId?: string } | null,
 *           onPartyLink?: (linkId: string) => void, onPartyEnd?: (message?: string) => void }} props
 */
export default function UniversalPlayer({
  url, title = "", poster, subtitles = [], autoPlay = true, onEnded, className = "",
  userRole = "guest", party = null, onPartyLink, onPartyEnd, fallbacks, resumeKey, onSourceChange,
}) {
  // Danh sach nguon: chinh + du phong (bo trung / rong). Doi `url` -> quay ve nguon chinh.
  const fallbackKey = JSON.stringify(fallbacks || []);
  const sources = useMemo(
    () => [...new Set([url, ...JSON.parse(fallbackKey)].filter((u) => typeof u === "string" && u.trim()))],
    [url, fallbackKey],
  );
  const [pick, setPick] = useState({ url, index: 0 });
  const index = pick.url === url ? Math.min(pick.index, Math.max(0, sources.length - 1)) : 0;
  const activeUrl = sources[index] || url;
  const sourceChangeRef = useRef(onSourceChange);
  sourceChangeRef.current = onSourceChange;
  const onFatal = useCallback(() => {
    if (index >= sources.length - 1) return false;
    setPick({ url, index: index + 1 });
    sourceChangeRef.current?.(sources[index + 1], index + 1);
    return true;
  }, [index, sources, url]);

  const info = useMemo(() => analyzeUrl(activeUrl), [activeUrl]);
  const premium = isPremiumRole(userRole);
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
          <Play className="mx-auto size-8 text-stone-500" />
          <p className="mt-3 text-sm text-stone-500">Chưa có nguồn phát.</p>
        </div>
      </div>
    );
  } else if (info.type === "unsupported") {
    body = (
      <div className={`${FRAME} ${className}`}>
        <GlassNotice tone="notice" title="Định dạng không hỗ trợ" message={info.reason} src={/^https:/.test(url || "") ? url : ""}>
          <p className="relative mt-3 font-mono text-xs uppercase tracking-[0.2em] text-stone-500">YouTube · Google Drive · .m3u8 · .mp4 · .webm · .mkv</p>
        </GlassNotice>
      </div>
    );
  } else if (info.type === "youtube" || info.type === "drive") {
    body = <EmbedPlayer info={info} title={title} className={className} premium={premium} />;
  } else {
    body = (
      <NativePlayer key={resetKey} info={info} title={title} poster={poster} subtitles={subtitles} autoPlay={autoPlay} onEnded={onEnded}
        onFatal={onFatal} resumeKey={resumeKey}
        className={className} premium={premium} party={party} onPartyLink={onPartyLink} onPartyEnd={onPartyEnd}
      />
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <PlayerErrorBoundary url={activeUrl} className={className} onReset={() => setResetKey((k) => k + 1)}>
        {body}
      </PlayerErrorBoundary>
      {index > 0 && (
        <p role="status" className="mt-2 flex items-center gap-2 text-xs text-accent-200/80">
          <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
          Nguồn chính lỗi – đã tự chuyển sang nguồn dự phòng {index}/{sources.length - 1}.
          <button type="button" onClick={() => { setPick({ url, index: 0 }); setResetKey((k) => k + 1); }} className="underline decoration-dotted underline-offset-2 hover:text-accent-100">
            Thử lại nguồn chính
          </button>
        </p>
      )}
    </MotionConfig>
  );
}
