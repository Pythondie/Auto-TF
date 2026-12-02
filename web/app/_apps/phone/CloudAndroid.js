"use client";

// Cloud Android (InstaBox) - CHI VIP con han / admin. Chunk nay chi tai khi nguoi dung co quyen mo tab Cloud
// (khach khong tai, khong goi API). Moi request di qua /api/phone/cloud: server kiem tra quyen tu Turso, goi InstaBox
// bang khoa trong env roi tra link trinh xem -> <iframe>. Khong bao gio tu khoi tao; "Ngat ket noi" thu hoi link + xoa may.
// Tu ngat khi dong tab, roi tab qua 5 phut, hoac het thoi luong phien VIP.
import { useCallback, useEffect, useRef, useState } from "react";
import { Cloud, Expand, Power, PowerOff, RefreshCw, RotateCw, Timer, TriangleAlert } from "lucide-react";
import { api } from "../../_lib/api";
import Button from "../../_ui/Button";
import { toast } from "../../_ui/toast";

const API = "/api/phone/cloud";
const SESSION_KEY = "tocvinhuni:phone.cloud.v1"; // chi luu sandboxId (khong luu link co token)
const HIDDEN_STOP_MS = 5 * 60_000;
const MAX_ROUNDS = 6;

const PHASE_VI = {
  creating: "Đang tạo máy Android…",
  starting: "Đang khởi động máy…",
  resuming: "Đang đánh thức máy…",
  desktop: "Đang bật màn hình (Android lên sau khoảng 20 giây)…",
  desktop_install: "Đang cài màn hình (khoảng 30 giây)…",
};

const readSession = () => {
  try {
    const v = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
    return typeof v?.sandboxId === "string" ? v.sandboxId : null;
  } catch {
    return null;
  }
};
const writeSession = (sandboxId) => {
  try {
    if (sandboxId) sessionStorage.setItem(SESSION_KEY, JSON.stringify({ sandboxId }));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch { /* bo qua */ }
};
const post = (body, extra) => api(API, { method: "POST", body: JSON.stringify(body), ...extra });
const fmtLeft = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

function Chip({ label, w, warnAt = 10, testid }) {
  if (!w || w.max == null) return null;
  const low = w.remaining != null && w.remaining < warnAt;
  return (
    <span data-testid={testid} className={`rounded-full border px-2.5 py-1 text-xs tabular-nums ${low ? "border-blood-500/40 bg-blood-500/10 text-red-200" : "border-white/10 bg-white/[0.04] text-stone-300"}`}>
      {label} <b className="font-semibold">{w.used}</b><span className="text-stone-500">/{w.max}</span>
    </span>
  );
}

export default function CloudAndroid({ role, onLocked }) {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [source, setSource] = useState("");
  const [phase, setPhase] = useState("idle"); // idle | launching | live | stopping
  const [progress, setProgress] = useState("");
  const [session, setSession] = useState(null); // { sandboxId, iframeUrl?, expiresAt?, endsAt? }
  const [error, setError] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const frameRef = useRef(null);
  const liveId = useRef(null);
  const cancelled = useRef(false);
  const phaseRef = useRef("idle");
  useEffect(() => { phaseRef.current = phase; }, [phase]);

  const locked = useCallback((err) => {
    if (err?.status === 403 && (err.code === "vip_required" || err?.data?.code === "vip_required")) {
      onLocked?.(err.message);
      return true;
    }
    return false;
  }, [onLocked]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const d = await api(API);
      setStatus(d);
      setSource((cur) => cur || d?.sources?.[0]?.id || "");
      // Server la nguon su that: phien cua toi con giu may -> hien nut Ket noi lai / Ngat; khong con -> don giao dien
      // (vd. het gio, bi thu hoi qua webhook, hoac tab khac da ngat).
      if (d?.mine?.sandboxId && !liveId.current) {
        liveId.current = d.mine.sandboxId;
        writeSession(d.mine.sandboxId);
        setSession({ sandboxId: d.mine.sandboxId, orphan: true, endsAt: d.mine.endsAt || null });
      } else if (!d?.mine && phaseRef.current === "idle" && (liveId.current || readSession())) {
        liveId.current = null;
        writeSession(null);
        setSession(null);
      }
    } catch (err) {
      if (!locked(err)) setLoadError(err.message || "Không tải được trạng thái");
    } finally {
      setLoading(false);
    }
  }, [locked]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reset = useCallback(() => {
    liveId.current = null;
    writeSession(null);
    setSession(null);
    setPhase("idle");
    setProgress("");
  }, []);

  const drive = useCallback(async (first) => {
    let body = first;
    for (let round = 0; round < MAX_ROUNDS; round++) {
      if (cancelled.current) return null;
      const r = await post(body);
      if (cancelled.current) {
        if (r?.sandboxId) await post({ action: "stop", sandboxId: r.sandboxId }).catch(() => {});
        return null;
      }
      if (r?.sandboxId) {
        liveId.current = r.sandboxId;
        writeSession(r.sandboxId);
      }
      if (r?.iframeUrl) return r;
      setProgress(PHASE_VI[r?.phase] || "Đang chuẩn bị máy…");
      body = { action: "launch", sandboxId: r.sandboxId };
    }
    throw Object.assign(new Error("Máy khởi động quá lâu – bấm Kết nối lại hoặc Ngắt kết nối"), { data: { sandboxId: liveId.current } });
  }, []);

  const run = useCallback(async (first, label) => {
    cancelled.current = false;
    setError(null);
    setPhase("launching");
    setProgress(label);
    try {
      const r = await drive(first);
      if (!r) return;
      setSession({ sandboxId: r.sandboxId, iframeUrl: r.iframeUrl, expiresAt: r.expiresAt, endsAt: r.endsAt || null });
      setPhase("live");
      toast.success("Cloud Android đã sẵn sàng", { description: "Điện thoại là cửa sổ Android trên màn hình – nhớ Ngắt kết nối khi xong." });
      load(); // cap nhat chip han ngach (luot / may 1/1) sau khi tao may
    } catch (err) {
      if (cancelled.current) return;
      if (locked(err)) return reset();
      const sid = err?.data?.sandboxId || liveId.current;
      if (sid) {
        liveId.current = sid;
        writeSession(sid);
        setSession((s) => ({ sandboxId: sid, orphan: true, endsAt: s?.endsAt || null }));
      }
      setPhase("idle");
      setError({ text: err.message || "Không khởi động được", code: err.code || err?.data?.code });
      toast.error(err.status === 429 ? "Chưa thể mở phiên (hạn ngạch)" : err.status === 409 ? "Máy đang bận" : "Khởi động thất bại", { description: err.message });
      if ([409, 410, 429].includes(err.status)) load();
    }
  }, [drive, load, locked, reset]);

  const launch = () => run({ action: "launch", source }, "Đang gửi yêu cầu khởi tạo…");
  const reconnect = () => session?.sandboxId && run({ action: "launch", sandboxId: session.sandboxId }, "Đang kết nối lại…");

  const stop = useCallback(async (why) => {
    const sid = liveId.current || session?.sandboxId;
    cancelled.current = true;
    if (!sid) return reset();
    setPhase("stopping");
    try {
      await post({ action: "stop", sandboxId: sid });
      reset();
      setError(null);
      toast.success(why || "Đã ngắt kết nối", { description: "Link đã bị thu hồi, máy Android đang được xóa." });
      load();
    } catch (err) {
      setPhase(session?.iframeUrl ? "live" : "idle");
      setError({ text: err.message || "Không ngắt được", code: err.code });
      toast.error("Ngắt kết nối thất bại – thử lại", { description: err.message });
    }
  }, [session, reset, load]);

  // Dong tab / tai lai: thu hoi + xoa may (fetch keepalive van gui header bao mat + CSRF)
  useEffect(() => {
    const onHide = () => {
      if (!liveId.current) return;
      post({ action: "stop", sandboxId: liveId.current }, { keepalive: true }).catch(() => {});
      writeSession(null);
    };
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, []);

  // Roi tab qua 5 phut khi dang chay -> tu ngat
  useEffect(() => {
    if (phase !== "live") return undefined;
    let timer = null;
    const onVis = () => {
      clearTimeout(timer);
      if (document.visibilityState === "hidden") timer = setTimeout(() => stop("Đã tự ngắt Cloud Android (rời tab quá 5 phút)"), HIDDEN_STOP_MS);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [phase, stop]);

  // Dong ho thoi luong phien VIP: het gio -> tu ngat (server cung tu xoa may qua han)
  const endsAt = session?.endsAt ? Date.parse(session.endsAt) : null;
  useEffect(() => {
    if (!endsAt || phase !== "live") return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [endsAt, phase]);
  useEffect(() => {
    if (endsAt && phase === "live" && now >= endsAt) stop("Hết thời lượng phiên Cloud Android");
  }, [endsAt, now, phase, stop]);

  const q = status?.quota;
  const busy = phase === "launching" || phase === "stopping";
  const vipOut = status?.daily && status.daily.used != null && status.daily.used >= status.daily.max;
  const blockReason = !status ? null
    : status.configured === false ? "Chưa cấu hình INSTABOX_API_KEY trên server"
    : q && !q.canLaunch ? `Chỉ còn ${q.remaining} lượt tạo máy (< ${status.minRemaining}) – tạm khóa để bảo vệ gói Free. Reset 00:00 UTC (07:00 giờ VN)`
    : q?.minute && q.minute.remaining === 0 ? `Đã dùng ${q.minute.used}/${q.minute.max} lượt trong phút này – thử lại sau 1 phút`
    : status.busy ? (role === "admin"
      ? `Máy duy nhất của gói đang bị giữ${status.holder ? ` bởi ${status.holder.phone ? `phiên Cloud (${status.holder.owner})` : status.holder.name} – ${status.holder.id}` : ""}. Giải phóng ở bảng InstaBox Sandbox.`
      : "Máy Cloud Android đang được người khác dùng (gói hiện tại chỉ có 1 máy) – thử lại sau ít phút")
    : vipOut ? `Bạn đã dùng ${status.daily.used}/${status.daily.max} phiên hôm nay – reset 00:00 UTC (07:00 giờ VN)`
    : null;

  return (
    <div className="space-y-3" data-testid="cloud-android">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 text-xs leading-relaxed text-stone-500">
          Android 14 thật chạy trên máy InstaBox (không Google Play). Mỗi phiên tốn 1 lượt tạo máy của gói;
          {status?.maxMinutes ? ` tối đa ${status.maxMinutes} phút / phiên,` : ""} tự ngắt khi đóng tab hoặc rời tab quá 5 phút.
        </p>
        <Button size="sm" icon={RefreshCw} busy={loading} disabled={busy} onClick={load}>Làm mới</Button>
      </div>

      {loadError && <p role="alert" className="rounded-xl border border-blood-500/30 bg-blood-500/[0.07] px-3 py-2 text-xs text-red-200">{loadError}</p>}

      {q && (
        <div className="flex flex-wrap items-center gap-2" data-testid="cloud-quota">
          <Chip label="Phút" w={q.minute} warnAt={1} testid="cloud-quota-minute" />
          <Chip label="Giờ (trượt)" w={q.hour} testid="cloud-quota-hour" />
          <Chip label="Ngày UTC" w={q.day} testid="cloud-quota-day" />
          {q.slot && <Chip label="Máy" w={{ used: q.slot.used, max: q.slot.max, remaining: q.slot.max == null ? null : q.slot.max - q.slot.used }} warnAt={1} testid="cloud-quota-slot" />}
          {status.daily && <Chip label="Phiên VIP hôm nay" w={{ used: status.daily.used ?? "?", max: status.daily.max, remaining: status.daily.used == null ? null : status.daily.max - status.daily.used }} warnAt={1} testid="cloud-quota-vip" />}
          <span className="text-xs text-stone-500">gói {q.tier}</span>
        </div>
      )}

      {status?.sources?.length > 1 && phase === "idle" && !session?.sandboxId && (
        <label className="flex flex-wrap items-center gap-2 text-xs text-stone-400">
          Khởi tạo từ
          <select
            value={source}
            onChange={(e) => setSource(e.target.value)}
            className="h-9 min-w-0 flex-1 rounded-control border border-white/12 bg-black/30 px-2.5 text-sm text-stone-200 outline-offset-2 hover:border-white/25"
            data-testid="cloud-source"
          >
            {status.sources.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
      )}

      {error && (
        <p role="alert" data-testid="cloud-error" className="flex items-start gap-2 rounded-xl border border-blood-500/30 bg-blood-500/[0.07] px-3 py-2 text-xs text-red-200">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" /> {error.text}
        </p>
      )}
      {blockReason && phase === "idle" && !session?.sandboxId && (
        <p role="status" data-testid="cloud-block" className="rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-3 py-2 text-xs text-amber-100">{blockReason}</p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {!session?.sandboxId && (
          <Button variant="primary" icon={Power} busy={phase === "launching"} disabled={!status || Boolean(blockReason) || busy} onClick={launch} data-testid="cloud-start">
            Khởi động Cloud Android
          </Button>
        )}
        {session?.sandboxId && phase !== "live" && (
          <Button icon={RotateCw} busy={phase === "launching"} disabled={busy} onClick={reconnect}>Kết nối lại</Button>
        )}
        {(session?.sandboxId || phase === "launching") && (
          <Button variant="danger" icon={PowerOff} busy={phase === "stopping"} disabled={phase === "stopping"} onClick={() => stop()} data-testid="cloud-stop">
            Ngắt kết nối
          </Button>
        )}
        {phase === "live" && (
          <Button icon={Expand} onClick={() => frameRef.current?.requestFullscreen?.().catch(() => {})}>Toàn màn hình</Button>
        )}
        {endsAt && phase === "live" && (
          <span className="inline-flex items-center gap-1 text-xs tabular-nums text-amber-200" data-testid="cloud-countdown">
            <Timer className="size-3.5" aria-hidden="true" /> còn {fmtLeft(endsAt - now)}
          </span>
        )}
        {session?.sandboxId && <span className="text-xs text-stone-500">Máy <code className="text-stone-400">{session.sandboxId}</code></span>}
      </div>

      {phase === "launching" && (
        <div className="relative overflow-hidden rounded-xl border border-white/10 bg-white/[0.03] backdrop-blur-md" aria-live="polite" data-testid="cloud-loading">
          <div className="skeleton motion-safe:animate-shimmer h-[60vh] max-h-[520px] w-full" />
          <p className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center text-sm text-stone-300">
            <Cloud className="size-6 text-violet-300/80" aria-hidden="true" />{progress}
          </p>
        </div>
      )}

      {phase === "live" && session?.iframeUrl && (
        <iframe
          ref={frameRef}
          src={session.iframeUrl}
          title="Cloud Android – InstaBox"
          className="w-full h-[70vh] rounded-xl border border-white/10"
          allow="clipboard-read; clipboard-write; fullscreen"
          referrerPolicy="no-referrer"
          data-testid="cloud-frame"
        />
      )}
    </div>
  );
}
