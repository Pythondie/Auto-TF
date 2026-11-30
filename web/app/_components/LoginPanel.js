"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CircleAlert, KeyRound, RotateCcw, Send, ShieldCheck } from "lucide-react";
import { GLASS_SURFACE, GlassLayers } from "./GlassPanel";
import { GlassButton, LiquidButton } from "./LiquidButton";
import { fadeVariants, panelVariants } from "./motion";

/**
 * Panel kinh dang nhap admin bang ma OTP 6 so gui qua Telegram. Chi render phia client (sau khi tai session),
 * nen duoc dung variants day du cua Framer Motion ma khong vi pham CSP.
 * Nut "Gui lai" khoa 60 giay (server cung chan 1 ma / 60 giay - day chi la phan anh tren giao dien).
 */
export default function LoginPanel({ config, requestCode, verifyCode }) {
  const [challenge, setChallenge] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ text: "", ok: true });
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [, setTick] = useState(0);

  const ready = config?.github && config?.telegram;
  const codeReady = code.length === 6;
  const wait = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));

  useEffect(() => {
    if (!cooldownUntil) return undefined;
    const t = setInterval(() => {
      setTick((n) => n + 1);
      if (Date.now() >= cooldownUntil) setCooldownUntil(0);
    }, 1000);
    return () => clearInterval(t);
  }, [cooldownUntil]);

  async function onRequest() {
    if (wait) return;
    setBusy(true);
    setMsg({ text: "", ok: true });
    try {
      const data = await requestCode();
      setChallenge(data.challenge);
      setCode("");
      setCooldownUntil(Date.now() + (data.cooldown || 60) * 1000);
      setMsg({ text: `Đã gửi mã 6 số về Telegram admin · hết hạn sau ${Math.round((data.expiresIn || 300) / 60)} phút`, ok: true });
    } catch (err) {
      const m = /sau (\d+) giây/.exec(err.message || "");
      if (m) setCooldownUntil(Date.now() + Number(m[1]) * 1000);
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
      className={`${GLASS_SURFACE} mb-8 rounded-panel border border-white/[0.08]`}
    >
      <GlassLayers />
      <div aria-hidden="true" className="pointer-events-none absolute -left-20 -top-24 size-64 rounded-full bg-blood-800/40 blur-3xl" />

      <div className="relative z-10 flex flex-col gap-6 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <motion.div variants={fadeVariants} className="flex items-center gap-4">
          <div className="grid size-12 shrink-0 place-items-center rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.08] to-white/[0.01] text-rose-200 shadow-[0_0_24px_-6px_color-mix(in_srgb,var(--color-rose-700)_60%,transparent),inset_0_1px_0_color-mix(in_srgb,var(--color-white)_12%,transparent)]">
            <KeyRound className="size-5" strokeWidth={1.5} aria-hidden="true" />
          </div>
          <div>
            <h3 className="font-display text-2xl font-semibold tracking-[-0.01em] text-stone-100">Đăng nhập để chạy automation</h3>
            <p className="mt-0.5 text-sm text-stone-400">Mã OTP 6 số (hết hạn sau 5 phút) sẽ được gửi về Telegram của admin. Khách vẫn dùng tự do mọi ứng dụng trên Dock.</p>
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
              className="inline-flex items-center gap-2 rounded-full border border-blood-500/30 bg-blood-500/10 px-4 py-2 text-sm text-red-300"
            >
              <CircleAlert className="size-4" strokeWidth={2} aria-hidden="true" />
              Server chưa cấu hình GH_PAT / TELEGRAM_BOT_TOKEN / ADMIN_TELEGRAM_ID
            </motion.p>
          )}

          {step === "request" && (
            <motion.div key="request" variants={fadeVariants} initial="hidden" animate="show" exit="exit">
              <LiquidButton icon={Send} busy={busy} onClick={onRequest} disabled={wait > 0}>
                {busy ? "Đang gửi…" : wait ? `Gửi lại sau ${wait}s` : "Gửi mã qua Telegram"}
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
              <label className="sr-only" htmlFor="login-code">Mã OTP 6 số</label>
              <input
                id="login-code"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="000000"
                // O nhap ma chi hien SAU khi nguoi dung bam "Gui ma" -> dua focus vao dung cho can go
                // eslint-disable-next-line jsx-a11y/no-autofocus
                autoFocus
                inputMode="numeric"
                pattern="[0-9]{6}"
                autoComplete="one-time-code"
                spellCheck={false}
                maxLength={6}
                className={[
                  "w-44 rounded-full border border-white/10 bg-black/40 px-5 py-2.5 text-center font-mono text-sm uppercase",
                  "tracking-[0.3em] text-stone-100 placeholder:text-stone-500 outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] backdrop-blur-md",
                  "shadow-[inset_0_2px_6px_rgb(var(--shade)/0.6),inset_0_-1px_0_color-mix(in_srgb,var(--color-white)_5%,transparent)]",
                  "transition-[border-color,box-shadow] duration-300 focus:border-accent-400/50",
                  "focus:shadow-[inset_0_2px_6px_rgb(var(--shade)/0.6),0_0_0_4px_color-mix(in_srgb,var(--color-accent-400)_12%,transparent)]",
                ].join(" ")}
              />
              <LiquidButton type="submit" icon={ShieldCheck} busy={busy} disabled={!codeReady}>
                Xác nhận
              </LiquidButton>
              <GlassButton icon={RotateCcw} onClick={onRequest} disabled={busy || wait > 0}>
                {wait ? `Gửi lại (${wait}s)` : "Gửi lại"}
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
