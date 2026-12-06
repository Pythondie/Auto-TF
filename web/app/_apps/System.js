"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity, CheckCircle2, Palette, Clapperboard, Cloud, Gem, Database, Download, GitBranch, HardDrive, Loader2, Lock, RefreshCw, Send, Server, Share, Trash2, TriangleAlert, Wifi, WifiOff,
} from "lucide-react";
import { api } from "../_lib/api";
import { clearOfflineCache, promptInstall, requestPersist, storageEstimate, usePwa } from "../_lib/pwa";
import { useDesktop } from "../_desktop/DesktopContext";
import ThemeSwitcher from "../_theme/ThemeSwitcher";
import WallpaperSettings from "../_theme/WallpaperSettings";
import Button from "../_ui/Button";
import Modal from "../_ui/Modal";
import { LoadingRegion, Skeleton, SkeletonCard } from "../_ui/Skeleton";
import { toast } from "../_ui/toast";
import { ErrorState } from "../_ui/States";

const fmtBytes = (n) => {
  if (!n) return "0 B";
  const u = ["B", "KB", "MB", "GB"];
  const i = Math.min(u.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  return `${(n / 1024 ** i).toFixed(i ? 1 : 0)} ${u[i]}`;
};

const fmtTime = (ts) => (ts ? new Date(ts).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }) : "—");

function Badge({ ok, warn, children }) {
  const tone = ok ? "border-emerald-400/30 text-emerald-300" : warn ? "border-accent-400/40 text-accent-300" : "border-red-400/30 text-red-300";
  return <span className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-semibold ${tone}`}>{children}</span>;
}

function Card({ icon: Icon, title, badge, children }) {
  return (
    <section className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3">
      <div className="mb-2 flex items-center gap-2">
        <Icon className="size-4 shrink-0 text-stone-500" aria-hidden="true" />
        <p className="min-w-0 flex-1 truncate text-sm font-semibold text-stone-200">{title}</p>
        {badge}
      </div>
      <div className="space-y-1 text-xs text-stone-400">{children}</div>
    </section>
  );
}

const Row = ({ label, children }) => (
  <p className="flex items-baseline justify-between gap-3">
    <span className="shrink-0 text-stone-500">{label}</span>
    <span className="min-w-0 truncate text-right font-mono text-xs text-stone-300">{children}</span>
  </p>
);

function Problem({ error, hint }) {
  if (!error) return null;
  return (
    <div className="mt-1 rounded-xl border border-red-400/20 bg-red-500/[0.06] p-2">
      <p className="flex items-start gap-1.5 text-xs text-red-300">
        <TriangleAlert className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
        <span className="min-w-0 break-words">{error}</span>
      </p>
      {hint && <p className="mt-1 text-xs text-accent-300">{hint}</p>}
    </div>
  );
}

/** Ung dung "He thong": cai dat PWA, bo nho trinh duyet (moi nguoi) + suc khoe server (chi admin). */
export default function System({ active, payload }) {
  const { authed } = useDesktop();
  // Mo tu lien ket "Bo chuyen theme" (/settings/theme -> /?app=system&section=theme): cuon + focus muc Giao dien
  const themeRef = useRef(null);
  useEffect(() => {
    if (payload?.section !== "theme") return undefined;
    const t = setTimeout(() => {
      themeRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
      themeRef.current?.focus({ preventScroll: true });
    }, 120);
    return () => clearTimeout(t);
  }, [payload?.section, payload?.seq]);
  const pwa = usePwa();
  const [storage, setStorage] = useState(undefined); // undefined = dang tai, null = khong ho tro
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  const refreshStorage = useCallback(() => storageEstimate().then(setStorage), []);
  useEffect(() => {
    refreshStorage();
  }, [refreshStorage]);

  const check = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setHealth(await api("/api/health"));
    } catch (err) {
      setError(err.message);
      if (err.status === 401) setHealth(null);
    } finally {
      setLoading(false);
    }
  }, []);

  // Admin mo ung dung -> kiem tra 1 lan (khong tu lap lai: tiet kiem luot goi function)
  useEffect(() => {
    if (authed && active && !health && !loading && !error) check();
  }, [authed, active, health, loading, error, check]);
  useEffect(() => {
    if (!authed) {
      setHealth(null);
      setError("");
    }
  }, [authed]);

  async function install() {
    const outcome = await promptInstall();
    if (outcome === "accepted") toast.success("Đã cài đặt", { description: "Mở Website của Trọng Đại từ màn hình chính." });
    else toast.info(outcome === "dismissed" ? "Đã hủy cài đặt." : "Trình duyệt chưa cho phép cài đặt.");
  }

  async function clearCache() {
    setClearing(true);
    try {
      const n = await clearOfflineCache();
      if (n) toast.success(`Đã xóa ${n} bộ nhớ offline`, { description: "Trang sẽ tải lại bản mới khi có mạng." });
      else toast.info("Không có bộ nhớ offline nào.");
    } catch (err) {
      toast.error("Không xóa được bộ nhớ offline", { description: err?.message, action: { label: "Thử lại", onClick: clearCache } });
    } finally {
      setClearing(false);
      setConfirmClear(false);
      refreshStorage();
    }
  }

  async function persist() {
    const ok = await requestPersist();
    if (ok) toast.success("Đã bật giữ dữ liệu", { description: "Trình duyệt sẽ không tự xóa dữ liệu khi thiếu dung lượng." });
    else toast.warn("Trình duyệt từ chối", { description: "Hãy cài đặt ứng dụng hoặc đánh dấu trang để được giữ dữ liệu." });
    refreshStorage();
  }

  const t = health?.turso;
  const g = health?.github;
  const tg = health?.telegram;
  const rt = health?.runtime;
  const swLabel = { active: "Đang hoạt động", registering: "Đang đăng ký…", error: "Lỗi đăng ký", disabled: "Tắt (bản dev)", idle: "—" }[pwa.sw] || "—";

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto p-4">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl border border-white/[0.08] bg-white/[0.04]">
          <Activity className="size-5 text-sky-300/80" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="font-display text-2xl font-semibold text-stone-100">Hệ thống</p>
          <p className="text-xs text-stone-500">Cài đặt ứng dụng, bộ nhớ trình duyệt{authed ? " · tình trạng Turso, GitHub, Telegram" : ""}.</p>
        </div>
      </div>

      <section ref={themeRef} tabIndex={-1} id="bo-chuyen-theme" aria-labelledby="sys-theme" data-testid="system-theme"
        className="@container scroll-mt-3 rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3 outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
        <div className="mb-2 flex items-center gap-2">
          <Palette className="size-4 shrink-0 text-stone-500" aria-hidden="true" />
          <h3 id="sys-theme" className="min-w-0 flex-1 truncate text-sm font-semibold text-stone-200">Giao diện</h3>
        </div>
        <ThemeSwitcher />
        <WallpaperSettings />
      </section>

      <Card
        icon={Download}
        title="Ứng dụng trên thiết bị"
        badge={pwa.online ? <Badge ok>{pwa.installed ? "Đã cài" : "Trực tuyến"}</Badge> : <Badge warn>Ngoại tuyến</Badge>}
      >
        <Row label="Chế độ offline">{pwa.supported ? swLabel : "Trình duyệt không hỗ trợ"}</Row>
        <Row label="Mạng">{pwa.online ? <span className="inline-flex items-center gap-1"><Wifi className="size-3" aria-hidden="true" /> Có kết nối</span> : <span className="inline-flex items-center gap-1"><WifiOff className="size-3" aria-hidden="true" /> Mất mạng</span>}</Row>
        {storage === undefined && (
          <span className="block space-y-2 pt-1" aria-hidden="true">
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-1.5 w-full" />
            <Skeleton className="h-3.5 w-2/3" />
          </span>
        )}
        {storage && (
          <>
            <Row label="Dung lượng đang dùng">{fmtBytes(storage.usage)}{storage.quota ? ` / ${fmtBytes(storage.quota)}` : ""}</Row>
            {storage.quota > 0 && <meter className="h-1.5 w-full" min={0} max={storage.quota} value={storage.usage} aria-label="Dung lượng trình duyệt" />}
            <Row label="Giữ dữ liệu lâu dài">{storage.persisted ? "Có" : "Chưa"}</Row>
          </>
        )}
        <div className="flex flex-wrap gap-2 pt-2">
          {pwa.canInstall && (
            <Button variant="primary" size="sm" icon={Download} onClick={install}>Cài đặt ứng dụng</Button>
          )}
          {storage && !storage.persisted && (
            <Button size="sm" icon={HardDrive} onClick={persist}>Giữ dữ liệu</Button>
          )}
          <Button variant="ghost" size="sm" icon={Trash2} onClick={() => setConfirmClear(true)}>Xóa bộ nhớ offline</Button>
        </div>
        {!pwa.installed && !pwa.canInstall && pwa.ios && (
          <p className="flex items-center gap-1.5 pt-1 text-xs text-stone-500">
            <Share className="size-3" aria-hidden="true" /> iPhone / iPad: bấm Chia sẻ → “Thêm vào MH chính”.
          </p>
        )}
        <Modal
          open={confirmClear}
          onClose={() => !clearing && setConfirmClear(false)}
          icon={Trash2}
          size="sm"
          title="Xóa bộ nhớ offline?"
          description="Bản sao giao diện và dữ liệu đã lưu để dùng khi mất mạng sẽ bị xóa. Dấu trang, lịch sử và cài đặt của bạn vẫn giữ nguyên."
          footer={(
            <>
              <Button variant="ghost" onClick={() => setConfirmClear(false)} disabled={clearing} data-autofocus>Giữ lại</Button>
              <Button variant="danger" icon={Trash2} busy={clearing} onClick={clearCache}>Xóa ngay</Button>
            </>
          )}
        >
          <p className="text-stone-400">Lần mở sau khi có mạng, trang sẽ tải lại bản mới nhất.</p>
        </Modal>
      </Card>

      {!authed ? (
        <p className="flex items-start gap-2 rounded-xl border border-white/[0.07] bg-black/30 p-3 text-xs text-stone-400">
          <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          Tình trạng máy chủ (Turso, GitHub, Telegram) chỉ dành cho admin – đăng nhập bằng mã OTP Telegram ở sảnh chính.
        </p>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">Máy chủ · kiểm tra lúc {fmtTime(health?.checkedAt)}</p>
            <button type="button" onClick={check} disabled={loading} className="inline-flex items-center gap-1.5 rounded-control border border-white/10 px-3 py-1.5 text-xs text-stone-300 hover:bg-white/[0.06] disabled:opacity-40">
              {loading ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="size-3.5" aria-hidden="true" />} Kiểm tra lại
            </button>
          </div>
          {error && !loading && (
            <ErrorState compact className="rounded-xl border border-blood-500/25 bg-blood-500/[0.05]" title="Tháp canh chưa hồi đáp" description="Không kiểm tra được máy chủ – thử lại sau giây lát." error={error} onRetry={check} />
          )}
          {loading && !health && (
            <LoadingRegion label="Đang kiểm tra máy chủ…" className="grid gap-2 sm:grid-cols-2">
              {[0, 1, 2, 3].map((i) => <SkeletonCard key={i} />)}
            </LoadingRegion>
          )}
          {health && (
            <div className="grid gap-2 sm:grid-cols-2">
              <Card icon={Database} title="Turso (kho dữ liệu)" badge={!t.configured ? <Badge warn>Chưa cấu hình</Badge> : t.ok ? <Badge ok>{t.latencyMs} ms</Badge> : <Badge>Lỗi</Badge>}>
                {t.host && <Row label="Máy chủ">{t.host}</Row>}
                {t.ok && (
                  <>
                    <Row label="Kênh / phim / video">{t.counts.media_items}</Row>
                    <Row label="Dấu trang">{t.counts.browser_bookmarks}</Row>
                    <Row label="Lịch sử công cụ">{t.counts.tool_history}</Row>
                    <Row label="Mã OTP (24h)">{t.counts.admin_otp}</Row>
                  </>
                )}
                {!t.ok && t.configured && <Row label="Mã lỗi">{t.code}</Row>}
                <Problem error={t.ok ? "" : t.error} hint={t.hint} />
                {!t.ok && <p className="text-xs text-stone-500">Trong lúc Turso lỗi: khách vẫn dùng localStorage, OTP chạy chế độ dự phòng.</p>}
              </Card>

              <Card icon={GitBranch} title="GitHub Actions" badge={!g.configured ? <Badge warn>Thiếu GH_PAT</Badge> : g.ok ? <Badge ok>OK</Badge> : <Badge>Lỗi</Badge>}>
                <Row label="Repo">{g.repo}</Row>
                {g.canWrite !== null && g.canWrite !== undefined && <Row label="Quyền ghi (chạy / hủy)">{g.canWrite ? "Có" : "Không"}</Row>}
                {g.rate && <Row label="Rate limit còn">{g.rate.remaining} / {g.rate.limit} · reset {fmtTime(g.rate.reset)}</Row>}
                {g.etag && <Row label="ETag cache (hit / miss)">{g.etag.hits} / {g.etag.misses}</Row>}
                <Problem error={g.ok ? "" : g.error} />
              </Card>

              <Card icon={Send} title="Bot Telegram (OTP)" badge={!tg.configured ? <Badge warn>Chưa cấu hình</Badge> : tg.ok ? <Badge ok>OK</Badge> : <Badge>Lỗi</Badge>}>
                {tg.username && <Row label="Bot">@{tg.username}</Row>}
                {tg.adminId && <Row label="Gửi OTP tới ID">{tg.adminId}</Row>}
                <Problem error={tg.ok ? "" : tg.error} />
              </Card>

              {health.tmdb && (
                <Card icon={Clapperboard} title="TMDB (Rạp phim)" badge={!health.tmdb.configured ? <Badge warn>Chưa cấu hình</Badge> : health.tmdb.ok ? <Badge ok>{health.tmdb.latencyMs} ms</Badge> : <Badge>Lỗi</Badge>}>
                  {health.tmdb.configured && <Row label="Loại key">{{ v3: "API Key v3", v4: "Read Access Token v4", unknown: "Không rõ định dạng" }[health.tmdb.kind]} · {health.tmdb.length} ký tự</Row>}
                  {health.tmdb.cleaned && <Row label="Ghi chú">Đã bỏ khoảng trắng / dấu nháy / tiền tố thừa</Row>}
                  <Problem error={health.tmdb.ok ? "" : health.tmdb.error} />
                </Card>
              )}

              {health.payments && (
                <Card icon={Gem} title="VIP · Chuyển khoản VietQR" badge={!health.payments.configured ? <Badge warn>Chưa cấu hình</Badge> : health.payments.ok ? <Badge ok>Sẵn sàng</Badge> : <Badge warn>Webhook lỗi</Badge>}>
                  {health.payments.configured && <Row label="Nhận tiền">{health.payments.bank} {health.payments.account} · {health.payments.accountName}</Row>}
                  <Row label="Giá">{Number(health.payments.amount).toLocaleString("vi-VN")}đ / {health.payments.days} ngày</Row>
                  <Row label="Webhook Telegram">{health.payments.webhook.ok ? "OK" : "Chưa hoạt động"}{health.payments.webhook.pending ? ` · ${health.payments.webhook.pending} update tồn` : ""}</Row>
                  {health.payments.stats && <Row label="Thành viên / VIP">{health.payments.stats.users} / {health.payments.stats.vip} · chờ duyệt {health.payments.stats.pending}</Row>}
                  <Problem error={health.payments.error || health.payments.webhook.error} />
                </Card>
              )}

              <Card icon={Server} title="Vercel runtime" badge={<Badge ok={rt.env === "production"} warn={rt.env !== "production"}>{rt.env}</Badge>}>
                <Row label="Vùng">{rt.region}</Row>
                {rt.deployment && <Row label="Deployment">{rt.deployment}</Row>}
                {rt.commit && <Row label="Commit">{rt.commit}</Row>}
                <Row label="Build">{rt.buildTime ? new Date(rt.buildTime).toLocaleString("vi-VN") : "—"}</Row>
                <Row label="Node / uptime">{rt.node} · {Math.round(rt.uptimeSec / 60)} phút</Row>
                <Row label="Rate limit">{rt.rateLimitStore === "upstash" ? "Upstash (dùng chung)" : "Bộ nhớ từng instance"}</Row>
              </Card>
            </div>
          )}
          {health && t.ok && g.ok && tg.ok && (
            <p className="flex items-center gap-1.5 text-xs text-emerald-400"><CheckCircle2 className="size-3.5" aria-hidden="true" /> Mọi dịch vụ hoạt động bình thường.</p>
          )}
        </>
      )}

      <p className="mt-auto flex items-center gap-1.5 text-xs leading-relaxed text-stone-500">
        <Cloud className="size-3 shrink-0" aria-hidden="true" /> Video / stream luôn đi thẳng từ nguồn, không qua bộ nhớ offline hay máy chủ Vercel.
      </p>
    </div>
  );
}
