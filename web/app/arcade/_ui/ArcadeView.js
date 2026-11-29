"use client";

// Tram Game (VIP): nguoi choi chon ROM tren may -> iframe sandbox /arcade/play (origin rieng "null")
// moi duoc gan vao trang (lazy) -> iframe tu nap EmulatorJS tu CDN -> nhan ROM qua postMessage.
// Truoc khi bam "Choi", trang KHONG tai bat ky byte EmulatorJS nao.
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, FileUp, Gamepad2, Keyboard, Loader2, Maximize2, Play, RotateCcw, ShieldCheck } from "lucide-react";
import { GLASS_SURFACE, GlassLayers } from "../../_components/GlassPanel";
import { ARCADE_ACCEPT, ARCADE_MAX_BYTES, ARCADE_MSG, ARCADE_SYSTEMS, guessCore } from "@/lib/arcade";

const fmtSize = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

function Panel({ className = "", children }) {
  return (
    <div className={`${GLASS_SURFACE} rounded-3xl ${className}`}>
      <GlassLayers />
      <div className="relative z-10">{children}</div>
    </div>
  );
}

/** Ban xem truoc (bi lam mo) tren man hinh khoa. Thuan - khong state. */
export function ArcadeTeaser() {
  return (
    <div className="grid gap-4 p-1 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="relative grid aspect-[4/3] place-items-center overflow-hidden rounded-3xl border border-white/10 bg-[radial-gradient(ellipse_at_center,#2a1d3a,#050406_70%)]">
        <div className="grid grid-cols-8 gap-1 opacity-70">
          {Array.from({ length: 48 }, (_, i) => (
            <span key={i} className={`size-5 rounded-sm ${i % 7 === 0 ? "bg-amber-300/70" : i % 5 === 0 ? "bg-rose-400/60" : i % 3 === 0 ? "bg-violet-400/50" : "bg-white/10"}`} />
          ))}
        </div>
        <Gamepad2 className="absolute bottom-6 right-6 size-10 text-amber-200/60" />
      </div>
      <div className="space-y-2">
        {ARCADE_SYSTEMS.slice(0, 7).map((s) => (
          <div key={s.core} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-stone-300">{s.label}</div>
        ))}
      </div>
    </div>
  );
}

export default function ArcadeView() {
  const [file, setFile] = useState(null);
  const [core, setCore] = useState("");
  const [session, setSession] = useState(null); // { id, file, core } khi dang choi
  const [phase, setPhase] = useState("idle"); // idle | loading | playing | error
  const [error, setError] = useState("");
  const frameRef = useRef(null);
  const inputRef = useRef(null);

  function pick(f) {
    setError("");
    if (!f) return;
    if (f.size > ARCADE_MAX_BYTES) {
      setFile(null);
      setError(`File quá lớn (${fmtSize(f.size)}) – tối đa ${fmtSize(ARCADE_MAX_BYTES)}.`);
      return;
    }
    setFile(f);
    setCore(guessCore(f.name) || "");
  }

  function start() {
    if (!file || !core) return;
    setError("");
    setPhase("loading");
    setSession({ id: Date.now(), file, core });
  }

  const stop = useCallback(() => {
    setSession(null);
    setPhase("idle");
  }, []);

  // Giao tiep voi iframe sandbox: chi nhan tin tu chinh iframe do (origin "null")
  useEffect(() => {
    if (!session) return undefined;
    let sent = false;
    async function onMessage(e) {
      const frame = frameRef.current;
      if (!frame || e.source !== frame.contentWindow || e.origin !== "null") return;
      const d = e.data || {};
      if (d.type === ARCADE_MSG.ready && !sent) {
        sent = true;
        try {
          const buffer = await session.file.arrayBuffer();
          frame.contentWindow?.postMessage({ type: ARCADE_MSG.rom, buffer, core: session.core, name: session.file.name }, "*", [buffer]);
        } catch {
          setPhase("error");
          setError("Không đọc được file ROM.");
        }
      } else if (d.type === ARCADE_MSG.started) {
        setPhase("playing");
        frame.focus();
      } else if (d.type === ARCADE_MSG.error) {
        setPhase("error");
        setError(String(d.message || "Trình giả lập gặp lỗi.").slice(0, 200));
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [session]);

  const fullscreen = () => frameRef.current?.requestFullscreen?.().catch(() => {});
  const system = ARCADE_SYSTEMS.find((s) => s.core === (session?.core || core));

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="relative overflow-hidden rounded-3xl border border-[var(--glass-border)] bg-black shadow-[0_40px_90px_-30px_rgba(0,0,0,0.95),0_0_60px_-30px_var(--glow-color)]">
        <div className="relative aspect-[4/3] w-full" data-testid="arcade-stage">
          {session ? (
            <iframe
              key={session.id}
              ref={frameRef}
              src="/arcade/play"
              title={`Trạm Game – ${session.file.name}`}
              sandbox="allow-scripts allow-pointer-lock allow-downloads"
              allow="fullscreen; gamepad; autoplay; screen-wake-lock"
              referrerPolicy="no-referrer"
              data-testid="arcade-frame"
              className="absolute inset-0 size-full border-0"
            />
          ) : (
            <button type="button" onClick={() => inputRef.current?.click()}
              className="absolute inset-0 grid place-items-center bg-[radial-gradient(ellipse_at_center,#1d1526,#050406_72%)] text-center transition hover:bg-[radial-gradient(ellipse_at_center,#271c33,#050406_72%)]"
            >
              <span>
                <Gamepad2 className="mx-auto size-14 text-amber-200/70" strokeWidth={1.2} />
                <span className="mt-4 block font-serif text-2xl text-stone-100">Chọn ROM để bắt đầu</span>
                <span className="mt-1 block text-sm text-stone-500">Trình giả lập chỉ được tải khi bạn bấm Chơi.</span>
              </span>
            </button>
          )}
          {session && phase === "loading" && (
            <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/70 px-3 py-1.5 text-xs text-stone-300 backdrop-blur">
                <Loader2 className="size-3.5 animate-spin" /> Đang tải trình giả lập {system?.label}…
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="space-y-4">
        <Panel className="p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-amber-200/80">Băng game</p>
          <input ref={inputRef} type="file" accept={ARCADE_ACCEPT} className="sr-only" data-testid="arcade-file"
            onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }}
          />
          <button type="button" onClick={() => inputRef.current?.click()} disabled={Boolean(session)}
            className="mt-3 flex w-full items-center gap-3 rounded-2xl border border-dashed border-white/15 bg-white/[0.03] px-4 py-3 text-left transition hover:border-amber-200/40 disabled:opacity-50"
          >
            <FileUp className="size-5 shrink-0 text-amber-200" />
            <span className="min-w-0">
              <span className="block truncate text-sm text-stone-100">{file ? file.name : "Mở file ROM…"}</span>
              <span className="block text-xs text-stone-500">{file ? fmtSize(file.size) : `.nes .sfc .gb .gba .nds .md .zip … (≤ ${fmtSize(ARCADE_MAX_BYTES)})`}</span>
            </span>
          </button>

          {file && (
            <label className="mt-3 block">
              <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-stone-500">Hệ máy</span>
              <select value={core} onChange={(e) => setCore(e.target.value)} disabled={Boolean(session)} data-testid="arcade-core"
                className="mt-1 w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-sm text-stone-100 outline-none focus:border-amber-200/40"
              >
                <option value="">— Chọn hệ máy —</option>
                {ARCADE_SYSTEMS.map((s) => <option key={s.core} value={s.core}>{s.label}</option>)}
              </select>
            </label>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            {session ? (
              <>
                <button type="button" onClick={fullscreen} disabled={phase !== "playing"}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-4 py-2 text-sm text-stone-200 transition hover:border-white/20 disabled:opacity-40"
                >
                  <Maximize2 className="size-4" /> Toàn màn hình
                </button>
                <button type="button" onClick={stop} data-testid="arcade-stop"
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-4 py-2 text-sm text-stone-300 transition hover:border-rose-300/30 hover:text-rose-100"
                >
                  <RotateCcw className="size-4" /> Đổi game
                </button>
              </>
            ) : (
              <button type="button" onClick={start} disabled={!file || !core} data-testid="arcade-play"
                className="inline-flex items-center gap-2 rounded-full border border-amber-100/40 bg-gradient-to-b from-[#f0d290] to-[#a57a2c] px-5 py-2.5 text-sm font-semibold text-[#1c1305] shadow-[0_0_24px_-6px_rgba(212,166,74,0.9)] transition disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Play className="size-4 fill-current" /> Chơi
              </button>
            )}
          </div>
          {error && (
            <p role="alert" data-testid="arcade-error" className="mt-3 flex items-start gap-2 text-sm text-rose-300">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />{error}
            </p>
          )}
          {phase === "playing" && <p data-testid="arcade-status" className="mt-3 text-xs text-emerald-300">Đang chơi · {system?.label}</p>}
        </Panel>

        <Panel className="space-y-3 p-5 text-sm text-stone-400">
          <p className="flex items-start gap-2"><Keyboard className="mt-0.5 size-4 shrink-0 text-stone-500" />Phím mặc định: mũi tên di chuyển, Z / X / A / S là nút bấm, Enter = Start, Shift = Select. Đổi phím trong menu của trình giả lập; tay cầm USB / Bluetooth tự nhận.</p>
          <p className="flex items-start gap-2"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-stone-500" />ROM chạy ngay trên máy bạn và không được tải lên máy chủ. Hãy chỉ dùng game bạn sở hữu bản quyền hoặc homebrew.</p>
        </Panel>
      </div>
    </div>
  );
}
