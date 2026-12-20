"use client";

// Dien thoai ao.
//  - "May cuc bo": dien thoai chay HOAN TOAN tren trinh duyet (localStorage) - ghi chu, danh ba + goi gia lap,
//    dong ho / bam gio, cai dat hinh nen. Zero-Bandwidth: khong goi server, ai cung dung duoc.
//  - "Cloud Android": may Android 14 that tren InstaBox - CHI admin hoac nguoi nhap dung MA RIENG (cookie HttpOnly do
//    /api/phone/access cap). Chua co quyen -> o nhap ma, KHONG tai chunk Cloud, KHONG goi /api/phone/cloud.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, Circle, Clock3, Cloud, KeyRound, Lock, Phone as PhoneIcon, PhoneOff, Plus, Settings, Smartphone, StickyNote, Trash2, Users,
} from "lucide-react";
import { api } from "../_lib/api";
import { usePlan } from "../_lib/plan";
import { readStore, writeStore } from "../_lib/storage";
import Button from "../_ui/Button";
import { useFormGuard } from "../_lib/form-guard";
import GlassThumb from "../_components/glass/GlassThumb";

const KEY = "phone.v1";
const LIMITS = { notes: 50, contacts: 100, calls: 30, note: 2000 };
const WALLPAPERS = {
  ember: { label: "Tro tàn", cls: "bg-gradient-to-b from-blood-900/70 via-ink-950 to-black" },
  violet: { label: "Tử linh", cls: "bg-gradient-to-br from-violet-900/70 via-ink-950 to-black" },
  gold: { label: "Hoàng kim", cls: "bg-gradient-to-b from-accent-800/60 via-ink-950 to-black" },
  night: { label: "Đêm tĩnh", cls: "bg-gradient-to-b from-sky-950 via-ink-950 to-black" },
};
const DEFAULT = Object.freeze({ notes: [], contacts: [], calls: [], wallpaper: "ember", h24: true });

const str = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");
const uid = () => (globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`).slice(0, 36);

/** Du lieu localStorage co the hong / bi sua tay -> luon lam sach truoc khi dung. */
export function sanitizePhone(raw) {
  const d = raw && typeof raw === "object" ? raw : {};
  const arr = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);
  return {
    notes: arr(d.notes, LIMITS.notes).filter((x) => x && typeof x === "object")
      .map((x) => ({ id: str(x.id, 40) || uid(), text: str(x.text, LIMITS.note), at: Number(x.at) || Date.now() })),
    contacts: arr(d.contacts, LIMITS.contacts).filter((x) => x && typeof x === "object" && str(x.name, 40))
      .map((x) => ({ id: str(x.id, 40) || uid(), name: str(x.name, 40), number: str(x.number, 20).replace(/[^\d+ ]/g, "") })),
    calls: arr(d.calls, LIMITS.calls).filter((x) => x && typeof x === "object")
      .map((x) => ({ id: str(x.id, 40) || uid(), name: str(x.name, 40), number: str(x.number, 20), at: Number(x.at) || 0, secs: Math.max(0, Number(x.secs) || 0) })),
    wallpaper: WALLPAPERS[d.wallpaper] ? d.wallpaper : DEFAULT.wallpaper,
    h24: d.h24 !== false,
  };
}

function usePhoneData() {
  const [data, setData] = useState(DEFAULT);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setData(sanitizePhone(readStore(KEY, null)));
    setReady(true);
  }, []);
  useEffect(() => {
    if (ready) writeStore(KEY, data);
  }, [data, ready]);
  const update = useCallback((fn) => setData((d) => sanitizePhone(fn(d))), []);
  return [data, update];
}

function useNow(ms) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

const fmtClock = (t, h24) => new Date(t).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", hour12: !h24 });
const fmtDur = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

// ---------------------------------------------------------------------------- khung may
const APPS = [
  { id: "notes", label: "Ghi chú", icon: StickyNote, tint: "from-amber-300/30 to-amber-700/30 text-amber-100" },
  { id: "contacts", label: "Danh bạ", icon: Users, tint: "from-emerald-300/25 to-emerald-700/30 text-emerald-100" },
  { id: "clock", label: "Đồng hồ", icon: Clock3, tint: "from-sky-300/25 to-sky-700/30 text-sky-100" },
  { id: "settings", label: "Cài đặt", icon: Settings, tint: "from-stone-300/20 to-stone-700/30 text-stone-100" },
  { id: "cloud", label: "Cloud Android", icon: Cloud, tint: "from-violet-300/30 to-violet-800/40 text-violet-100" },
];

function AppHeader({ title, onBack, right }) {
  return (
    <div className="flex items-center gap-2 border-b border-white/[0.06] px-3 py-2">
      <button type="button" onClick={onBack} aria-label="Quay lại" className="grid size-8 place-items-center rounded-full text-stone-300 hover:bg-white/10">
        <ArrowLeft className="size-4" aria-hidden="true" />
      </button>
      <h3 className="min-w-0 flex-1 truncate text-sm font-semibold text-stone-100">{title}</h3>
      {right}
    </div>
  );
}

function Home({ open, cloudOpen, now, h24 }) {
  return (
    <div className="flex h-full flex-col px-4 pb-4 pt-8">
      <div className="text-center">
        <p className="font-display text-5xl tabular-nums text-stone-50">{fmtClock(now, h24)}</p>
        <p className="mt-1 text-xs capitalize text-stone-400">{new Date(now).toLocaleDateString("vi-VN", { weekday: "long", day: "numeric", month: "long" })}</p>
      </div>
      <div className="mt-auto grid grid-cols-4 gap-x-2 gap-y-4" data-testid="phone-home">
        {APPS.map((a) => (
          <button key={a.id} type="button" onClick={() => open(a.id)} data-testid={`phone-app-${a.id}`}
            className="group flex flex-col items-center gap-1.5 rounded-2xl p-1 outline-offset-2">
            <span className={`relative grid size-12 place-items-center rounded-2xl border border-white/15 bg-gradient-to-b ${a.tint} shadow-[inset_0_1px_0_color-mix(in_srgb,var(--color-white)_25%,transparent)] transition-transform duration-200 group-hover:-translate-y-0.5`}>
              <a.icon className="size-5" aria-hidden="true" />
              {a.id === "cloud" && !cloudOpen && (
                <span className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-accent-400 text-black"><Lock className="size-2.5" aria-hidden="true" /></span>
              )}
            </span>
            <span className="max-w-full truncate text-[11px] text-stone-200">{a.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Notes({ data, update, back }) {
  const [editing, setEditing] = useState(null); // id | "new"
  const [text, setText] = useState("");
  const current = data.notes.find((n) => n.id === editing);
  const commit = (id, raw) => {
    const t = raw.trim();
    if (!id || !t) return;
    update((d) => ({
      ...d,
      notes: id === "new"
        ? [{ id: uid(), text: t, at: Date.now() }, ...d.notes]
        : d.notes.map((n) => (n.id === id ? { ...n, text: t, at: Date.now() } : n)),
    }));
  };
  const save = () => {
    commit(editing, text);
    setEditing(null);
  };
  // Bam nut Home / dong cua so khi dang viet -> van luu ban nhap (khong mat chu)
  const draft = useRef({ editing: null, text: "", commit });
  draft.current = { editing, text, commit };
  useEffect(() => () => { const d = draft.current; d.commit(d.editing, d.text); }, []);
  if (editing) {
    return (
      <div className="flex h-full flex-col">
        <AppHeader title={editing === "new" ? "Ghi chú mới" : "Sửa ghi chú"} onBack={save}
          right={current && (
            <button type="button" aria-label="Xóa ghi chú" className="grid size-8 place-items-center rounded-full text-red-300 hover:bg-white/10"
              onClick={() => { update((d) => ({ ...d, notes: d.notes.filter((n) => n.id !== editing) })); setEditing(null); }}>
              <Trash2 className="size-4" aria-hidden="true" />
            </button>
          )} />
        <textarea value={text} maxLength={LIMITS.note} onChange={(e) => setText(e.target.value)} data-testid="phone-note-input"
          placeholder="Viết gì đó… (lưu trên trình duyệt này)" className="m-3 flex-1 resize-none rounded-xl border border-white/10 bg-black/30 p-3 text-sm text-stone-100 outline-none focus:border-accent-400/50" />
        <p className="px-3 pb-3 text-right text-[11px] text-stone-500">{text.length}/{LIMITS.note} · bấm ← để lưu</p>
      </div>
    );
  }
  return (
    <div className="flex h-full flex-col">
      <AppHeader title={`Ghi chú (${data.notes.length})`} onBack={back}
        right={data.notes.length < LIMITS.notes && (
          <button type="button" aria-label="Thêm ghi chú" data-testid="phone-note-add" className="grid size-8 place-items-center rounded-full text-accent-200 hover:bg-white/10"
            onClick={() => { setText(""); setEditing("new"); }}>
            <Plus className="size-4" aria-hidden="true" />
          </button>
        )} />
      <ul className="flex-1 space-y-2 overflow-auto p-3">
        {data.notes.length === 0 && <li className="pt-8 text-center text-xs text-stone-500">Chưa có ghi chú – bấm + để viết.</li>}
        {data.notes.map((n) => (
          <li key={n.id}>
            <button type="button" onClick={() => { setText(n.text); setEditing(n.id); }}
              className="w-full rounded-xl border border-white/[0.07] bg-white/[0.04] p-3 text-left hover:bg-white/[0.07]">
              <p className="line-clamp-2 whitespace-pre-wrap text-sm text-stone-100">{n.text}</p>
              <p className="mt-1 text-[11px] text-stone-500">{new Date(n.at).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" })}</p>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Contacts({ data, update, back, call }) {
  const [form, setForm] = useState(null); // { name, number }
  const add = (e) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) return;
    update((d) => ({ ...d, contacts: [...d.contacts, { id: uid(), name, number: form.number.trim() }].sort((a, b) => a.name.localeCompare(b.name, "vi")) }));
    setForm(null);
  };
  return (
    <div className="flex h-full flex-col">
      <AppHeader title={`Danh bạ (${data.contacts.length})`} onBack={back}
        right={!form && data.contacts.length < LIMITS.contacts && (
          <button type="button" aria-label="Thêm liên hệ" data-testid="phone-contact-add" className="grid size-8 place-items-center rounded-full text-accent-200 hover:bg-white/10"
            onClick={() => setForm({ name: "", number: "" })}>
            <Plus className="size-4" aria-hidden="true" />
          </button>
        )} />
      {form && (
        <form onSubmit={add} className="grid gap-2 border-b border-white/[0.06] p-3">
          <input required maxLength={40} placeholder="Tên" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="phone-contact-name"
            className="h-9 rounded-lg border border-white/10 bg-black/30 px-2.5 text-sm text-stone-100 outline-none focus:border-accent-400/50" />
          <input maxLength={20} inputMode="tel" placeholder="Số điện thoại" value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value.replace(/[^\d+ ]/g, "") })}
            className="h-9 rounded-lg border border-white/10 bg-black/30 px-2.5 text-sm text-stone-100 outline-none focus:border-accent-400/50" />
          <div className="flex gap-2">
            <Button size="sm" variant="primary" type="submit" className="flex-1">Lưu</Button>
            <Button size="sm" variant="ghost" onClick={() => setForm(null)}>Hủy</Button>
          </div>
        </form>
      )}
      <ul className="flex-1 overflow-auto p-2">
        {data.contacts.length === 0 && !form && <li className="pt-8 text-center text-xs text-stone-500">Danh bạ trống – bấm + để thêm.</li>}
        {data.contacts.map((c) => (
          <li key={c.id} className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-white/[0.05]">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-emerald-400/15 text-xs font-semibold text-emerald-100">{c.name.slice(0, 1).toUpperCase()}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm text-stone-100">{c.name}</span>
              <span className="block truncate text-[11px] text-stone-500">{c.number || "—"}</span>
            </span>
            <button type="button" aria-label={`Gọi ${c.name}`} onClick={() => call(c)} className="grid size-8 place-items-center rounded-full text-emerald-300 hover:bg-white/10">
              <PhoneIcon className="size-4" aria-hidden="true" />
            </button>
            <button type="button" aria-label={`Xóa ${c.name}`} onClick={() => update((d) => ({ ...d, contacts: d.contacts.filter((x) => x.id !== c.id) }))}
              className="grid size-8 place-items-center rounded-full text-stone-500 hover:bg-white/10 hover:text-red-300">
              <Trash2 className="size-3.5" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      {data.calls.length > 0 && (
        <div className="border-t border-white/[0.06] p-3">
          <p className="text-[11px] uppercase tracking-wider text-stone-500">Cuộc gọi gần đây</p>
          <ul className="mt-1 max-h-24 space-y-0.5 overflow-auto text-xs text-stone-400">
            {data.calls.slice(0, 8).map((c) => (
              <li key={c.id} className="flex justify-between gap-2"><span className="truncate">{c.name || c.number}</span><span className="shrink-0 tabular-nums">{fmtDur(c.secs)}</span></li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Cuoc goi gia lap (khong ket noi mang that): dem gio, ket thuc -> ghi nhat ky. */
function Calling({ contact, end }) {
  const [start] = useState(() => Date.now());
  const now = useNow(1000);
  const secs = Math.max(0, Math.floor((now - start) / 1000));
  return (
    <div className="flex h-full flex-col items-center justify-between px-6 pb-10 pt-16 text-center" data-testid="phone-calling">
      <div>
        <span className="mx-auto grid size-20 place-items-center rounded-full bg-emerald-400/15 text-3xl font-semibold text-emerald-100 motion-safe:animate-pulse">{contact.name.slice(0, 1).toUpperCase()}</span>
        <p className="mt-4 text-xl font-semibold text-stone-50">{contact.name}</p>
        <p className="text-sm text-stone-400">{contact.number || "Không có số"}</p>
        <p className="mt-3 font-mono text-sm tabular-nums text-emerald-200">{secs < 2 ? "Đang gọi…" : fmtDur(secs)}</p>
        <p className="mt-2 text-[11px] text-stone-500">Cuộc gọi giả lập – không kết nối mạng di động.</p>
      </div>
      <button type="button" onClick={() => end(secs)} aria-label="Kết thúc cuộc gọi" data-testid="phone-hangup"
        className="grid size-16 place-items-center rounded-full bg-blood-600 text-white shadow-[0_0_30px_-6px_var(--color-blood-600)] hover:bg-blood-500">
        <PhoneOff className="size-6" aria-hidden="true" />
      </button>
    </div>
  );
}

function ClockApp({ back, h24 }) {
  const now = useNow(250);
  const [sw, setSw] = useState({ running: false, base: 0, since: 0 }); // bam gio (khong luu)
  const elapsed = sw.base + (sw.running ? now - sw.since : 0);
  const cs = Math.floor(elapsed / 10);
  return (
    <div className="flex h-full flex-col">
      <AppHeader title="Đồng hồ" onBack={back} />
      <div className="flex flex-1 flex-col items-center justify-center gap-6 p-4 text-center">
        <div>
          <p className="font-display text-5xl tabular-nums text-stone-50">{new Date(now).toLocaleTimeString("vi-VN", { hour12: !h24 })}</p>
          <p className="mt-1 text-xs text-stone-500">Giờ VN · UTC {new Date(now).toISOString().slice(11, 16)}</p>
        </div>
        <div className="w-full rounded-2xl border border-white/[0.07] bg-white/[0.03] p-4">
          <p className="text-[11px] uppercase tracking-wider text-stone-500">Bấm giờ</p>
          <p className="mt-1 font-mono text-3xl tabular-nums text-accent-100" data-testid="phone-stopwatch">
            {fmtDur(Math.floor(cs / 100))}.{String(cs % 100).padStart(2, "0")}
          </p>
          <div className="mt-3 flex justify-center gap-2">
            <Button size="sm" variant={sw.running ? "danger" : "primary"}
              onClick={() => setSw((s) => (s.running ? { running: false, base: s.base + Date.now() - s.since, since: 0 } : { ...s, running: true, since: Date.now() }))}>
              {sw.running ? "Dừng" : "Bắt đầu"}
            </Button>
            <Button size="sm" variant="ghost" disabled={sw.running || elapsed === 0} onClick={() => setSw({ running: false, base: 0, since: 0 })}>Đặt lại</Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function SettingsApp({ data, update, back }) {
  const [armed, setArmed] = useState(false);
  const bytes = useMemo(() => new Blob([JSON.stringify(data)]).size, [data]);
  return (
    <div className="flex h-full flex-col">
      <AppHeader title="Cài đặt" onBack={back} />
      <div className="flex-1 space-y-4 overflow-auto p-3">
        <section>
          <p className="text-[11px] uppercase tracking-wider text-stone-500">Hình nền</p>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {Object.entries(WALLPAPERS).map(([id, w]) => (
              <button key={id} type="button" onClick={() => update((d) => ({ ...d, wallpaper: id }))} aria-pressed={data.wallpaper === id} data-testid={`phone-wall-${id}`}
                className={`flex flex-col items-center gap-1 rounded-xl border p-1 text-[10px] text-stone-300 ${data.wallpaper === id ? "border-accent-300/70" : "border-white/10"}`}>
                <span className={`h-10 w-full rounded-lg ${w.cls}`} />{w.label}
              </button>
            ))}
          </div>
        </section>
        <label className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-sm text-stone-200">
          Đồng hồ 24 giờ
          <input type="checkbox" checked={data.h24} onChange={(e) => update((d) => ({ ...d, h24: e.target.checked }))} className="size-4 accent-[var(--color-accent-400)]" />
        </label>
        <section className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-3 text-xs text-stone-400">
          <p>Dữ liệu chỉ lưu trên trình duyệt này (localStorage) · {bytes.toLocaleString("vi-VN")} byte</p>
          <p className="mt-1">{data.notes.length} ghi chú · {data.contacts.length} liên hệ · {data.calls.length} cuộc gọi</p>
          <Button size="sm" variant="danger" className="mt-3" icon={Trash2} data-testid="phone-reset"
            onClick={() => {
              if (!armed) { setArmed(true); setTimeout(() => setArmed(false), 3000); return; }
              update(() => ({ ...DEFAULT }));
              setArmed(false);
            }}>
            {armed ? "Bấm lần nữa để xóa" : "Xóa dữ liệu điện thoại"}
          </Button>
        </section>
      </div>
    </div>
  );
}

function LocalPhone({ cloudOpen, openCloud }) {
  const [data, update] = usePhoneData();
  const [screen, setScreen] = useState("home");
  const [calling, setCalling] = useState(null);
  const now = useNow(15_000);
  const back = () => setScreen("home");
  const open = (id) => (id === "cloud" ? openCloud() : setScreen(id));
  const endCall = (secs) => {
    update((d) => ({ ...d, calls: [{ id: uid(), name: calling.name, number: calling.number, at: Date.now(), secs }, ...d.calls] }));
    setCalling(null);
  };

  return (
    <div className="mx-auto w-full max-w-[340px]" data-testid="phone-local">
      <div className="lg lg-2 rounded-[2.6rem] p-2.5">
        <div className={`relative flex aspect-[9/18.5] flex-col overflow-hidden rounded-[2.1rem] border border-black/60 ${WALLPAPERS[data.wallpaper].cls}`}>
          {/* thanh trang thai */}
          <div className="relative z-10 flex items-center justify-between px-6 pt-2.5 text-[11px] font-medium text-stone-200">
            <span className="tabular-nums">{fmtClock(now, data.h24)}</span>
            <span className="absolute left-1/2 top-2 h-5 w-20 -translate-x-1/2 rounded-full bg-black" aria-hidden="true" />
            <span className="flex items-center gap-1 text-stone-300">Tộc 5G <span className="inline-block h-2.5 w-5 rounded-[3px] border border-stone-300/70 p-px"><span className="block h-full w-4/5 rounded-[1px] bg-emerald-300" /></span></span>
          </div>
          <div className="lg-scrim relative min-h-0 flex-1 bg-black/20">
            {calling ? <Calling contact={calling} end={endCall} />
              : screen === "notes" ? <Notes data={data} update={update} back={back} />
              : screen === "contacts" ? <Contacts data={data} update={update} back={back} call={setCalling} />
              : screen === "clock" ? <ClockApp back={back} h24={data.h24} />
              : screen === "settings" ? <SettingsApp data={data} update={update} back={back} />
              : <Home open={open} cloudOpen={cloudOpen} now={now} h24={data.h24} />}
          </div>
          {/* thanh dieu huong */}
          <div className="flex items-center justify-center gap-10 py-2 text-stone-400">
            <button type="button" aria-label="Quay lại" onClick={back} disabled={Boolean(calling)} className="grid size-7 place-items-center rounded-full hover:bg-white/10 disabled:opacity-30"><ArrowLeft className="size-3.5" aria-hidden="true" /></button>
            <button type="button" aria-label="Màn hình chính" onClick={back} disabled={Boolean(calling)} data-testid="phone-home-btn" className="grid size-7 place-items-center rounded-full hover:bg-white/10 disabled:opacity-30"><Circle className="size-3.5" aria-hidden="true" /></button>
          </div>
        </div>
      </div>
      <p className="mt-3 text-center text-[11px] text-stone-500">Chạy hoàn toàn trên trình duyệt – không tốn băng thông server.</p>
    </div>
  );
}

// ---------------------------------------------------------------------------- Cloud (khoa / mo)
function CloudLocked({ available, message, onUnlocked }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { guard, honeypot } = useFormGuard();
  const submit = async (e) => {
    e.preventDefault();
    if (!code.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      await api("/api/phone/access", { method: "POST", body: JSON.stringify({ code: code.trim(), ...guard() }) });
      setCode("");
      onUnlocked();
    } catch (err) {
      setError(err.message || "Không mở được – thử lại.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="lg lg-2 mx-auto w-full max-w-md rounded-[var(--glass-radius-lg)] p-6 text-center" data-testid="cloud-locked">
      <span className="mx-auto grid size-14 place-items-center rounded-full border border-white/25 bg-white/[0.06] text-stone-100 shadow-[0_0_40px_-8px_var(--glow-color)]">
        <Lock className="size-6" aria-hidden="true" />
      </span>
      <h3 className="mt-4 font-display text-2xl text-stone-50">Cloud Android</h3>
      <p className="mt-3 text-sm leading-relaxed text-stone-400">
        {message || (available
          ? "Nhập mã truy cập admin gửi cho bạn để dùng máy Android thật trên mây."
          : "Chỉ dành cho admin hoặc người có mã truy cập riêng.")}
      </p>
      {available && (
        <form onSubmit={submit} className="mx-auto mt-5 flex max-w-xs flex-col gap-2" data-testid="cloud-code-form">
          {honeypot}
          <label htmlFor="cloud-code" className="sr-only">Mã truy cập</label>
          <input id="cloud-code" type="password" autoComplete="off" spellCheck={false} maxLength={128} value={code}
            onChange={(e) => setCode(e.target.value)} placeholder="Nhập mã truy cập" data-testid="cloud-code-input"
            className="min-h-11 rounded-control border border-white/15 bg-black/30 px-4 text-center text-sm tracking-widest text-stone-100 placeholder:tracking-normal placeholder:text-stone-500 focus:border-white/40 focus:outline-none" />
          <Button type="submit" variant="primary" icon={KeyRound} busy={busy} disabled={!code.trim()} data-testid="cloud-code-submit">Mở khoá</Button>
          {error && <p role="alert" className="text-sm text-red-200">{error}</p>}
        </form>
      )}
    </div>
  );
}

let cloudModule = null; // chunk Cloud chi tai khi co quyen (admin / ma rieng)
let codesModule = null; // chunk quan ly ma: CHI admin tai

/** Admin: tao / thu hoi ma truy cap cho nguoi dung (tai chunk rieng). */
function AdminCodes() {
  const [Comp, setComp] = useState(() => codesModule);
  useEffect(() => {
    if (Comp) return;
    let alive = true;
    import("./phone/CodesAdmin").then((m) => {
      codesModule = m.default;
      if (alive) setComp(() => m.default);
    }).catch(() => {});
    return () => { alive = false; };
  }, [Comp]);
  return Comp ? <Comp /> : null;
}
function CloudTab({ role, onAccess }) {
  const [Comp, setComp] = useState(() => cloudModule);
  const [failed, setFailed] = useState(false);
  const [lockedMsg, setLockedMsg] = useState("");
  // null = dang hoi server; { available, granted }
  const [access, setAccess] = useState(role === "admin" ? { available: false, granted: true } : null);
  const check = useCallback(() => {
    api("/api/phone/access").then((r) => {
      const next = { available: Boolean(r.available), granted: Boolean(r.granted || r.admin) };
      setAccess(next);
      onAccess(next.granted);
    }).catch(() => setAccess({ available: true, granted: false }));
  }, [onAccess]);
  useEffect(() => {
    if (role === "admin") return;
    check();
  }, [role, check]);
  const allowed = (role === "admin" || Boolean(access?.granted)) && !lockedMsg;
  useEffect(() => {
    if (!allowed || Comp) return;
    let alive = true;
    import("./phone/CloudAndroid").then((m) => {
      cloudModule = m.default;
      if (alive) setComp(() => m.default);
    }).catch(() => alive && setFailed(true));
    return () => { alive = false; };
  }, [allowed, Comp]);
  const onLocked = useCallback((msg) => {
    setLockedMsg(msg || "Mã truy cập đã hết hiệu lực – nhập lại mã.");
    setAccess((a) => ({ available: a?.available ?? true, granted: false }));
    onAccess(false);
  }, [onAccess]);
  const onUnlocked = useCallback(() => {
    setLockedMsg("");
    setAccess((a) => ({ available: a?.available ?? true, granted: true }));
    onAccess(true);
  }, [onAccess]);
  if (access === null) return <div className="skeleton motion-safe:animate-shimmer h-40 rounded-xl" aria-label="Đang tải" />;
  if (!allowed) return <CloudLocked available={access.available} message={lockedMsg} onUnlocked={onUnlocked} />;
  if (failed) return <p role="alert" className="text-sm text-red-200">Không tải được Cloud Android – kiểm tra mạng rồi mở lại.</p>;
  if (!Comp) return <div className="skeleton motion-safe:animate-shimmer h-40 rounded-xl" aria-label="Đang tải" />;
  if (role !== "admin") return <Comp role={role} onLocked={onLocked} />;
  return (
    <div className="flex flex-col gap-3">
      <AdminCodes />
      <Comp role={role} onLocked={onLocked} />
    </div>
  );
}

// ---------------------------------------------------------------------------- ung dung
export default function Phone() {
  const plan = usePlan();
  const [tab, setTab] = useState("local");
  const [granted, setGranted] = useState(false);
  const cloudOpen = plan.role === "admin" || granted;
  const TABS = [
    { id: "local", label: "Máy cục bộ", icon: Smartphone },
    { id: "cloud", label: "Cloud Android", icon: cloudOpen ? Cloud : Lock },
  ];
  return (
    <div className="flex h-full min-h-0 flex-col gap-3 overflow-auto p-4" data-testid="phone-app">
      <div role="tablist" aria-label="Điện thoại ảo" className="lg-seg mx-auto flex rounded-full border border-white/10 bg-black/30 p-1">
        <GlassThumb />
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} data-testid={`phone-tab-${t.id}`}
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 py-1.5 text-sm transition-colors ${tab === t.id ? "bg-white/10 text-stone-50" : "text-stone-400 hover:text-stone-200"}`}>
            <t.icon className="size-3.5" aria-hidden="true" />{t.label}
          </button>
        ))}
      </div>
      {tab === "local" ? <LocalPhone cloudOpen={cloudOpen} openCloud={() => setTab("cloud")} /> : <CloudTab role={plan.role} onAccess={setGranted} />}
    </div>
  );
}
