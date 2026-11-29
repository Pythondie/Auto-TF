"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Ban, CircleAlert, CircleCheck, CircleDashed, CircleX, Clock, SkipForward } from "lucide-react";
import { popVariants } from "./motion";

function timeAgo(iso) {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s} giây trước`;
  if (s < 3600) return `${Math.round(s / 60)} phút trước`;
  if (s < 86400) return `${Math.round(s / 3600)} giờ trước`;
  return `${Math.round(s / 86400)} ngày trước`;
}

const BASE =
  "inline-flex max-w-full items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 " +
  "text-xs font-medium backdrop-blur-md shadow-[inset_0_1px_1px_rgba(255,255,255,0.08)]";

/** Cham tron phat sang nhap nhay cho trang thai "Dang chay". */
function PulseDot() {
  return (
    <span className="relative flex size-2 shrink-0" aria-hidden="true">
      <span className="absolute inline-flex size-full animate-ping rounded-full bg-amber-400 opacity-75" />
      <span className="relative inline-flex size-2 animate-glow-pulse rounded-full bg-amber-400" />
    </span>
  );
}

function describe(run) {
  if (run === undefined) return { key: "loading", icon: CircleDashed, label: "Đang tải…", tone: "text-white/40", spin: true };
  if (run === null) return { key: "never", icon: CircleDashed, label: "Chưa chạy lần nào", tone: "text-white/45" };
  if (run.error) return { key: "error", icon: CircleAlert, label: run.error, tone: "text-rose-300" };
  if (run.status === "in_progress") return { key: "running", dot: true, label: "Đang chạy", tone: "text-amber-300" };
  if (run.status !== "completed") return { key: "queued", dot: true, label: "Đang chờ", tone: "text-amber-300" };
  switch (run.conclusion) {
    case "success":
      return {
        key: "success", icon: CircleCheck, label: "Thành công",
        tone: "text-emerald-300 [text-shadow:0_0_10px_rgba(52,211,153,0.55)]",
      };
    case "failure":
      return { key: "failure", icon: CircleX, label: "Thất bại", tone: "text-rose-300 [text-shadow:0_0_10px_rgba(251,113,133,0.45)]" };
    case "cancelled":
      return { key: "cancelled", icon: Ban, label: "Đã hủy", tone: "text-white/50" };
    case "skipped":
      return { key: "skipped", icon: SkipForward, label: "Bỏ qua", tone: "text-white/50" };
    default:
      return { key: run.conclusion || "unknown", icon: Clock, label: run.conclusion || "Không rõ", tone: "text-white/50" };
  }
}

export default function StatusBadge({ run }) {
  const d = describe(run);
  const Icon = d.icon;
  const body = (
    <>
      {d.dot ? <PulseDot /> : Icon && (
        <Icon className={`size-3.5 shrink-0 ${d.spin ? "animate-spin" : ""}`} strokeWidth={2} aria-hidden="true" />
      )}
      <span className="truncate">{d.label}</span>
      {run?.createdAt && <span className="shrink-0 text-white/35">· {timeAgo(run.createdAt)}</span>}
    </>
  );

  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span key={d.key} variants={popVariants} initial="hidden" animate="show" exit="exit" className="inline-flex max-w-full">
        {run?.url ? (
          <a
            href={run.url}
            target="_blank"
            rel="noreferrer"
            className={`${BASE} ${d.tone} transition-colors hover:border-white/20 hover:bg-white/10`}
            title="Mở lần chạy trên GitHub Actions"
          >
            {body}
          </a>
        ) : (
          <span className={`${BASE} ${d.tone}`}>{body}</span>
        )}
      </motion.span>
    </AnimatePresence>
  );
}
