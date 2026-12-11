"use client";

// InstaBox Sandbox (chi admin): trang thai ket noi, han ngach goi (phut / gio / ngay UTC), may, snapshot, endpoint,
// tao / tam dung / dung / don dep sandbox va chay kiem thu. Moi request di qua /api/instabox (khoa API chi o server).
// Zero-Bandwidth: chi tai khi mo bang; chi hoi tien do khi co thao tac dang chay va tab dang hien; nhat ky luu localStorage.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Box, Camera, CirclePlay, Gauge, Link2, Pause, Play, PlugZap, RefreshCw, Send, Server, Square, SquareTerminal, Trash2, TriangleAlert, Unplug, Webhook,
} from "lucide-react";
import { api } from "../_lib/api";
import { readStore, writeStore } from "../_lib/storage";
import Button from "../_ui/Button";
import Tooltip from "../_ui/Tooltip";

const LOG_KEY = "instabox.log.v1";
const LOG_MAX = 20;
const FIELD = "h-9 min-w-0 rounded-control border border-white/12 bg-black/30 px-2.5 text-sm text-stone-200 outline-offset-2 transition-colors hover:border-white/25 focus-visible:border-accent-400/60";

const STATE_VI = {
  creating: ["Đang tạo", "text-violet-200 border-violet-400/30 bg-violet-400/10"],
  starting: ["Đang khởi động", "text-violet-200 border-violet-400/30 bg-violet-400/10"],
  running: ["Đang chạy", "text-emerald-200 border-emerald-400/30 bg-emerald-400/10"],
  stopping: ["Đang dừng", "text-amber-200 border-amber-400/30 bg-amber-400/10"],
  stopped: ["Đã dừng", "text-stone-300 border-white/15 bg-white/[0.04]"],
  suspending: ["Đang tạm dừng", "text-amber-200 border-amber-400/30 bg-amber-400/10"],
  suspended: ["Tạm dừng", "text-sky-200 border-sky-400/30 bg-sky-400/10"],
  resuming: ["Đang tiếp tục", "text-violet-200 border-violet-400/30 bg-violet-400/10"],
  deleting: ["Đang xóa", "text-red-200 border-blood-500/30 bg-blood-500/10"],
  error: ["Lỗi", "text-red-200 border-blood-500/40 bg-blood-500/15"],
};
const WINDOW_VI = { minute: "Mỗi phút", hour: "Mỗi giờ (trượt)", day: "Mỗi ngày (UTC)" };
const EVENT_VI = {
  "webhook.test": "Webhook thử", "sandbox.created": "Tạo máy", "sandbox.started": "Sẵn sàng", "sandbox.stopped": "Đã dừng",
  "sandbox.suspended": "Tạm dừng", "sandbox.error": "Lỗi", "sandbox.deleted": "Đã xóa", "snapshot.created": "Snapshot xong",
  "snapshot.failed": "Snapshot lỗi", "snapshot.deleted": "Xóa snapshot",
};
const VIA_VI = { phone: "Điện thoại Cloud", emulator: "Trình giả lập", admin: "Bảng InstaBox" };
const ACTION_VI = { start: "Khởi động", resume: "Tiếp tục", suspend: "Tạm dừng", stop: "Dừng", delete: "Dọn dẹp" };
const OP_VI = { start: "khởi động", resume: "đánh thức", suspend: "tạm dừng", stop: "dừng", delete: "bị xóa", create: "được tạo", restart: "khởi động lại" };
const BUSY_STATES = new Set(["creating", "starting", "stopping", "suspending", "resuming", "deleting"]);

const fmtTime = (iso) => (iso ? new Date(iso).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" }) : "—");
const fmtBytes = (b) => (b >= 1 << 30 ? `${(b / (1 << 30)).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} GiB` : `${Math.max(0, Math.round(b / (1 << 20)))} MiB`);
function countdown(ms) {
  if (ms <= 0) return "ngay bây giờ";
  const m = Math.ceil(ms / 60_000);
  return m < 60 ? `${m} phút` : `${Math.floor(m / 60)} giờ ${m % 60} phút`;
}

function Section({ icon: Icon, title, hint, children, className = "" }) {
  return (
    <section className={`min-w-0 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5 ${className}`}>
      <h4 className="flex items-center gap-2 text-sm font-semibold text-stone-200">
        <Icon className="size-4 shrink-0 text-accent-300" strokeWidth={1.75} aria-hidden="true" />
        {title}
      </h4>
      {hint && <p className="mt-1 text-xs leading-relaxed text-stone-500">{hint}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

// Thong bao tieng Viet khi 1 han ngach sap het (>= 80%) / da het - hien ngay duoi thanh do
const WINDOW_ALERT = {
  minute: { warn: "Sắp hết lượt trong phút này – đợi vài giây trước khi tạo tiếp.", full: "Hết lượt tạo máy trong phút này – thử lại sau khoảng 60 giây." },
  hour: { warn: "Sắp chạm giới hạn 60 phút (trượt) – hạn chế tạo / xóa máy liên tục.", full: "Hết lượt trong 60 phút qua – lượt cũ nhất hết hạn sẽ trả lại dần." },
  day: { warn: "Sắp hết lượt hôm nay – Trình giả lập & Cloud Android tự khóa khi còn dưới 10 lượt.", full: "Hết lượt tạo máy hôm nay – mở lại lúc 00:00 UTC (07:00 giờ VN)." },
  machines: { warn: null, full: "Đã đủ máy của gói (máy đã dừng vẫn tính) – xóa máy cũ trước khi tạo mới." },
  snapshots: { warn: "Sắp đầy chỗ lưu snapshot.", full: "Hết chỗ lưu snapshot – xóa bớt snapshot cũ." },
};
export const meterAlert = (kind, level) => (level === "warn" || level === "full" ? WINDOW_ALERT[kind]?.[level] || null : null);

function Meter({ label, used, max, level, sub, alert }) {
  const pct = max ? Math.min(100, Math.round((used / max) * 100)) : 0;
  const bar = level === "full" ? "bg-blood-500" : level === "warn" ? "bg-amber-400" : "bg-accent-400";
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-stone-400">{label}</span>
        <span className={`font-mono tabular-nums ${level === "full" ? "text-red-300" : level === "warn" ? "text-amber-200" : "text-stone-200"}`}>
          {used}{max != null ? ` / ${max}` : ""}
        </span>
      </div>
      <div
        className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.06]"
        role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max || 0} aria-valuenow={used}
      >
        <div className={`h-full rounded-full transition-[width] duration-500 ${bar}`} style={{ width: `${pct}%` }} />
      </div>
      {sub && <p className="mt-1 text-[11px] text-stone-500">{sub}</p>}
      {alert && <p role="status" className={`mt-1 text-[11px] ${level === "full" ? "text-red-300" : "text-amber-200"}`}>{alert}</p>}
    </div>
  );
}

export default function InstaBoxPanel() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState(null); // ket qua GET /api/instabox
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(""); // "create" | "exec" | "<action>:<id>"
  const [armed, setArmed] = useState(""); // nut can bam 2 lan: "delete:<id>" | "stop:<id>"
  const [notice, setNotice] = useState(null); // { ok, text }
  const [confirm, setConfirm] = useState(null); // { warnings } khi tao gan cham gioi han
  const [ops, setOps] = useState({}); // { machineId: operation }
  const [form, setForm] = useState({ name: "", source: "" });
  const [runForm, setRunForm] = useState({ id: "", preset: "site", cmd: "", timeoutSeconds: 30, notify: false });
  const [lastRun, setLastRun] = useState(null);
  const [log, setLog] = useState([]);
  const [now, setNow] = useState(() => Date.now());
  const [visible, setVisible] = useState(true);
  const armTimer = useRef(null);

  const say = (ok, text) => setNotice({ ok, text });
  const addLog = useCallback((ok, text) => {
    setLog((prev) => {
      const next = [{ at: Date.now(), ok, text: String(text).slice(0, 300) }, ...prev].slice(0, LOG_MAX);
      writeStore(LOG_KEY, next);
      return next;
    });
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const d = await api("/api/instabox");
      setData(d);
      setLoadError("");
      // May dang co thao tac chay (do trang khac / Dien thoai ao / InstaBox tu lam) -> theo doi luon, khoa nut toi khi xong
      setOps((s) => {
        let next = s;
        for (const m of d.machines || []) {
          if (!m.operationId || s[m.id]?.id === m.operationId) continue;
          next = next === s ? { ...s } : next;
          next[m.id] = { id: m.operationId, machineId: m.id, type: null, state: "running", phase: null, seeded: true };
        }
        return next;
      });
      setNow(Date.now());
      setRunForm((f) => (f.id && d.machines?.some((m) => m.id === f.id) ? f : { ...f, id: d.machines?.find((m) => m.state === "running")?.id || "" }));
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  // Tai lan dau khi mo bang (khong ton bang thong khi admin khong dung)
  useEffect(() => {
    if (open && !data && !loading && !loadError) load();
  }, [open, data, loading, loadError, load]);

  useEffect(() => {
    setLog(readStore(LOG_KEY, []));
    const onVis = () => setVisible(document.visibilityState === "visible");
    onVis();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  // Dong ho dem nguoc moc reset 00:00 UTC (chi khi bang mo + tab hien)
  useEffect(() => {
    if (!open || !visible) return undefined;
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [open, visible]);

  // May o trang thai chuyen tiep (dang xoa / dang khoi dong...) ma khong co thao tac nao de theo doi -> tu lam moi sau 5 giay
  const drifting = Boolean(data?.machines?.some((m) => BUSY_STATES.has(m.state) && !(ops[m.id] && (ops[m.id].state === "queued" || ops[m.id].state === "running"))));
  useEffect(() => {
    if (!open || !visible || !drifting || loading) return undefined;
    const t = setTimeout(load, 5000);
    return () => clearTimeout(t);
  }, [open, visible, drifting, loading, load, data]);

  // Theo doi thao tac dang chay: long-poll ?op= (server cho toi da 6 giay) -> xong thi tai lai trang thai
  const pendingOps = Object.values(ops).filter((o) => o && (o.state === "queued" || o.state === "running"));
  const pendingKey = pendingOps.map((o) => o.id).join(",");
  useEffect(() => {
    if (!pendingKey || !visible) return undefined;
    let stop = false;
    (async () => {
      // Lap toi khi moi thao tac xong: moi vong 1 request / thao tac, server giu toi da 6 giay (long-poll)
      // -> toi da ~10 request / phut; tab an thi dung (effect chay lai khi tab hien)
      let pending = pendingOps;
      while (!stop && pending.length) {
        const still = [];
        for (const op of pending) {
          if (stop) return;
          try {
            const { operation } = await api(`/api/instabox?op=${encodeURIComponent(op.id)}`);
            if (stop) return;
            if (operation.state !== "succeeded" && operation.state !== "failed") {
              still.push({ ...operation, machineId: operation.machineId || op.machineId, seeded: op.seeded });
              setOps((s) => ({ ...s, [op.machineId]: { ...operation, machineId: operation.machineId || op.machineId, seeded: op.seeded } }));
              continue;
            }
            setOps((s) => ({ ...s, [op.machineId]: operation }));
            const label = ACTION_VI[operation.type] || (operation.type === "create" ? "Tạo máy" : operation.type || "Thao tác");
            const text = operation.state === "succeeded" ? `${label}: xong` : `${label} lỗi: ${operation.error?.message || operation.error?.code || "?"}`;
            addLog(operation.state === "succeeded", text);
            say(operation.state === "succeeded", text);
            // Cap nhat tai cho tu operation.machine (khong tai lai ca bang -> tiet kiem luot request);
            // chi tai lai khi tao / xoa (so may + han ngach thay doi)
            if (operation.type === "create" || operation.type === "delete" || !operation.machine) load();
            else setData((d) => (d ? { ...d, machines: d.machines.map((m) => (m.id === operation.machine.id ? { ...m, ...operation.machine, ports: m.ports } : m)) } : d));
          } catch (err) {
            if (stop) return;
            setOps((s) => ({ ...s, [op.machineId]: { ...op, state: "failed", error: { message: err.message } } }));
            // Thao tac do trang khac / InstaBox tu lam (khong phai minh bam): het han / khong doc duoc -> lang le tai lai
            if (op.seeded) load();
            else addLog(false, `Theo dõi thao tác lỗi: ${err.message}`);
          }
        }
        pending = still;
        if (pending.length) await new Promise((r) => setTimeout(r, 1500));
      }
    })();
    return () => { stop = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingKey, visible]);

  function arm(key) {
    setArmed(key);
    clearTimeout(armTimer.current);
    armTimer.current = setTimeout(() => setArmed(""), 3500);
  }

  async function act(m, action) {
    const key = `${action}:${m.id}`;
    if ((action === "delete" || action === "stop") && armed !== key) return arm(key);
    setArmed("");
    setBusy(key);
    try {
      const { operation } = await api("/api/instabox", { method: "POST", body: JSON.stringify({ action, id: m.id, name: m.name }) });
      setOps((s) => ({ ...s, [m.id]: operation }));
      if (operation?.conflict) {
        // Server tra thao tac DANG CHAY tren may (vd. Dien thoai ao dang bat may / may dang bi xoa) -> theo doi thay vi bao loi
        const doing = OP_VI[operation.type] || "xử lý";
        addLog(true, `${m.name}: máy đang ${doing} – đang theo dõi`);
        say(true, `${m.name} đang ${doing} (thao tác khác đã chạy trước). Mình theo dõi tới khi xong rồi bạn bấm lại nếu cần.`);
      } else {
        addLog(true, `${ACTION_VI[action]} ${m.name}: đã gửi`);
        say(true, `${ACTION_VI[action]} ${m.name}: đang thực hiện…`);
      }
    } catch (err) {
      addLog(false, `${ACTION_VI[action]} ${m.name}: ${err.message}`);
      say(false, err.message);
    } finally {
      setBusy("");
    }
  }

  async function create(e, force = false) {
    e?.preventDefault();
    setBusy("create");
    const [kind, value] = form.source.split(":");
    const body = { action: "create", name: form.name, confirm: force, ...(kind === "snap" ? { snapshotId: value } : { template: value || data?.defaultTemplate }) };
    try {
      const res = await api("/api/instabox", { method: "POST", body: JSON.stringify(body) });
      if (res.needConfirm) {
        setConfirm({ warnings: res.warnings || [] }); // chua tao: cho admin xac nhan
        return;
      }
      setConfirm(null);
      if (res.machineId && res.operation) setOps((s) => ({ ...s, [res.machineId]: res.operation }));
      addLog(true, `Tạo sandbox ${res.name}: đã gửi`);
      say(true, `Đang tạo ${res.name}… (máy sẵn sàng sau khoảng 10–60 giây)`);
      setForm((f) => ({ ...f, name: "" }));
    } catch (err) {
      setConfirm(null);
      addLog(false, `Tạo sandbox: ${err.message}`);
      say(false, err.message);
      if (err.status === 429) load(); // cap nhat lai dong ho han ngach
    } finally {
      setBusy("");
    }
  }

  async function run(e) {
    e.preventDefault();
    if (!runForm.id) return say(false, "Chọn một máy đang chạy");
    setBusy("exec");
    setLastRun(null);
    const m = data?.machines?.find((x) => x.id === runForm.id);
    try {
      const res = await api("/api/instabox", {
        method: "POST",
        body: JSON.stringify({
          action: "exec", id: runForm.id, timeoutSeconds: runForm.timeoutSeconds, notify: runForm.notify,
          ...(runForm.preset === "custom" ? { cmd: runForm.cmd } : { preset: runForm.preset }),
        }),
      });
      setLastRun(res.run);
      const r = res.run;
      const text = `${r.label} trên ${res.machine}: mã thoát ${r.exitCode ?? "—"}${r.timedOut ? " (quá giờ)" : ""} · ${(r.ms / 1000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}s${res.telegram ? " · đã gửi Telegram" : res.telegram === false ? " · gửi Telegram lỗi" : ""}`;
      addLog(res.ok, text);
      say(res.ok, text);
    } catch (err) {
      addLog(false, `Chạy trên ${m?.name || runForm.id}: ${err.message}`);
      say(false, err.message);
    } finally {
      setBusy("");
    }
  }

  const machines = data?.machines || [];
  const snapshots = data?.snapshots || [];
  const quota = data?.quota;
  const running = machines.filter((m) => m.state === "running");
  const resetIn = quota?.resetAt ? Date.parse(quota.resetAt) - now : 0;
  // Nhan canh bao o tieu de: noi ro gioi han nao (luot tao theo cua so, hay so may cua goi)
  const WIN_SHORT = { minute: "lượt/phút", hour: "lượt/giờ", day: "lượt/ngày" };
  const limitsList = quota ? [...(quota.windows || []).map((w) => ({ ...w, name: WIN_SHORT[w.window] })), { ...quota.slots?.machines, name: "số máy" }].filter((w) => w.max) : [];
  const fullOnes = limitsList.filter((w) => w.level === "full");
  const warnOnes = limitsList.filter((w) => w.level === "warn");
  const worst = fullOnes.length ? { level: "full", text: `đã đủ ${fullOnes.map((w) => `${w.name} ${w.used}/${w.max}`).join(", ")}` }
    : warnOnes.length ? { level: "warn", text: `gần chạm ${warnOnes.map((w) => `${w.name} ${w.used}/${w.max}`).join(", ")}` } : null;

  const badge = !data ? (loadError ? ["Lỗi", "text-red-200"] : ["Chưa tải", "text-stone-500"])
    : !data.configured ? ["Chưa cấu hình", "text-stone-400"]
    : data.authFail ? ["Sai API key", "text-red-200"]
    : data.connected ? [`Đã kết nối · ${data.latencyMs} ms`, "text-emerald-300"]
    : ["Mất kết nối", "text-red-200"];

  return (
    <details
      className="lg group rounded-[var(--glass-radius-lg)]"
      data-testid="instabox-panel"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-panel px-4 py-3 outline-offset-2 [&::-webkit-details-marker]:hidden">
        <Box className="size-5 shrink-0 text-violet-300/80" strokeWidth={1.75} aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-stone-100">InstaBox Sandbox</span>
          <span className="block truncate text-xs text-stone-500">
            <span className={badge[1]}>{badge[0]}</span>
            {data?.configured && data.connected && ` · ${machines.length} máy (${running.length} chạy) · gói ${quota?.tier || "?"}`}
            {worst && <span className={worst.level === "full" ? "text-red-300" : "text-amber-200"}> · {worst.text}</span>}
          </span>
        </span>
        <span aria-hidden="true" className="text-xs text-stone-500 transition-transform duration-200 group-open:rotate-180">▾</span>
      </summary>

      <div className="space-y-3 px-4 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 text-xs text-stone-500">
            Máy ảo Linux riêng cho admin chạy thử nghiệm. Khóa API chỉ nằm trên server; gói Free tự tạm dừng sau 30 phút rảnh.
            {data?.checkedAt && <> · cập nhật lúc {new Date(data.checkedAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}</>}
          </p>
          <Button size="sm" icon={RefreshCw} busy={loading} onClick={load}>Làm mới</Button>
        </div>

        {loadError && (
          <p role="alert" className="rounded-xl border border-blood-500/30 bg-blood-500/[0.07] px-3 py-2 text-xs text-red-200">{loadError}</p>
        )}
        {notice && (
          <p role="status" className={`rounded-xl border px-3 py-2 text-xs ${notice.ok ? "border-emerald-400/25 bg-emerald-400/[0.06] text-emerald-200" : "border-blood-500/30 bg-blood-500/[0.07] text-red-200"}`}>
            {notice.text}
          </p>
        )}

        {data && !data.configured && (
          <div className="rounded-2xl border border-accent-400/25 bg-accent-400/[0.05] p-4 text-sm text-stone-300" data-testid="instabox-setup">
            <p className="flex items-center gap-2 font-semibold text-accent-200"><Unplug className="size-4" aria-hidden="true" /> Chưa kết nối InstaBox</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs leading-relaxed text-stone-400">
              <li>Tạo API key tại trang <b>API keys</b> trên dashboard InstaBox (quyền machines:write, machines:delete, images:read).</li>
              <li>Thêm vào GitHub Secrets (hoặc Vercel Environment Variables) với tên <code className="text-accent-200">INSTABOX_API_KEY</code>. Có thêm tài khoản → <code className="text-accent-200">INSTABOX_API_KEY_2</code> … <code className="text-accent-200">_5</code> (mỗi tài khoản Free thêm 1 máy).</li>
              <li>Chạy lại workflow Deploy – bảng này sẽ tự hiện trạng thái và hạn ngạch.</li>
            </ol>
          </div>
        )}

        {data?.configured && (
          <>
            {Object.keys(data.errors || {}).length > 0 && (
              <p className="flex items-start gap-2 rounded-xl border border-accent-400/25 bg-accent-400/[0.06] px-3 py-2 text-xs text-accent-200">
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                {Object.entries(data.errors).map(([k, v]) => `${k}: ${v}`).join(" · ")}
              </p>
            )}

            <div className="grid gap-3 @3xl:grid-cols-3">
              {/* ------------------------------------------------ han ngach */}
              <Section
                icon={Gauge}
                title="Hạn ngạch gói"
                hint={quota?.source === "api" ? "Số liệu trực tiếp từ InstaBox (lượt tạo máy mới)." : "Ước tính theo bảng gói (InstaBox chưa trả số liệu lượt tạo) – là số tối thiểu."}
              >
                {quota ? (
                  <div className="space-y-3" data-testid="instabox-quota">
                    {quota.windows.map((w) => (
                      <Meter
                        key={w.window}
                        label={WINDOW_VI[w.window] || w.window}
                        used={w.used}
                        max={w.max}
                        level={w.level}
                        sub={w.window === "day" ? `Reset 00:00 UTC (07:00 giờ VN) · còn ${countdown(resetIn)}` : w.window === "hour" ? "Cửa sổ trượt 60 phút" : null}
                        alert={w.charge ? null : meterAlert(w.window, w.level)}
                      />
                    ))}
                    <div className="grid grid-cols-2 gap-3 border-t border-white/[0.06] pt-3">
                      <Meter label="Máy" used={quota.slots.machines.used} max={quota.slots.machines.max} level={quota.slots.machines.level} sub="kể cả máy đã dừng" alert={meterAlert("machines", quota.slots.machines.level)} />
                      <Meter label="Snapshot" used={quota.slots.snapshots.used} max={quota.slots.snapshots.max} level={quota.slots.snapshots.level} alert={meterAlert("snapshots", quota.slots.snapshots.level)} />
                    </div>
                    {quota.enforced === false && <p className="text-[11px] text-stone-500">InstaBox mới hiển thị hạn ngạch, chưa áp dụng cho gói này.</p>}
                    {data.accounts?.length > 1 && (
                      <div className="border-t border-white/[0.06] pt-3" data-testid="instabox-accounts">
                        <p className="mb-1.5 text-[11px] text-stone-500">Số liệu phía trên là của TK {data.accounts[0].n}. Từng tài khoản:</p>
                        <ul className="space-y-1 text-xs">
                          {data.accounts.map((a) => (
                            <li key={a.n} className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5">
                              <span className="font-medium text-stone-200">TK {a.n}{a.tier ? <span className="ml-1 font-normal text-stone-500">· {a.tier}</span> : null}</span>
                              {a.connected
                                ? <span className="tabular-nums text-stone-400">máy {a.machines?.used ?? "?"}/{a.machines?.max ?? "∞"} · lượt hôm nay {a.day?.used ?? "?"}/{a.day?.max ?? "∞"}</span>
                                : <span className="truncate text-red-300" title={a.error || ""}>{a.authFail ? "sai API key" : "mất kết nối"}</span>}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ) : <p className="text-xs text-stone-500">Không đọc được hạn ngạch.</p>}
              </Section>

              {/* ------------------------------------------------ tao may */}
              <Section icon={Server} title="Khởi tạo sandbox" hint="Gói Free: 1 máy 4 vCPU / 8 GiB, mỗi lượt chạy tối đa 120 phút. Dọn dẹp khi xong để giải phóng slot.">
                <form onSubmit={(e) => create(e)} className="grid gap-2">
                  <label className="grid gap-1 text-xs text-stone-500">
                    Tên máy
                    <input className={FIELD} value={form.name} maxLength={40} placeholder="vd. kiem-thu-rap-phim"
                      onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
                  </label>
                  <label className="grid gap-1 text-xs text-stone-500">
                    Khởi tạo từ
                    <select className={FIELD} value={form.source} onChange={(e) => setForm((f) => ({ ...f, source: e.target.value }))}>
                      {(data.templates || []).map((t) => (
                        <option key={t} value={t === data.defaultTemplate ? "" : `tpl:${t}`}>Template {t}{t === data.defaultTemplate ? " (mặc định)" : ""}</option>
                      ))}
                      {snapshots.filter((s) => s.status === "ready").map((s) => <option key={s.id} value={`snap:${s.id}`}>Snapshot {s.name}</option>)}
                    </select>
                  </label>
                  {confirm ? (
                    <div className="rounded-xl border border-amber-400/30 bg-amber-400/[0.07] p-2.5 text-xs text-amber-100" role="alert">
                      <p className="flex items-center gap-1.5 font-semibold"><TriangleAlert className="size-3.5" aria-hidden="true" /> Gần chạm giới hạn</p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-4">{confirm.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
                      <div className="mt-2 flex gap-2">
                        <Button size="sm" variant="primary" busy={busy === "create"} onClick={(e) => create(e, true)}>Vẫn tạo</Button>
                        <Button size="sm" variant="ghost" onClick={() => setConfirm(null)}>Hủy</Button>
                      </div>
                    </div>
                  ) : (
                    <Button type="submit" size="sm" variant="primary" icon={Play} busy={busy === "create"}
                      disabled={quota?.slots?.machines?.level === "full"} className="mt-1 w-full">
                      {quota?.slots?.machines?.level === "full" ? "Đã đủ máy – dọn dẹp trước" : "Tạo sandbox"}
                    </Button>
                  )}
                </form>
              </Section>

              {/* ------------------------------------------------ chay thu */}
              <Section icon={SquareTerminal} title="Chạy kiểm thử" hint="Lệnh chạy bằng bash trong máy, có giới hạn thời gian. Kết quả ghi vào nhật ký trên trình duyệt này.">
                <form onSubmit={run} className="grid gap-2">
                  <label className="grid gap-1 text-xs text-stone-500">
                    Máy
                    <select className={FIELD} value={runForm.id} onChange={(e) => setRunForm((f) => ({ ...f, id: e.target.value }))}>
                      <option value="">— máy đang chạy —</option>
                      {running.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                    </select>
                  </label>
                  <label className="grid gap-1 text-xs text-stone-500">
                    Kịch bản
                    <select className={FIELD} value={runForm.preset} onChange={(e) => setRunForm((f) => ({ ...f, preset: e.target.value }))}>
                      {(data.presets || []).map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                      <option value="custom">Lệnh tùy chọn…</option>
                    </select>
                  </label>
                  {runForm.preset === "custom" && (
                    <label className="grid gap-1 text-xs text-stone-500">
                      Lệnh (bash)
                      <textarea className={`${FIELD} h-20 py-2 font-mono text-xs`} maxLength={2000} value={runForm.cmd} spellCheck={false}
                        placeholder="vd. git clone --depth 1 https://github.com/… && npm test"
                        onChange={(e) => setRunForm((f) => ({ ...f, cmd: e.target.value }))} />
                    </label>
                  )}
                  <div className="flex items-center gap-3">
                    <label className="grid flex-1 gap-1 text-xs text-stone-500">
                      Tối đa (giây)
                      <input type="number" min={5} max={40} className={FIELD} value={runForm.timeoutSeconds}
                        onChange={(e) => setRunForm((f) => ({ ...f, timeoutSeconds: Number(e.target.value) || 30 }))} />
                    </label>
                    <label className="mt-4 flex min-h-9 cursor-pointer items-center gap-2 text-xs text-stone-300">
                      <input type="checkbox" className="size-4 accent-[var(--color-accent-400)]" checked={runForm.notify}
                        onChange={(e) => setRunForm((f) => ({ ...f, notify: e.target.checked }))} />
                      <Send className="size-3.5 text-stone-500" aria-hidden="true" /> Gửi Telegram
                    </label>
                  </div>
                  <Button type="submit" size="sm" icon={CirclePlay} busy={busy === "exec"} disabled={!runForm.id || (runForm.preset === "custom" && !runForm.cmd.trim())} className="mt-1 w-full">
                    {running.length ? "Chạy ngay" : "Cần một máy đang chạy"}
                  </Button>
                </form>
              </Section>
            </div>

            {lastRun && (
              <div className="rounded-2xl border border-white/[0.07] bg-black/40 p-3" data-testid="instabox-output">
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <span className={lastRun.exitCode === 0 && !lastRun.timedOut ? "text-emerald-300" : "text-red-300"}>
                    {lastRun.exitCode === 0 && !lastRun.timedOut ? "✓ Thành công" : "✗ Thất bại"}
                  </span>
                  <span className="text-stone-500">{lastRun.label} · mã thoát {lastRun.exitCode ?? "—"} · {(lastRun.ms / 1000).toFixed(1)}s{lastRun.timedOut ? ` · quá ${lastRun.timeoutSeconds}s` : ""}{lastRun.oomKilled ? " · hết RAM" : ""}</span>
                </p>
                <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-stone-300">
                  {lastRun.stdout || ""}{lastRun.stderr ? `\n${lastRun.stderr}` : ""}{lastRun.error ? `\n[lỗi] ${lastRun.error}` : ""}{!lastRun.stdout && !lastRun.stderr && !lastRun.error ? "(không có đầu ra)" : ""}
                </pre>
              </div>
            )}

            {/* ------------------------------------------------ danh sach may */}
            <Section icon={Server} title={`Máy (${machines.length})`} className="!p-0 [&>h4]:px-3.5 [&>h4]:pt-3.5">
              {machines.length === 0 ? (
                <p className="px-3.5 pb-3.5 text-xs text-stone-500">Chưa có sandbox nào.</p>
              ) : (
                <ul className="divide-y divide-white/[0.05]" data-testid="instabox-machines">
                  {machines.map((m) => {
                    const op = ops[m.id];
                    const opBusy = op && (op.state === "queued" || op.state === "running");
                    const [label, cls] = STATE_VI[m.state] || [m.state, "text-stone-300 border-white/15"];
                    // operationId tu InstaBox = may con thao tac chay do (ke ca do trang khac gui) -> khoa, tru khi da biet no xong
                    const opDone = op && op.id === m.operationId && (op.state === "succeeded" || op.state === "failed");
                    const lock = opBusy || BUSY_STATES.has(m.state) || Boolean(m.operationId && !opDone);
                    const btn = (action, Icon, variant = "secondary") => (
                      <Button key={action} size="sm" variant={armed === `${action}:${m.id}` ? (action === "delete" ? "danger" : "primary") : variant} icon={Icon}
                        busy={busy === `${action}:${m.id}`} disabled={lock} onClick={() => act(m, action)} onBlur={() => setArmed("")}>
                        {armed === `${action}:${m.id}` ? `Xác nhận ${ACTION_VI[action].toLowerCase()}` : ACTION_VI[action]}
                      </Button>
                    );
                    return (
                      <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3.5 py-3">
                        <div className="min-w-0 flex-1">
                          <p className="flex flex-wrap items-center gap-2 text-sm text-stone-100">
                            <span className="truncate font-medium">{m.name}</span>
                            <span className={`rounded-full border px-2 py-0.5 text-[11px] ${cls}`}>{opBusy ? `${label} · ${op.type ? OP_VI[op.type] || op.type : "đang xử lý"}${op.phase ? ` (${op.phase})` : ""}` : label}</span>
                            {m.ours && <span className="text-[11px] text-stone-500">tạo từ website</span>}
                            {data.accounts?.length > 1 && m.account && <span className="rounded-full border border-white/10 px-1.5 py-0.5 text-[10px] text-stone-400">TK {m.account}</span>}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-stone-500">
                            {m.template || (m.snapshot ? `snapshot ${m.snapshot}` : "—")} · {m.vcpus ?? "?"} vCPU / {m.memMiB ? Math.round(m.memMiB / 1024) : "?"} GiB · tạo {fmtTime(m.createdAt)}
                            {m.autoSuspendedAt && " · tự tạm dừng vì rảnh"}
                          </p>
                          {m.lastError && <p className="mt-0.5 text-xs text-red-300">{m.lastError.code}: {m.lastError.message}</p>}
                          {m.ports?.length > 0 && (
                            <p className="mt-1 flex flex-wrap gap-2 text-xs">
                              {m.ports.map((p) => (p.url ? (
                                <Tooltip key={p.port} label={`${p.access === "private" ? "Riêng tư" : "Công khai"} · ${p.url}`}>
                                  <a href={p.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-accent-200 underline-offset-2 hover:underline">
                                    <Link2 className="size-3" aria-hidden="true" />{p.name}
                                  </a>
                                </Tooltip>
                              ) : null))}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {m.state === "stopped" && btn("start", Play)}
                          {m.state === "suspended" && btn("resume", Play)}
                          {m.state === "running" && btn("suspend", Pause)}
                          {m.state === "running" && btn("stop", Square)}
                          {btn("delete", Trash2, "ghost")}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Section>

            <div className="grid gap-3 @3xl:grid-cols-2">
              <Section icon={Camera} title={`Snapshot (${snapshots.length})`}>
                {snapshots.length === 0 ? <p className="text-xs text-stone-500">Chưa có snapshot.</p> : (
                  <ul className="space-y-1.5 text-xs">
                    {snapshots.map((s) => (
                      <li key={s.id} className="flex items-center justify-between gap-2 text-stone-300">
                        <span className="truncate">{s.name}{s.status !== "ready" && <span className="text-amber-200"> · {s.status}</span>}</span>
                        <span className="shrink-0 text-stone-500">{s.bytes ? fmtBytes(s.bytes) : ""} · {fmtTime(s.createdAt)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
              <Section
                icon={Webhook}
                title="Webhook"
                className="@3xl:order-last @3xl:col-span-2"
                hint={data.webhook?.configured
                  ? `Đã đặt INSTABOX_WEBHOOK_SECRET · URL nhận: ${typeof window === "undefined" ? "" : window.location.origin}${data.webhook.path} (chữ ký Standard Webhooks, lệch giờ tối đa 5 phút).`
                  : "Chưa đặt INSTABOX_WEBHOOK_SECRET (whsec_…) trên server – webhook trả 503 và InstaBox sẽ gửi lại."}
              >
                {(data.webhook?.events || []).length === 0 ? (
                  <p className="text-xs text-stone-500" data-testid="instabox-webhook-empty">
                    Chưa nhận sự kiện nào. Trên dashboard InstaBox → Webhooks, bấm “Send test” để kiểm tra (Telegram sẽ báo “Webhook thử”).
                  </p>
                ) : (
                  <ol className="max-h-48 space-y-1 overflow-auto text-xs" data-testid="instabox-webhook-events">
                    {data.webhook.events.map((e) => (
                      <li key={`${e.receivedAt}-${e.type}-${e.machineId}`} className="flex flex-wrap gap-x-2">
                        <span className="shrink-0 font-mono text-stone-500">{fmtTime(new Date(e.receivedAt).toISOString())}</span>
                        <span className={/error|failed/.test(e.type) ? "text-red-300" : "text-stone-200"}>{EVENT_VI[e.type] || e.type}</span>
                        {e.machineId && <code className="text-stone-500">{e.machineId}</code>}
                        {e.via && <span className="text-stone-400">· {VIA_VI[e.via] || e.via}</span>}
                        {e.reason && <span className="text-stone-500">· {e.reason}</span>}
                        {e.notified && <span className="text-emerald-300/80">· đã báo Telegram</span>}
                      </li>
                    ))}
                  </ol>
                )}
              </Section>
              <Section icon={PlugZap} title="Nhật ký InstaBox" hint="Chỉ lưu trên trình duyệt này (20 mục gần nhất).">
                {log.length === 0 ? <p className="text-xs text-stone-500">Chưa có thao tác nào.</p> : (
                  <ol className="max-h-48 space-y-1 overflow-auto text-xs" data-testid="instabox-log">
                    {log.map((l) => (
                      <li key={`${l.at}-${l.text}`} className="flex gap-2">
                        <span className="shrink-0 font-mono text-stone-500">{new Date(l.at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}</span>
                        <span className={l.ok ? "text-stone-300" : "text-red-300"}>{l.text}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </Section>
            </div>
          </>
        )}
      </div>
    </details>
  );
}
