"use client";

// Cloud Android (InstaBox) - CHI admin / nguoi co ma rieng. Chunk nay chi tai khi nguoi dung co quyen mo tab Cloud
// (khach khong tai, khong goi API). Moi request di qua /api/phone/cloud: server kiem tra quyen tu Turso, goi InstaBox
// bang khoa trong env roi tra link trinh xem -> <iframe>. Khong bao gio tu khoi tao; "Ngat" thu hoi link + xoa may.
//  - Chay SONG SONG nhieu may (admin: toi da so may con trong; nguoi co ma: theo server, mac dinh 1) - moi may 1 the rieng:
//    tien trinh / dong ho / ket noi lai / ngat / toan man hinh doc lap. "Bat 2 may" mo ca hai cung luc (moi may 1 tai khoan).
//  - Khoi dong: server cho ngay trong request (desktop thuong ~20 giay) -> it vong hoi; thanh buoc + dong ho dem giay;
//    iframe tai ngam ngay khi co link, hien khi da ve xong (khong nhay man hinh trang).
//  - Tai lai / dong tab: bao "detach" -> may giu 45 giay; mo lai trong khoang do -> tu ket noi lai (khong ton luot).
//    Khong quay lai -> server tu xoa may. Roi tab qua 5 phut / het thoi luong phien -> tu ngat.
//  - Giam do tre: chon "Chat luong hinh" (Muot = it diem anh hon -> it du lieu VNC moi khung), ket noi san (preconnect)
//    toi InstaBox khi mo tab, "che do stream" (dung nen vu tru WebGL + kinh khuc xa Dock khi dang xem), tu focus
//    vao man hinh Android de go phim / cuon ngay.
//  - Admin: may duoc GIU lau dai - "Tat may" / dong tab / roi tab chi dung may (du lieu Android con nguyen),
//    "Bat may" khoi dong lai dung may cu; "Xoa" (bam 2 lan) moi xoa han.
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Cloud, Expand, HardDrive, Layers, Plus, Power, PowerOff, RefreshCw, RotateCw, Timer, Trash2, TriangleAlert } from "lucide-react";
import { api } from "../../_lib/api";
import Button from "../../_ui/Button";
import { toast } from "../../_ui/toast";
import { holdStream } from "../../_lib/streamMode";

const API = "/api/phone/cloud";
const SESSION_KEY = "tocvinhuni:phone.cloud.v2"; // chi luu danh sach sandboxId (khong luu link co token)
const LEGACY_KEY = "tocvinhuni:phone.cloud.v1";
const HIDDEN_STOP_MS = 5 * 60_000;
const HEARTBEAT_MS = 30_000;
const LAUNCH_TIMEOUT_MS = 4 * 60_000; // tong thoi gian cho 1 may (server tu cho ~40 giay / request)
const ROUND_PAUSE_MS = 1200;
const MAX_ROUNDS = 12;
const FRAME_REVEAL_MS = 6000;
const QUALITY_KEY = "tocvinhuni:phone.cloud.quality";
const QUALITIES = [
  { id: "smooth", label: "Mượt (960×600)", hint: "ít dữ liệu nhất – phản hồi nhanh nhất, mạng yếu nên chọn" },
  { id: "balanced", label: "Cân bằng (1280×800)", hint: "mặc định" },
  { id: "sharp", label: "Nét (1600×1000)", hint: "nét hơn nhưng chậm hơn – chỉ khi mạng rất khỏe" },
];
// Ket noi san (DNS + TLS) toi InstaBox ngay khi mo tab Cloud -> man hinh Android tai nhanh hon vai tram ms
// (Chi trinh xem dashboard: dia chi API InstaBox khong duoc xuat hien trong bundle client - deploy quet chan)
const PRECONNECT = ["https://dashboard.instabox.sh"];
function preconnect() {
  for (const href of PRECONNECT) {
    if (document.head.querySelector(`link[rel="preconnect"][href="${href}"]`)) continue;
    const l = document.createElement("link");
    l.rel = "preconnect";
    l.href = href;
    l.crossOrigin = "anonymous";
    document.head.appendChild(l);
  }
}
const readQuality = () => {
  try {
    const v = localStorage.getItem(QUALITY_KEY);
    return QUALITIES.some((q) => q.id === v) ? v : "balanced";
  } catch {
    return "balanced";
  }
}; // iframe chua bao "load" sau 6 giay -> van hien (trinh xem tu ve tiep)

// Buoc tien trinh: 0 tao may, 1 khoi dong, 2 bat man hinh, 3 ket noi
const STEPS = ["Tạo máy", "Khởi động", "Bật màn hình", "Kết nối"];
const PHASES = {
  request: [0, "Đang gửi yêu cầu…"],
  reconnect: [1, "Đang kết nối lại…"],
  creating: [0, "Đang tạo máy Android…"],
  starting: [1, "Đang khởi động máy…"],
  resuming: [1, "Đang đánh thức máy…"],
  desktop: [2, "Đang bật màn hình Android (khoảng 20 giây)…"],
  desktop_install: [2, "Đang cài màn hình (khoảng 30 giây)…"],
  frame: [3, "Đang tải màn hình…"],
};
const phaseInfo = (p) => PHASES[p] || [1, "Đang chuẩn bị máy…"];
// May dang ngu (da tat / dang tat): o dia con nguyen, bat lai la dung tiep
const SLEEPING = new Set(["stopped", "stopping", "suspended", "suspending"]);
const asleep = (slot) => SLEEPING.has(slot?.state);

const readIds = () => {
  try {
    const v = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
    if (Array.isArray(v?.ids)) return v.ids.filter((x) => typeof x === "string");
    const old = JSON.parse(sessionStorage.getItem(LEGACY_KEY) || "null");
    return typeof old?.sandboxId === "string" ? [old.sandboxId] : [];
  } catch {
    return [];
  }
};
const writeIds = (ids) => {
  try {
    sessionStorage.removeItem(LEGACY_KEY);
    if (ids.length) sessionStorage.setItem(SESSION_KEY, JSON.stringify({ ids }));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch { /* bo qua */ }
};
const post = (body, extra) => api(API, { method: "POST", body: JSON.stringify(body), ...extra });
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const fmtLeft = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
// Loi tam thoi (mat mang / 5xx / het gio cho) khi dang hoi may DA CO ID -> thu lai, khong bo ngang
const transient = (err) => !err?.status || (err.status >= 500 && err.status !== 501 && err.code !== "desktop_install_failed");
let seq = 0;
const newKey = () => `m${Date.now().toString(36)}${(seq++).toString(36)}`;

function Chip({ label, w, warnAt = 10, testid }) {
  if (!w || w.max == null) return null;
  const low = w.remaining != null && w.remaining < warnAt;
  return (
    <span data-testid={testid} className={`rounded-full border px-2.5 py-1 text-xs tabular-nums ${low ? "border-blood-500/40 bg-blood-500/10 text-red-200" : "border-white/10 bg-white/[0.04] text-stone-300"}`}>
      {label} <b className="font-semibold">{w.used}</b><span className="text-stone-500">/{w.max}</span>
    </span>
  );
}

function Stepper({ step }) {
  return (
    <ol className="flex w-full max-w-sm items-center gap-1.5" aria-label="Tiến trình khởi động">
      {STEPS.map((label, i) => {
        const done = i < step;
        const cur = i === step;
        return (
          <li key={label} className="flex min-w-0 flex-1 flex-col items-center gap-1">
            <span className={`flex size-6 items-center justify-center rounded-full border text-[11px] font-semibold transition-colors ${done ? "border-emerald-400/50 bg-emerald-400/15 text-emerald-200" : cur ? "border-violet-300/60 bg-violet-400/20 text-violet-100 motion-safe:animate-pulse" : "border-white/12 bg-white/[0.03] text-stone-500"}`}>
              {done ? <Check className="size-3.5" aria-hidden="true" /> : i + 1}
            </span>
            <span className={`truncate text-[11px] ${cur ? "text-stone-200" : "text-stone-500"}`} aria-current={cur ? "step" : undefined}>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** 1 may Cloud Android: tien trinh / man hinh / nut rieng. */
function Machine({ slot, index, total, now, onReconnect, onStop, onWipe, onFrameReady }) {
  const frameRef = useRef(null);
  const [armWipe, setArmWipe] = useState(false);
  useEffect(() => {
    if (!armWipe) return undefined;
    const t = setTimeout(() => setArmWipe(false), 3500);
    return () => clearTimeout(t);
  }, [armWipe]);
  const sleeping = slot.phase === "idle" && asleep(slot);
  const [step, text] = slot.iframeUrl && !slot.shown ? phaseInfo("frame") : phaseInfo(slot.step);
  const launching = slot.phase === "launching" || (slot.phase === "live" && !slot.shown);
  const endsAt = slot.endsAt ? Date.parse(slot.endsAt) : null;
  const elapsed = slot.startedAt ? Math.max(0, Math.round((now - slot.startedAt) / 1000)) : 0;

  // Vua hien man hinh -> focus vao Android (go phim / cuon chuot vao may ngay, khong phai bam them 1 lan)
  useEffect(() => {
    if (slot.shown && slot.phase === "live") frameRef.current?.focus({ preventScroll: true });
  }, [slot.shown, slot.phase]);

  // Iframe chua bao load sau FRAME_REVEAL_MS -> van hien
  useEffect(() => {
    if (!slot.iframeUrl || slot.shown) return undefined;
    const t = setTimeout(() => onFrameReady(slot.key), FRAME_REVEAL_MS);
    return () => clearTimeout(t);
  }, [slot.iframeUrl, slot.shown, slot.key, onFrameReady]);

  return (
    <section className="min-w-0 space-y-2 rounded-2xl border border-white/10 bg-white/[0.025] p-2.5" data-testid="cloud-machine" aria-label={`Máy ${index + 1}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-200">
          <span className={`size-2 rounded-full ${slot.phase === "live" && slot.shown ? "bg-emerald-400" : launching ? "bg-violet-300 motion-safe:animate-pulse" : "bg-stone-500"}`} aria-hidden="true" />
          {total > 1 ? `Máy ${index + 1}` : "Cloud Android"}
        </span>
        {slot.kept && (
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/25 bg-emerald-400/[0.07] px-2 py-0.5 text-[11px] text-emerald-200" title="Tắt máy / đóng tab chỉ tắt máy – dữ liệu Android được giữ" data-testid="cloud-kept">
            <HardDrive className="size-3" aria-hidden="true" /> giữ dữ liệu
          </span>
        )}
        {slot.sandboxId && <code className="truncate text-[11px] text-stone-500">{slot.sandboxId}</code>}
        {endsAt && slot.phase === "live" && (
          <span className="inline-flex items-center gap-1 text-xs tabular-nums text-amber-200" data-testid="cloud-countdown">
            <Timer className="size-3.5" aria-hidden="true" /> còn {fmtLeft(endsAt - now)}
          </span>
        )}
        <span className="ml-auto flex flex-wrap items-center gap-1.5">
          {slot.phase === "live" && slot.shown && (
            <Button size="sm" icon={Expand} onClick={() => frameRef.current?.requestFullscreen?.().catch(() => {})} aria-label={`Toàn màn hình máy ${index + 1}`}>
              Toàn màn hình
            </Button>
          )}
          {slot.sandboxId && slot.phase === "idle" && (
            sleeping
              ? <Button size="sm" variant="primary" icon={Power} onClick={() => onReconnect(slot.key)} data-testid="cloud-wake">Bật máy</Button>
              : <Button size="sm" icon={RotateCw} onClick={() => onReconnect(slot.key)} data-testid="cloud-reconnect">Kết nối lại</Button>
          )}
          {!(slot.kept && sleeping) && (
            <Button size="sm" variant={slot.kept ? "secondary" : "danger"} icon={PowerOff} busy={slot.phase === "stopping"} disabled={slot.phase === "stopping"} onClick={() => onStop(slot.key)} data-testid="cloud-stop">
              {slot.phase === "launching" && !slot.sandboxId ? "Hủy" : slot.kept ? "Tắt máy" : "Ngắt"}
            </Button>
          )}
          {slot.kept && slot.sandboxId && slot.phase !== "launching" && (
            <Button
              size="sm" variant="danger" icon={Trash2} disabled={slot.phase === "stopping"} data-testid="cloud-wipe"
              aria-label={`Xóa hẳn máy ${index + 1} (mất dữ liệu)`}
              onClick={() => (armWipe ? (setArmWipe(false), onWipe(slot.key)) : setArmWipe(true))}
            >
              {armWipe ? "Bấm lần nữa để xóa hẳn" : "Xóa"}
            </Button>
          )}
        </span>
      </div>

      {slot.error && slot.phase === "idle" && (
        <p role="alert" data-testid="cloud-error" className="flex items-start gap-2 rounded-xl border border-blood-500/30 bg-blood-500/[0.07] px-3 py-2 text-xs text-red-200">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" /> {slot.error}
        </p>
      )}
      {slot.phase === "idle" && slot.sandboxId && !slot.error && (
        <p className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-stone-400" data-testid="cloud-idle-note">
          {sleeping
            ? <>Máy {slot.state === "stopping" || slot.state === "suspending" ? "đang tắt" : "đã tắt"} – <b className="text-stone-200">dữ liệu Android vẫn còn nguyên</b> (app, tài khoản, file). Bấm <b className="text-stone-200">Bật máy</b> để dùng tiếp (khởi động lại ~1 phút, tốn 1 lượt khởi động của gói).</>
            : <>Máy vẫn đang giữ cho bạn – bấm <b className="text-stone-200">Kết nối lại</b> để mở màn hình (không tốn lượt).</>}
        </p>
      )}

      {(launching || slot.iframeUrl) && slot.phase !== "idle" && (
        <div className="relative h-[70vh] max-h-[760px] min-h-[420px] overflow-hidden rounded-xl border border-white/10 bg-black/30">
          {slot.iframeUrl && (
            <iframe
              ref={frameRef}
              src={slot.iframeUrl}
              title={`Cloud Android ${index + 1} – InstaBox`}
              className={`absolute inset-0 size-full transition-opacity duration-300 ${slot.shown ? "opacity-100" : "opacity-0"}`}
              allow="clipboard-read; clipboard-write; fullscreen"
              referrerPolicy="no-referrer"
              onLoad={() => onFrameReady(slot.key)}
              data-testid="cloud-frame"
            />
          )}
          {!slot.shown && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-4 text-center" aria-live="polite" data-testid="cloud-loading">
              <div className="skeleton motion-safe:animate-shimmer absolute inset-0 opacity-60" aria-hidden="true" />
              <Cloud className="relative size-7 text-violet-300/80" aria-hidden="true" />
              <div className="relative w-full max-w-sm"><Stepper step={step} /></div>
              <p className="relative text-sm text-stone-200">{text}</p>
              <p className="relative text-xs tabular-nums text-stone-500">{elapsed} giây{slot.retry ? ` · mạng chập chờn, đang thử lại (${slot.retry})` : ""}</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export default function CloudAndroid({ role, onLocked }) {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [source, setSource] = useState("");
  // Moi may: { key, sandboxId, iframeUrl, expiresAt, endsAt, phase: launching|live|idle|stopping, step, startedAt, shown, error, retry }
  const [slots, setSlots] = useState([]);
  const [quality, setQualityState] = useState("balanced");
  const qualityRef = useRef("balanced");
  const setQuality = (v) => {
    qualityRef.current = v;
    setQualityState(v);
    try { localStorage.setItem(QUALITY_KEY, v); } catch { /* bo qua */ }
  };
  const [now, setNow] = useState(() => Date.now());
  const slotsRef = useRef([]);
  const cancelled = useRef(new Set());
  const restored = useRef(false);

  const commit = useCallback((fn) => {
    setSlots((cur) => {
      const next = fn(cur);
      slotsRef.current = next;
      writeIds(next.map((s) => s.sandboxId).filter(Boolean));
      return next;
    });
  }, []);
  const patch = useCallback((key, obj) => commit((cur) => cur.map((s) => (s.key === key ? { ...s, ...obj } : s))), [commit]);
  const drop = useCallback((key) => commit((cur) => cur.filter((s) => s.key !== key)), [commit]);
  const slotOf = useCallback((key) => slotsRef.current.find((s) => s.key === key), []);

  const locked = useCallback((err) => {
    if (err?.status === 403 && (err.code === "phone_locked" || err?.data?.code === "phone_locked")) {
      onLocked?.(err.message);
      return true;
    }
    return false;
  }, [onLocked]);

  // ------------------------------------------------------------ khoi dong / ket noi lai (1 may)
  const drive = useCallback(async (key, first) => {
    let body = first;
    const t0 = Date.now();
    let fails = 0;
    for (let round = 0; ; round++) {
      if (cancelled.current.has(key)) return null;
      let r;
      try {
        r = await post(body);
        fails = 0;
      } catch (err) {
        // Da co ID may -> loi tam thoi (mat mang / 504) thi thu lai, khong bat nguoi dung bam lai
        if (body.sandboxId && transient(err) && fails < 3 && Date.now() - t0 < LAUNCH_TIMEOUT_MS) {
          fails++;
          patch(key, { retry: fails });
          await sleep(1500 * fails);
          continue;
        }
        throw err;
      }
      if (cancelled.current.has(key)) {
        if (r?.sandboxId) await post({ action: "stop", sandboxId: r.sandboxId }).catch(() => {});
        return null;
      }
      if (r?.iframeUrl) return r;
      patch(key, { sandboxId: r?.sandboxId || slotOf(key)?.sandboxId || null, step: r?.phase || "starting", retry: 0 });
      if (round + 1 >= MAX_ROUNDS || Date.now() - t0 > LAUNCH_TIMEOUT_MS) {
        throw Object.assign(new Error("Máy khởi động quá lâu – bấm Kết nối lại (không tốn lượt) hoặc Ngắt"), { data: { sandboxId: r?.sandboxId } });
      }
      await sleep(ROUND_PAUSE_MS);
      body = { action: "launch", sandboxId: r?.sandboxId || body.sandboxId };
    }
  }, [patch, slotOf]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const d = await api(API);
      setStatus(d);
      setSource((cur) => cur || d?.sources?.[0]?.id || "");
      return d;
    } catch (err) {
      if (!locked(err)) setLoadError(err.message || "Không tải được trạng thái");
      return null;
    } finally {
      setLoading(false);
    }
  }, [locked]);

  const run = useCallback(async (key, first) => {
    cancelled.current.delete(key);
    try {
      const r = await drive(key, first);
      if (!r) return;
      patch(key, { sandboxId: r.sandboxId, iframeUrl: r.iframeUrl, expiresAt: r.expiresAt, endsAt: r.endsAt || null, phase: "live", step: "frame", state: "running", error: null, retry: 0 });
      load(); // cap nhat chip han ngach (luot / may) sau khi tao may
    } catch (err) {
      if (cancelled.current.has(key)) return;
      if (locked(err)) {
        drop(key);
        return;
      }
      const sid = err?.data?.sandboxId || slotOf(key)?.sandboxId || null;
      if (!sid) drop(key);
      else patch(key, { sandboxId: sid, phase: "idle", error: err.message || "Không khởi động được", retry: 0 });
      toast.error(err.status === 429 ? "Chưa thể mở máy (hạn ngạch)" : err.status === 409 ? "Máy đang bận" : "Khởi động thất bại", { description: err.message });
      if ([409, 410, 429].includes(err.status)) load();
    }
  }, [drive, drop, load, locked, patch, slotOf]);

  const launch = useCallback((count = 1) => {
    const fresh = Array.from({ length: count }, () => ({ key: newKey(), sandboxId: null, phase: "launching", step: "request", startedAt: Date.now(), shown: false }));
    commit((cur) => [...cur.filter((s) => s.sandboxId || s.phase !== "idle"), ...fresh]);
    // Nhieu may cung luc: moi request 1 "lane" -> server chon tai khoan con trong khac nhau
    fresh.forEach((s, lane) => run(s.key, { action: "launch", source, lane, screen: qualityRef.current }));
  }, [commit, run, source]);

  const reconnect = useCallback((key) => {
    const s = slotOf(key);
    if (!s?.sandboxId) return;
    patch(key, { phase: "launching", step: asleep(s) ? "starting" : "reconnect", startedAt: Date.now(), shown: false, iframeUrl: null, error: null });
    run(key, { action: "launch", sandboxId: s.sandboxId, screen: qualityRef.current });
  }, [patch, run, slotOf]);

  const syncRef = useRef(null);
  const stop = useCallback(async (key, why, { wipe = false } = {}) => {
    const s = slotOf(key);
    if (!s) return;
    cancelled.current.add(key);
    if (!s.sandboxId) {
      drop(key);
      return;
    }
    const prev = s.phase;
    if (s.kept && !wipe && prev === "idle" && asleep(s)) return; // da tat roi
    patch(key, { phase: "stopping" });
    try {
      const r = await post({ action: "stop", sandboxId: s.sandboxId, ...(wipe ? { wipe: true } : {}) });
      if (r?.kept && r.pending) {
        // InstaBox con dang lam thao tac khac tren may (vd. vua khoi dong) -> chua tat duoc
        patch(key, { phase: "idle", iframeUrl: null, shown: false, error: "Máy đang bận một thao tác khác nên chưa tắt được – đợi vài giây rồi bấm Tắt máy lại.", retry: 0 });
        toast.error("Chưa tắt được máy", { description: "Máy đang bận – thử lại sau vài giây." });
        syncRef.current?.();
        return;
      }
      if (r?.kept) {
        // May duoc giu: chi tat -> the van con, bam "Bat may" de dung tiep voi du lieu cu
        patch(key, { phase: "idle", state: "stopping", iframeUrl: null, shown: false, error: null, retry: 0 });
        toast.success(why ? `${why} – đã tắt máy` : "Đã tắt máy", { description: "Dữ liệu Android vẫn còn nguyên – lần sau bấm Bật máy để dùng tiếp." });
        setTimeout(() => syncRef.current?.(), 6000); // cap nhat "dang tat" -> "da tat"
        return;
      }
      drop(key);
      toast.success(wipe ? "Đã xóa hẳn máy" : why || "Đã ngắt máy", { description: "Link đã bị thu hồi, máy Android đang được xóa." });
      load();
    } catch (err) {
      patch(key, { phase: prev === "launching" ? "idle" : prev, error: err.message || "Không ngắt được" });
      toast.error("Ngắt thất bại – thử lại", { description: err.message });
    }
  }, [drop, load, patch, slotOf]);

  const wipe = useCallback((key) => stop(key, "", { wipe: true }), [stop]);
  const wakeAll = useCallback(() => {
    slotsRef.current.filter((s) => s.sandboxId && s.phase === "idle").forEach((s) => reconnect(s.key));
  }, [reconnect]);

  const stopAll = useCallback((why) => {
    slotsRef.current.forEach((s) => stop(s.key, why));
  }, [stop]);

  const frameReady = useCallback((key) => {
    const s = slotOf(key);
    if (!s || s.shown || !s.iframeUrl) return;
    patch(key, { shown: true });
    toast.success(slotsRef.current.length > 1 ? `Máy ${slotsRef.current.indexOf(s) + 1} đã sẵn sàng` : "Cloud Android đã sẵn sàng", {
      description: `Mất ${Math.max(1, Math.round((Date.now() - (s.startedAt || Date.now())) / 1000))} giây – ${s.kept ? "xong việc bấm Tắt máy (dữ liệu vẫn giữ)" : "nhớ Ngắt khi xong"}.`,
    });
  }, [patch, slotOf]);

  // ------------------------------------------------------------ dong bo voi server
  // Server la nguon su that: may cua toi con giu -> hien the (lan dau sau khi tai lai trang: tu ket noi lai);
  // may khong con (het gio, bi thu hoi, tab khac da ngat) -> bo the.
  const sync = useCallback(async () => {
    const d = await load();
    if (!d) return;
    const server = d.sessions || (d.mine ? [d.mine] : []);
    const known = new Set(server.map((m) => m.sandboxId));
    const ours = new Set(readIds());
    const cur = slotsRef.current;
    const kept = cur.filter((s) => !s.sandboxId || known.has(s.sandboxId) || s.phase === "launching" || s.phase === "stopping");
    const have = new Set(kept.map((s) => s.sandboxId));
    const added = server.filter((m) => !have.has(m.sandboxId))
      .map((m) => ({ key: newKey(), sandboxId: m.sandboxId, state: m.state, kept: Boolean(m.kept), endsAt: m.endsAt || null, phase: "idle", step: "reconnect", shown: false }));
    // Vua tai lai trang -> tu ket noi lai may DANG CHAY cua tab nay (may da tat thi cho bam Bat may, khong tu ton luot)
    const auto = restored.current ? [] : added.filter((s) => ours.has(s.sandboxId) && !asleep(s)).map((s) => s.key);
    restored.current = true;
    const next = [...kept.map((s) => {
      const m = server.find((x) => x.sandboxId === s.sandboxId);
      if (!m) return s;
      // Dang khoi dong / dang xem thi giu trang thai tai cho (server co the con bao "stopped" vai giay)
      return { ...s, kept: Boolean(m.kept), endsAt: s.endsAt || m.endsAt || null, ...(s.phase === "idle" ? { state: m.state } : {}) };
    }), ...added];
    slotsRef.current = next;
    commit(() => next);
    // Vua tai lai trang (may cua tab nay) -> ket noi lai ngay, khong bat bam
    auto.forEach((key) => reconnect(key));
  }, [commit, load, reconnect]);
  syncRef.current = sync;

  useEffect(() => {
    const q = readQuality();
    qualityRef.current = q;
    setQualityState(q);
    preconnect();
    sync();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Dang hien man hinh may ao -> che do stream (nhuong GPU cho trinh xem)
  const anyShown = slots.some((s) => s.phase === "live" && s.shown);
  useEffect(() => (anyShown ? holdStream() : undefined), [anyShown]);

  // Nhip tim: giu may khi tab con mo (server thu hoi may bi bo roi)
  const anyMachine = slots.some((s) => s.sandboxId);
  useEffect(() => {
    if (!anyMachine) return undefined;
    const ping = () => {
      const ids = slotsRef.current.map((s) => s.sandboxId).filter(Boolean);
      if (ids.length) post({ action: "ping", sandboxIds: ids }).catch(() => {});
    };
    ping();
    const t = setInterval(ping, HEARTBEAT_MS);
    // Quay lai tu bfcache (Back) -> bao server ngay de khong bi thu hoi
    const onShow = (e) => { if (e.persisted) ping(); };
    window.addEventListener("pageshow", onShow);
    return () => {
      clearInterval(t);
      window.removeEventListener("pageshow", onShow);
    };
  }, [anyMachine]);

  // Dong tab / tai lai: "detach" (fetch keepalive van gui header bao mat + CSRF). Server giu may 45 giay de tab moi
  // ket noi lai; khong ai quay lai -> tu xoa. sessionStorage giu ID de lan tai lai tu ket noi.
  useEffect(() => {
    const onHide = () => {
      const ids = slotsRef.current.map((s) => s.sandboxId).filter(Boolean);
      if (ids.length) post({ action: "detach", sandboxIds: ids }, { keepalive: true }).catch(() => {});
    };
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, []);

  // Roi tab qua 5 phut khi dang chay -> tu ngat tat ca
  const anyLive = slots.some((s) => s.phase === "live");
  useEffect(() => {
    if (!anyLive) return undefined;
    let timer = null;
    const onVis = () => {
      clearTimeout(timer);
      if (document.visibilityState === "hidden") timer = setTimeout(() => stopAll("Đã tự ngắt Cloud Android (rời tab quá 5 phút)"), HIDDEN_STOP_MS);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [anyLive, stopAll]);

  // Dong ho: dem giay khi dang khoi dong + dem nguoc phien; het gio -> tu ngat may do
  const ticking = slots.some((s) => s.phase === "launching" || (s.phase === "live" && (!s.shown || s.endsAt)));
  useEffect(() => {
    if (!ticking) return undefined;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [ticking]);
  useEffect(() => {
    slots.forEach((s) => {
      if (s.phase === "live" && s.endsAt && now >= Date.parse(s.endsAt)) stop(s.key, "Hết thời lượng phiên Cloud Android");
    });
  }, [now, slots, stop]);

  // ------------------------------------------------------------ giao dien
  const q = status?.quota;
  const held = slots.filter((s) => s.sandboxId || s.phase === "launching").length;
  const freeSlots = q?.slot?.max == null ? null : Math.max(0, q.slot.max - q.slot.used);
  const limit = status?.parallel ?? (role === "admin" ? null : 1);
  const room = Math.min(freeSlots ?? 5, limit == null ? 5 : Math.max(0, limit - held));
  const launchingAny = slots.some((s) => s.phase === "launching" && !s.sandboxId);
  const vipOut = status?.daily && status.daily.used != null && status.daily.used >= status.daily.max;
  const blockReason = !status ? null
    : status.configured === false ? "Chưa cấu hình INSTABOX_API_KEY trên server"
    : q && !q.canLaunch ? `Chỉ còn ${q.remaining} lượt tạo máy (< ${status.minRemaining}) – tạm khóa để bảo vệ gói Free. Reset 00:00 UTC (07:00 giờ VN)`
    : q?.minute && q.minute.remaining === 0 ? `Đã dùng ${q.minute.used}/${q.minute.max} lượt trong phút này – thử lại sau 1 phút`
    : held && limit != null && held >= limit ? null // dang dung du so may duoc phep -> chi an nut mo them
    : status.busy && !held ? (role === "admin"
      ? `Mọi máy của gói đang bị giữ${status.holder ? ` (vd. ${status.holder.phone ? `phiên Cloud (${status.holder.owner})` : status.holder.name} – ${status.holder.id})` : ""}. Giải phóng ở bảng InstaBox Sandbox.`
      : "Máy Cloud Android đang được người khác dùng – thử lại sau ít phút")
    : vipOut ? `Bạn đã dùng ${status.daily.used}/${status.daily.max} phiên hôm nay – reset 00:00 UTC (07:00 giờ VN)`
    : null;
  const canStart = Boolean(status) && !blockReason && room > 0 && !launchingAny;
  const wakeable = slots.filter((s) => s.sandboxId && s.phase === "idle").length;
  const two = canStart && room >= 2 && (q?.minute?.remaining == null || q.minute.remaining >= 2) && (status?.daily?.used == null || status.daily.max - status.daily.used >= 2);

  return (
    <div className="space-y-3" data-testid="cloud-android">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 text-xs leading-relaxed text-stone-500">
          Android 14 thật chạy trên máy InstaBox (không Google Play).{" "}
          {status?.keep
            ? <>Máy của bạn được <b className="text-stone-300">giữ lâu dài</b>: Tắt máy, đóng tab hay rời tab quá 5 phút chỉ tắt máy – app, tài khoản, file Android còn nguyên; lần sau bấm <b className="text-stone-300">Bật máy</b> để dùng tiếp. Chỉ nút Xóa mới xóa hẳn.</>
            : <>Mỗi máy tốn 1 lượt tạo máy của gói;{status?.maxMinutes ? ` tối đa ${status.maxMinutes} phút / phiên,` : ""} tải lại trang vẫn giữ máy, tự ngắt khi đóng tab hoặc rời tab quá 5 phút.</>}
        </p>
        <Button size="sm" icon={RefreshCw} busy={loading} onClick={sync}>Làm mới</Button>
      </div>

      {loadError && <p role="alert" className="rounded-xl border border-blood-500/30 bg-blood-500/[0.07] px-3 py-2 text-xs text-red-200">{loadError}</p>}

      {q && (
        <div className="flex flex-wrap items-center gap-2" data-testid="cloud-quota">
          <Chip label="Phút" w={q.minute} warnAt={1} testid="cloud-quota-minute" />
          <Chip label="Giờ (trượt)" w={q.hour} testid="cloud-quota-hour" />
          <Chip label="Ngày UTC" w={q.day} testid="cloud-quota-day" />
          {q.slot && <Chip label="Máy" w={{ used: q.slot.used, max: q.slot.max, remaining: q.slot.max == null ? null : q.slot.max - q.slot.used }} warnAt={1} testid="cloud-quota-slot" />}
          {status.daily && <Chip label="Phiên hôm nay" w={{ used: status.daily.used ?? "?", max: status.daily.max, remaining: status.daily.used == null ? null : status.daily.max - status.daily.used }} warnAt={1} testid="cloud-quota-vip" />}
          <span className="text-xs text-stone-500">gói {q.tier}</span>
        </div>
      )}

      {status?.sources?.length > 1 && canStart && (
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

      <label className="flex flex-wrap items-center gap-2 text-xs text-stone-400">
        Chất lượng hình
        <select
          value={quality}
          onChange={(e) => setQuality(e.target.value)}
          className="h-9 min-w-0 flex-1 rounded-control border border-white/12 bg-black/30 px-2.5 text-sm text-stone-200 outline-offset-2 hover:border-white/25"
          data-testid="cloud-quality"
        >
          {QUALITIES.map((q) => <option key={q.id} value={q.id}>{q.label}</option>)}
        </select>
        <span className="w-full text-stone-500">
          {QUALITIES.find((q) => q.id === quality)?.hint}. Áp dụng khi bật máy{slots.some((x) => x.sandboxId) ? " – máy đang chạy: Ngắt rồi bật lại (hoặc Kết nối lại) để đổi" : ""}.
        </span>
      </label>

      {blockReason && (
        <p role="status" data-testid="cloud-block" className="rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-3 py-2 text-xs text-amber-100">{blockReason}</p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {(canStart || (!held && !status)) && (
          <Button variant="primary" icon={held ? Plus : Power} busy={launchingAny} disabled={!canStart} onClick={() => launch(1)} data-testid="cloud-start">
            {held ? "Mở thêm 1 máy" : "Khởi động Cloud Android"}
          </Button>
        )}
        {two && (
          <Button icon={Layers} onClick={() => launch(2)} data-testid="cloud-start-two">
            Bật 2 máy cùng lúc
          </Button>
        )}
        {wakeable > 1 && (
          <Button variant="primary" icon={Power} onClick={wakeAll} data-testid="cloud-wake-all">Bật lại cả {wakeable} máy</Button>
        )}
        {slots.filter((s) => !(s.phase === "idle" && s.kept && asleep(s))).length > 1 && (
          <Button variant={status?.keep ? "secondary" : "danger"} icon={PowerOff} onClick={() => stopAll(status?.keep ? "Đã tắt tất cả máy" : "Đã ngắt tất cả máy")} data-testid="cloud-stop-all">
            {status?.keep ? "Tắt tất cả" : "Ngắt tất cả"}
          </Button>
        )}
        {held > 0 && (
          <span className="text-xs text-stone-500" data-testid="cloud-held">Đang dùng {held}{limit != null ? `/${limit}` : ""} máy</span>
        )}
      </div>

      {slots.length > 0 && (
        <div className="@container">
          <div className={`grid gap-3 ${slots.length > 1 ? "@3xl:grid-cols-2" : ""}`}>
            {slots.map((s, i) => (
              <Machine key={s.key} slot={s} index={i} total={slots.length} now={now} onReconnect={reconnect} onStop={stop} onWipe={wipe} onFrameReady={frameReady} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
