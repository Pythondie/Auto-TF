"use client";

// Huyen hoc: Tu vi (lich am, menh, van trinh hom nay) · Phong thuy (cung phi Bat trach, huong, mau) · Tarot.
// Tinh toan tren trinh duyet (lib/lunar, lib/tuvi, lib/tarot) - ngay sinh khong roi may. Rieng nut "Luan giai bang AI"
// gui cau hoi + cac la (khong kem ngay sinh) toi /api/tarot (lop AI phia server).
import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Coins, Compass, Crown, History, Loader2, MoonStar, RotateCcw, Shuffle, Sparkles, Star, Trash2, WandSparkles } from "lucide-react";
import { lunarInfo } from "@/lib/lunar";
import { dailyFortune, profile as buildProfile } from "@/lib/tuvi";
import { SPREADS, draw, explain, summarize } from "@/lib/tarot";
import { useStoredState } from "../_lib/storage";
import { api } from "../_lib/api";
import { fadeVariants } from "../_components/motion";
import { EmptyState } from "../_ui/States";
import Button, { buttonClass } from "../_ui/Button";
import TarotStage from "./TarotStage";
import { lazyModule, useLazy } from "../_lib/lazy";

const TABS = [
  { id: "tuvi", label: "Tử vi", icon: MoonStar },
  { id: "phongthuy", label: "Phong thủy", icon: Compass },
  { id: "tarot", label: "Tarot", icon: Sparkles },
  { id: "kinhdich", label: "Kinh Dịch", icon: Coins },
];

function Segmented({ value, onChange, options, label }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-full border border-white/[0.07] bg-black/30 p-0.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={[
            "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs transition-colors",
            value === o.id ? "bg-white/[0.1] text-stone-100 shadow-[inset_0_1px_0_color-mix(in_srgb,var(--color-white)_15%,transparent)]" : "text-stone-500 hover:text-stone-200",
          ].join(" ")}
        >
          {o.icon && <o.icon className="size-3.5" strokeWidth={1.75} aria-hidden="true" />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

const Panel = ({ title, children, className = "" }) => (
  <section className={`rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3 ${className}`}>
    {title && <h3 className="mb-2 text-[11px] font-medium uppercase tracking-[0.14em] text-stone-500">{title}</h3>}
    {children}
  </section>
);

const Row = ({ k, children }) => (
  <div className="flex items-baseline justify-between gap-3 py-0.5 text-sm">
    <span className="shrink-0 text-stone-500">{k}</span>
    <span className="text-right text-stone-200">{children}</span>
  </div>
);

function Stars({ n, label }) {
  return (
    <span role="img" aria-label={`${label}: ${n}/5 sao`} className="inline-flex gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} aria-hidden="true" className={`size-3.5 ${i <= n ? "fill-amber-300 text-amber-300" : "text-stone-600"}`} strokeWidth={1.5} />
      ))}
    </span>
  );
}

// ------------------------------------------------------------------ ho so (ngay sinh + gioi tinh)
function ProfileForm({ value, onChange }) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="flex flex-col gap-1 text-xs text-stone-400">
        Ngày sinh (dương lịch)
        <input
          type="date"
          min="1900-01-01"
          max="2100-12-31"
          value={value.birth}
          onChange={(e) => onChange({ ...value, birth: e.target.value })}
          className="h-9 rounded-xl border border-white/[0.08] bg-black/30 px-3 text-sm text-stone-100 [color-scheme:dark] focus:border-accent-400/50 focus:outline-none"
        />
      </label>
      <Segmented
        label="Giới tính"
        value={value.gender}
        onChange={(gender) => onChange({ ...value, gender })}
        options={[{ id: "male", label: "Nam" }, { id: "female", label: "Nữ" }]}
      />
    </div>
  );
}

function useProfile() {
  const [form, setForm] = useStoredState("huyenhoc.profile", { birth: "", gender: "male" });
  const p = useMemo(() => buildProfile(form.birth, form.gender), [form.birth, form.gender]);
  return [form, setForm, p];
}

// ------------------------------------------------------------------ Tu vi
function TodayCard() {
  const info = useMemo(() => lunarInfo(new Date()), []);
  const { solar, lunar } = info;
  return (
    <Panel title="Lịch âm hôm nay">
      <div className="flex items-center gap-3">
        <div className="grid size-16 shrink-0 place-items-center rounded-2xl border border-accent-400/25 bg-accent-400/[0.06] text-center">
          <div>
            <div className="font-display text-2xl leading-none text-accent-200">{lunar.day}</div>
            <div className="mt-1 text-[10px] text-stone-400">tháng {lunar.month}{lunar.leap ? " nhuận" : ""}</div>
          </div>
        </div>
        <div className="min-w-0 text-sm leading-relaxed text-stone-300">
          <div className="text-stone-100">{solar.day}/{solar.month}/{solar.year} · Ngày {info.dayName}</div>
          <div>Tháng {info.monthName} · Năm {info.yearName}</div>
          <div className="text-xs text-stone-500">Nạp âm ngày: {info.dayNapAm.name} ({info.dayNapAm.meaning})</div>
        </div>
      </div>
      <div className="mt-2 text-xs text-stone-400">
        <span className="text-stone-500">Giờ hoàng đạo: </span>
        {info.luckyHours.map((h) => `${h.chi} (${h.hours})`).join(" · ")}
      </div>
    </Panel>
  );
}

function TuVi({ form, setForm, p }) {
  const [day, setDay] = useState("today");
  const fortune = useMemo(() => {
    if (!p) return null;
    const d = new Date();
    if (day === "tomorrow") d.setDate(d.getDate() + 1);
    return dailyFortune(p, d);
  }, [p, day]);

  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div className="flex flex-col gap-3">
        <TodayCard />
        <Panel title="Thông tin của bạn">
          <ProfileForm value={form} onChange={setForm} />
          {p ? (
            <div className="mt-3 divide-y divide-white/[0.05]">
              <Row k="Năm âm lịch">{p.canChi} · tuổi {p.conGiap}</Row>
              <Row k="Ngày âm">{p.lunar.day}/{p.lunar.month}{p.lunar.leap ? " (nhuận)" : ""}/{p.lunar.year}</Row>
              <Row k="Mệnh">{p.menh.name} – {p.menh.meaning}</Row>
              <Row k={`Tính cách (${p.menh.element})`}>{p.element.trait}</Row>
              <Row k="Tam hợp · Lục hợp">{p.relations.tamHop.join(", ")} · {p.relations.lucHop}</Row>
              <Row k="Tứ hành xung">{p.relations.xung.join(", ")}</Row>
              <Row k="Cung hoàng đạo">{p.sign.name} ({p.sign.element}) – {p.sign.trait}</Row>
              {p.beforeTet && <p className="pt-2 text-xs text-amber-300/80">Bạn sinh trước Tết nên tuổi tính theo năm âm lịch trước đó.</p>}
            </div>
          ) : (
            <p className="mt-3 text-xs text-stone-500">Nhập ngày sinh để xem mệnh, tuổi và vận trình. Dữ liệu chỉ lưu trên máy bạn.</p>
          )}
        </Panel>
      </div>

      <Panel title="Vận trình">
        {!fortune ? (
          <EmptyState compact icon={MoonStar} title="Chưa có ngày sinh" description="Điền ngày sinh bên cạnh để xem vận trình hôm nay." />
        ) : (
          <AnimatePresence mode="wait">
            <motion.div key={day + form.birth + form.gender} variants={fadeVariants} initial="hidden" animate="show" exit="exit" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <Segmented label="Ngày xem" value={day} onChange={setDay} options={[{ id: "today", label: "Hôm nay" }, { id: "tomorrow", label: "Ngày mai" }]} />
                <span className="font-display text-2xl text-amber-200" title="Điểm trung bình">{fortune.overall}<span className="text-sm text-stone-500">/5</span></span>
              </div>
              <ul className="space-y-1 text-xs text-stone-400">
                <li>Ngày <b className="font-medium text-stone-200">{fortune.dayName}</b>: {fortune.reasons[0]}.</li>
                <li>{fortune.reasons[1]}.</li>
              </ul>
              <div className="flex flex-col gap-2">
                {fortune.cats.map((c) => (
                  <div key={c.id} className="rounded-xl border border-white/[0.05] bg-black/20 px-3 py-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-stone-200">{c.label}</span>
                      <Stars n={c.stars} label={c.label} />
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-stone-400">{c.text}</p>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl bg-white/[0.03] p-2"><div className="text-stone-500">Màu may mắn</div><div className="mt-0.5 text-stone-100">{fortune.color.join(", ")}</div></div>
                <div className="rounded-xl bg-white/[0.03] p-2"><div className="text-stone-500">Con số</div><div className="mt-0.5 text-stone-100">{fortune.number}</div></div>
                <div className="rounded-xl bg-white/[0.03] p-2"><div className="text-stone-500">Hướng tốt</div><div className="mt-0.5 text-stone-100">{fortune.direction}</div></div>
              </div>
              <p className="rounded-xl border border-accent-400/20 bg-accent-400/[0.05] px-3 py-2 text-sm italic text-accent-100">“{fortune.advice}”</p>
            </motion.div>
          </AnimatePresence>
        )}
      </Panel>
    </div>
  );
}

// ------------------------------------------------------------------ Phong thuy
const GRID = ["Tây Bắc", "Bắc", "Đông Bắc", "Tây", null, "Đông", "Tây Nam", "Nam", "Đông Nam"];

function PhongThuy({ form, setForm, p }) {
  if (!p) {
    return (
      <Panel>
        <ProfileForm value={form} onChange={setForm} />
        <EmptyState compact icon={Compass} title="Cần ngày sinh để tính cung phi" description="Cung mệnh Bát Trạch phụ thuộc năm sinh âm lịch và giới tính." />
      </Panel>
    );
  }
  const bt = p.baTrach;
  const byDir = Object.fromEntries([...bt.good.map((g) => [g.dir, { ...g, good: true }]), ...bt.bad.map((b) => [b.dir, { ...b, good: false }])]);
  const el = p.element;
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div className="flex flex-col gap-3">
        <Panel title="Cung mệnh">
          <ProfileForm value={form} onChange={setForm} />
          <div className="mt-3 divide-y divide-white/[0.05]">
            <Row k="Cung phi">{bt.name} ({bt.element}) · số {bt.kua}</Row>
            <Row k="Nhóm">{bt.group}</Row>
            <Row k="Mệnh năm sinh">{p.menh.name} ({p.menh.element})</Row>
          </div>
        </Panel>
        <Panel title="La bàn Bát Trạch">
          <div className="mx-auto grid max-w-[300px] grid-cols-3 gap-1.5" role="list" aria-label="Hướng tốt và xấu">
            {GRID.map((dir, i) => {
              if (!dir) {
                return (
                  <div key="c" className="grid aspect-square place-items-center rounded-xl border border-accent-400/25 bg-accent-400/[0.06] text-center">
                    <div><Compass className="mx-auto size-5 text-accent-300" aria-hidden="true" /><div className="mt-1 text-[11px] text-stone-300">{bt.name}</div></div>
                  </div>
                );
              }
              const d = byDir[dir];
              return (
                <div
                  key={dir}
                  role="listitem"
                  title={d.meaning}
                  className={`flex aspect-square flex-col items-center justify-center rounded-xl border p-1 text-center ${d.good ? "border-emerald-400/30 bg-emerald-400/[0.07]" : "border-blood-500/30 bg-blood-500/[0.07]"}`}
                >
                  <span className="text-[11px] text-stone-400">{dir}</span>
                  <span className={`text-xs font-medium ${d.good ? "text-emerald-200" : "text-red-300"}`}>{d.name}</span>
                </div>
              );
            })}
          </div>
        </Panel>
      </div>
      <div className="flex flex-col gap-3">
        <Panel title="Hướng tốt">
          <ul className="space-y-1.5">
            {bt.good.map((g) => (
              <li key={g.name} className="text-sm"><b className="font-medium text-emerald-200">{g.dir}</b> <span className="text-stone-400">– {g.name}: {g.meaning}</span></li>
            ))}
          </ul>
        </Panel>
        <Panel title="Hướng nên tránh">
          <ul className="space-y-1.5">
            {bt.bad.map((b) => (
              <li key={b.name} className="text-sm"><b className="font-medium text-red-300">{b.dir}</b> <span className="text-stone-400">– {b.name}: {b.meaning}</span></li>
            ))}
          </ul>
        </Panel>
        <Panel title={`Màu sắc & con số (mệnh ${p.menh.element})`}>
          <Row k="Màu bản mệnh">{el.colors.join(", ")}</Row>
          <Row k="Màu tương sinh (rất tốt)">{el.support.join(", ")}</Row>
          <Row k="Màu nên hạn chế">{el.avoid.join(", ")}</Row>
          <Row k="Con số hợp">{el.numbers.join(", ")}</Row>
        </Panel>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Tarot
const Chip = ({ children, tone = "stone" }) => (
  <span className={`rounded-full border px-2 py-0.5 text-[11px] ${tone === "red" ? "border-blood-500/30 text-red-200" : "border-amber-300/25 text-amber-100"}`}>{children}</span>
);

function DetailBlock({ label, children }) {
  if (!children) return null;
  return (
    <div>
      <div className="text-[11px] font-medium uppercase tracking-[0.12em] text-stone-500">{label}</div>
      <p className="mt-0.5 text-sm leading-relaxed text-stone-300">{children}</p>
    </div>
  );
}

/** Giai nghia chi tiet 1 la (tu khoa, y nghia, vi tri, bieu tuong, tinh cam, cong viec, loi khuyen). */
function CardDetail({ item }) {
  const d = useMemo(() => explain(item), [item]);
  return (
    <motion.article variants={fadeVariants} initial="hidden" animate="show" className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
      <div className="flex items-start gap-3">
        <span className={`aspect-[7/12] w-14 shrink-0 overflow-hidden rounded-lg bg-black ring-1 ${item.card.arcana === "major" ? "ring-amber-300/60 shadow-[0_0_14px_-2px_rgba(251,191,36,0.5)]" : "ring-slate-200/50 shadow-[0_0_12px_-3px_rgba(226,232,240,0.45)]"}`} aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element -- webp tinh da toi uu */}
          <img src={item.card.img} alt="" loading="lazy" decoding="async" className={`h-full w-full object-cover ${item.reversed ? "rotate-180" : ""}`} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[11px] uppercase tracking-[0.12em] text-stone-500">{item.position}</div>
          <h4 className="text-base text-amber-100">
            {item.card.name} <span className="text-xs italic text-stone-500">{item.card.en}</span>
            {item.reversed && <span className="ml-1.5 text-xs text-red-300">(ngược)</span>}
          </h4>
          <div className="mt-1.5 flex flex-wrap gap-1">{d.keywords.map((k) => <Chip key={k} tone={item.reversed ? "red" : "amber"}>{k}</Chip>)}</div>
        </div>
      </div>
      <div className="mt-3 space-y-2.5">
        <DetailBlock label="Ý nghĩa">{d.meaning}</DetailBlock>
        <DetailBlock label={`Ở vị trí “${item.position}”`}>{d.position}</DetailBlock>
        <DetailBlock label={item.card.arcana === "major" ? "Hình ảnh & biểu tượng" : "Số & chất bài"}>{d.symbol}</DetailBlock>
        {d.reversedNote && <p className="rounded-lg bg-blood-500/[0.07] px-2.5 py-1.5 text-xs text-red-200/90">{d.reversedNote}</p>}
        <DetailBlock label="Tình cảm">{d.love}</DetailBlock>
        <DetailBlock label="Công việc & học tập">{d.work}</DetailBlock>
        <DetailBlock label="Lời khuyên">{d.advice}</DetailBlock>
      </div>
    </motion.article>
  );
}

/** Ket qua AI: tong quan, tung la, tra loi cau hoi, loi khuyen. */
function AiReading({ data }) {
  return (
    <motion.section variants={fadeVariants} initial="hidden" animate="show" className="rounded-2xl border border-violet-300/25 bg-[radial-gradient(circle_at_0%_0%,color-mix(in_srgb,var(--color-violet-400)_10%,transparent),transparent_60%)] p-4" aria-live="polite">
      <h3 className="flex items-center gap-1.5 text-sm font-medium text-violet-200"><WandSparkles className="size-4" aria-hidden="true" /> Luận giải của AI</h3>
      {data.summary && <p className="mt-2 text-sm leading-relaxed text-stone-200">{data.summary}</p>}
      <div className="mt-3 space-y-2.5">
        {data.cards.filter((c) => c.text).map((c) => (
          <div key={c.position} className="rounded-xl bg-black/25 px-3 py-2">
            <div className="text-xs text-stone-400"><span className="uppercase tracking-[0.12em]">{c.position}</span> · <span className="text-amber-100">{c.card}{c.reversed ? " (ngược)" : ""}</span></div>
            <p className="mt-1 text-sm leading-relaxed text-stone-300">{c.text}</p>
          </div>
        ))}
      </div>
      {data.answer && (
        <div className="mt-3 rounded-xl border border-amber-300/20 bg-amber-300/[0.05] px-3 py-2.5">
          <div className="text-[11px] font-medium uppercase tracking-[0.12em] text-amber-200/80">Trả lời câu hỏi</div>
          <p className="mt-1 text-sm leading-relaxed text-stone-100">{data.answer}</p>
        </div>
      )}
      {data.advice?.length > 0 && (
        <ul className="mt-3 space-y-1">
          {data.advice.map((a) => <li key={a} className="flex gap-2 text-sm text-stone-300"><Check className="mt-0.5 size-4 shrink-0 text-emerald-300" aria-hidden="true" />{a}</li>)}
        </ul>
      )}
      {data.punchline && (
        <p className="mt-3 rounded-xl border border-pink-300/20 bg-pink-300/[0.05] px-3 py-2 text-sm text-pink-100"><span aria-hidden="true">😆 </span>{data.punchline}</p>
      )}
    </motion.section>
  );
}

function AiSkeleton() {
  return (
    <div className="rounded-2xl border border-violet-300/20 p-4" role="status" aria-label="AI đang luận giải">
      <div className="flex items-center gap-2 text-sm text-violet-200"><Loader2 className="size-4 animate-spin" aria-hidden="true" /> AI đang đọc các lá bài…</div>
      <div className="mt-3 space-y-2">
        {[92, 80, 86, 60].map((w) => <div key={w} className="h-3 animate-pulse rounded bg-white/[0.06]" style={{ width: `${w}%` }} />)}
      </div>
    </div>
  );
}

const SPREAD_GROUPS = [...new Set(Object.values(SPREADS).map((s) => s.group))];

/** Bo chon kieu trai: chip theo nhom, kem so la. */
function SpreadPicker({ value, onChange }) {
  return (
    <div role="radiogroup" aria-label="Kiểu trải bài" className="mt-3 flex flex-col gap-2">
      {SPREAD_GROUPS.map((g) => (
        <div key={g} className="flex flex-wrap items-center gap-1.5">
          <span className="w-[72px] shrink-0 text-[10px] uppercase tracking-[0.14em] text-stone-500">{g}</span>
          {Object.entries(SPREADS).filter(([, s]) => s.group === g).map(([id, s]) => {
            const on = value === id;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={on}
                title={s.label}
                onClick={() => onChange(id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors ${on ? "border-amber-300/50 bg-amber-300/[0.1] text-amber-100 shadow-[0_0_14px_-4px_rgba(251,191,36,0.6)]" : "border-white/[0.08] text-stone-400 hover:border-white/20 hover:text-stone-200"}`}
              >
                {s.short}
                <span className={`grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] tabular-nums ${on ? "bg-amber-300/25" : "bg-white/[0.06]"}`}>{s.positions.length}</span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function Tarot() {
  const [spread, setSpread] = useStoredState("huyenhoc.spread", "three");
  const [question, setQuestion] = useState("");
  const [reading, setReading] = useState(null);
  const [flipped, setFlipped] = useState([]);
  const [pending, setPending] = useState([]); // hang doi la cho "ban tay" lat
  const [history, setHistory] = useStoredState("huyenhoc.tarotHistory", []);
  const [showHistory, setShowHistory] = useState(false);
  const [ai, setAi] = useState({ status: "idle", data: null, error: "" });
  const [humor, setHumor] = useStoredState("huyenhoc.humor", true);
  // Luot AI hom nay: { unlimited } (VIP / admin) | { limit, remaining } (khach / thanh vien: 3 luot / ngay)
  const [quota, setQuota] = useState(null);
  useEffect(() => {
    let alive = true;
    api("/api/tarot").then((r) => alive && setQuota(r.quota || null)).catch(() => {});
    return () => { alive = false; };
  }, []);
  const limited = quota && !quota.unlimited && Number.isInteger(quota.remaining);
  const exhausted = limited && quota.remaining <= 0;

  const shuffleDraw = () => {
    const r = draw(spread);
    const at = Date.now();
    setReading({ spread, question: question.trim(), cards: r, at });
    setFlipped(r.map(() => false));
    setPending([]);
    setAi({ status: "idle", data: null, error: "" });
    setShowHistory(false);
    setHistory((h) => [{ at, spread, question: question.trim(), cards: r.map((x) => ({ id: x.card.id, name: x.card.name, reversed: x.reversed, position: x.position })) }, ...(Array.isArray(h) ? h : [])].slice(0, 20));
  };
  // Lat: xep hang -> TarotStage cho ban tay nhon tung la -> onFlip danh dau da lat
  const enqueue = useCallback((idx) => setPending((p) => [...p, ...idx.filter((i) => !p.includes(i))]), []);
  // Chia bai xong -> ban tay tu lat lan luot tat ca (khong can cham)
  const onDealt = useCallback((at) => { if (reading?.at === at) enqueue(reading.cards.map((_, i) => i)); }, [reading, enqueue]);
  const flipAll = useCallback(() => enqueue(flipped.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0)), [flipped, enqueue]);
  const onFlip = useCallback((at, i) => {
    if (reading?.at !== at) return;
    setFlipped((f) => f.map((v, j) => (j === i ? true : v)));
  }, [reading?.at]);
  const onFlipDone = useCallback((i) => setPending((p) => p.filter((x) => x !== i)), []);
  const reset = () => { setReading(null); setFlipped([]); setPending([]); setAi({ status: "idle", data: null, error: "" }); };
  const allOpen = reading && flipped.every(Boolean);
  const notes = useMemo(() => (reading ? summarize(reading.cards) : []), [reading]);

  const askAi = async () => {
    if (!reading || ai.status === "loading") return;
    flipAll();
    setAi({ status: "loading", data: null, error: "" });
    try {
      const res = await api("/api/tarot", {
        method: "POST",
        body: JSON.stringify({ question: reading.question, spread: reading.spread, humor, cards: reading.cards.map((c) => ({ id: c.card.id, reversed: c.reversed })) }),
      });
      const data = res.reading;
      if (res.quota) setQuota(res.quota);
      setAi({ status: "done", data, error: "" });
      setHistory((h) => (Array.isArray(h) ? h : []).map((x) => (x.at === reading.at ? { ...x, ai: data } : x)));
    } catch (err) {
      if (err.data?.quota) setQuota(err.data.quota);
      setAi({ status: "error", data: null, error: err.message || "Không gọi được AI", code: err.code });
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <Panel>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex min-w-[180px] flex-1 flex-col gap-1 text-xs text-stone-400">
            Câu hỏi của bạn (không bắt buộc)
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && shuffleDraw()}
              maxLength={300}
              placeholder="VD: Công việc tháng tới của mình thế nào?"
              className="h-9 rounded-xl border border-white/[0.08] bg-black/30 px-3 text-sm text-stone-100 placeholder:text-stone-600 focus:border-accent-400/50 focus:outline-none"
            />
          </label>
          <Button variant="primary" size="sm" icon={Shuffle} onClick={shuffleDraw}>Xào & rút bài</Button>
          <Button variant="ghost" size="sm" icon={History} aria-label="Lịch sử rút bài" aria-pressed={showHistory} onClick={() => setShowHistory((s) => !s)} />
        </div>
        <SpreadPicker value={SPREADS[spread] ? spread : "three"} onChange={setSpread} />
      </Panel>

      {showHistory ? (
        <Panel title="20 lần rút gần nhất">
          {history.length === 0 ? (
            <p className="text-xs text-stone-500">Chưa có lần rút nào.</p>
          ) : (
            <>
              <ul className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                {history.map((h) => (
                  <li key={h.at} className="rounded-xl bg-black/20 px-3 py-2 text-xs">
                    <div className="text-stone-500">{new Date(h.at).toLocaleString("vi-VN")} · {SPREADS[h.spread]?.label || h.spread}</div>
                    {h.question && <div className="mt-0.5 text-stone-300">“{h.question}”</div>}
                    <div className="mt-0.5 text-stone-200">{h.cards.map((c) => `${c.position}: ${c.name}${c.reversed ? " (ngược)" : ""}`).join(" · ")}</div>
                    {h.ai?.answer && <p className="mt-1 leading-relaxed text-violet-200/90">✨ {h.ai.answer}</p>}
                  </li>
                ))}
              </ul>
              <Button variant="ghost" size="sm" icon={Trash2} className="mt-2" onClick={() => setHistory([])}>Xóa lịch sử</Button>
            </>
          )}
        </Panel>
      ) : (
        <>
          <TarotStage reading={reading} flipped={flipped} pending={pending} onDealt={onDealt} onFlip={onFlip} onDone={onFlipDone} onShuffle={shuffleDraw} />
          {reading && (
          <>
          <div className="flex flex-wrap justify-center gap-2">
            {exhausted ? (
              <a href="/pricing" className={buttonClass({ variant: "primary", size: "sm" })} data-testid="tarot-ai-vip">
                <Crown className="size-4" aria-hidden="true" /> Hết lượt hôm nay · Hỏi tiếp với VIP
              </a>
            ) : (
              <Button size="sm" variant="primary" icon={WandSparkles} busy={ai.status === "loading"} onClick={askAi} data-testid="tarot-ai">
                {ai.status === "done" ? "Luận giải lại bằng AI" : "Luận giải bằng AI"}
                {limited && <span className="ml-1 tabular-nums opacity-70">· còn {quota.remaining}/{quota.limit}</span>}
              </Button>
            )}
            <button
              type="button"
              aria-pressed={humor}
              onClick={() => setHumor(!humor)}
              title="AI chèn từ lóng / meme đang hot của giới trẻ cho bớt căng"
              className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs transition-colors ${humor ? "border-pink-300/40 bg-pink-300/[0.08] text-pink-100" : "border-white/[0.08] text-stone-400 hover:text-stone-200"}`}
            >
              <span aria-hidden="true">{humor ? "😆" : "😐"}</span> Pha trò: {humor ? "Bật" : "Tắt"}
            </button>
            <Button size="sm" variant="ghost" icon={RotateCcw} onClick={reset}>Trải lại</Button>
          </div>

          {ai.status === "loading" && <AiSkeleton />}
          {ai.status === "error" && (
            <div role="alert" className="rounded-2xl border border-blood-500/30 bg-blood-500/[0.06] px-4 py-3 text-sm text-red-200">
              {ai.error}
              {ai.code === "quota_exceeded" ? (
                <a href="/pricing" className={buttonClass({ variant: "ghost", size: "sm", className: "ml-2" })}>
                  <Crown className="size-4" aria-hidden="true" /> Xem gói VIP
                </a>
              ) : (
                <Button size="sm" variant="ghost" icon={RotateCcw} className="ml-2" onClick={askAi}>Thử lại</Button>
              )}
            </div>
          )}
          {ai.status === "done" && ai.data && <AiReading data={ai.data} />}

          {allOpen && notes.length > 0 && (
            <Panel title="Tổng quan trải bài">
              <ul className="list-disc space-y-1 pl-4 text-sm text-stone-300">{notes.map((n) => <li key={n}>{n}</li>)}</ul>
            </Panel>
          )}
          <div className="flex flex-col gap-3">
            {reading.cards.map((item, i) => flipped[i] && <CardDetail key={`d-${reading.at}-${i}`} item={item} />)}
          </div>
          </>
          )}
        </>
      )}
    </div>
  );
}


// Kinh Dich (mo phong xu 3D + am va dap tong hop) tai rieng: chi nap khi mo tab / luc ranh, khong lam nang Tarot
const kinhDich = lazyModule(() => import("./KinhDich"));

function KinhDichTab() {
  const KinhDich = useLazy(kinhDich, true);
  if (!KinhDich) return <div aria-busy="true" aria-label="Đang tải Kinh Dịch" className="ui-skel h-[420px] w-full rounded-2xl" />;
  return <KinhDich />;
}

export default function HuyenHoc({ payload }) {
  const [tab, setTab] = useStoredState("huyenhoc.tab", TABS.some((t) => t.id === payload?.tab) ? payload.tab : "tuvi");
  const [form, setForm, p] = useProfile();
  // Mo tu bang lenh voi tab cu the (payload.tab) -> uu tien hon tab da luu
  useEffect(() => {
    if (TABS.some((t) => t.id === payload?.tab)) setTab(payload.tab);
  }, [payload?.tab, setTab]);
  // nap truoc Kinh Dich luc ranh -> bam tab la hien ngay
  useEffect(() => {
    const ric = window.requestIdleCallback || ((fn) => setTimeout(fn, 1500));
    const cancel = window.cancelIdleCallback || clearTimeout;
    const id = ric(() => { kinhDich.get().catch(() => {}); }, { timeout: 4000 });
    return () => cancel(id);
  }, []);
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-3 py-2">
        <Segmented label="Mục" value={tab} onChange={setTab} options={TABS} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {tab === "tuvi" && <TuVi form={form} setForm={setForm} p={p} />}
        {tab === "phongthuy" && <PhongThuy form={form} setForm={setForm} p={p} />}
        {tab === "tarot" && <Tarot />}
        {tab === "kinhdich" && <KinhDichTab />}
      </div>
    </div>
  );
}
