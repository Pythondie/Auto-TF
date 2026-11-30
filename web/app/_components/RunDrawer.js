"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight, CircleAlert, CornerDownRight, GitCommitHorizontal, History, Lock, RefreshCw, X,
} from "lucide-react";
import { api } from "../_lib/api";
import { isActive } from "@/lib/runs";
import { TZ_LABEL, describeSchedule, formatDateTime, formatDuration, runDuration, timeAgo } from "@/lib/schedule";
import { GlassButton } from "./LiquidButton";
import RunActions from "./RunActions";
import { PulseDot } from "./StatusBadge";
import { ScheduleChip } from "./WorkflowCard";
import { drawerVariants, fadeVariants, listVariants, overlayVariants, rowVariants } from "./motion";
import { EVENT_LABEL, TONE, describeRun } from "./status";
import { visualFor } from "./visuals";
import Tooltip from "../_ui/Tooltip";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

function RunRow({ run, maxDuration, now }) {
  const d = describeRun(run);
  const t = TONE[d.tone];
  const Icon = d.icon;
  const duration = runDuration(run, now);
  const ratio = duration && maxDuration ? Math.max(0.04, Math.min(1, duration / maxDuration)) : 0;

  return (
    <motion.li
      variants={rowVariants}
      className="relative overflow-hidden rounded-2xl border border-white/[0.06] bg-black/30 p-4 shadow-[inset_0_1px_0_color-mix(in_srgb,var(--color-white)_4%,transparent)]"
    >
      <span aria-hidden="true" className={`absolute inset-y-3 left-0 w-[2px] rounded-full ${t.dot} opacity-80`} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`flex items-center gap-2 text-sm font-medium ${t.text}`}>
            {d.pulse ? <PulseDot tone={d.tone} /> : Icon && <Icon className={`size-4 ${t.glow}`} strokeWidth={2} aria-hidden="true" />}
            {d.label}
            <span className="font-mono text-xs font-normal text-stone-500">#{run.number}{run.attempt > 1 ? `·${run.attempt}` : ""}</span>
          </p>
          <Tooltip label={run.title} side="bottom" className="mt-1 flex min-w-0">
            <p className="min-w-0 flex-1 truncate text-sm text-stone-300/90">{run.title || "—"}</p>
          </Tooltip>
        </div>
        {run.url && (
          <a
            href={run.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex shrink-0 items-center gap-1 rounded-control border border-white/[0.08] px-2.5 py-1 text-xs text-stone-400 transition-colors hover:border-white/20 hover:text-stone-100"
          >
            GitHub <ArrowUpRight className="size-3" strokeWidth={2} aria-hidden="true" />
          </a>
        )}
      </div>

      <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
        <div>
          <dt className="text-stone-500">Bắt đầu</dt>
          <Tooltip label={timeAgo(run.startedAt, now)} className="flex">
            <dd className="font-mono text-stone-300">{formatDateTime(run.startedAt)}</dd>
          </Tooltip>
        </div>
        <div>
          <dt className="text-stone-500">Thời lượng</dt>
          <dd className="font-mono text-stone-300">{formatDuration(duration)}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-stone-500">{EVENT_LABEL[run.event] || run.event}</dt>
          <dd className="flex items-center gap-1 truncate font-mono text-stone-400">
            <GitCommitHorizontal className="size-3 shrink-0" strokeWidth={2} aria-hidden="true" />
            {run.sha || "—"}
          </dd>
        </div>
      </dl>

      {ratio > 0 && (
        <div className="mt-3 h-[3px] overflow-hidden rounded-full bg-white/[0.04]" aria-hidden="true">
          <motion.div
            className={`h-full origin-left rounded-full ${t.bar}`}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: ratio }}
            transition={{ type: "tween", duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
          />
        </div>
      )}

      {run.failedSteps?.length > 0 && (
        <ul className="mt-3 space-y-1.5 rounded-xl border border-blood-500/30 bg-blood-500/[0.07] p-3">
          {run.failedSteps.map((f) => (
            <li key={`${f.job}/${f.step}`} className="flex items-start gap-2 text-xs text-red-300">
              <CornerDownRight className="mt-0.5 size-3.5 shrink-0 text-blood-500" strokeWidth={2} aria-hidden="true" />
              <span className="min-w-0">
                <span className="text-red-400/70">Lỗi tại </span>
                <a href={f.url} target="_blank" rel="noreferrer" className="font-mono underline decoration-blood-500/40 underline-offset-2 hover:decoration-blood-500">
                  {f.job}{f.step ? ` › ${f.step}` : ""}
                </a>
              </span>
            </li>
          ))}
        </ul>
      )}

      {isActive(run) && run.currentStep && (
        <p className="mt-3 flex items-center gap-2 text-xs text-accent-300/90">
          <CornerDownRight className="size-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
          <span className="font-mono">{run.currentStep.job}{run.currentStep.step ? ` › ${run.currentStep.step}` : ""}</span>
        </p>
      )}
    </motion.li>
  );
}

function Skeleton() {
  return (
    <ul className="space-y-3" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <li key={i} className="h-[120px] rounded-2xl border border-white/[0.05] skeleton motion-safe:animate-shimmer" />
      ))}
    </ul>
  );
}

/**
 * Drawer chi tiet 1 workflow. Lich su 5 run lay qua /api/workflows/[id]/runs (token o server).
 * Tu tai lai khi `refreshKey` doi (polling / run moi).
 */
export default function RunDrawer({ automation, session, latestRun, ui, now, refreshKey, onClose, onRun, onCancel, onDisarm }) {
  const panelRef = useRef(null);
  const closeRef = useRef(null);
  const [state, setState] = useState({ loading: true, runs: null, error: "", url: "" });
  const authed = Boolean(session?.authenticated);
  const v = visualFor(automation.id);
  const Icon = v.icon;
  const schedule = describeSchedule(automation, now || undefined);

  const load = useCallback(async () => {
    if (!authed) return;
    setState((s) => ({ ...s, loading: true }));
    try {
      const data = await api(`/api/workflows/${automation.id}/runs`);
      setState({ loading: false, runs: data.runs || [], error: "", url: data.workflowUrl || "" });
    } catch (err) {
      setState((s) => ({ ...s, loading: false, error: err.message }));
    }
  }, [automation.id, authed]);

  useEffect(() => { load(); }, [load, refreshKey]);

  // Khoa cuon trang, focus nut dong, tra focus khi dong, Esc de dong, giu Tab trong drawer
  useEffect(() => {
    const previous = document.activeElement;
    const root = document.documentElement;
    root.classList.add("overflow-hidden");
    closeRef.current?.focus({ preventScroll: true });

    function onKey(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !panelRef.current) return;
      const items = [...panelRef.current.querySelectorAll(FOCUSABLE)];
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      root.classList.remove("overflow-hidden");
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    };
  }, [onClose]);

  const runs = state.runs || [];
  const maxDuration = Math.max(0, ...runs.map((r) => runDuration(r, now || Date.now()) || 0));

  return (
    <div className="fixed inset-0 z-50">
      <motion.div
        variants={overlayVariants}
        initial="hidden"
        animate="show"
        exit="exit"
        onClick={onClose}
        className="absolute inset-0 bg-black/60 backdrop-blur-[3px]"
        aria-hidden="true"
      />
      <motion.aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        variants={drawerVariants}
        initial="hidden"
        animate="show"
        exit="exit"
        className={[
          "absolute inset-y-0 right-0 flex w-full max-w-[520px] flex-col overflow-hidden",
          "border-l border-white/[0.08] bg-gradient-to-b from-ink-800/90 to-ink-950/95 backdrop-blur-2xl backdrop-saturate-150",
          "shadow-[-40px_0_80px_-20px_rgb(var(--shade)/0.9),inset_1px_0_0_color-mix(in_srgb,var(--color-white)_5%,transparent)]",
        ].join(" ")}
      >
        <div aria-hidden="true" className="glass-edge" />
        <div aria-hidden="true" className={`pointer-events-none absolute -right-24 -top-24 size-72 rounded-full blur-3xl opacity-50 ${v.halo}`} />

        {/* Header */}
        <header className="relative flex items-start gap-4 px-6 pb-5 pt-6 sm:px-8 sm:pt-8">
          <div className={`grid size-12 shrink-0 place-items-center rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.08] to-white/[0.01] ${v.medal}`}>
            <Icon className="size-5" strokeWidth={1.5} aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="drawer-title" className="font-display text-3xl font-semibold leading-tight tracking-[-0.01em] text-stone-100">
              {automation.name}
            </h2>
            <p className="mt-1 truncate font-mono text-xs text-stone-500">.github/workflows/{automation.file}</p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="grid size-9 shrink-0 place-items-center rounded-full border border-white/10 bg-white/[0.04] text-stone-400 transition-colors hover:border-white/20 hover:text-white"
          >
            <X className="size-4" strokeWidth={2} aria-hidden="true" />
          </button>
        </header>

        <div className="relative flex-1 space-y-6 overflow-y-auto overscroll-contain px-6 pb-8 sm:px-8">
          {/* Lich chay */}
          <motion.section variants={fadeVariants} className="rounded-2xl border border-white/[0.06] bg-black/25 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <ScheduleChip automation={automation} />
              {schedule.cron && (
                <span className="font-mono text-xs text-stone-500">cron <span className="text-stone-400">{schedule.cron}</span> UTC</span>
              )}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-stone-400">
              {schedule.next
                ? <>Lần chạy tự động tiếp theo: <span className="font-mono text-stone-200">{formatDateTime(schedule.next)}</span> <span className="font-mono text-stone-500">{TZ_LABEL}</span></>
                : schedule.hint}
            </p>
            <p className="mt-1 text-xs text-stone-500">{automation.description}</p>
          </motion.section>

          {authed ? (
            <>
              <motion.section variants={fadeVariants} className="flex flex-col gap-2">
                <RunActions automation={automation} run={latestRun} ui={ui} onRun={onRun} onCancel={onCancel} onDisarm={onDisarm} compact />
                {ui?.notice && (
                  <p role="status" className={`text-xs ${ui.notice.ok ? "text-emerald-300/90" : "text-red-400"}`}>{ui.notice.text}</p>
                )}
              </motion.section>

              <section aria-labelledby="history-title">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h3 id="history-title" className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.2em] text-stone-500">
                    <History className="size-3.5" strokeWidth={2} aria-hidden="true" />
                    5 lần chạy gần nhất
                  </h3>
                  <GlassButton
                    icon={RefreshCw}
                    iconClassName={state.loading ? "animate-spin" : ""}
                    onClick={load}
                    disabled={state.loading}
                    aria-label="Tải lại lịch sử"
                    className="px-2.5 py-1.5 text-xs"
                  />
                </div>

                <AnimatePresence mode="wait" initial={false}>
                  {state.error && (
                    <motion.p
                      key="error"
                      variants={fadeVariants}
                      initial="hidden"
                      animate="show"
                      exit="exit"
                      className="mb-3 flex items-start gap-2 rounded-xl border border-blood-500/30 bg-blood-500/[0.08] p-3 text-xs text-red-300"
                    >
                      <CircleAlert className="mt-0.5 size-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                      {state.error}
                    </motion.p>
                  )}
                </AnimatePresence>

                {state.runs === null ? (
                  state.loading && <Skeleton />
                ) : runs.length === 0 ? (
                  <p className="rounded-2xl border border-white/[0.06] bg-black/25 p-6 text-center text-sm text-stone-500">
                    Workflow này chưa chạy lần nào.
                  </p>
                ) : (
                  <motion.ol variants={listVariants} initial="hidden" animate="show" className="space-y-3">
                    {runs.map((r) => <RunRow key={r.id} run={r} maxDuration={maxDuration} now={now || Date.now()} />)}
                  </motion.ol>
                )}
              </section>
            </>
          ) : (
            <p className="flex items-center gap-2 rounded-2xl border border-white/[0.06] bg-black/25 p-5 text-sm text-stone-400">
              <Lock className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              Đăng nhập để xem lịch sử chạy và điều khiển workflow.
            </p>
          )}
        </div>

        {/* Footer */}
        {state.url && (
        <footer className="relative border-t border-white/[0.06] px-6 py-4 sm:px-8">
          <a
            href={state.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-sm text-stone-400 transition-colors hover:text-stone-100"
          >
            Mở workflow trên GitHub Actions
            <ArrowUpRight className="size-4" strokeWidth={1.75} aria-hidden="true" />
          </a>
        </footer>
        )}
      </motion.aside>
    </div>
  );
}
