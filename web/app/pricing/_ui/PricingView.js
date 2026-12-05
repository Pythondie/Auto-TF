"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle, Check, CheckCircle2, CloudDownload, CloudUpload, Copy, Crown, Gem, Loader2, LogOut, Palette, QrCode, Send, ShieldCheck, Sparkles, X,
} from "lucide-react";
import Link from "next/link";
import { FREE_PERKS, vipPerks } from "@/lib/plans";
import { api } from "../../_lib/api";
import { refreshPlan, setPlan, setThemePref, usePlan } from "../../_lib/plan";
import { exportVault, importVault, loadVault } from "../../_lib/vault";
import { purgePrivateCache } from "../../_lib/pwa";
import { GLASS_SURFACE, GlassLayers } from "../../_components/GlassPanel";
import { GlassButton, LiquidButton } from "../../_components/LiquidButton";

const LOGIN_POLL_MS = 4000;
const PAYMENT_POLL_MS = 15_000;
const PAYMENT_POLL_MAX_MS = 45 * 60_000;

const vnd = (n) => `${Number(n || 0).toLocaleString("vi-VN")}đ`;
const fmtDate = (ms) => (ms ? new Date(ms).toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");

/** Tab dang hien? (dung polling khi an tab -> khong ton rate limit) */
function useVisible() {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === "visible");
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  return visible;
}

function Panel({ className = "", children, ...props }) {
  return (
    <section className={`${GLASS_SURFACE} rounded-panel ${className}`} {...props}>
      <GlassLayers />
      <div className="relative z-10">{children}</div>
    </section>
  );
}

function Notice({ tone = "error", children, onClose }) {
  const tones = {
    error: "border-red-400/25 bg-red-500/[0.07] text-red-200",
    ok: "border-emerald-400/25 bg-emerald-500/[0.07] text-emerald-200",
    warn: "border-accent-400/30 bg-accent-400/[0.08] text-accent-200",
  };
  const Icon = tone === "ok" ? CheckCircle2 : AlertTriangle;
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`flex items-start gap-2 rounded-2xl border px-3.5 py-2.5 text-sm ${tones[tone]}`}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1 break-words">{children}</p>
      {onClose && (
        <button type="button" onClick={onClose} aria-label="Đóng" className="shrink-0 opacity-70 hover:opacity-100"><X className="size-4" /></button>
      )}
    </div>
  );
}

function TierChip({ me }) {
  if (!me) return <span className="skeleton h-7 w-40 rounded-full" />;
  const map = {
    guest: { label: "Khách", cls: "border-white/10 text-stone-300" },
    user: { label: `Thành viên${me.user?.username ? ` · @${me.user.username}` : ""}`, cls: "border-white/15 text-stone-200" },
    vip: { label: `VIP tới ${fmtDate(me.user?.vipExpiresAt)}`, cls: "border-accent-400/50 text-accent-200 shadow-[0_0_24px_-8px_color-mix(in_srgb,var(--color-accent-400)_80%,transparent)]" },
    admin: { label: "Admin · toàn quyền", cls: "border-violet-300/30 text-violet-200" },
  };
  const t = map[me.role] || map.guest;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border bg-black/30 px-3 py-1 text-xs font-medium backdrop-blur-md ${t.cls}`}>
      {me.role === "vip" ? <Crown className="size-3.5" aria-hidden="true" /> : <ShieldCheck className="size-3.5" aria-hidden="true" />}
      {t.label}
    </span>
  );
}

function Perk({ children, gold }) {
  return (
    <li className="flex items-start gap-2.5 text-sm leading-relaxed text-stone-300">
      <span className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border ${gold ? "border-accent-400/50 bg-accent-400/15 text-accent-200" : "border-white/10 bg-white/[0.04] text-stone-400"}`}>
        <Check className="size-3" strokeWidth={2.5} aria-hidden="true" />
      </span>
      <span>{children}</span>
    </li>
  );
}

function CopyRow({ label, value, highlight = false }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(String(value));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* trinh duyet chan clipboard */ }
  }
  return (
    <div className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 ${highlight ? "border-accent-400/40 bg-accent-400/[0.08]" : "border-white/[0.07] bg-white/[0.03]"}`}>
      <div className="min-w-0">
        <p className="text-xs uppercase tracking-[0.18em] text-stone-500">{label}</p>
        <p className={`truncate font-mono text-sm ${highlight ? "font-semibold text-accent-200" : "text-stone-200"}`}>{value}</p>
      </div>
      <button type="button" onClick={copy} aria-label={`Sao chép ${label}`}
        className="grid size-8 shrink-0 place-items-center rounded-full border border-white/10 text-stone-400 transition hover:border-white/25 hover:text-white">
        {copied ? <Check className="size-4 text-emerald-300" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------- dang nhap Telegram
function LoginBox({ login, onCheck, onCancel, checking }) {
  return (
    <Panel className="p-5 sm:p-6 motion-safe:animate-rise" aria-live="polite">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.3em] text-stone-500">Đăng nhập bằng Telegram</p>
          <h2 className="mt-1 font-display text-2xl text-stone-100">Xác nhận trong bot @{login.bot}</h2>
        </div>
        <button type="button" onClick={onCancel} aria-label="Huỷ đăng nhập" className="text-stone-500 hover:text-white"><X className="size-5" /></button>
      </div>
      {login.match && (
        <div className="mt-4 flex items-center gap-4 rounded-2xl border border-white/10 bg-black/25 px-4 py-3" data-testid="login-match">
          <span className="font-display text-4xl tabular-nums tracking-[0.15em] text-accent-200" aria-label={`Mã xác nhận ${login.match.split("").join(" ")}`}>{login.match}</span>
          <span className="text-xs leading-relaxed text-stone-400">Mã xác nhận – trong bot hãy chọn <b className="text-stone-200">đúng số này</b>. Mã chỉ hiện trên trình duyệt của bạn, chống kẻ gian gửi link đăng nhập hộ.</span>
        </div>
      )}
      <ol className="mt-4 space-y-2 text-sm text-stone-300">
        <li>1. Bấm <b>Mở Telegram</b> → trong bot bấm <b>Start</b> (Bắt đầu).</li>
        <li>2. {login.match ? <>Bot hỏi mã số → chọn <b>{login.match}</b>.</> : "Xác nhận trong bot."}</li>
        <li>3. Quay lại trang này – trang tự đăng nhập sau vài giây.</li>
      </ol>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <a href={login.link} target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-control border-t border-sky-100/30 bg-gradient-to-b from-telegram-400 to-telegram-600 px-5 py-2.5 text-sm font-semibold text-white shadow-[0_0_22px_-6px_color-mix(in_srgb,var(--color-telegram-400)_80%,transparent),inset_0_1px_0_color-mix(in_srgb,var(--color-white)_30%,transparent)] transition hover:brightness-110">
          <Send className="size-4" aria-hidden="true" /> Mở Telegram
        </a>
        <GlassButton icon={checking ? Loader2 : CheckCircle2} iconClassName={checking ? "animate-spin" : ""} onClick={onCheck} disabled={checking}>
          Tôi đã xác nhận
        </GlassButton>
      </div>
      <p className="mt-4 flex items-center gap-2 text-xs text-stone-500">
        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> Đang chờ xác nhận · link hết hạn lúc {new Date(login.expiresAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}
      </p>
    </Panel>
  );
}

// ---------------------------------------------------------------------------- QR thanh toan
function PaymentBox({ payment, plan, checking, onCheck }) {
  const { qr } = payment;
  return (
    <Panel className="p-5 sm:p-7 motion-safe:animate-rise" aria-live="polite">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.3em] text-stone-500">Mã yêu cầu {payment.id}</p>
          <h2 className="mt-1 font-display text-3xl text-stone-100">Quét mã để chuyển khoản</h2>
        </div>
        <span className="inline-flex items-center gap-2 rounded-full border border-accent-400/40 bg-accent-400/10 px-3 py-1 text-xs text-accent-200">
          <span className="size-2 rounded-full bg-accent-400 motion-safe:animate-pulse-brass" aria-hidden="true" /> Đang chờ admin duyệt
        </span>
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-[minmax(0,300px)_1fr]">
        <div className="mx-auto w-full max-w-[300px]">
          <div className="rounded-3xl border border-white/10 bg-white p-3 shadow-[0_0_60px_-20px_color-mix(in_srgb,var(--color-accent-400)_70%,transparent)]">
            {/* Anh VietQR tu img.vietqr.io: so tien + noi dung dien san, app ngan hang nao cung quet duoc */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr.url} alt={`Mã VietQR chuyển ${vnd(payment.amount)} tới ${qr.bankName} ${qr.accountNo}, nội dung ${payment.content}`}
              className="aspect-square w-full rounded-2xl object-contain" referrerPolicy="no-referrer" />
          </div>
          <p className="mt-2 text-center text-xs text-stone-500">Mở app ngân hàng → Quét QR</p>
        </div>
        <div className="space-y-2.5">
          <CopyRow label="Ngân hàng" value={qr.bankName} />
          <CopyRow label="Số tài khoản" value={qr.accountNo} />
          <CopyRow label="Chủ tài khoản" value={qr.accountName} />
          <CopyRow label="Số tiền" value={payment.amount} />
          <CopyRow label="Nội dung chuyển khoản" value={payment.content} highlight />
          <ul className="space-y-1 pt-2 text-xs leading-relaxed text-stone-400">
            <li>• Chuyển <b className="text-stone-200">đúng số tiền {vnd(payment.amount)}</b> và <b className="text-stone-200">đúng nội dung</b> để admin đối soát nhanh.</li>
            <li>• Admin nhận thông báo qua Telegram và bấm Duyệt → VIP {plan?.days || 30} ngày kích hoạt tự động, bot nhắn tin xác nhận cho bạn.</li>
            <li>• Trang này tự cập nhật khi được duyệt.</li>
          </ul>
          <div className="pt-1">
            <GlassButton icon={checking ? Loader2 : CheckCircle2} iconClassName={checking ? "animate-spin" : ""} onClick={onCheck} disabled={checking}>
              Kiểm tra trạng thái
            </GlassButton>
          </div>
        </div>
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------------------- quyen loi VIP
function VipTools({ me }) {
  const plan = usePlan();
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState(null);
  const vipOwner = me.role === "vip";

  async function backup() {
    setBusy("up");
    setMsg(null);
    try {
      loadVault();
      const data = exportVault();
      if (data.scope !== "guest") throw new Error("Đang ở phiên admin – dữ liệu admin đã đồng bộ Turso.");
      const res = await api("/api/me/vault", { method: "POST", body: JSON.stringify({ tables: data.tables }) });
      setMsg({ tone: "ok", text: `Đã sao lưu ${res.count} mục lên Cloud (${(res.size / 1024).toFixed(1)} KB) lúc ${fmtDate(res.updatedAt)}.` });
    } catch (err) {
      setMsg({ tone: "error", text: err.message });
    } finally {
      setBusy("");
    }
  }

  async function restore() {
    setBusy("down");
    setMsg(null);
    try {
      const res = await api("/api/me/vault");
      if (res.empty) throw new Error("Chưa có bản sao lưu nào trên Cloud.");
      const { added, skipped } = importVault(JSON.stringify({ tables: res.tables }));
      setMsg({ tone: "ok", text: `Đã khôi phục ${added} mục từ bản sao lưu ${fmtDate(res.updatedAt)}${skipped ? ` · bỏ qua ${skipped} mục lỗi` : ""}.` });
    } catch (err) {
      setMsg({ tone: "error", text: err.message });
    } finally {
      setBusy("");
    }
  }

  return (
    <Panel className="p-5 sm:p-6 motion-safe:animate-rise">
      <p className="font-mono text-xs uppercase tracking-[0.3em] text-accent-400/80">Quyền lợi VIP</p>
      <h2 className="mt-1 font-display text-2xl text-stone-100">Phòng VIP của bạn</h2>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-stone-200"><Palette className="size-4 text-accent-400" aria-hidden="true" /> Theme độc quyền</p>
          <p className="mt-1 text-xs text-stone-400">“Hoàng kim” đổi ánh sáng nền và chữ tiêu đề sang vàng kim trên mọi trang.</p>
          <div className="mt-3 flex gap-2" role="radiogroup" aria-label="Chọn theme">
            {[["gold", "Hoàng kim"], ["classic", "Gothic cổ điển"]].map(([id, label]) => (
              <button key={id} type="button" role="radio" aria-checked={plan.theme === id} onClick={() => setThemePref(id)}
                className={`rounded-full border px-3 py-1.5 text-xs transition ${plan.theme === id ? "border-accent-400/60 bg-accent-400/15 text-accent-200" : "border-white/10 text-stone-400 hover:text-white"}`}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-stone-200"><CloudUpload className="size-4 text-accent-400" aria-hidden="true" /> Sao lưu Cloud (Turso)</p>
          <p className="mt-1 text-xs text-stone-400">Phim, kênh, bookmark và lịch sử trên trình duyệt này → Cloud. Khôi phục trên máy khác sau khi đăng nhập.</p>
          {vipOwner ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <GlassButton icon={busy === "up" ? Loader2 : CloudUpload} iconClassName={busy === "up" ? "animate-spin" : ""} onClick={backup} disabled={Boolean(busy)}>Sao lưu</GlassButton>
              <GlassButton icon={busy === "down" ? Loader2 : CloudDownload} iconClassName={busy === "down" ? "animate-spin" : ""} onClick={restore} disabled={Boolean(busy)}>Khôi phục</GlassButton>
            </div>
          ) : (
            <p className="mt-3 text-xs text-stone-500">Admin: dữ liệu đã tự đồng bộ Turso trong ứng dụng Kho dữ liệu.</p>
          )}
        </div>
      </div>
      {msg && <div className="mt-4"><Notice tone={msg.tone} onClose={() => setMsg(null)}>{msg.text}</Notice></div>}
    </Panel>
  );
}

// ---------------------------------------------------------------------------- trang
export default function PricingView({ phone = null }) {
  const [me, setMe] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(null);
  const [login, setLogin] = useState(null); // { link, bot, challenge, match, expiresAt }
  const [busy, setBusy] = useState(""); // login | pay | check | logout
  const pendingSince = useRef(0);
  const visible = useVisible();

  const loadMe = useCallback(async () => {
    try {
      const data = await refreshPlan();
      setMe(data);
      setError(data.error || "");
      return data;
    } catch (err) {
      setError(err.message);
      setMe((m) => m || { role: "guest", vip: false, plan: null, loginAvailable: false });
      return null;
    }
  }, []);

  useEffect(() => {
    // /api/session cap CSRF token cho cac POST (dang nhap / tao ma) truoc
    api("/api/session").catch(() => {}).finally(loadMe);
  }, [loadMe]);

  // ---- dang nhap Telegram
  async function startLogin() {
    setBusy("login");
    setError("");
    try {
      const res = await api("/api/auth/telegram/start", { method: "POST" });
      setLogin({ link: res.link, bot: res.bot, challenge: res.challenge, match: res.match, expiresAt: Date.now() + res.expiresIn * 1000 });
      window.open(res.link, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  const checkLogin = useCallback(async (manual = false) => {
    if (!login) return;
    if (manual) setBusy("check");
    try {
      const res = await api("/api/auth/telegram/poll", { method: "POST", body: JSON.stringify({ challenge: login.challenge }) });
      if (res.status === "done") {
        setLogin(null);
        setNotice({ tone: "ok", text: `Đã đăng nhập${res.user?.username ? ` · @${res.user.username}` : ""}. Bây giờ bạn có thể tạo mã thanh toán.` });
        await api("/api/session").catch(() => {});
        await loadMe();
      } else if (manual) {
        setNotice({ tone: "warn", text: "Chưa nhận được xác nhận – trong bot hãy bấm Start rồi chọn đúng mã số, sau đó thử lại." });
      }
    } catch (err) {
      if (err.status === 410) {
        setLogin(null);
        setError(err.message);
      } else if (manual) setError(err.message);
    } finally {
      if (manual) setBusy("");
    }
  }, [login, loadMe]);

  // Hoi server moi 4 giay khi dang cho xac nhan (dung khi an tab / het han link)
  const checkRef = useRef(checkLogin);
  checkRef.current = checkLogin;
  useEffect(() => {
    if (!login || !visible) return undefined;
    const t = setInterval(() => {
      if (Date.now() > login.expiresAt) {
        setLogin(null);
        setError("Link đăng nhập đã hết hạn – bấm lại để tạo link mới.");
        return;
      }
      checkRef.current(false);
    }, LOGIN_POLL_MS);
    return () => clearInterval(t);
  }, [login, visible]);

  // ---- thanh toan
  async function createQr() {
    setBusy("pay");
    setError("");
    setNotice(null);
    try {
      const res = await api("/api/payment/create-vietqr", { method: "POST" });
      setMe((m) => ({ ...m, payment: res.request }));
      pendingSince.current = Date.now();
      if (res.reused) setNotice({ tone: "warn", text: "Bạn đã có một mã đang chờ duyệt – hiển thị lại mã đó (không cần tạo mã mới)." });
    } catch (err) {
      setError(err.message);
      if (err.status === 401) loadMe();
    } finally {
      setBusy("");
    }
  }

  const pending = me?.payment?.status === "pending" && me.payment.qr;
  const wasVip = useRef(null);
  useEffect(() => {
    if (!me) return;
    if (wasVip.current === false && me.vip && me.role === "vip") {
      setNotice({ tone: "ok", text: `VIP đã được kích hoạt tới ${fmtDate(me.user?.vipExpiresAt)}. Cảm ơn bạn đã ủng hộ!` });
    }
    wasVip.current = me.vip;
  }, [me]);

  useEffect(() => {
    if (!pending || !visible) return undefined;
    pendingSince.current ||= Date.now();
    if (Date.now() - pendingSince.current > PAYMENT_POLL_MAX_MS) return undefined;
    const t = setInterval(loadMe, PAYMENT_POLL_MS);
    return () => clearInterval(t);
  }, [pending, visible, loadMe]);

  async function checkPayment() {
    setBusy("check");
    pendingSince.current = Date.now();
    await loadMe();
    setBusy("");
  }

  async function logout(all = false) {
    // all = true: thu hoi moi phien cua tai khoan tren server (dien thoai / may khac / cookie bi sao chep)
    setBusy("logout");
    await api("/api/auth/logout", { method: "POST", body: JSON.stringify({ all }) }).catch(() => {});
    purgePrivateCache();
    setPlan({ role: "guest", vip: false });
    setLogin(null);
    setNotice(null);
    await loadMe();
    setBusy("");
  }

  const plan = me?.plan;
  const role = me?.role;
  const member = role === "user" || role === "vip";
  const latest = me?.payment;

  let cta;
  if (!me) cta = <span className="skeleton block h-11 w-full rounded-full" />;
  else if (role === "admin") cta = <p className="text-center text-sm text-violet-200/80">Tài khoản admin đã có toàn quyền VIP.</p>;
  else if (plan && !plan.configured) cta = <LiquidButton tone="muted" disabled className="w-full">Tạm ngừng nhận thanh toán</LiquidButton>;
  else if (!member) {
    cta = me.loginAvailable
      ? <LiquidButton tone="brass" icon={Send} busy={busy === "login"} onClick={startLogin} className="w-full">Đăng nhập Telegram để nâng cấp</LiquidButton>
      : <LiquidButton tone="muted" disabled className="w-full">Đăng nhập tạm thời không khả dụng</LiquidButton>;
  } else if (pending) {
    cta = <LiquidButton tone="muted" disabled className="w-full">Đang chờ duyệt mã {latest.id}</LiquidButton>;
  } else {
    cta = (
      <LiquidButton tone="brass" icon={QrCode} busy={busy === "pay"} onClick={createQr} className="w-full">
        {role === "vip" ? `Gia hạn thêm ${plan?.days || 30} ngày` : "Tạo mã thanh toán"}
      </LiquidButton>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm leading-relaxed text-stone-400">
          Ủng hộ Tộc vinhuni bằng gói VIP: thanh toán một lần qua chuyển khoản VietQR, admin xác nhận trên Telegram,
          không tự động gia hạn, không lưu thông tin thẻ.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <TierChip me={me} />
          {member && <GlassButton icon={busy === "logout" ? Loader2 : LogOut} iconClassName={busy === "logout" ? "animate-spin" : ""} onClick={() => logout()} disabled={busy === "logout"} className="px-3 py-1.5 text-xs">Đăng xuất</GlassButton>}
          {member && <GlassButton icon={ShieldCheck} onClick={() => logout(true)} disabled={busy === "logout"} className="px-3 py-1.5 text-xs" title="Thu hồi mọi phiên đăng nhập (điện thoại, máy khác, cookie bị sao chép)">Đăng xuất mọi thiết bị</GlassButton>}
        </div>
      </div>

      {error && <Notice onClose={() => setError("")}>{error}</Notice>}
      {notice && <Notice tone={notice.tone} onClose={() => setNotice(null)}>{notice.text}</Notice>}
      {latest?.status === "rejected" && !pending && (
        <Notice tone="warn">Yêu cầu {latest.id} chưa được duyệt. Nếu bạn đã chuyển khoản, hãy liên hệ admin kèm biên lai và nội dung {latest.content}.</Notice>
      )}

      {login && <LoginBox login={login} checking={busy === "check"} onCheck={() => checkLogin(true)} onCancel={() => setLogin(null)} />}
      {pending && <PaymentBox payment={latest} plan={plan} checking={busy === "check"} onCheck={checkPayment} />}

      <div className="grid gap-6 md:grid-cols-2">
        {/* Goi Khach */}
        <Panel className="flex flex-col p-6 sm:p-8">
          <p className="font-mono text-xs uppercase tracking-[0.3em] text-stone-500">Guest</p>
          <h2 className="mt-2 font-display text-3xl text-stone-100">Khách</h2>
          <p className="mt-4 flex items-baseline gap-2">
            <span className="font-display text-5xl text-stone-200">0đ</span>
            <span className="text-sm text-stone-500">miễn phí mãi mãi</span>
          </p>
          <div className="hairline my-6" />
          <ul className="flex-1 space-y-3">{FREE_PERKS.map((p) => <Perk key={p}>{p}</Perk>)}</ul>
          <div className="mt-8">
            <LiquidButton tone="muted" disabled className="w-full">{me && !me.vip ? "Gói hiện tại" : "Gói cơ bản"}</LiquidButton>
          </div>
        </Panel>

        {/* Goi VIP */}
        <Panel className="flex flex-col p-6 shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-accent-400)_25%,transparent),0_0_80px_-30px_color-mix(in_srgb,var(--color-accent-400)_70%,transparent),0_24px_60px_-20px_rgb(var(--shade)/0.9)] sm:p-8">
          <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full bg-accent-400/20 blur-3xl" />
          <div className="flex items-center justify-between gap-3">
            <p className="font-mono text-xs uppercase tracking-[0.3em] text-accent-400/80">Premium</p>
            <span className="inline-flex items-center gap-1 rounded-full border border-accent-400/40 bg-accent-400/10 px-2.5 py-0.5 text-xs text-accent-200">
              <Sparkles className="size-3" aria-hidden="true" /> Khuyên dùng
            </span>
          </div>
          <h2 className="mt-2 flex items-center gap-2 font-display text-3xl text-stone-100"><Gem className="size-6 text-accent-400" aria-hidden="true" /> VIP</h2>
          <p className="mt-4 flex items-baseline gap-2">
            {plan ? <span className="text-gold font-display text-5xl font-semibold">{vnd(plan.amount)}</span> : <span className="skeleton inline-block h-12 w-44 rounded-xl" />}
            <span className="text-sm text-stone-500">/ {plan?.days || 30} ngày</span>
          </p>
          <div className="hairline my-6" />
          <ul className="flex-1 space-y-3">{vipPerks(phone).map((p) => <Perk key={p} gold>{p}</Perk>)}</ul>
          <div className="mt-8 space-y-2">
            {cta}
            <p className="text-center text-xs text-stone-500">Chuyển khoản {plan?.bankName || "BIDV"} qua VietQR · duyệt thủ công qua Telegram</p>
            <p className="text-center text-xs leading-relaxed text-stone-500" data-testid="pricing-consent">
              Khi đăng nhập hoặc thanh toán, bạn đồng ý với{" "}
              <Link href="/dieu-khoan" prefetch={false} className="text-stone-300 underline underline-offset-2 hover:text-accent-100">Điều khoản sử dụng</Link>{" "}
              (gồm chính sách hoàn tiền) và{" "}
              <Link href="/chinh-sach-bao-mat" prefetch={false} className="text-stone-300 underline underline-offset-2 hover:text-accent-100">Chính sách bảo mật</Link>.
            </p>
          </div>
        </Panel>
      </div>

      {me && (me.vip || role === "admin") && <VipTools me={me} />}

      <Panel className="p-6 sm:p-8">
        <h2 className="font-display text-2xl text-stone-100">Thanh toán diễn ra thế nào?</h2>
        <ol className="mt-4 grid gap-4 text-sm text-stone-400 sm:grid-cols-3">
          <li className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-4"><b className="text-stone-200">1. Đăng nhập Telegram</b><br />Bấm Start trong bot – không cần mật khẩu, không cần số điện thoại.</li>
          <li className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-4"><b className="text-stone-200">2. Quét VietQR</b><br />Số tiền và nội dung <code className="text-accent-200">NAPVIP_…</code> điền sẵn, app ngân hàng nào cũng quét được.</li>
          <li className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-4"><b className="text-stone-200">3. Admin duyệt</b><br />Admin đối soát giao dịch rồi bấm Duyệt trên Telegram → VIP kích hoạt và bot nhắn xác nhận.</li>
        </ol>
      </Panel>
    </div>
  );
}
