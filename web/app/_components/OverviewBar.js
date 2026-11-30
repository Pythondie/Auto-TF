"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Activity, CircleCheck, CircleX, Gauge, Layers, RefreshCw } from "lucide-react";
import { TZ_LABEL, formatTime } from "@/lib/schedule";
import { GLASS_SURFACE, GlassLayers } from "./GlassPanel";
import { GlassButton } from "./LiquidButton";
import { PulseDot } from "./StatusBadge";
import { fadeVariants } from "./motion";
import Tooltip from "../_ui/Tooltip";

function Stat({ icon: Icon, label, value, tone, title, className = "" }) {
  return (
    <Tooltip label={title} side="bottom" className="grid min-w-0">
      <div className={`flex min-w-0 items-center gap-3 px-4 py-3 ${className}`}>
        <span className={`grid size-9 shrink-0 place-items-center rounded-xl border border-white/[0.07] bg-white/[0.03] ${tone}`}>
          <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="whitespace-nowrap text-xs text-stone-500">{label}</p>
          <p className="font-mono text-xl font-medium leading-tight text-stone-100">{value}</p>
        </div>
      </div>
    </Tooltip>
  );
}

/** Ty le thanh cong: mau theo nguong (ngoc luc bao toi / dong / do). */
function rateTone(rate) {
  if (rate == null) return "text-stone-400";
  if (rate >= 0.9) return "text-emerald-400";
  if (rate >= 0.6) return "text-accent-400";
  return "text-blood-500";
}

/**
 * Thanh tong quan: tong workflow, ty le thanh cong (100 run gan nhat), so job thanh cong / that bai (lan chay gan nhat),
 * thoi diem cap nhat (GMT+7), nut lam moi + chi bao tu lam moi.
 */
export default function OverviewBar({ total, stats, rate, fetchedAt, loading, polling, authed, onRefresh }) {
  const dash = "—";
  return (
    <div className={`${GLASS_SURFACE} rounded-3xl border border-white/[0.07]`}>
      <GlassLayers />
      <div className="relative z-10 flex flex-col lg:flex-row lg:items-center">
        <div className="grid flex-1 grid-cols-2 divide-white/[0.06] sm:grid-cols-5 sm:divide-x">
          <Stat icon={Layers} label="Workflow" value={total} tone="text-stone-300" />
          <Stat
            icon={Gauge}
            label="Tỷ lệ thành công"
            value={authed && rate?.rate != null ? `${Math.round(rate.rate * 100)}%` : dash}
            tone={rateTone(authed ? rate?.rate : null)}
            title={rate?.total ? `${rate.success}/${rate.total} run hoàn tất gần đây (bỏ qua run bị hủy / bỏ qua)` : "Chưa có dữ liệu"}
          />
          <Stat icon={CircleCheck} label="Thành công" value={authed && stats ? stats.success : dash} tone="text-emerald-400" />
          <Stat icon={CircleX} label="Thất bại" value={authed && stats ? stats.failure : dash} tone="text-blood-500" />
          <Stat icon={Activity} label="Đang chạy" value={authed && stats ? stats.active : dash} tone="text-accent-400" />
        </div>

        <div className="hairline lg:hidden" />
        <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-5 lg:border-l lg:border-white/[0.06]">
          <div className="min-w-0 text-xs leading-relaxed">
            <p className="text-stone-500">
              Cập nhật{" "}
              <span className="font-mono text-stone-300" suppressHydrationWarning>
                {fetchedAt ? formatTime(fetchedAt, { seconds: true }) : "--:--:--"}
              </span>{" "}
              <span className="font-mono text-stone-500">{TZ_LABEL}</span>
            </p>
            <AnimatePresence mode="wait" initial={false}>
              {authed && (
                <motion.p
                  key={polling ? "on" : "off"}
                  variants={fadeVariants}
                  initial="hidden"
                  animate="show"
                  exit="exit"
                  className="mt-0.5 flex items-center gap-1.5 text-stone-500"
                >
                  {polling ? (
                    <>
                      <PulseDot tone="running" />
                      <span className="text-accent-300/90">Tự làm mới mỗi 10 giây</span>
                    </>
                  ) : (
                    <span>Không có run đang chạy · đã dừng tự làm mới</span>
                  )}
                </motion.p>
              )}
            </AnimatePresence>
          </div>
          <GlassButton
            icon={RefreshCw}
            iconClassName={loading ? "animate-spin" : ""}
            onClick={onRefresh}
            disabled={!authed || loading}
            aria-label="Làm mới trạng thái"
            className="px-3 sm:px-4"
          >
            <span className="hidden sm:inline">Làm mới</span>
          </GlassButton>
        </div>
      </div>
    </div>
  );
}
