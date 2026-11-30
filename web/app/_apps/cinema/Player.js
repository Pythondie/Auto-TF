"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Loader2, Shuffle, Volume2 } from "lucide-react";
import { healthOf, markHealth, sourceKind } from "../../_lib/health";
import { parseMedia, tiktokEmbed, youtubeEmbed } from "../../_lib/media";
import { fadeVariants } from "../../_components/motion";

const START_TIMEOUT = 12_000; // khong hinh trong 12s -> coi la treo, chuyen nguon
const STALL_TIMEOUT = 6_000; // dang phat ma dung hinh (buffer can) qua 6s -> chuyen nguon du phong

/**
 * <video> cho file truc tiep / HLS. Trinh duyet ket noi THANG toi CDN nguon (khong qua Vercel).
 * hls.js chi tai khi can, worker tat (CSP worker-src 'self'), timeout manifest 4s.
 */
function VideoEngine({ src, kind, videoRef, onReady, onFail, onEnded, onMuted }) {
  // Callback qua ref: cha render lai KHONG lam khoi dong lai video
  const cb = useRef({});
  cb.current = { onReady, onFail, onMuted };

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;
    let hls = null;
    let cancelled = false; // da unmount / da chuyen nguon
    let readied = false;
    // Loi ca TRUOC va SAU khi da phat (luong chet giua chung) -> deu chuyen nguon du phong
    let stallTimer = null;
    const fail = (reason) => {
      if (cancelled) return;
      cancelled = true;
      clearTimeout(watchdog);
      clearTimeout(stallTimer);
      cb.current.onFail(reason);
    };
    // Treo giua chung: "waiting" ma khong co tien trien -> het STALL_TIMEOUT thi doi nguon
    const onWaiting = () => {
      if (!readied || video.paused) return;
      clearTimeout(stallTimer);
      stallTimer = setTimeout(() => fail("luồng bị treo quá 6 giây"), STALL_TIMEOUT);
    };
    const onProgress = () => clearTimeout(stallTimer);
    const ready = () => {
      if (cancelled || readied) return;
      readied = true;
      clearTimeout(watchdog);
      cb.current.onReady();
    };
    const watchdog = setTimeout(() => fail("không phản hồi sau 12 giây"), START_TIMEOUT);

    const start = () => {
      video.play().catch((err) => {
        if (err?.name === "NotAllowedError") {
          // Trinh duyet chan tu phat co tieng -> phat tat tieng, hien nut bat tieng
          video.muted = true;
          cb.current.onMuted(true);
          video.play().catch(() => {});
        }
      });
    };
    video.addEventListener("loadeddata", ready);
    video.addEventListener("playing", ready);
    video.addEventListener("waiting", onWaiting);
    video.addEventListener("playing", onProgress);
    video.addEventListener("timeupdate", onProgress);
    video.addEventListener("pause", onProgress);

    const onError = () => fail("không phát được (định dạng / CORS / link hỏng)");
    video.addEventListener("error", onError);
    // Uu tien hls.js (MSE) de kiem soat timeout / loi chi tiet; trinh duyet khong co MSE (iOS cu) -> HLS goc
    const hasMse = typeof window !== "undefined" && Boolean(window.MediaSource || window.ManagedMediaSource);
    if (kind === "file" || (!hasMse && video.canPlayType("application/vnd.apple.mpegurl"))) {
      video.src = src;
      start();
    } else {
      import("hls.js").then(({ default: Hls }) => {
        if (cancelled) return;
        if (!Hls.isSupported()) return fail("trình duyệt không hỗ trợ HLS");
        hls = new Hls({
          enableWorker: false,
          manifestLoadingTimeOut: 4000,
          manifestLoadingMaxRetry: 1,
          levelLoadingTimeOut: 8000,
          fragLoadingTimeOut: 15000,
        });
        hls.on(Hls.Events.ERROR, (_e, data) => { if (data.fatal) fail(data.details || data.type); });
        hls.on(Hls.Events.MANIFEST_PARSED, start);
        hls.loadSource(src);
        hls.attachMedia(video);
      }).catch(() => fail("không tải được bộ phát HLS"));
    }

    return () => {
      cancelled = true;
      clearTimeout(watchdog);
      clearTimeout(stallTimer);
      video.removeEventListener("waiting", onWaiting);
      video.removeEventListener("playing", onProgress);
      video.removeEventListener("timeupdate", onProgress);
      video.removeEventListener("pause", onProgress);
      video.removeEventListener("loadeddata", ready);
      video.removeEventListener("playing", ready);
      video.removeEventListener("error", onError);
      hls?.destroy();
      video.removeAttribute("src");
      video.load();
    };
  }, [src, kind, videoRef]);

  // Kenh truyen hinh truc tiep (IPTV): nguon khong kem phu de -> khong co <track>
  // eslint-disable-next-line jsx-a11y/media-has-caption
  return <video ref={videoRef} controls playsInline onEnded={onEnded} className="h-full w-full bg-black object-contain" />;
}

/**
 * Trinh phat NHIEU NGUON: thu nguon dau tien chua bi danh dau chet; loi / treo -> tu chuyen nguon du phong.
 * Het nguon -> onDead() de Cinema bao "ngoai tuyen" va (tuy chon) chuyen kenh khac. Khong bao gio treo.
 * @param {{ item: { key: string, title: string, sources: string[] } }} props
 */
export default function Player({ item, videoRef, onDead, onEnded }) {
  const [idx, setIdx] = useState(0);
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [muted, setMuted] = useState(false);
  const idxRef = useRef(0);

  useEffect(() => {
    const first = item.sources.findIndex((s) => healthOf(s)?.state !== "dead");
    idxRef.current = first < 0 ? 0 : first;
    setIdx(idxRef.current);
    setNote("");
    setLoading(true);
    setMuted(false);
  }, [item.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const src = item.sources[idx];
  const kind = sourceKind(src);
  const total = item.sources.length;

  const onReady = useCallback(() => {
    markHealth(src, "ok");
    setLoading(false);
    setNote((n) => (n ? `Đang phát nguồn dự phòng ${idxRef.current + 1}/${total}` : ""));
  }, [src, total]);

  const onFail = useCallback((reason) => {
    markHealth(src, "dead", reason);
    const next = idxRef.current + 1;
    if (next < total) {
      idxRef.current = next;
      setNote(`Nguồn ${next}/${total} lỗi (${reason}) → chuyển nguồn dự phòng ${next + 1}/${total}`);
      setIdx(next);
      setLoading(true);
    } else {
      setLoading(false);
      setNote("");
      onDead?.(reason);
    }
  }, [src, total, onDead]);

  // Nguon http: CSP (media-src / connect-src https:) va mixed content chan -> bo qua ngay, khong cho.
  // Rieng YouTube / TikTok http luon duoc doi sang embed https nen khong bi anh huong.
  const blockedHttp = Boolean(src?.startsWith("http:")) && kind !== "youtube" && kind !== "tiktok";
  const failRef = useRef(onFail);
  failRef.current = onFail;
  useEffect(() => {
    if (blockedHttp) failRef.current("luồng http không an toàn – bị chặn");
  }, [blockedHttp, src]);

  let screen = null;
  if (!src || blockedHttp) screen = null;
  else if (kind === "youtube") {
    const m = parseMedia(src);
    screen = (
      <iframe
        key={src}
        src={youtubeEmbed(m.id, { start: m.start })}
        title={item.title}
        onLoad={() => { setLoading(false); markHealth(src, "ok"); }}
        className="h-full w-full"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
    );
  } else if (kind === "tiktok") {
    const m = parseMedia(src);
    screen = (
      <iframe
        key={src}
        src={tiktokEmbed(m.id)}
        title={item.title}
        onLoad={() => setLoading(false)}
        className="h-full w-full"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
    );
  } else {
    screen = (
      <VideoEngine
        key={src}
        src={src}
        kind={kind}
        videoRef={videoRef}
        onReady={onReady}
        onFail={onFail}
        onEnded={onEnded}
        onMuted={setMuted}
      />
    );
  }

  return (
    <div className="relative h-full w-full bg-black">
      {screen}
      {loading && src && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <span className="flex items-center gap-2 rounded-full border border-white/10 bg-black/60 px-3 py-1.5 text-xs text-stone-300 backdrop-blur-md">
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            Đang kết nối{total > 1 ? ` · nguồn ${idx + 1}/${total}` : ""}…
          </span>
        </div>
      )}
      <AnimatePresence>
        {note && (
          <motion.p
            key={note}
            variants={fadeVariants}
            initial="hidden"
            animate="show"
            exit="exit"
            role="status"
            className="pointer-events-none absolute inset-x-3 top-3 flex items-center gap-1.5 rounded-xl border border-accent-400/25 bg-black/70 px-3 py-1.5 text-xs text-accent-300 backdrop-blur-md"
          >
            <Shuffle className="size-3 shrink-0" aria-hidden="true" /> {note}
          </motion.p>
        )}
      </AnimatePresence>
      {muted && (
        <button
          type="button"
          onClick={() => { if (videoRef.current) { videoRef.current.muted = false; videoRef.current.play().catch(() => {}); } setMuted(false); }}
          className="absolute bottom-14 left-3 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/70 px-3 py-1.5 text-xs text-stone-100 backdrop-blur-md hover:bg-black/90"
        >
          <Volume2 className="size-3.5" aria-hidden="true" /> Bật tiếng
        </button>
      )}
    </div>
  );
}
