"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Hourglass, Play, Square } from "lucide-react";
import { isActive } from "@/lib/runs";
import { LiquidButton } from "./LiquidButton";
import { popVariants } from "./motion";

/**
 * Cum nut "Chay Ngay" + "Huy Run".
 *  - Chay Ngay: bam 2 lan de xac nhan -> khoa "Dang gui…" -> khoa "Dang cho…/Dang chay…" khi run hoat dong.
 *  - Huy Run: chi hien khi co run dang hoat dong (co run id); cung bam 2 lan de xac nhan.
 * Chi render phia client (sau khi dang nhap).
 */
export default function RunActions({ automation, run, ui = {}, onRun, onCancel, onDisarm, compact = false }) {
  const active = isActive(run);
  const { run: runPhase = "idle", cancel: cancelPhase = "idle" } = ui;
  const sending = runPhase === "sending";
  const armed = runPhase === "armed";
  const canCancel = active && run?.id && !run.cancelling;

  let label = "Chạy Ngay";
  let tone = "wine";
  let icon = Play;
  if (sending) {
    label = "Đang gửi…";
    tone = "muted";
  } else if (active) {
    label = run.cancelling ? "Đang hủy…" : run.status === "in_progress" ? "Đang chạy…" : "Đang chờ…";
    tone = "muted";
    icon = Hourglass;
  } else if (armed) {
    label = "Bấm lần nữa";
    tone = "brass";
  }
  // Workflow tu kham pha khong khai bao workflow_dispatch: GitHub tu choi chay tay -> khoa nut, noi ro ly do
  if (automation.dispatchable === false && !active && !sending) {
    label = "Chỉ tự kích hoạt";
    tone = "muted";
  }

  return (
    <div className={`flex flex-wrap items-center gap-2 ${compact ? "" : "justify-end"}`}>
      <AnimatePresence initial={false}>
        {canCancel && (
          <motion.div key="cancel" variants={popVariants} initial="hidden" animate="show" exit="exit">
            <LiquidButton
              tone={cancelPhase === "armed" ? "brass" : "crimson"}
              icon={Square}
              busy={cancelPhase === "sending"}
              onClick={() => onCancel(automation, run)}
              onBlur={() => cancelPhase === "armed" && onDisarm(automation.id, "cancel")}
              aria-label={cancelPhase === "armed" ? `Xác nhận hủy run của ${automation.name}` : `Hủy run đang chạy của ${automation.name}`}
            >
              {cancelPhase === "sending" ? "Đang hủy…" : cancelPhase === "armed" ? "Xác nhận hủy" : "Hủy Run"}
            </LiquidButton>
          </motion.div>
        )}
      </AnimatePresence>
      <LiquidButton
        tone={tone}
        icon={icon}
        busy={sending}
        disabled={active || automation.dispatchable === false}
        onClick={() => onRun(automation)}
        onBlur={() => armed && onDisarm(automation.id, "run")}
        aria-label={armed ? `Xác nhận chạy ${automation.name}` : `Chạy ngay ${automation.name}`}
      >
        {label}
      </LiquidButton>
    </div>
  );
}
