"use client";

// Trang /tai-khoan: dang ky / dang nhap bang Telegram -> admin duyet -> luu du lieu len Cloud.
//  - Chua duyet: moi tien ich van dung binh thuong, du lieu chi nam tren trinh duyet.
//  - Da duyet: dong bo Cloud tu dong (Kho du lieu) + sao luu / khoi phuc thu cong.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle, CheckCircle2, Clock3, CloudDownload, CloudUpload, Loader2, LogOut, Send, ShieldCheck, UserCheck, UserX, X,
} from "lucide-react";
import Link from "next/link";
import { api } from "../../_lib/api";
import { refreshPlan, setPlan } from "../../_lib/plan";
import { exportVault, importVault, loadVault } from "../../_lib/vault";
import { purgePrivateCache } from "../../_lib/pwa";
import { GLASS_PANEL, GlassShellLayers } from "../../_components/glass";
import { GlassButton, LiquidButton } from "../../_components/LiquidButton";
import { useFormGuard } from "../../_lib/form-guard";

const LOGIN_POLL_MS = 4000;
const STATUS_POLL_MS = 60_000; // dang cho duyet: hoi lai moi phut (khi tab dang mo)
const STATUS_POLL_MAX_MS = 30 * 60_000;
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
    <section className={`${GLASS_PANEL} rounded-[var(--glass-radius-lg)] ${className}`} {...props}>
      <GlassShellLayers />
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

const STATUS = {
  guest: { label: "Khách", icon: ShieldCheck, cls: "border-white/10 text-stone-300" },
  pending: { label: "Đang chờ duyệt", icon: Clock3, cls: "border-white/20 text-stone-200" },
  approved: { label: "Đã duyệt", icon: UserCheck, cls: "border-emerald-300/40 text-emerald-200" },
  rejected: { label: "Chưa được duyệt", icon: UserX, cls: "border-white/15 text-stone-400" },
  admin: { label: "Admin", icon: ShieldCheck, cls: "border-white/30 text-stone-100" },
};
const statusKey = (me) => (me.role === "admin" ? "admin" : me.user ? me.user.status || "pending" : "guest");

function StatusChip({ me }) {
  if (!me) return <span className="skeleton h-7 w-40 rounded-full" />;
  const t = STATUS[statusKey(me)] || STATUS.guest;
  return (
    <span className={`inline-flex items-center gap-1.5 lg-chip rounded-full border px-3 py-1 text-xs font-medium ${t.cls}`} data-testid="account-status">
      <t.icon className="size-3.5" aria-hidden="true" />
      {t.label}{me.user?.username ? ` · @${me.user.username}` : ""}
    </span>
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
    </Panel>
  );
}

function CloudTools() {
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState(null);

  async function backup() {
    setBusy("up");
    setMsg(null);
    try {
      loadVault();
      const data = exportVault();
      if (data.scope !== "guest") throw new Error("Đang ở phiên admin – dữ liệu admin đã tự đồng bộ.");
      const res = await api("/api/me/vault", { method: "POST", body: JSON.stringify({ tables: data.tables }) });
      setMsg({ tone: "ok", text: `Đã sao lưu ${res.count} mục lên Cloud (${(res.size / 1024).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} KB) lúc ${fmtDate(res.updatedAt)}.` });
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
      <h2 className="font-display text-2xl text-stone-100">Dữ liệu Cloud</h2>
      <p className="mt-2 text-sm leading-relaxed text-stone-400">Phim, kênh, bookmark và lịch sử được đồng bộ tự động trên mọi thiết bị đăng nhập tài khoản này.</p>
      <div className="mt-5 grid gap-4">
        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-stone-200"><CloudUpload className="size-4" aria-hidden="true" /> Bản sao lưu</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <GlassButton icon={busy === "up" ? Loader2 : CloudUpload} iconClassName={busy === "up" ? "animate-spin" : ""} onClick={backup} disabled={Boolean(busy)}>Sao lưu</GlassButton>
              <GlassButton icon={busy === "down" ? Loader2 : CloudDownload} iconClassName={busy === "down" ? "animate-spin" : ""} onClick={restore} disabled={Boolean(busy)}>Khôi phục</GlassButton>
            </div>
        </div>
      </div>
      {msg && <div className="mt-4"><Notice tone={msg.tone} onClose={() => setMsg(null)}>{msg.text}</Notice></div>}
    </Panel>
  );
}

// ---------------------------------------------------------------------------- trang
export default function AccountView() {
  const [me, setMe] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(null);
  const [login, setLogin] = useState(null); // { link, bot, challenge, match, expiresAt }
  const [busy, setBusy] = useState(""); // login | check | logout
  const pendingSince = useRef(0);
  const visible = useVisible();
  const { guard, honeypot } = useFormGuard();

  const loadMe = useCallback(async () => {
    try {
      const data = await refreshPlan();
      setMe(data);
      setError(data.error || "");
      return data;
    } catch (err) {
      setError(err.message);
      setMe((m) => m || { role: "guest", approved: false, user: null, loginAvailable: false });
      return null;
    }
  }, []);

  useEffect(() => {
    // /api/session cap CSRF token cho cac POST (dang nhap) truoc
    api("/api/session").catch(() => {}).finally(loadMe);
  }, [loadMe]);

  // ---- dang nhap Telegram
  async function startLogin() {
    setBusy("login");
    setError("");
    try {
      const res = await api("/api/auth/telegram/start", { method: "POST", body: JSON.stringify(guard()) });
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
        const approved = res.user?.status === "approved";
        setNotice({ tone: "ok", text: approved ? "Đã đăng nhập – dữ liệu được lưu lên Cloud." : "Đã đăng nhập. Yêu cầu đã gửi tới admin – sau khi duyệt bạn sẽ nhận tin nhắn từ bot." });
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

  // ---- cho duyet: hoi lai trang thai moi phut (toi da 30 phut moi lan mo trang)
  const status = me?.user?.status || "";
  const prevStatus = useRef("");
  useEffect(() => {
    if (prevStatus.current === "pending" && status === "approved") {
      setNotice({ tone: "ok", text: "Tài khoản đã được duyệt – dữ liệu bắt đầu đồng bộ lên Cloud." });
    }
    prevStatus.current = status;
  }, [status]);
  useEffect(() => {
    if (status !== "pending" || !visible) return undefined;
    pendingSince.current ||= Date.now();
    if (Date.now() - pendingSince.current > STATUS_POLL_MAX_MS) return undefined;
    const t = setInterval(loadMe, STATUS_POLL_MS);
    return () => clearInterval(t);
  }, [status, visible, loadMe]);

  async function logout(all = false) {
    // all = true: thu hoi moi phien cua tai khoan tren server (dien thoai / may khac / cookie bi sao chep)
    setBusy("logout");
    await api("/api/auth/logout", { method: "POST", body: JSON.stringify({ all }) }).catch(() => {});
    purgePrivateCache();
    setPlan({ role: "guest" });
    setLogin(null);
    setNotice(null);
    await loadMe();
    setBusy("");
  }

  const role = me?.role;
  const member = role === "user";
  const key = me ? statusKey(me) : "";

  let main = null;
  if (!me) main = <span className="skeleton block h-40 w-full rounded-panel" />;
  else if (key === "admin") {
    main = (
      <Panel className="p-6 sm:p-8">
        <h2 className="font-display text-2xl text-stone-100">Phiên admin</h2>
        <p className="mt-2 text-sm leading-relaxed text-stone-400">Dữ liệu admin tự đồng bộ trong ứng dụng Kho dữ liệu. Duyệt tài khoản mới bằng nút trong tin nhắn Telegram của bot.</p>
      </Panel>
    );
  } else if (key === "guest") {
    main = !login && (
      <Panel className="p-6 sm:p-8">
        <h2 className="font-display text-3xl text-stone-100">Đăng ký tài khoản</h2>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-stone-400">
          Mọi tiện ích đều dùng được ngay, không cần tài khoản. Đăng ký bằng Telegram để lưu dữ liệu lên Cloud và dùng lại trên mọi thiết bị – tài khoản mới cần admin duyệt.
        </p>
        <div className="relative mt-6 max-w-sm">
          {honeypot}
          {me.loginAvailable
            ? <LiquidButton tone="brass" icon={Send} busy={busy === "login"} onClick={startLogin} className="w-full" data-testid="account-login">Đăng ký / đăng nhập bằng Telegram</LiquidButton>
            : <LiquidButton tone="muted" disabled className="w-full">Đăng nhập tạm thời không khả dụng</LiquidButton>}
        </div>
        <p className="mt-4 text-sm leading-relaxed text-stone-400" data-testid="account-consent">
          Khi đăng ký, bạn đồng ý với{" "}
          <Link href="/dieu-khoan" prefetch={false} className="text-stone-200 underline underline-offset-2 hover:text-white">Điều khoản sử dụng</Link> và{" "}
          <Link href="/chinh-sach-bao-mat" prefetch={false} className="text-stone-200 underline underline-offset-2 hover:text-white">Chính sách quyền riêng tư</Link>.
        </p>
      </Panel>
    );
  } else if (key === "pending") {
    main = (
      <Panel className="p-6 sm:p-8" data-testid="account-pending">
        <h2 className="flex items-center gap-2 font-display text-2xl text-stone-100"><Clock3 className="size-5" aria-hidden="true" /> Đang chờ admin duyệt</h2>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-stone-400">
          Yêu cầu đã được gửi. Trong lúc chờ, mọi tiện ích vẫn dùng bình thường và dữ liệu được giữ trên trình duyệt này. Khi được duyệt, bot sẽ nhắn tin cho bạn và dữ liệu tự đồng bộ lên Cloud.
        </p>
        <div className="mt-5">
          <GlassButton icon={busy === "check" ? Loader2 : CheckCircle2} iconClassName={busy === "check" ? "animate-spin" : ""} disabled={busy === "check"}
            onClick={async () => { setBusy("check"); pendingSince.current = Date.now(); await loadMe(); setBusy(""); }}>
            Kiểm tra lại
          </GlassButton>
        </div>
      </Panel>
    );
  } else if (key === "rejected") {
    main = (
      <Panel className="p-6 sm:p-8">
        <h2 className="flex items-center gap-2 font-display text-2xl text-stone-100"><UserX className="size-5" aria-hidden="true" /> Tài khoản chưa được duyệt</h2>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-stone-400">
          Bạn vẫn dùng được mọi tiện ích – dữ liệu chỉ lưu trên trình duyệt này. Cần hỗ trợ: nhắn <code className="text-stone-200">/hotro</code> cho bot.
        </p>
      </Panel>
    );
  } else {
    main = <CloudTools />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <StatusChip me={me} />
        {member && (
          <div className="flex flex-wrap items-center gap-2">
            <GlassButton icon={busy === "logout" ? Loader2 : LogOut} iconClassName={busy === "logout" ? "animate-spin" : ""} onClick={() => logout()} disabled={busy === "logout"} className="px-3 py-1.5 text-xs">Đăng xuất</GlassButton>
            <GlassButton icon={ShieldCheck} onClick={() => logout(true)} disabled={busy === "logout"} className="px-3 py-1.5 text-xs" title="Thu hồi mọi phiên đăng nhập (điện thoại, máy khác, cookie bị sao chép)">Đăng xuất mọi thiết bị</GlassButton>
          </div>
        )}
      </div>

      {error && <Notice onClose={() => setError("")}>{error}</Notice>}
      {notice && <Notice tone={notice.tone} onClose={() => setNotice(null)}>{notice.text}</Notice>}
      {login && <LoginBox login={login} checking={busy === "check"} onCheck={() => checkLogin(true)} onCancel={() => setLogin(null)} />}
      {main}

      <Panel className="p-6 sm:p-8">
        <h2 className="font-display text-2xl text-stone-100">Đăng ký diễn ra thế nào?</h2>
        <ol className="mt-4 grid gap-4 text-sm text-stone-400 sm:grid-cols-3">
          <li className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-4"><b className="text-stone-200">1. Đăng nhập Telegram</b><br />Bấm Start trong bot và chọn đúng mã số – không cần mật khẩu, không cần số điện thoại.</li>
          <li className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-4"><b className="text-stone-200">2. Admin duyệt</b><br />Admin nhận yêu cầu trên Telegram và duyệt tài khoản; bot nhắn tin báo kết quả.</li>
          <li className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-4"><b className="text-stone-200">3. Lưu lên Cloud</b><br />Dữ liệu trên trình duyệt được gộp lên Cloud và dùng lại trên mọi thiết bị.</li>
        </ol>
      </Panel>
    </div>
  );
}
