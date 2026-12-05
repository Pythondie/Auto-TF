"use client";

// Huyen hoc: Tu vi (lich am, menh, van trinh hom nay) · Phong thuy (cung phi Bat trach, huong, mau) · Tarot.
// Tinh toan 100% tren trinh duyet (lib/lunar, lib/tuvi, lib/tarot) - khong gui ngay sinh len may chu.
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, Compass, History, MoonStar, RotateCcw, Shuffle, Sparkles, Star, Trash2 } from "lucide-react";
import { lunarInfo } from "@/lib/lunar";
import { dailyFortune, profile as buildProfile } from "@/lib/tuvi";
import { SPREADS, draw, summarize } from "@/lib/tarot";
import { useStoredState } from "../_lib/storage";
import { fadeVariants } from "../_components/motion";
import { EmptyState } from "../_ui/States";
import Button from "../_ui/Button";

const TABS = [
  { id: "tuvi", label: "Tử vi", icon: MoonStar },
  { id: "phongthuy", label: "Phong thủy", icon: Compass },
  { id: "tarot", label: "Tarot", icon: Sparkles },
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
              <Row k="Tính cách ({p.menh.element})">{p.element.trait}</Row>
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
          <p className="mt-2 text-center text-[11px] text-stone-500">Bắc ở trên. Rê chuột lên ô để xem ý nghĩa.</p>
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
function TarotCard({ item, flipped, onFlip, index }) {
  const { card, reversed, position } = item;
  return (
    <div className="flex w-[132px] flex-col items-center gap-1.5">
      <span className="text-[11px] uppercase tracking-[0.12em] text-stone-500">{position}</span>
      <motion.button
        type="button"
        onClick={onFlip}
        aria-label={flipped ? `${card.name}${reversed ? " (ngược)" : ""}` : `Lật lá bài vị trí ${position}`}
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0, rotateY: flipped ? 180 : 0 }}
        transition={{ duration: 0.5, delay: flipped ? 0 : index * 0.08 }}
        style={{ transformStyle: "preserve-3d" }}
        className="relative h-[200px] w-[124px]"
      >
        <span
          aria-hidden="true"
          style={{ backfaceVisibility: "hidden" }}
          className="absolute inset-0 grid place-items-center rounded-xl border border-accent-400/30 bg-[radial-gradient(circle_at_50%_40%,color-mix(in_srgb,var(--glow-color)_30%,transparent),transparent_70%),repeating-linear-gradient(45deg,rgba(255,255,255,0.04)_0_6px,transparent_6px_12px)] bg-black/60"
        >
          <MoonStar className="size-8 text-accent-300/80" strokeWidth={1.25} />
        </span>
        <span
          aria-hidden="true"
          style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)" }}
          className="absolute inset-0 flex flex-col items-center justify-between rounded-xl border border-amber-300/30 bg-gradient-to-b from-stone-900 to-black p-2"
        >
          <span className="text-[10px] text-stone-500">{card.arcana === "major" ? `Ẩn Chính · ${card.number}` : card.element}</span>
          <span className={`text-4xl ${reversed ? "rotate-180" : ""}`}>{card.icon}</span>
          <span className="text-center">
            <span className="block text-xs font-medium leading-tight text-amber-100">{card.name}</span>
            <span className="block text-[10px] italic text-stone-500">{card.en}</span>
          </span>
        </span>
      </motion.button>
    </div>
  );
}

function Tarot() {
  const [spread, setSpread] = useStoredState("huyenhoc.spread", "three");
  const [question, setQuestion] = useState("");
  const [reading, setReading] = useState(null);
  const [flipped, setFlipped] = useState([]);
  const [history, setHistory] = useStoredState("huyenhoc.tarotHistory", []);
  const [showHistory, setShowHistory] = useState(false);

  const shuffleDraw = () => {
    const r = draw(spread);
    setReading({ spread, question: question.trim(), cards: r, at: Date.now() });
    setFlipped(r.map(() => false));
    setShowHistory(false);
    setHistory((h) => [{ at: Date.now(), spread, question: question.trim(), cards: r.map((x) => ({ id: x.card.id, name: x.card.name, reversed: x.reversed, position: x.position })) }, ...(Array.isArray(h) ? h : [])].slice(0, 20));
  };
  const flip = (i) => setFlipped((f) => f.map((v, j) => (j === i ? true : v)));
  const allOpen = reading && flipped.every(Boolean);
  const notes = useMemo(() => (reading ? summarize(reading.cards) : []), [reading]);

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
              maxLength={140}
              placeholder="VD: Công việc tháng tới của mình thế nào?"
              className="h-9 rounded-xl border border-white/[0.08] bg-black/30 px-3 text-sm text-stone-100 placeholder:text-stone-600 focus:border-accent-400/50 focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-stone-400">
            Kiểu trải bài
            <select
              value={spread}
              onChange={(e) => setSpread(e.target.value)}
              className="h-9 rounded-xl border border-white/[0.08] bg-black/30 px-2 text-sm text-stone-100 [color-scheme:dark] focus:outline-none"
            >
              {Object.entries(SPREADS).map(([id, s]) => <option key={id} value={id}>{s.label}</option>)}
            </select>
          </label>
          <Button variant="primary" size="sm" icon={Shuffle} onClick={shuffleDraw}>Xào & rút bài</Button>
          <Button variant="ghost" size="sm" icon={History} aria-label="Lịch sử rút bài" aria-pressed={showHistory} onClick={() => setShowHistory((s) => !s)} />
        </div>
      </Panel>

      {showHistory ? (
        <Panel title="20 lần rút gần nhất">
          {history.length === 0 ? (
            <p className="text-xs text-stone-500">Chưa có lần rút nào.</p>
          ) : (
            <>
              <ul className="max-h-[320px] space-y-2 overflow-y-auto pr-1">
                {history.map((h) => (
                  <li key={h.at} className="rounded-xl bg-black/20 px-3 py-2 text-xs">
                    <div className="text-stone-500">{new Date(h.at).toLocaleString("vi-VN")} · {SPREADS[h.spread]?.label || h.spread}</div>
                    {h.question && <div className="mt-0.5 text-stone-300">“{h.question}”</div>}
                    <div className="mt-0.5 text-stone-200">{h.cards.map((c) => `${c.position}: ${c.name}${c.reversed ? " (ngược)" : ""}`).join(" · ")}</div>
                  </li>
                ))}
              </ul>
              <Button variant="ghost" size="sm" icon={Trash2} className="mt-2" onClick={() => setHistory([])}>Xóa lịch sử</Button>
            </>
          )}
        </Panel>
      ) : !reading ? (
        <EmptyState icon={Sparkles} title="Tĩnh tâm, nghĩ về câu hỏi" description="Bộ bài Rider–Waite đủ 78 lá, xào ngẫu nhiên bằng bộ sinh số mật mã của trình duyệt. Lá có thể ra xuôi hoặc ngược." />
      ) : (
        <>
          {reading.question && <p className="text-center text-sm italic text-stone-300">“{reading.question}”</p>}
          <div className="flex flex-wrap justify-center gap-3 [perspective:1000px]">
            {reading.cards.map((item, i) => (
              <TarotCard key={`${reading.at}-${i}`} item={item} index={i} flipped={flipped[i]} onFlip={() => flip(i)} />
            ))}
          </div>
          <div className="flex justify-center gap-2">
            {!allOpen && <Button size="sm" variant="secondary" onClick={() => setFlipped((f) => f.map(() => true))}>Lật tất cả</Button>}
            <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => { setReading(null); setFlipped([]); }}>Trải lại</Button>
          </div>
          <div className="grid gap-2 md:grid-cols-2">
            {reading.cards.map((item, i) => flipped[i] && (
              <motion.div key={`m-${reading.at}-${i}`} variants={fadeVariants} initial="hidden" animate="show" className="rounded-xl border border-white/[0.06] bg-white/[0.025] p-3">
                <div className="text-[11px] uppercase tracking-[0.12em] text-stone-500">{item.position}</div>
                <div className="text-sm text-amber-100">{item.card.icon} {item.card.name} {item.reversed && <span className="text-xs text-red-300">(ngược)</span>}</div>
                <p className="mt-1 text-xs leading-relaxed text-stone-300">{item.reversed ? item.card.reversed : item.card.upright}</p>
                {item.card.domain && <p className="mt-1 text-[11px] text-stone-500">Chất {item.card.element}: {item.card.domain}</p>}
              </motion.div>
            ))}
          </div>
          {allOpen && notes.length > 0 && (
            <Panel title="Tổng quan trải bài">
              <ul className="list-disc space-y-1 pl-4 text-sm text-stone-300">{notes.map((n) => <li key={n}>{n}</li>)}</ul>
            </Panel>
          )}
        </>
      )}
    </div>
  );
}

export default function HuyenHoc({ payload }) {
  const [tab, setTab] = useStoredState("huyenhoc.tab", TABS.some((t) => t.id === payload?.tab) ? payload.tab : "tuvi");
  const [form, setForm, p] = useProfile();
  // Mo tu bang lenh voi tab cu the (payload.tab) -> uu tien hon tab da luu
  useEffect(() => {
    if (TABS.some((t) => t.id === payload?.tab)) setTab(payload.tab);
  }, [payload?.tab, setTab]);
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-3 py-2">
        <Segmented label="Mục" value={tab} onChange={setTab} options={TABS} />
        <span className="hidden items-center gap-1 text-[11px] text-stone-500 sm:inline-flex"><CalendarDays className="size-3.5" aria-hidden="true" /> Âm lịch múi giờ Việt Nam</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {tab === "tuvi" && <TuVi form={form} setForm={setForm} p={p} />}
        {tab === "phongthuy" && <PhongThuy form={form} setForm={setForm} p={p} />}
        {tab === "tarot" && <Tarot />}
      </div>
      <p className="shrink-0 border-t border-white/[0.05] px-3 py-1.5 text-center text-[11px] text-stone-500">
        Nội dung chỉ mang tính giải trí và tham khảo văn hóa – đừng dùng để thay cho các quyết định quan trọng.
      </p>
    </div>
  );
}
