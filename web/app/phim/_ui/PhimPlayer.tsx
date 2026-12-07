"use client";

// Trinh phat module Phim: CHI nhung <iframe> trinh phat cong khai cua nguon (khong tai / proxy video).
//  - Chip server phia tren player, chip tap phia duoi (wrap, cao >= 40px, tap dang xem noi bat).
//  - Lop "Dang tai player..." -> an sau onLoad + 1,2 giay.
//  - 8 giay khong tuong tac voi player -> thanh goi y doi server / tap (nguon chet van hien trang loi ben trong iframe).
//  - Khong co server -> "Nguon dang bao tri", tuyet doi khong render iframe rong.
//  - Server / tap dang chon giu tren URL (?sv=&ep=) bang replaceState -> tai lai trang van dung tap.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Loader2, RotateCw, Wrench } from "lucide-react";
import type { PhimServer } from "@/lib/phim/types";

export const LOAD_HIDE_MS = 1200;
export const HINT_MS = 8000;

const CHIP = "inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl border px-3 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-black";
const CHIP_IDLE = "border-white/10 bg-white/[0.04] text-stone-200 hover:border-white/25 hover:bg-white/[0.08]";
const CHIP_ON = "border-accent-200/60 bg-accent-300/25 font-semibold text-accent-50 shadow-[0_0_18px_-6px_var(--glow-color)]";

const clampIdx = (raw: string | null, len: number): number => {
  const n = raw && /^\d{1,3}$/.test(raw) ? Number(raw) - 1 : 0;
  return n >= 0 && n < len ? n : 0;
};

export default function PhimPlayer({ servers, title }: { servers: PhimServer[]; title: string }) {
  const sp = useSearchParams();
  const [sv, setSv] = useState(() => clampIdx(sp.get("sv"), servers.length));
  const server = servers[sv];
  const [ep, setEp] = useState(() => clampIdx(sp.get("ep"), servers[clampIdx(sp.get("sv"), servers.length)]?.episodes.length ?? 0));
  const episode = server?.episodes[ep] ?? server?.episodes[0];
  const [reload, setReload] = useState(0);
  // iframe chi gan SAU hydrate: iframe co san trong HTML tai xong truoc khi React gan onLoad -> lop "Dang tai" ket mai
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const [loaded, setLoaded] = useState(false); // onLoad + 1,2s
  const [hint, setHint] = useState(false); // 8s khong tuong tac
  const touched = useRef(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const loadTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const src = episode?.embedUrl ?? "";

  // Moi lan doi nguon: hien lai lop tai, dem lai 8 giay
  useEffect(() => {
    if (!src || !mounted) return undefined;
    setLoaded(false);
    setHint(false);
    touched.current = false;
    const t = setTimeout(() => { if (!touched.current) setHint(true); }, HINT_MS);
    // Bam vao iframe (khac nguon) khong noi bot su kien -> nhan biet qua window blur + activeElement
    const onBlur = () => {
      if (document.activeElement === frame.current) {
        touched.current = true;
        setHint(false);
      }
    };
    window.addEventListener("blur", onBlur);
    return () => {
      clearTimeout(t);
      clearTimeout(loadTimer.current);
      window.removeEventListener("blur", onBlur);
    };
  }, [src, reload, mounted]);

  // Giu lua chon tren URL (khong tao muc lich su moi)
  useEffect(() => {
    if (!servers.length) return;
    const url = new URL(window.location.href);
    if (sv) url.searchParams.set("sv", String(sv + 1)); else url.searchParams.delete("sv");
    if (ep) url.searchParams.set("ep", String(ep + 1)); else url.searchParams.delete("ep");
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, "", url);
  }, [sv, ep, servers.length]);

  const onLoad = () => {
    clearTimeout(loadTimer.current);
    loadTimer.current = setTimeout(() => setLoaded(true), LOAD_HIDE_MS);
  };
  const pickServer = (i: number) => {
    setSv(i);
    setEp((cur) => (cur < servers[i].episodes.length ? cur : 0));
  };

  if (!server || !episode) {
    return (
      <div role="status" className="flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-2xl border border-white/10 bg-black px-6 text-center">
        <Wrench className="size-8 text-stone-400" strokeWidth={1.5} aria-hidden="true" />
        <p className="font-display text-xl text-stone-100">Nguồn đang bảo trì, thử lại sau</p>
        <Link href="/phim" className={`${CHIP} ${CHIP_IDLE}`}>Xem phim khác</Link>
      </div>
    );
  }

  const otherServers = servers.map((s, i) => ({ s, i })).filter(({ i }) => i !== sv);
  const nextEp = ep + 1 < server.episodes.length ? ep + 1 : null;

  return (
    <div className="min-w-0">
      {servers.length > 1 && (
        <div role="group" aria-label="Chọn server" className="mb-3 flex flex-wrap gap-2">
          {servers.map((s, i) => (
            <button key={s.name} type="button" aria-pressed={i === sv} onClick={() => pickServer(i)} className={`${CHIP} ${i === sv ? CHIP_ON : CHIP_IDLE}`}>
              {s.name}
            </button>
          ))}
        </div>
      )}

      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-black">
        {mounted ? (
          <iframe
            ref={frame}
            key={`${src}#${reload}`}
            src={src}
            title={server.episodes.length > 1 ? `${title} – ${episode.name}` : title}
            onLoad={onLoad}
            allowFullScreen
            allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
            referrerPolicy="origin"
            loading="lazy"
            className="block aspect-video w-full bg-black"
          />
        ) : <div className="aspect-video w-full bg-black" />}
        {!loaded && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black text-stone-200" role="status">
            <Loader2 className="size-8 animate-spin text-accent-200" aria-hidden="true" />
            <span className="text-sm">Đang tải player...</span>
          </div>
        )}
      </div>

      {hint && (
        <div role="status" className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl border border-accent-200/25 bg-accent-300/10 p-3">
          <p className="mr-auto min-w-0 text-sm text-stone-100">Nếu phim không phát được, thử server khác →</p>
          {otherServers.map(({ s, i }) => (
            <button key={s.name} type="button" onClick={() => pickServer(i)} className={`${CHIP} ${CHIP_IDLE}`}>
              {s.name} <ArrowRight className="ml-1 size-4" aria-hidden="true" />
            </button>
          ))}
          {nextEp !== null && (
            <button type="button" onClick={() => setEp(nextEp)} className={`${CHIP} ${CHIP_IDLE}`}>{server.episodes[nextEp].name}</button>
          )}
          <button type="button" onClick={() => setReload((n) => n + 1)} className={`${CHIP} ${CHIP_IDLE}`}>
            <RotateCw className="mr-1.5 size-4" aria-hidden="true" /> Tải lại
          </button>
          <button type="button" onClick={() => { touched.current = true; setHint(false); }} className={`${CHIP} border-transparent text-stone-300 hover:text-stone-100`}>Ẩn</button>
        </div>
      )}

      {server.episodes.length > 1 && (
        <div className="mt-4">
          <h2 className="mb-2 text-sm font-semibold text-stone-200">Danh sách tập</h2>
          <div role="group" aria-label="Chọn tập" className="flex flex-wrap gap-2">
            {server.episodes.map((e, i) => (
              <button key={e.id} type="button" aria-pressed={i === ep} aria-current={i === ep ? "true" : undefined} onClick={() => setEp(i)} className={`${CHIP} ${i === ep ? CHIP_ON : CHIP_IDLE}`}>
                {e.name}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
