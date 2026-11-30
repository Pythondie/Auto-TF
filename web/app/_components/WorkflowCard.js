"use client";

import { useRef } from "react";
import { motion, useMotionValueEvent, useReducedMotion, useSpring } from "framer-motion";
import { CalendarClock, ChevronRight, Loader2, Lock, TriangleAlert } from "lucide-react";
import { describeSchedule, formatDateTime, formatDuration, runDuration } from "@/lib/schedule";
import { GLASS_SURFACE, GlassLayers } from "./GlassPanel";
import RunActions from "./RunActions";
import StatusBadge from "./StatusBadge";
import { cardVariants, nudgeVariants, pointerSpring } from "./motion";
import { SCHEDULE_ICON, visualFor } from "./visuals";
import Tooltip from "../_ui/Tooltip";

const RISE_DELAY = ["[animation-delay:60ms]", "[animation-delay:140ms]", "[animation-delay:220ms]", "[animation-delay:300ms]"];

/** Chip lich chay: cron hien gio GMT+7 ro rang, kem cron goc (UTC) o tooltip. */
export function ScheduleChip({ automation }) {
  const s = describeSchedule(automation);
  const Icon = SCHEDULE_ICON[s.kind];
  return (
    <Tooltip label={s.cron ? `cron "${s.cron}" (UTC) · hiển thị theo giờ Việt Nam` : s.hint}>
      <span
        className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-black/30 px-3 py-1 text-xs text-stone-300/80 shadow-[inset_0_1px_0_color-mix(in_srgb,var(--color-white)_5%,transparent)]"
      >
        <Icon className="size-3 text-stone-500" strokeWidth={2} aria-hidden="true" />
        <span className={s.kind === "cron" ? "font-mono" : ""}>{s.label}</span>
        {s.tz && <span className="rounded bg-white/[0.06] px-1 font-mono text-xs text-stone-400">{s.tz}</span>}
      </span>
    </Tooltip>
  );
}

/**
 * Cong tac bat / tat lich tu dong (chi workflow cron). Tat = GitHub vo hieu hoa CA workflow
 * (ke ca chay tay) -> can bam 2 lan de xac nhan; bat lai chi can 1 lan.
 */
export function ScheduleToggle({ automation, state, ui = {}, onToggle, onDisarm }) {
  if (automation.trigger !== "cron" || !state) return null;
  const enabled = state === "active";
  const phase = ui.toggle || "idle";
  const busy = phase === "sending";
  const armed = phase === "armed";
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <span className="inline-flex items-center gap-1.5 text-xs text-stone-500">
        <CalendarClock className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
        Lịch tự động
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label={`Lịch tự động ${automation.name}: ${enabled ? "đang bật" : "đang tắt"}`}
        disabled={busy}
        onClick={() => onToggle(automation, !enabled)}
        onBlur={() => armed && onDisarm(automation.id, "toggle")}
        className={[
          "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-300",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-300 disabled:opacity-60",
          enabled
            ? armed ? "border-blood-500/60 bg-blood-500/25" : "border-emerald-400/30 bg-emerald-500/25"
            : "border-white/10 bg-white/[0.06]",
        ].join(" ")}
      >
        <span
          className={[
            "grid size-[18px] place-items-center rounded-full bg-gradient-to-b shadow-[0_2px_6px_rgb(var(--shade)/0.6),inset_0_1px_0_color-mix(in_srgb,var(--color-white)_60%,transparent)]",
            "transition-transform duration-300 ease-liquid",
            enabled ? "translate-x-[21px] from-emerald-100 to-emerald-300" : "translate-x-[3px] from-stone-300 to-stone-500",
          ].join(" ")}
        >
          {busy && <Loader2 className="size-3 animate-spin text-stone-800" aria-hidden="true" />}
        </span>
      </button>
      <span className={`text-xs ${armed ? "text-blood-300" : enabled ? "text-emerald-300/90" : "text-stone-500"}`}>
        {armed ? "Bấm lần nữa để tắt" : busy ? "Đang cập nhật…" : enabled ? "Đang bật" : "Đã tắt"}
      </span>
      {(armed || !enabled) && !busy && (
        <span className="flex w-full items-start gap-1.5 text-xs leading-snug text-accent-300/80">
          <TriangleAlert className="mt-px size-3 shrink-0" strokeWidth={2} aria-hidden="true" />
          {armed
            ? "Tắt sẽ vô hiệu hóa workflow trên GitHub — chặn cả “Chạy Ngay” cho tới khi bật lại."
            : "Workflow đang bị vô hiệu hóa: không chạy theo lịch và cũng không chạy tay được."}
        </span>
      )}
    </div>
  );
}

/**
 * The workflow (kinh toi). Ca the bam duoc de mo drawer chi tiet: mot nut phu toan the (z-0)
 * nam duoi noi dung (pointer-events-none), cac nut hanh dong bat lai pointer-events.
 * Render tu server: chi dung gesture (whileHover) -> khong sinh style="..." (CSP).
 */
export default function WorkflowCard({ automation, index, session, run, state, ui, now, onOpen, onRun, onCancel, onDisarm, onToggle }) {
  const ref = useRef(null);
  const reduce = useReducedMotion();
  const px = useSpring(0, pointerSpring);
  const py = useSpring(0, pointerSpring);
  useMotionValueEvent(px, "change", (v) => ref.current?.style.setProperty("--px", v.toFixed(4)));
  useMotionValueEvent(py, "change", (v) => ref.current?.style.setProperty("--py", v.toFixed(4)));

  const v = visualFor(automation.id);
  const Icon = v.icon;
  const authed = Boolean(session?.authenticated);
  const schedule = describeSchedule(automation, now || undefined);
  const duration = run && !run.error ? runDuration(run, now || Date.now()) : null;

  function onPointerMove(e) {
    if (reduce || e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    px.set((e.clientX - r.left) / r.width - 0.5);
    py.set((e.clientY - r.top) / r.height - 0.5);
  }

  return (
    <li className={`list-none motion-safe:animate-rise ${RISE_DELAY[index % RISE_DELAY.length]}`}>
      <motion.article
        ref={ref}
        variants={cardVariants}
        whileHover="hover"
        onPointerMove={onPointerMove}
        onPointerLeave={() => { px.set(0); py.set(0); }}
        className={[
          GLASS_SURFACE,
          "group flex h-full min-h-[280px] flex-col rounded-panel border border-white/[0.07]",
          "transition-[border-color,box-shadow] duration-300 ease-[var(--ease-standard)] hover:border-white/[0.16]",
          "hover:shadow-[0_32px_70px_-20px_rgb(var(--shade)/0.95),0_0_60px_-24px_color-mix(in_srgb,var(--color-blood-700)_70%,transparent),inset_0_1px_0_color-mix(in_srgb,var(--color-white)_10%,transparent)]",
          "has-[button[data-open]:focus-visible]:border-white/30",
        ].join(" ")}
      >
        {/* Lop kinh */}
        <div aria-hidden="true" className="glass-specular opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
        <div aria-hidden="true" className="glass-rim-glow opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
        <div aria-hidden="true" className={`pointer-events-none absolute -right-16 -top-16 size-48 rounded-full blur-3xl opacity-40 transition-opacity duration-300 group-hover:opacity-80 ${v.halo}`} />
        <GlassLayers />

        {/* Ca the = nut mo drawer */}
        <button
          type="button"
          data-open=""
          onClick={() => onOpen(automation.id)}
          aria-label={`Xem chi tiết ${automation.name}`}
          className="absolute inset-0 z-0 cursor-pointer rounded-[inherit] outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
        />

        <div className="pointer-events-none relative z-10 flex flex-1 flex-col p-6 sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <div className={`grid size-12 shrink-0 place-items-center rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.08] to-white/[0.01] ${v.medal}`}>
              <Icon className="size-5" strokeWidth={1.5} aria-hidden="true" />
            </div>
            <ScheduleChip automation={automation} />
          </div>

          <h3 className="mt-5 flex items-center gap-1 font-display text-2xl font-semibold leading-tight tracking-[-0.01em] text-stone-100">
            {automation.name}
            <motion.span variants={nudgeVariants} className="text-stone-500 transition-colors duration-300 group-hover:text-stone-300">
              <ChevronRight className="size-5" strokeWidth={1.5} aria-hidden="true" />
            </motion.span>
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-stone-400">{automation.description}</p>

          <div className="mt-4 flex flex-wrap items-center gap-2 font-mono text-xs">
            <code className="rounded-md border border-white/[0.06] bg-black/40 px-2 py-0.5 text-stone-300/80">{automation.source}</code>
            <code className="rounded-md border border-white/[0.04] bg-black/20 px-2 py-0.5 text-stone-500">{automation.file}</code>
          </div>

          {schedule.next && now && (
            <p className="mt-3 text-xs text-stone-500">
              Lần tới <span className="font-mono text-stone-300">{formatDateTime(schedule.next)}</span>{" "}
              <span className="font-mono text-stone-500">{schedule.tz}</span>
            </p>
          )}

          <div className="mt-auto pt-5">
            <div className="hairline mb-4" />
            {authed ? (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <StatusBadge run={run} now={now} />
                    {duration != null && (
                      <Tooltip label="Thời lượng">
                        <span className="font-mono text-xs text-stone-500">{formatDuration(duration)}</span>
                      </Tooltip>
                    )}
                  </div>
                  <div className="pointer-events-auto">
                    <RunActions automation={automation} run={run} ui={ui} onRun={onRun} onCancel={onCancel} onDisarm={onDisarm} />
                  </div>
                </div>
                {automation.trigger === "cron" && state && (
                  <div className="pointer-events-auto">
                    <ScheduleToggle automation={automation} state={state} ui={ui} onToggle={onToggle} onDisarm={onDisarm} />
                  </div>
                )}
                {ui?.notice && (
                  <p role="status" className={`text-xs ${ui.notice.ok ? "text-emerald-300/90" : "text-red-400"}`}>
                    {ui.notice.text}
                  </p>
                )}
              </div>
            ) : (
              <p className="flex items-center gap-2 text-xs text-stone-500">
                <Lock className="size-3.5" strokeWidth={2} aria-hidden="true" />
                {session ? "Đăng nhập để chạy và xem lịch sử" : "Đang kiểm tra phiên…"}
              </p>
            )}
          </div>
        </div>
      </motion.article>
    </li>
  );
}
