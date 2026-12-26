"use client";

// Nhat ky xem boi + Que sang moi ngay: gom moi lan rut Tarot / gieo que / giai mong / hop tuoi / xem ngay
// (luu tren may), them ghi chu + danh dau sao tung muc. Que sang (lib/morning) giong het thong bao day 07:00.
import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Bell, BellOff, BellRing, BookHeart, Search, Star, Trash2 } from "lucide-react";
import { morningReading, vnDate } from "@/lib/morning";
import { SPREADS } from "@/lib/tarot";
import { readCast } from "@/lib/iching";
import { fadeVariants } from "../_components/motion";
import Button from "../_ui/Button";
import { EmptyState } from "../_ui/States";
import { toast } from "../_ui/toast";
import { useStoredState } from "../_lib/storage";
import { currentSubscription, disablePush, enablePush, pushSupport } from "../_lib/push";
import ShareStory from "./ShareStory";
import { INPUT, JOURNAL_KEY, Panel, Segmented, TEXTAREA, personOf } from "./huyen-ui";

const KINDS = {
  all: "Tất cả",
  tarot: "Tarot",
  iching: "Kinh Dịch",
  dream: "Giải mộng",
  match: "Hợp tuổi",
  day: "Xem ngày",
  star: "★ Đã lưu",
};

function MorningCard({ p }) {
  const person = useMemo(() => personOf(p), [p]);
  const r = useMemo(() => morningReading(vnDate(), person), [person]);
  const [sub, setSub] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    currentSubscription().then((s) => alive && setSub(s));
    return () => { alive = false; };
  }, []);
  const prefs = person ? { chi: person.chi, menh: person.menhElement } : {};
  const toggle = async () => {
    setBusy(true);
    try {
      if (sub) {
        await disablePush();
        setSub(null);
        toast.info("Đã tắt quẻ sáng");
      } else {
        setSub(await enablePush(prefs, { test: true }));
        toast.success("Đã bật quẻ sáng 7:00", { description: "Vừa gửi thử 1 thông báo." });
      }
    } catch (err) {
      toast.error(err.message || "Chưa bật được thông báo");
    } finally {
      setBusy(false);
    }
  };
  const story = () => ({
    kicker: "Quẻ sáng",
    cards: [{ img: r.card.img, name: r.card.name, reversed: r.card.reversed, position: `Lá bài ngày ${r.day.solar.d}/${r.day.solar.m}` }],
    title: r.card.keywords.join(" · "),
    blocks: [
      { title: "Thông điệp", text: r.card.text, maxLines: 4 },
      { title: "Lời khuyên", text: r.card.advice, maxLines: 3 },
      { title: `Ngày ${r.day.canChi} · ${r.day.level.label}`, text: `Âm lịch ${r.day.lunar.day}/${r.day.lunar.month}. ${r.day.than.good ? "Hoàng đạo" : "Hắc đạo"} ${r.day.than.name}. Giờ tốt: ${r.day.goodHours.map((h) => h.chi).join(", ")}.`, maxLines: 3 },
    ],
    seed: r.day.jd,
  });
  const supported = pushSupport().ok;
  return (
    <Panel title={`Quẻ sáng · ${r.day.solar.weekday} ${r.day.solar.d}/${r.day.solar.m}`}>
      <div className="flex gap-3">
        <span className="aspect-[7/12] w-20 shrink-0 overflow-hidden rounded-xl bg-black ring-1 ring-white/30 shadow-[0_0_18px_-4px_rgba(255,255,255,0.4)]">
          {/* eslint-disable-next-line @next/next/no-img-element -- webp tinh da toi uu */}
          <img src={r.card.img} alt={r.card.name} className={`h-full w-full object-cover ${r.card.reversed ? "rotate-180" : ""}`} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-base text-white">{r.card.name}{r.card.reversed && <span className="ml-1 text-xs text-red-300">(ngược)</span>}</div>
          <div className="mt-1 flex flex-wrap gap-1">{r.card.keywords.map((k) => <span key={k} className="rounded-full border border-white/20 px-2 py-0.5 text-[11px] text-stone-200">{k}</span>)}</div>
          <p className="mt-2 text-sm leading-relaxed text-stone-300">{r.card.text}</p>
          <p className="mt-1 text-sm italic text-stone-100">“{r.card.advice}”</p>
        </div>
      </div>
      <div className="mt-3 rounded-xl bg-black/25 px-3 py-2 text-xs leading-relaxed text-stone-300">
        Ngày <b className="font-medium text-stone-100">{r.day.canChi}</b> (âm {r.day.lunar.day}/{r.day.lunar.month}) – {r.day.level.label.toLowerCase()}, {r.day.than.good ? "hoàng đạo" : "hắc đạo"} {r.day.than.name}.
        {" "}Giờ tốt: {r.day.goodHours.map((h) => `${h.chi} (${h.hours})`).join(", ")}.
        {r.day.personal && <> {r.day.personal.notes[0]}.</>}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {supported && (
          <Button size="sm" variant={sub ? "ghost" : "primary"} icon={sub ? BellOff : BellRing} busy={busy} onClick={toggle} data-testid="morning-push">
            {sub ? "Tắt quẻ sáng 7:00" : "Nhận quẻ sáng 7:00 mỗi ngày"}
          </Button>
        )}
        {!supported && (
          <Button size="sm" variant="ghost" icon={Bell} onClick={() => toast.info(pushSupport().reason)}>Nhận quẻ sáng 7:00</Button>
        )}
        <ShareStory filename="que-sang" spec={story} />
      </div>
    </Panel>
  );
}

/** Gom 3 nguon nhat ky ve 1 dang: { key, at, kind, title, summary, removable }. */
function useEntries() {
  const [tarot, setTarot] = useStoredState("huyenhoc.tarotHistory", []);
  const [iching, setIching] = useStoredState("huyenhoc.ichingHistory", []);
  const [journal, setJournal] = useStoredState(JOURNAL_KEY, []);
  const entries = useMemo(() => {
    const out = [];
    for (const h of Array.isArray(tarot) ? tarot : []) {
      out.push({
        key: `tarot-${h.at}`, at: h.at, kind: "tarot",
        title: h.question ? `“${h.question}”` : `Trải ${SPREADS[h.spread]?.label || "bài"}`,
        summary: (h.cards || []).map((c) => `${c.position}: ${c.name}${c.reversed ? " (ngược)" : ""}`).join(" · "),
        ai: h.ai?.answer || h.ai?.summary || "",
      });
    }
    for (const h of Array.isArray(iching) ? iching : []) {
      let r = null;
      try { r = readCast(h.values); } catch { /* du lieu cu hong */ }
      out.push({
        key: `iching-${h.at}`, at: h.at, kind: "iching",
        title: h.question ? `“${h.question}”` : "Gieo quẻ",
        summary: r ? `Quẻ ${r.primary.number} ${r.primary.name}${r.relating ? ` → ${r.relating.name}` : ""} – ${r.primary.gist}` : "",
        ai: typeof h.ai === "string" ? h.ai : "",
      });
    }
    for (const e of Array.isArray(journal) ? journal : []) out.push({ key: e.id, at: e.at, kind: e.kind, title: e.title, summary: "", ai: e.summary });
    return out.sort((a, b) => b.at - a.at);
  }, [tarot, iching, journal]);
  const remove = (entry) => {
    if (entry.kind === "tarot") setTarot((l) => (Array.isArray(l) ? l : []).filter((x) => `tarot-${x.at}` !== entry.key));
    else if (entry.kind === "iching") setIching((l) => (Array.isArray(l) ? l : []).filter((x) => `iching-${x.at}` !== entry.key));
    else setJournal((l) => (Array.isArray(l) ? l : []).filter((x) => x.id !== entry.key));
  };
  return [entries, remove];
}

function Entry({ e, meta, setMeta, onRemove }) {
  const [open, setOpen] = useState(false);
  const m = meta[e.key] || {};
  const patch = (p) => setMeta((all) => ({ ...(all || {}), [e.key]: { ...((all || {})[e.key] || {}), ...p } }));
  return (
    <li className="rounded-xl border border-white/[0.06] bg-black/20 px-3 py-2">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-[11px] text-stone-500">{new Date(e.at).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" })} · {KINDS[e.kind] || e.kind}</div>
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="mt-0.5 block text-left text-sm text-stone-100 hover:text-white">{e.title}</button>
          {e.summary && <p className="mt-0.5 text-xs text-stone-400">{e.summary}</p>}
          {e.ai && <p className={`mt-1 text-xs leading-relaxed text-violet-200/90 ${open ? "" : "line-clamp-2"}`}>✨ {e.ai}</p>}
          {m.note && !open && <p className="mt-1 line-clamp-2 text-xs italic text-stone-300">✍️ {m.note}</p>}
        </div>
        <Button size="icon" variant="ghost" icon={Star} aria-label={m.star ? "Bỏ lưu" : "Lưu"} aria-pressed={Boolean(m.star)} className={m.star ? "text-amber-200 [&_svg]:fill-amber-200" : ""} onClick={() => patch({ star: !m.star })} />
      </div>
      {open && (
        <div className="mt-2 space-y-2">
          <textarea value={m.note || ""} onChange={(ev) => patch({ note: ev.target.value.slice(0, 1000) })} rows={3} placeholder="Ghi lại điều đã xảy ra, cảm nhận của bạn…" aria-label="Ghi chú" className={TEXTAREA} />
          <div className="flex justify-end">
            <Button size="sm" variant="ghost" icon={Trash2} onClick={() => onRemove(e)}>Xóa mục này</Button>
          </div>
        </div>
      )}
    </li>
  );
}

/** Tab "Quẻ sáng" rieng (P0-5): que hom nay + nut bat thong bao 7:00; nhat ky xem boi o tab Nhat ky. */
export function QueSang({ p, onTab }) {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-3" data-testid="que-sang-tab">
      <MorningCard p={p} />
      <button type="button" onClick={() => onTab?.("nhatky")}
        className="inline-flex min-h-11 items-center justify-center gap-2 self-center rounded-full px-4 text-sm text-stone-300 underline-offset-4 transition hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
        <BookHeart className="size-4" aria-hidden="true" /> Xem nhật ký các lần xem
      </button>
    </div>
  );
}

export default function NhatKy({ p, onTab }) {
  const [entries, remove] = useEntries();
  const [meta, setMeta] = useStoredState("huyenhoc.journalMeta", {});
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const safeMeta = useMemo(() => (meta && typeof meta === "object" ? meta : {}), [meta]);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return entries.filter((e) => {
      if (filter === "star" ? !safeMeta[e.key]?.star : filter !== "all" && e.kind !== filter) return false;
      if (!needle) return true;
      return `${e.title} ${e.summary} ${e.ai} ${safeMeta[e.key]?.note || ""}`.toLowerCase().includes(needle);
    });
  }, [entries, filter, q, safeMeta]);
  const month = useMemo(() => {
    const t = new Date();
    return entries.filter((e) => { const d = new Date(e.at); return d.getMonth() === t.getMonth() && d.getFullYear() === t.getFullYear(); }).length;
  }, [entries]);
  const onRemove = (e) => {
    remove(e);
    setMeta((all) => { const next = { ...(all || {}) }; delete next[e.key]; return next; });
  };

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col gap-3">
        {/* Que sang da co tab rieng (P0-5): o day chi con loi tat sang tab do */}
        <button type="button" onClick={() => onTab?.("quesang")} data-testid="nhatky-to-quesang"
          className="lg lg-flat flex min-h-11 items-center justify-between gap-2 rounded-[var(--glass-radius)] px-4 py-3 text-left text-sm text-stone-200 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
          <span>Quẻ sáng hôm nay</span><span aria-hidden="true">→</span>
        </button>
        <Panel title="Thống kê">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-white/[0.03] p-2"><div className="font-display text-2xl text-white">{entries.length}</div><div className="text-[11px] text-stone-500">Tổng số lần</div></div>
            <div className="rounded-xl bg-white/[0.03] p-2"><div className="font-display text-2xl text-white">{month}</div><div className="text-[11px] text-stone-500">Tháng này</div></div>
            <div className="rounded-xl bg-white/[0.03] p-2"><div className="font-display text-2xl text-white">{Object.values(safeMeta).filter((x) => x?.star).length}</div><div className="text-[11px] text-stone-500">Đã lưu</div></div>
          </div>
        </Panel>
      </div>
      <Panel title="Nhật ký">
        <div className="mb-2 flex flex-col gap-2">
          <Segmented label="Lọc theo loại" value={filter} onChange={setFilter} options={Object.entries(KINDS).map(([id, label]) => ({ id, label }))} />
          <label className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-500" aria-hidden="true" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm trong nhật ký…" aria-label="Tìm trong nhật ký" className={`${INPUT} w-full pl-9`} />
          </label>
        </div>
        {shown.length === 0 ? (
          <EmptyState compact icon={BookHeart} title={entries.length ? "Không có mục khớp" : "Nhật ký còn trống"} />
        ) : (
          <motion.ul variants={fadeVariants} initial="hidden" animate="show" className="max-h-[560px] space-y-2 overflow-y-auto pr-1">
            {shown.slice(0, 120).map((e) => <Entry key={e.key} e={e} meta={safeMeta} setMeta={setMeta} onRemove={onRemove} />)}
          </motion.ul>
        )}
      </Panel>
    </div>
  );
}
