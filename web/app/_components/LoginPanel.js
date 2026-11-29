"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CircleAlert, KeyRound, RotateCcw, Send, ShieldCheck } from "lucide-react";
import { GLASS_SURFACE, GlassLayers } from "./GlassPanel";
import { GlassButton, LiquidButton } from "./LiquidButton";
import { fadeVariants, panelVariants } from "./motion";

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
      className={`${GLASS_SURFACE} mb-8 rounded-[28px] border border-white/[0.08]`}
    >
      <GlassLayers />
      <div aria-hidden="true" className="pointer-events-none absolute -left-20 -top-24 size-64 rounded-full bg-[#5b0f1f]/40 blur-3xl" />

      <div className="relative z-10 flex flex-col gap-6 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <motion.div variants={fadeVariants} className="flex items-center gap-4">
          <div className="grid size-12 shrink-0 place-items-center rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.08] to-white/[0.01] text-rose-200 shadow-[0_0_24px_-6px_rgba(190,40,70,0.6),inset_0_1px_0_rgba(255,255,255,0.12)]">
            <KeyRound className="size-5" strokeWidth={1.5} aria-hidden="true" />
          </div>
          <div>
            <h3 className="font-serif text-2xl font-semibold tracking-[-0.01em] text-stone-100">Đăng nhập để chạy automation</h3>
            <p className="mt-0.5 text-sm text-stone-400">Mã đăng nhập một lần sẽ được gửi về Telegram của admin.</p>
          </div>
        </motion.div>

        <AnimatePresence mode="wait" initial={false}>
          {step === "unconfigured" && (
            <motion.p
              key="unconfigured"
              variants={fadeVariants}
              initial="hidden"
              animate="show"
              exit="exit"
              className="inline-flex items-center gap-2 rounded-full border border-[#dc2626]/30 bg-[#dc2626]/10 px-4 py-2 text-sm text-red-300"
            >
              <CircleAlert className="size-4" strokeWidth={2} aria-hidden="true" />
              Server chưa cấu hình GH_PAT / TELEGRAM_BOT_TOKEN / ADMIN_CHAT_ID
            </motion.p>
          )}

          {step === "request" && (
            <motion.div key="request" variants={fadeVariants} initial="hidden" animate="show" exit="exit">
              <LiquidButton icon={Send} busy={busy} onClick={onRequest}>
                {busy ? "Đang gửi…" : "Gửi mã qua Telegram"}
              </LiquidButton>
            </motion.div>
          )}

          {step === "code" && (
            <motion.form
              key="code"
              variants={fadeVariants}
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
                  "w-44 rounded-full border border-white/10 bg-black/40 px-5 py-2.5 text-center font-mono text-sm uppercase",
                  "tracking-[0.3em] text-stone-100 placeholder:text-stone-700 outline-none backdrop-blur-md",
                  "shadow-[inset_0_2px_6px_rgba(0,0,0,0.6),inset_0_-1px_0_rgba(255,255,255,0.05)]",
                  "transition-[border-color,box-shadow] duration-300 focus:border-[#d4a64a]/50",
                  "focus:shadow-[inset_0_2px_6px_rgba(0,0,0,0.6),0_0_0_4px_rgba(212,166,74,0.12)]",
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
            variants={fadeVariants}
            initial="hidden"
            animate="show"
            exit="exit"
            className={`relative z-10 -mt-2 px-6 pb-6 text-sm sm:px-8 sm:pb-7 ${msg.ok ? "text-emerald-300/90" : "text-red-400"}`}
            role="status"
          >
            {msg.text}
          </motion.p>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
