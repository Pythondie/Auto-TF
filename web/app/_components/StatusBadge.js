"use client";

import { AnimatePresence, motion } from "framer-motion";
import { timeAgo } from "@/lib/schedule";
import { popVariants } from "./motion";
import { TONE, describeRun } from "./status";

/** Cham tron phat sang nhip nhang (dang chay = dong thau, dang cho = tim thach anh). */
export function PulseDot({ tone }) {
  const t = TONE[tone] || TONE.neutral;
  const pulse = tone === "running" ? "motion-safe:animate-pulse-brass" : "motion-safe:animate-pulse-amethyst";
  return (
    <span className="relative flex size-2 shrink-0" aria-hidden="true">
      <span className={`absolute inline-flex size-full rounded-full opacity-60 motion-safe:animate-ping ${t.dot}`} />
      <span className={`relative inline-flex size-2 rounded-full ${t.dot} ${pulse}`} />
    </span>
  );
}

/** Chi render phia client (sau khi co session) -> duoc dung initial/animate. */
export default function StatusBadge({ run, now }) {
  const d = describeRun(run);
  const t = TONE[d.tone];
  const Icon = d.icon;

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.span
        key={d.key}
        variants={popVariants}
        initial="hidden"
        animate="show"
        exit="exit"
        title={run?.error || undefined}
        className={[
          "inline-flex max-w-full items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium backdrop-blur-md",
          "shadow-[inset_0_1px_0_color-mix(in_srgb,var(--color-white)_6%,transparent)]",
          t.ring,
          t.text,
        ].join(" ")}
      >
        {d.pulse ? <PulseDot tone={d.tone} /> : Icon && (
          <Icon className={`size-3.5 shrink-0 ${t.glow} ${d.spin ? "animate-spin" : ""}`} strokeWidth={2} aria-hidden="true" />
        )}
        <span className="truncate">{d.label}</span>
        {run?.createdAt && now && (
          <span className="shrink-0 font-mono text-[11px] text-white/35">· {timeAgo(run.createdAt, now)}</span>
        )}
      </motion.span>
    </AnimatePresence>
  );
}
