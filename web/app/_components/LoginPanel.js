"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CircleAlert, KeyRound, RotateCcw, Send, ShieldCheck } from "lucide-react";
import { GlassButton, LiquidButton } from "./LiquidButton";
import { itemVariants, panelVariants } from "./motion";

/**
 * Panel kinh dang nhap bang ma Telegram. Chi render phia client (sau khi tai session),
 * nen duoc dung variants day du cua Framer Motion ma khong vi pham CSP.
 */
export default function LoginPanel({ config, requestCode, verifyCode }) {
  const [challenge, setChallenge] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ text: "", ok: true });

  const ready = config?.github && config?.telegram;
  const codeReady = code.replace(/[^A-Za-z0-9]/g, "").length >= 8;

  async function onRequest() {
    setBusy(true);
    setMsg({ text: "", ok: true });
    try {
      setChallenge(await requestCode());
      setMsg({ text: "Đã gửi mã về Telegram admin · hết hạn sau 5 phút", ok: true });
    } catch (err) {
      setMsg({ text: err.message, ok: false });
    } finally {
      setBusy(false);
    }
  }

  async function onVerify(e) {
    e.preventDefault();
    if (!codeReady) return;
    setBusy(true);
    setMsg({ text: "", ok: true });
    try {
      await verifyCode(challenge, code);
    } catch (err) {
      setMsg({ text: err.message, ok: false });
      setBusy(false);
    }
  }

  const step = !ready ? "unconfigured" : challenge ? "code" : "request";

  return (
    <motion.div
      variants={panelVariants}
      initial="hidden"
      animate="show"
      exit="exit"
      className={[
        "relative isolate mb-10 overflow-hidden rounded-[32px] [--accent:96_165_250] [--accent-2:167_139_250]",
        "border border-white/[0.08] bg-white/[0.03] backdrop-blur-[40px] backdrop-saturate-[1.8]",
        "shadow-[0_24px_48px_-12px_rgba(0,0,0,0.75),inset_0_1px_1px_rgba(255,255,255,0.15),inset_0_-1px_1px_rgba(0,0,0,0.5)]",
      ].join(" ")}
    >
      <div aria-hidden="true" className="liquid-parallax opacity-60" />
      <div aria-hidden="true" className="liquid-sheen" />
      <div aria-hidden="true" className="liquid-rim opacity-80" />
      <div aria-hidden="true" className="liquid-edge" />

      <div className="relative z-10 flex flex-col gap-6 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <motion.div variants={itemVariants} className="flex items-center gap-4">
          <div className="relative grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-sky-400 to-indigo-600 shadow-[0_10px_28px_-6px_rgba(96,165,250,0.7),inset_0_1px_1px_rgba(255,255,255,0.55)] motion-safe:animate-float">
            <span aria-hidden="true" className="absolute inset-x-1.5 top-1 h-1/2 rounded-xl bg-gradient-to-b from-white/45 to-white/0" />
            <KeyRound className="relative size-5 text-white" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-lg font-medium tracking-[-0.02em] text-white/95">Đăng nhập để chạy automation</h3>
            <p className="mt-0.5 text-sm text-white/50">Mã đăng nhập một lần sẽ được gửi về Telegram của admin.</p>
          </div>
        </motion.div>

        <AnimatePresence mode="wait" initial={false}>
          {step === "unconfigured" && (
            <motion.p
              key="unconfigured"
              variants={itemVariants}
              initial="hidden"
              animate="show"
              exit="exit"
              className="inline-flex items-center gap-2 rounded-full border border-rose-400/20 bg-rose-500/10 px-4 py-2 text-sm text-rose-200"
            >
              <CircleAlert className="size-4" strokeWidth={2} aria-hidden="true" />
              Server chưa cấu hình GH_PAT / TELEGRAM_BOT_TOKEN / ADMIN_CHAT_ID
            </motion.p>
          )}

          {step === "request" && (
            <motion.div key="request" variants={itemVariants} initial="hidden" animate="show" exit="exit">
              <LiquidButton icon={Send} busy={busy} onClick={onRequest}>
                {busy ? "Đang gửi…" : "Gửi mã qua Telegram"}
              </LiquidButton>
            </motion.div>
          )}

          {step === "code" && (
            <motion.form
              key="code"
              variants={itemVariants}
              initial="hidden"
              animate="show"
              exit="exit"
              onSubmit={onVerify}
              className="flex flex-wrap items-center gap-3"
            >
              <label className="sr-only" htmlFor="login-code">Mã đăng nhập</label>
              <input
                id="login-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="ABCD-EFGH"
                autoFocus
                autoComplete="one-time-code"
                spellCheck={false}
                maxLength={12}
                className={[
                  "w-44 rounded-full border border-white/10 bg-black/30 px-5 py-2.5 text-center font-mono text-sm uppercase",
                  "tracking-[0.3em] text-white placeholder:text-white/20 backdrop-blur-md outline-none",
                  "shadow-[inset_0_2px_6px_rgba(0,0,0,0.5),inset_0_-1px_0_rgba(255,255,255,0.06)]",
                  "transition-[border-color,box-shadow] duration-300 focus:border-blue-400/50",
                  "focus:shadow-[inset_0_2px_6px_rgba(0,0,0,0.5),0_0_0_4px_rgba(59,130,246,0.15)]",
                ].join(" ")}
              />
              <LiquidButton type="submit" icon={ShieldCheck} busy={busy} disabled={!codeReady}>
                Xác nhận
              </LiquidButton>
              <GlassButton icon={RotateCcw} onClick={onRequest} disabled={busy}>
                Gửi lại
              </GlassButton>
            </motion.form>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {msg.text && (
          <motion.p
            key={msg.text}
            variants={itemVariants}
            initial="hidden"
            animate="show"
            exit="exit"
            className={`relative z-10 -mt-2 px-6 pb-6 text-sm sm:px-8 sm:pb-7 ${msg.ok ? "text-emerald-300/90" : "text-rose-300"}`}
            role="status"
          >
            {msg.ok ? "📨 " : "✕ "}{msg.text}
          </motion.p>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
