"use client";

// Tram Game (VIP): nguoi choi chon ROM tren may -> iframe sandbox /arcade/play (origin rieng "null")
// moi duoc gan vao trang (lazy) -> iframe tu nap EmulatorJS tu CDN -> nhan ROM qua postMessage.
// Truoc khi bam "Choi", trang KHONG tai bat ky byte EmulatorJS nao.
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, FileUp, Gamepad2, Keyboard, Loader2, Maximize2, MousePointerClick, Play, RotateCcw, ShieldCheck } from "lucide-react";
import { GLASS_SURFACE, GlassLayers } from "../../_components/GlassPanel";
import { ARCADE_ACCEPT, ARCADE_MAX_BYTES, ARCADE_MSG, ARCADE_SYSTEMS, ROM_HEADER_BYTES, guessCore, systemOf, validateRom } from "@/lib/arcade";
import VirtualPad from "./VirtualPad";
import Button from "../../_ui/Button";
import { ErrorState } from "../../_ui/States";

// Phim khong chuyen vao game khi nguoi dung dang thao tac o dieu khien cua trang
const INTERACTIVE = "input, select, textarea, button, a[href], [contenteditable=''], [contenteditable='true']";
// Phim game (mui ten, Space, Enter...) - chan cuon trang khi da chuyen vao game
const SCROLL_KEYS = new Set([" ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter", "Tab"]);

const fmtSize = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** Thiet bi cam ung / man hinh hep -> bat tay cam ao (UA di dong, iPadOS, con tro tho hoac < 768px). */
function detectTouch() {
  if (typeof window === "undefined") return false;
  const ua = navigator.userAgent || "";
  const mobileUa = /Android|iPhone|iPad|iPod|Mobile|Silk|Kindle|Opera Mini|IEMobile/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const mq = (q) => window.matchMedia?.(q).matches;
  return mobileUa || Boolean(mq("(pointer: coarse)") && mq("(max-width: 1024px)")) || Boolean(mq("(max-width: 767px)"));
}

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
      <div className="relative grid aspect-[4/3] place-items-center overflow-hidden rounded-3xl border border-white/10 bg-[radial-gradient(ellipse_at_center,var(--color-ink-700),var(--color-ink-950)_70%)]">
        <div className="grid grid-cols-8 gap-1 opacity-70">
          {Array.from({ length: 48 }, (_, i) => (
            <span key={i} className={`size-5 rounded-sm ${i % 7 === 0 ? "bg-accent-300/70" : i % 5 === 0 ? "bg-rose-400/60" : i % 3 === 0 ? "bg-violet-400/50" : "bg-white/10"}`} />
          ))}
        </div>
        <Gamepad2 className="absolute bottom-6 right-6 size-10 text-accent-200/60" />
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
  const [romError, setRomError] = useState(""); //  loi header ROM (kiem tra truoc khi tai trinh gia lap)
  const [session, setSession] = useState(null); //  { id, file, core } khi dang choi
  const [phase, setPhase] = useState("idle"); //    idle | loading | playing | error
  const [error, setError] = useState("");
  const [focused, setFocused] = useState(true); //  khung game co dang nhan ban phim truc tiep khong
  const [touch, setTouch] = useState(false);
  const [padPref, setPadPref] = useState(null); //  null = tu dong theo thiet bi
  const frameRef = useRef(null);
  const stageRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const update = () => setTouch(detectTouch());
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  // Kiem tra header ROM ngay khi chon file / doi he may (doc vai tram byte dau, khong tai ca file)
  useEffect(() => {
    if (!file || !core) {
      setRomError("");
      return undefined;
    }
    let alive = true;
    file.slice(0, ROM_HEADER_BYTES).arrayBuffer()
      .then((buf) => { if (alive) setRomError(validateRom(core, new Uint8Array(buf), file.name, file.size) || ""); })
      .catch(() => { if (alive) setRomError("Không đọc được file ROM."); });
    return () => { alive = false; };
  }, [file, core]);

  function pick(f) {
    setError("");
    setPhase("idle");
    if (!f) return;
    if (f.size > ARCADE_MAX_BYTES) {
      setFile(null);
      setError(`File quá lớn (${fmtSize(f.size)}) – tối đa ${fmtSize(ARCADE_MAX_BYTES)}.`);
      return;
    }
    setFile(f);
    setCore(guessCore(f.name) || "");
  }

  async function start() {
    if (!file || !core) return;
    setError("");
    // Kiem tra lai ngay truoc khi choi (khong phu thuoc thu tu effect)
    let bad = "";
    try {
      bad = validateRom(core, new Uint8Array(await file.slice(0, ROM_HEADER_BYTES).arrayBuffer()), file.name, file.size) || "";
    } catch {
      bad = "Không đọc được file ROM.";
    }
    if (bad) {
      setRomError(bad);
      return;
    }
    setFocused(true);
    setPhase("loading");
    setSession({ id: Date.now(), file, core });
  }

  const stop = useCallback(() => {
    setSession(null);
    setPhase("idle");
    setError("");
  }, []);

  const system = systemOf(session?.core || core);
  const padOn = Boolean(system?.pad) && (padPref ?? touch);
  const playing = Boolean(session) && phase === "playing";

  const send = useCallback((msg) => frameRef.current?.contentWindow?.postMessage(msg, "*"), []);
  const onPadInput = useCallback((button, down) => send({ type: ARCADE_MSG.input, button, down }), [send]);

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
          frame.contentWindow?.postMessage({ type: ARCADE_MSG.rom, buffer, core: session.core, name: session.file.name, pad: padOn }, "*", [buffer]);
        } catch {
          setPhase("error");
          setError("Không đọc được file ROM.");
        }
      } else if (d.type === ARCADE_MSG.started) {
        setPhase("playing");
        // Dua focus ban phim vao khung game ngay khi game chay
        frame.focus({ preventScroll: true });
      } else if (d.type === ARCADE_MSG.focus) {
        setFocused(Boolean(d.focused));
      } else if (d.type === ARCADE_MSG.error) {
        setPhase("error");
        setError(String(d.message || "Trình giả lập gặp lỗi.").slice(0, 200));
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
    // padOn chi doc luc gui ROM (doi giua chung khong nap lai game)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  // Bao iframe an / hien tay cam mac dinh khi bat / tat tay cam ao giua chung
  useEffect(() => {
    if (playing) send({ type: ARCADE_MSG.pad, pad: padOn });
  }, [playing, padOn, send]);

  // Du phong: focus dang o trang cha (vd. vua bam nut) -> chuyen phim game vao iframe
  useEffect(() => {
    if (!playing) return undefined;
    function relay(e) {
      if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.activeElement === frameRef.current) return;
      if (e.target instanceof Element && e.target.closest(INTERACTIVE)) return;
      send({ type: ARCADE_MSG.key, keyCode: e.keyCode, down: e.type === "keydown" });
      if (SCROLL_KEYS.has(e.key)) e.preventDefault();
    }
    window.addEventListener("keydown", relay);
    window.addEventListener("keyup", relay);
    return () => {
      window.removeEventListener("keydown", relay);
      window.removeEventListener("keyup", relay);
    };
  }, [playing, send]);

  const focusGame = () => frameRef.current?.focus({ preventScroll: true });
  const fullscreen = () => stageRef.current?.requestFullscreen?.().catch(() => {});
  const shownError = error || romError;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="relative overflow-hidden rounded-3xl border border-[var(--glass-border)] bg-black shadow-[0_40px_90px_-30px_rgb(var(--shade)/0.95),0_0_60px_-30px_var(--glow-color)]">
        <div ref={stageRef} data-testid="arcade-stage"
          className={`relative w-full bg-black [&:fullscreen]:aspect-auto [&:fullscreen]:h-full ${session && padOn ? "aspect-[3/4] sm:aspect-[4/3]" : "aspect-[4/3]"}`}
        >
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
              className="absolute inset-0 grid place-items-center bg-[radial-gradient(ellipse_at_center,var(--color-ink-800),var(--color-ink-950)_72%)] text-center transition hover:bg-[radial-gradient(ellipse_at_center,var(--color-ink-700),var(--color-ink-950)_72%)]"
            >
              <span>
                <Gamepad2 className="mx-auto size-14 text-accent-200/70" strokeWidth={1.2} />
                <span className="mt-4 block font-display text-2xl text-stone-100">Chọn ROM để bắt đầu</span>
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

          {playing && padOn && <VirtualPad onInput={onPadInput} />}

          {/* Loi: thay man hinh den bang thong bao ro rang */}
          {session && phase === "error" && (
            <div data-testid="arcade-stage-error" className="absolute inset-0 z-30 grid place-items-center bg-black/70 p-6 backdrop-blur-md">
              <div className={`${GLASS_SURFACE} max-w-sm rounded-3xl p-6 text-center`}>
                <GlassLayers />
                <div className="relative z-10">
                  <ErrorState
                    compact
                    title="Cỗ máy cổ vừa khựng lại"
                    description="Trình giả lập gặp lỗi khi chạy băng game này."
                    error={error}
                    onRetry={file && core && !romError ? () => { stop(); start(); } : undefined}
                  />
                  <Button variant="ghost" size="sm" icon={FileUp} onClick={() => { stop(); inputRef.current?.click(); }}>Chọn ROM khác</Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="space-y-4">
        <Panel className="p-5">
          <p className="font-mono text-xs uppercase tracking-[0.3em] text-accent-200/80">Băng game</p>
          <input ref={inputRef} type="file" accept={ARCADE_ACCEPT} className="sr-only" data-testid="arcade-file"
            onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }}
          />
          <button type="button" onClick={() => inputRef.current?.click()} disabled={Boolean(session)}
            className="mt-3 flex w-full items-center gap-3 rounded-2xl border border-dashed border-white/15 bg-white/[0.03] px-4 py-3 text-left transition hover:border-accent-200/40 disabled:opacity-50"
          >
            <FileUp className="size-5 shrink-0 text-accent-200" />
            <span className="min-w-0">
              <span className="block truncate text-sm text-stone-100">{file ? file.name : "Mở file ROM…"}</span>
              <span className="block text-xs text-stone-500">{file ? fmtSize(file.size) : `.nes .sfc .gb .gba .nds .md .zip … (≤ ${fmtSize(ARCADE_MAX_BYTES)})`}</span>
            </span>
          </button>

          {file && (
            <label className="mt-3 block">
              <span className="font-mono text-xs uppercase tracking-[0.2em] text-stone-500">Hệ máy</span>
              <select value={core} onChange={(e) => setCore(e.target.value)} disabled={Boolean(session)} data-testid="arcade-core"
                className="mt-1 w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-sm text-stone-100 outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus:border-accent-200/40"
              >
                <option value="">— Chọn hệ máy —</option>
                {ARCADE_SYSTEMS.map((s) => <option key={s.core} value={s.core}>{s.label}</option>)}
              </select>
            </label>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            {session ? (
              <>
                <button type="button" onClick={fullscreen} disabled={!playing}
                  className="inline-flex items-center gap-1.5 rounded-control border border-white/10 px-4 py-2 text-sm text-stone-200 transition hover:border-white/20 disabled:opacity-40"
                >
                  <Maximize2 className="size-4" /> Toàn màn hình
                </button>
                <button type="button" onClick={stop} data-testid="arcade-stop"
                  className="inline-flex items-center gap-1.5 rounded-control border border-white/10 px-4 py-2 text-sm text-stone-300 transition hover:border-rose-300/30 hover:text-rose-100"
                >
                  <RotateCcw className="size-4" /> Đổi game
                </button>
              </>
            ) : (
              <button type="button" onClick={start} disabled={!file || !core || Boolean(romError)} data-testid="arcade-play"
                className="inline-flex items-center gap-2 rounded-control border border-accent-100/40 bg-gradient-to-b from-accent-200 to-accent-600 px-5 py-2.5 text-sm font-semibold text-accent-950 shadow-[0_0_24px_-6px_color-mix(in_srgb,var(--color-accent-400)_90%,transparent)] transition disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Play className="size-4 fill-current" /> Chơi
              </button>
            )}
            {system?.pad && (
              <button type="button" onClick={() => setPadPref(!padOn)} aria-pressed={padOn} data-testid="arcade-pad-toggle"
                className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm transition ${padOn ? "border-accent-200/40 bg-accent-200/10 text-accent-50" : "border-white/10 text-stone-300 hover:border-white/20"}`}
              >
                <Gamepad2 className="size-4" /> Tay cầm ảo
              </button>
            )}
          </div>
          {shownError && (
            <p role="alert" data-testid="arcade-error" className="mt-3 flex items-start gap-2 text-sm text-rose-300">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />{shownError}
            </p>
          )}
          {playing && (
            <p data-testid="arcade-status" className="mt-3 flex flex-wrap items-center gap-x-2 text-xs text-emerald-300">
              Đang chơi · {system?.label}
              {!focused && (
                <button type="button" onClick={focusGame} className="inline-flex items-center gap-1 text-accent-200/90 underline-offset-2 hover:underline">
                  <MousePointerClick className="size-3.5" /> Bấm vào màn hình game để dùng bàn phím
                </button>
              )}
            </p>
          )}
        </Panel>

        <Panel className="space-y-3 p-5 text-sm text-stone-400">
          <p className="flex items-start gap-2"><Keyboard className="mt-0.5 size-4 shrink-0 text-stone-500" />Phím mặc định: mũi tên di chuyển, Z = A, X = B, Enter = Start, V = Select (A / S / Q / E cho máy nhiều nút). Đổi phím trong menu của trình giả lập; tay cầm USB / Bluetooth tự nhận.</p>
          <p className="flex items-start gap-2"><Gamepad2 className="mt-0.5 size-4 shrink-0 text-stone-500" />Trên điện thoại, tay cầm ảo (D-pad, A, B, Start, Select) tự hiện phía dưới màn hình game.</p>
          <p className="flex items-start gap-2"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-stone-500" />ROM chạy ngay trên máy bạn và không được tải lên máy chủ. Hãy chỉ dùng game bạn sở hữu bản quyền hoặc homebrew.</p>
        </Panel>
      </div>
    </div>
  );
}
