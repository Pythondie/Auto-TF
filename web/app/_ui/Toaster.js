"use client";

// Vung hien toast: goc tren phai (mobile: tren cung, giua). aria-live polite (loi: role="alert").
// Tu dong an (4.5s / loi 7s), tam dung khi hover hoac focus vao toast.
import { useEffect, useRef, useSyncExternalStore } from "react";
import { CheckCircle2, Info, TriangleAlert, X, XCircle } from "lucide-react";
import { dismiss, getServerSnapshot, getSnapshot, subscribe } from "./toast";

const TONES = {
  info: { icon: Info, cls: "text-sky-300" },
  success: { icon: CheckCircle2, cls: "text-emerald-300" },
  warn: { icon: TriangleAlert, cls: "text-accent-300" },
  error: { icon: XCircle, cls: "text-red-300" },
};

function ToastItem({ t }) {
  const timer = useRef(0);
  const left = useRef(t.duration);
  const started = useRef(0);
  const start = () => {
    if (!left.current || left.current === Infinity) return;
    started.current = Date.now();
    timer.current = setTimeout(() => dismiss(t.id), left.current);
  };
  const pause = () => {
    clearTimeout(timer.current);
    if (started.current) left.current = Math.max(800, left.current - (Date.now() - started.current));
  };
  useEffect(() => {
    start();
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const { icon: Icon, cls } = TONES[t.tone] || TONES.info;
  return (
    <li
      role={t.tone === "error" ? "alert" : "status"}
      data-leaving={t.leaving || undefined}
      data-testid="toast"
      onMouseEnter={pause}
      onMouseLeave={start}
      onFocus={pause}
      onBlur={start}
      className="ui-toast pointer-events-auto flex w-full items-start gap-3 rounded-panel border border-[var(--glass-border)] bg-[color-mix(in_srgb,var(--color-ink-900)_92%,transparent)] p-3 pr-1.5 shadow-float backdrop-blur-xl"
    >
      <Icon className={`mt-0.5 size-5 shrink-0 ${cls}`} aria-hidden="true" />
      <div className="min-w-0 flex-1 py-0.5">
        <p className="text-sm font-semibold leading-snug text-stone-100">{t.title}</p>
        {t.description && <p className="mt-0.5 text-sm leading-normal text-stone-400">{t.description}</p>}
        {t.action && (
          <button
            type="button"
            onClick={() => { t.action.onClick?.(); dismiss(t.id); }}
            className="mt-2 inline-flex h-9 items-center rounded-lg border border-white/12 px-3 text-sm font-semibold text-accent-300 transition-colors duration-150 hover:bg-white/[0.06]"
          >
            {t.action.label}
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={() => dismiss(t.id)}
        aria-label="Đóng thông báo"
        className="grid size-9 shrink-0 place-items-center rounded-lg text-stone-400 transition-colors duration-150 hover:bg-white/[0.06] hover:text-stone-100"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </li>
  );
}

export default function Toaster() {
  const list = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return (
    <section aria-label="Thông báo" className="pointer-events-none fixed inset-x-3 top-3 z-[90] flex justify-center sm:inset-x-auto sm:right-4 sm:top-4">
      <ol className="flex w-full max-w-sm flex-col gap-2">
        {list.map((t) => <ToastItem key={t.id} t={t} />)}
      </ol>
    </section>
  );
}
