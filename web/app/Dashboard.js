"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { Gift, Lock, LogOut, Play, Rocket, ShieldCheck, ShoppingBag, Zap } from "lucide-react";
import { AUTOMATIONS } from "@/lib/automations";
import { CLIENT_HEADER, CLIENT_HEADER_VALUE, CSRF_HEADER } from "@/lib/site";
import GlassCard from "./_components/GlassCard";
import LoginPanel from "./_components/LoginPanel";
import StatusBadge from "./_components/StatusBadge";
import { GlassButton, LiquidButton } from "./_components/LiquidButton";
import { actionsVariants, itemVariants, popVariants } from "./_components/motion";

// ---------------------------------------------------------------------------
// API client (custom header + CSRF token chi giu trong bo nho)
// ---------------------------------------------------------------------------
let csrfToken = null;

async function request(path, options) {
  const res = await fetch(path, {
    ...options,
    credentials: "same-origin",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      [CLIENT_HEADER]: CLIENT_HEADER_VALUE,
      ...(csrfToken ? { [CSRF_HEADER]: csrfToken } : {}),
      ...(options.headers || {}),
    },
  });
  let data = {};
  try {
    data = await res.json();
  } catch { /* bo qua */ }
  return { res, data };
}

async function api(path, options = {}) {
  let { res, data } = await request(path, options);
  // Token CSRF het han / chua co -> lay token moi roi thu lai 1 lan
  if (res.status === 403 && String(data.error || "").includes("CSRF") && path !== "/api/session") {
    const fresh = await request("/api/session", {});
    if (fresh.res.ok) csrfToken = fresh.data.csrfToken || null;
    ({ res, data } = await request(path, options));
  }
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  if (path === "/api/session") csrfToken = data.csrfToken || null;
  return data;
}

// ---------------------------------------------------------------------------
// Giao dien tung automation: icon lucide + mau accent (Tailwind class tinh)
// ---------------------------------------------------------------------------
const VISUALS = {
  rewards: {
    icon: Gift,
    accent: { vars: "[--accent:139_92_246] [--accent-2:59_130_246]", icon: "from-violet-400 to-indigo-600" },
  },
  shopee: {
    icon: ShoppingBag,
    accent: { vars: "[--accent:244_63_94] [--accent-2:251_146_60]", icon: "from-rose-400 to-orange-500" },
  },
  osint: {
    icon: ShieldCheck,
    accent: { vars: "[--accent:16_185_129] [--accent-2:34_211_238]", icon: "from-emerald-400 to-teal-600" },
  },
  deploy: {
    icon: Rocket,
    accent: { vars: "[--accent:56_189_248] [--accent-2:167_139_250]", icon: "from-sky-400 to-blue-600" },
  },
};
const FALLBACK_VISUAL = {
  icon: Zap,
  accent: { vars: "[--accent:148_163_184] [--accent-2:100_116_139]", icon: "from-slate-400 to-slate-600" },
};

const ARM_TIMEOUT_MS = 3500;

export default function Dashboard() {
  const [session, setSession] = useState(null); // {authenticated, config}
  const [runs, setRuns] = useState({});
  const [busy, setBusy] = useState({});
  const [armed, setArmed] = useState({}); // bam lan 1 = "xac nhan", lan 2 = chay
  const [notice, setNotice] = useState({});
  const timer = useRef(null);
  const armTimers = useRef({});

  const loadSession = useCallback(async () => {
    try {
      setSession(await api("/api/session"));
    } catch {
      setSession({ authenticated: false, config: {} });
    }
  }, []);

  const loadRuns = useCallback(async () => {
    try {
      const data = await api("/api/workflows");
      setRuns(data.runs || {});
      return data.runs || {};
    } catch (err) {
      if (err.message.includes("đăng nhập")) setSession((s) => ({ ...s, authenticated: false }));
      return {};
    }
  }, []);

  useEffect(() => { loadSession(); }, [loadSession]);

  // Tu lam moi trang thai: 10s/lan khi co workflow dang chay, 60s/lan khi khong
  useEffect(() => {
    if (!session?.authenticated) return undefined;
    let stopped = false;
    async function tick() {
      const latest = await loadRuns();
      if (stopped) return;
      const active = Object.values(latest).some((r) => r && r.status && r.status !== "completed");
      timer.current = setTimeout(tick, active ? 10_000 : 60_000);
    }
    tick();
    return () => {
      stopped = true;
      clearTimeout(timer.current);
    };
  }, [session?.authenticated, loadRuns]);

  useEffect(() => () => Object.values(armTimers.current).forEach(clearTimeout), []);

  async function requestCode() {
    const data = await api("/api/auth/request", { method: "POST" });
    return data.challenge;
  }

  async function verifyCode(challenge, code) {
    await api("/api/auth/verify", { method: "POST", body: JSON.stringify({ challenge, code }) });
    await loadSession();
  }

  function disarm(id) {
    clearTimeout(armTimers.current[id]);
    setArmed((a) => ({ ...a, [id]: false }));
  }

  async function runNow(a) {
    if (!armed[a.id]) {
      setArmed((s) => ({ ...s, [a.id]: true }));
      clearTimeout(armTimers.current[a.id]);
      armTimers.current[a.id] = setTimeout(() => disarm(a.id), ARM_TIMEOUT_MS);
      return;
    }
    disarm(a.id);
    setBusy((b) => ({ ...b, [a.id]: true }));
    setNotice((n) => ({ ...n, [a.id]: null }));
    try {
      await api(`/api/workflows/${a.id}/run`, { method: "POST" });
      setNotice((n) => ({ ...n, [a.id]: { ok: true, text: "Đã kích hoạt · trạng thái cập nhật sau vài giây" } }));
      setTimeout(loadRuns, 4000);
      setTimeout(loadRuns, 12000);
    } catch (err) {
      setNotice((n) => ({ ...n, [a.id]: { ok: false, text: err.message } }));
    } finally {
      setBusy((b) => ({ ...b, [a.id]: false }));
    }
  }

  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    setRuns({});
    loadSession();
  }

  const authed = Boolean(session?.authenticated);

  return (
    <MotionConfig reducedMotion="user">
      <section aria-labelledby="automations-title">
        <div className="mb-6 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.25em] text-white/35">GitHub Actions</p>
            <h2 id="automations-title" className="mt-2 text-2xl font-light tracking-[-0.03em] text-white/90 sm:text-3xl">
              Các automation trong repo
            </h2>
          </div>
          <AnimatePresence>
            {authed && (
              <motion.div key="logout" variants={popVariants} initial="hidden" animate="show" exit="exit">
                <GlassButton icon={LogOut} onClick={logout}>Đăng xuất</GlassButton>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <AnimatePresence mode="wait">
          {session && !authed && (
            <LoginPanel key="login" config={session.config} requestCode={requestCode} verifyCode={verifyCode} />
          )}
        </AnimatePresence>

        <ul className="grid grid-cols-1 gap-5 md:grid-cols-2 md:gap-6">
          {AUTOMATIONS.map((a, i) => {
            const v = VISUALS[a.id] || FALLBACK_VISUAL;
            return (
              <GlassCard key={a.id} automation={a} accent={v.accent} icon={v.icon} index={i}>
                <div className="hairline mb-5" />
                <AnimatePresence mode="wait" initial={false}>
                  {authed ? (
                    <motion.div
                      key="actions"
                      variants={actionsVariants}
                      initial="hidden"
                      animate="show"
                      exit="exit"
                      className="flex flex-col gap-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <motion.div variants={itemVariants} className="min-w-0">
                          <StatusBadge run={runs[a.id]} />
                        </motion.div>
                        <motion.div variants={itemVariants}>
                          <LiquidButton
                            icon={Play}
                            tone={armed[a.id] ? "amber" : "blue"}
                            busy={busy[a.id]}
                            onClick={() => runNow(a)}
                            onBlur={() => armed[a.id] && disarm(a.id)}
                            aria-label={armed[a.id] ? `Xác nhận chạy ${a.name}` : `Chạy ngay ${a.name}`}
                          >
                            {busy[a.id] ? "Đang gửi…" : armed[a.id] ? "Bấm lần nữa" : "Chạy Ngay"}
                          </LiquidButton>
                        </motion.div>
                      </div>
                      <AnimatePresence>
                        {notice[a.id] && (
                          <motion.p
                            key={notice[a.id].text}
                            variants={itemVariants}
                            initial="hidden"
                            animate="show"
                            exit="exit"
                            role="status"
                            className={`text-xs ${notice[a.id].ok ? "text-emerald-300/90" : "text-rose-300"}`}
                          >
                            {notice[a.id].ok ? "🚀 " : "✕ "}{notice[a.id].text}
                          </motion.p>
                        )}
                      </AnimatePresence>
                    </motion.div>
                  ) : (
                    // Render tu server -> chi co `exit` (khong initial/animate => khong sinh style="...")
                    <motion.p
                      key="locked"
                      variants={itemVariants}
                      exit="exit"
                      className="flex items-center gap-2 text-xs text-white/35"
                    >
                      <Lock className="size-3.5" strokeWidth={2} aria-hidden="true" />
                      {session ? "Đăng nhập để chạy ngay" : "Đang kiểm tra phiên…"}
                    </motion.p>
                  )}
                </AnimatePresence>
              </GlassCard>
            );
          })}
        </ul>
      </section>
    </MotionConfig>
  );
}
