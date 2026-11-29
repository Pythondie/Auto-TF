// Bang mau + nhan trang thai run (dung chung badge, drawer, overview).
//   Thanh cong: luc bao sam · That bai: do tham #dc2626 · Dang chay: dong thau · Dang cho: tim thach anh
import { Ban, CircleAlert, CircleCheck, CircleDashed, CircleX, Clock, SkipForward, TimerOff } from "lucide-react";

export const TONE = {
  success: {
    text: "text-emerald-300",
    dot: "bg-emerald-500",
    ring: "border-emerald-500/30 bg-emerald-500/[0.08]",
    glow: "drop-shadow-[0_0_8px_rgba(16,185,129,0.55)]",
    bar: "bg-gradient-to-r from-emerald-700 to-emerald-400",
  },
  failure: {
    // #dc2626 cho cham / vien / glow; chu sang hon mot chut de doc ro tren nen den
    text: "text-red-400",
    dot: "bg-[#dc2626]",
    ring: "border-[#dc2626]/40 bg-[#dc2626]/[0.10]",
    glow: "drop-shadow-[0_0_8px_rgba(220,38,38,0.7)]",
    bar: "bg-gradient-to-r from-[#7f1d1d] to-[#dc2626]",
  },
  running: {
    text: "text-[#e2bd6b]",
    dot: "bg-[#d4a64a]",
    ring: "border-[#d4a64a]/35 bg-[#d4a64a]/[0.09]",
    glow: "drop-shadow-[0_0_8px_rgba(212,166,74,0.6)]",
    bar: "bg-gradient-to-r from-[#7a5716] to-[#e2bd6b]",
  },
  queued: {
    text: "text-violet-300",
    dot: "bg-violet-400",
    ring: "border-violet-400/30 bg-violet-400/[0.08]",
    glow: "drop-shadow-[0_0_8px_rgba(167,139,250,0.55)]",
    bar: "bg-gradient-to-r from-violet-900 to-violet-400",
  },
  neutral: {
    text: "text-stone-400",
    dot: "bg-stone-500",
    ring: "border-white/10 bg-white/[0.04]",
    glow: "",
    bar: "bg-gradient-to-r from-stone-700 to-stone-400",
  },
};

export const EVENT_LABEL = {
  schedule: "Theo lịch",
  workflow_dispatch: "Thủ công",
  push: "Push",
  pull_request: "Pull request",
};

/** -> { key, label, tone, icon?, pulse? } */
export function describeRun(run) {
  if (run === undefined) return { key: "loading", label: "Đang tải…", tone: "neutral", icon: CircleDashed, spin: true };
  if (run === null) return { key: "never", label: "Chưa chạy lần nào", tone: "neutral", icon: CircleDashed };
  if (run.error) return { key: "error", label: "Lỗi đọc trạng thái", tone: "failure", icon: CircleAlert };
  if (run.cancelling) return { key: "cancelling", label: "Đang hủy…", tone: "failure", pulse: true };
  if (run.status === "in_progress") return { key: "running", label: "Đang chạy", tone: "running", pulse: true };
  if (run.status !== "completed") return { key: "queued", label: "Đang chờ", tone: "queued", pulse: true };
  switch (run.conclusion) {
    case "success":
      return { key: "success", label: "Thành công", tone: "success", icon: CircleCheck };
    case "failure":
    case "startup_failure":
      return { key: "failure", label: "Thất bại", tone: "failure", icon: CircleX };
    case "timed_out":
      return { key: "timed_out", label: "Quá thời gian", tone: "failure", icon: TimerOff };
    case "cancelled":
      return { key: "cancelled", label: "Đã hủy", tone: "neutral", icon: Ban };
    case "skipped":
      return { key: "skipped", label: "Bỏ qua", tone: "neutral", icon: SkipForward };
    default:
      return { key: run.conclusion || "unknown", label: run.conclusion || "Không rõ", tone: "neutral", icon: Clock };
  }
}
