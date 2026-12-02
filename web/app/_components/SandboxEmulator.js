"use client";

// Trinh gia lap (Sandbox Emulator) - CHI admin. Bam "Khoi dong" -> server tao may InstaBox tu snapshot, bat desktop,
// tra link trinh xem -> nhung <iframe>. "Ngat ket noi" thu hoi link + xoa may ngay (khong de may treo dot han ngach).
// Khong bao gio tu khoi tao; khoa API chi nam tren server (/api/admin/sandbox/*).
// Zero-Bandwidth: chi tai trang thai khi mo bang. Tu ngat khi dong tab / roi tab qua 5 phut.
import { useCallback, useEffect, useRef, useState } from "react";
import { Expand, Monitor, Power, PowerOff, RefreshCw, RotateCw, TriangleAlert } from "lucide-react";
import { api } from "../_lib/api";
import Button from "../_ui/Button";
import { toast } from "../_ui/toast";

const LAUNCH = "/api/admin/sandbox/launch";
const STOP = "/api/admin/sandbox/stop";
const SESSION_KEY = "tocvinhuni:emulator.session.v1"; // chi luu sandboxId (khong luu link co token)
const HIDDEN_STOP_MS = 5 * 60_000;
const MAX_ROUNDS = 6; // moi vong server cho toi da ~42s -> tong toi da ~4 phut

const PHASE_VI = {
  creating: "Đang tạo máy từ snapshot…",
  starting: "Đang khởi động máy…",
  resuming: "Đang đánh thức máy…",
  desktop: "Đang bật desktop…",
  desktop_install: "Đang cài desktop (khoảng 30 giây)…",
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
const post = (path, body, extra) => api(path, { method: "POST", body: JSON.stringify(body), ...extra });
const fmtClock = (iso) => (iso ? new Date(iso).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }) : "—");

function QuotaChip({ label, w }) {
  if (!w) return null;
  const low = w.remaining != null && w.remaining < 10;
  return (
    <span className={`rounded-full border px-2.5 py-1 text-xs tabular-nums ${low ? "border-blood-500/40 bg-blood-500/10 text-red-200" : "border-white/10 bg-white/[0.04] text-stone-300"}`}>
      {label}: còn <b className="font-semibold">{w.remaining ?? "∞"}</b>{w.max != null && <span className="text-stone-500">/{w.max}</span>}
    </span>
  );
}

export default function SandboxEmulator() {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [snapshot, setSnapshot] = useState("");
  const [phase, setPhase] = useState("idle"); // idle | launching | live | stopping
  const [progress, setProgress] = useState("");
  const [session, setSession] = useState(null); // { sandboxId, iframeUrl?, expiresAt? }
  const [error, setError] = useState(null); // { text, code }
  const frameRef = useRef(null);
  const liveId = useRef(null); // sandboxId dang giu may (ke ca khi dang khoi dong) - dung cho pagehide
  const cancelled = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const d = await api(LAUNCH);
      setStatus(d);
      if (d?.snapshot?.locked) setSnapshot(d.snapshot.id || "");
      else setSnapshot((cur) => cur || d?.snapshots?.[0]?.id || "");
      // Phien cu (vd. tai lai trang khi keepalive that bai): hien de admin ket noi lai / ngat
      const known = readSession() || d?.quota?.sessions?.[0]?.id || null;
      if (known && !liveId.current) {
        liveId.current = known;
        setSession({ sandboxId: known, orphan: true });
      }
    } catch (err) {
      setLoadError(err.message || "Không tải được trạng thái");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open && !status && !loading) load();
  }, [open, status, loading, load]);

  const reset = useCallback(() => {
    liveId.current = null;
    writeSession(null);
    setSession(null);
    setPhase("idle");
    setProgress("");
  }, []);

  /** Gui launch (moi hoac tiep tuc) va lap lai khi may con dang len (202 pending). */
  const drive = useCallback(async (first) => {
    let body = first;
    for (let round = 0; round < MAX_ROUNDS; round++) {
      if (cancelled.current) return null;
      const r = await post(LAUNCH, body);
      if (cancelled.current) {
        // Admin bam Ngat ket noi khi request dang chay: may vua tao van phai bi thu hoi
        if (r?.sandboxId) await post(STOP, { sandboxId: r.sandboxId }).catch(() => {});
        return null;
      }
      if (r?.sandboxId) {
        liveId.current = r.sandboxId;
        writeSession(r.sandboxId);
      }
      if (r?.iframeUrl) return r;
      setProgress(PHASE_VI[r?.phase] || "Đang chuẩn bị máy…");
      body = { sandboxId: r.sandboxId };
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
      setSession({ sandboxId: r.sandboxId, iframeUrl: r.iframeUrl, expiresAt: r.expiresAt });
      setPhase("live");
      toast.success("Trình giả lập đã sẵn sàng", { description: `Máy ${r.sandboxId} – nhớ Ngắt kết nối khi xong.` });
    } catch (err) {
      if (cancelled.current) return;
      const sid = err?.data?.sandboxId || liveId.current;
      if (sid) {
        liveId.current = sid;
        writeSession(sid);
        setSession({ sandboxId: sid, orphan: true });
      }
      setPhase("idle");
      setError({ text: err.message || "Không khởi động được", code: err.code || err?.data?.code });
      toast.error(err.status === 429 ? "Không khởi động (bảo vệ hạn ngạch)" : "Khởi động thất bại", { description: err.message });
      if (err.status === 429 || err.status === 409) load();
    }
  }, [drive, load]);

  const launch = () => run(status?.snapshot?.locked ? {} : { snapshotId: snapshot }, "Đang gửi yêu cầu khởi tạo…");
  const reconnect = () => session?.sandboxId && run({ sandboxId: session.sandboxId }, "Đang kết nối lại…");

  const stop = useCallback(async () => {
    const sid = liveId.current || session?.sandboxId;
    cancelled.current = true;
    if (!sid) return reset();
    setPhase("stopping");
    try {
      await post(STOP, { sandboxId: sid });
      reset();
      setError(null);
      toast.success("Đã ngắt kết nối", { description: "Link stream đã bị thu hồi, máy đang được xóa." });
      if (open) load(); // cap nhat han ngach
    } catch (err) {
      setPhase(session?.iframeUrl ? "live" : "idle");
      setError({ text: err.message || "Không ngắt được", code: err.code });
      toast.error("Ngắt kết nối thất bại – thử lại", { description: err.message });
    }
  }, [session, reset, open, load]);

  // Dong tab / tai lai trang: thu hoi + xoa may (fetch keepalive van gui header bao mat + CSRF)
  useEffect(() => {
    const onHide = () => {
      if (!liveId.current) return;
      post(STOP, { sandboxId: liveId.current }, { keepalive: true }).catch(() => {});
      writeSession(null);
    };
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, []);

  // Roi tab qua 5 phut khi dang chay -> tu ngat (thay cho tu tam dung 5 phut, goi Free co dinh 30 phut)
  useEffect(() => {
    if (phase !== "live") return undefined;
    let timer = null;
    const onVis = () => {
      clearTimeout(timer);
      if (document.visibilityState === "hidden") {
        timer = setTimeout(() => {
          stop();
          toast.info("Đã tự ngắt Trình giả lập", { description: "Rời tab quá 5 phút – máy đã được thu hồi để tiết kiệm hạn ngạch." });
        }, HIDDEN_STOP_MS);
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [phase, stop]);

  const q = status?.quota;
  const needSnapshot = status?.configured && !status?.snapshot?.locked;
  const blockReason = !status ? null
    : !status.configured ? "Chưa cấu hình INSTABOX_API_KEY trên server"
    : status.snapshot?.invalid ? "INSTABOX_API_KEY đã có nhưng INSTABOX_SNAPSHOT_ID sai định dạng"
    : needSnapshot && !snapshot ? "Chưa có snapshot nào – lưu 1 snapshot trên InstaBox hoặc đặt INSTABOX_SNAPSHOT_ID"
    : q && !q.canLaunch ? `Còn ${q.remaining} lượt (< ${status.minRemaining}) – không khởi động để bảo vệ gói Free. Reset 00:00 UTC (07:00 giờ VN)`
    : null;
  const busy = phase === "launching" || phase === "stopping";
  const summary = phase === "live" ? ["Đang chạy", "text-emerald-200"]
    : phase === "launching" ? ["Đang khởi động", "text-violet-200"]
    : session?.sandboxId ? ["Còn máy chưa ngắt", "text-amber-200"]
    : status && !status.configured ? ["Chưa cấu hình", "text-amber-200"]
    : q ? [`Còn ${q.remaining ?? "∞"} lượt`, q.canLaunch ? "text-stone-400" : "text-red-300"]
    : ["Chỉ admin", "text-stone-500"];

  return (
    <details
      className="group rounded-panel border border-white/[0.08] bg-white/[0.02] backdrop-blur-md open:bg-white/[0.03]"
      data-testid="sandbox-emulator"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-panel px-4 py-3 outline-offset-2 [&::-webkit-details-marker]:hidden">
        <Monitor className="size-5 shrink-0 text-violet-300/80" strokeWidth={1.75} aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-stone-100">Trình giả lập</span>
          <span className="block truncate text-xs text-stone-500">
            Desktop Linux từ snapshot InstaBox · <span className={summary[1]}>{summary[0]}</span>
          </span>
        </span>
        <span aria-hidden="true" className="text-xs text-stone-500 transition-transform duration-200 group-open:rotate-180">▾</span>
      </summary>

      <div className="space-y-3 px-4 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 text-xs leading-relaxed text-stone-500">
            Mỗi lần Khởi động tốn 1 lượt tạo máy (gói Free: 50/giờ, 100/ngày UTC). Không bao giờ tự khởi động; tự ngắt khi đóng tab hoặc rời tab quá 5 phút.
          </p>
          <Button size="sm" icon={RefreshCw} busy={loading} disabled={busy} onClick={load}>Làm mới</Button>
        </div>

        {loadError && <p role="alert" className="rounded-xl border border-blood-500/30 bg-blood-500/[0.07] px-3 py-2 text-xs text-red-200">{loadError}</p>}

        {q && (
          <div className="flex flex-wrap items-center gap-2" data-testid="emulator-quota">
            <QuotaChip label="Giờ này" w={q.hour} />
            <QuotaChip label="Hôm nay (UTC)" w={q.day} />
            <span className="text-xs text-stone-500">Máy {q.slot?.used ?? "?"}/{q.slot?.max ?? "∞"} · gói {q.tier}</span>
          </div>
        )}

        {needSnapshot && phase === "idle" && !session?.sandboxId && (
          <label className="flex flex-wrap items-center gap-2 text-xs text-stone-400">
            Snapshot
            <select
              value={snapshot}
              onChange={(e) => setSnapshot(e.target.value)}
              className="h-9 min-w-0 flex-1 rounded-control border border-white/12 bg-black/30 px-2.5 text-sm text-stone-200 outline-offset-2 hover:border-white/25"
              data-testid="emulator-snapshot"
            >
              {(status.snapshots || []).length === 0 && <option value="">— chưa có snapshot —</option>}
              {(status.snapshots || []).map((s) => <option key={s.id} value={s.id}>{s.name} ({s.id})</option>)}
            </select>
          </label>
        )}
        {status?.snapshot?.locked && status.snapshot.id && <p className="text-xs text-stone-500">Snapshot cố định: <code className="text-stone-300">{status.snapshot.id}</code></p>}

        {error && (
          <p role="alert" data-testid="emulator-error" className="flex items-start gap-2 rounded-xl border border-blood-500/30 bg-blood-500/[0.07] px-3 py-2 text-xs text-red-200">
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" /> {error.text}
          </p>
        )}
        {blockReason && phase === "idle" && !session?.sandboxId && (
          <p role="status" data-testid="emulator-block" className="rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-3 py-2 text-xs text-amber-100">{blockReason}</p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {!session?.sandboxId && (
            <Button variant="primary" icon={Power} busy={phase === "launching"} disabled={!status || Boolean(blockReason) || busy} onClick={launch}>
              Khởi động
            </Button>
          )}
          {session?.sandboxId && phase !== "live" && (
            <Button icon={RotateCw} busy={phase === "launching"} disabled={busy} onClick={reconnect}>Kết nối lại</Button>
          )}
          {(session?.sandboxId || phase === "launching") && (
            <Button variant="danger" icon={PowerOff} busy={phase === "stopping"} disabled={phase === "stopping"} onClick={stop} data-testid="emulator-stop">
              Ngắt kết nối
            </Button>
          )}
          {phase === "live" && (
            <Button size="md" icon={Expand} onClick={() => frameRef.current?.requestFullscreen?.().catch(() => {})}>Toàn màn hình</Button>
          )}
          {session?.sandboxId && <span className="text-xs text-stone-500">Máy <code className="text-stone-400">{session.sandboxId}</code>{session.expiresAt && <> · link hết hạn {fmtClock(session.expiresAt)}</>}</span>}
        </div>

        {phase === "launching" && (
          <div className="relative overflow-hidden rounded-xl border border-white/10 bg-white/[0.03] backdrop-blur-md" aria-live="polite" data-testid="emulator-loading">
            <div className="skeleton motion-safe:animate-shimmer h-[70vh] max-h-[520px] w-full" />
            <p className="absolute inset-0 flex items-center justify-center px-4 text-center text-sm text-stone-300">{progress}</p>
          </div>
        )}

        {phase === "live" && session?.iframeUrl && (
          <iframe
            ref={frameRef}
            src={session.iframeUrl}
            title="Trình giả lập – desktop InstaBox"
            className="w-full h-[70vh] rounded-xl border border-white/10"
            allow="clipboard-read; clipboard-write; fullscreen"
            referrerPolicy="no-referrer"
            data-testid="emulator-frame"
          />
        )}
      </div>
    </details>
  );
}
