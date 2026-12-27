"use client";

// Lich van su: luoi thang (am lich + muc tot / xau), chi tiet ngay (hoang dao, truc, sao, ngay ky, gio hoang dao,
// huong xuat hanh, tuoi hop / xung), tim ngay tot theo viec (cuoi hoi, khai truong, dong tho, xuat hanh, cat toc...)
// va AI giai thich rieng theo tuoi. Tinh tren trinh duyet (lib/ngay-tot); AI chi nhan ngay + Chi tuoi + hanh menh.
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { ACTIVITIES, dayAdvice, dayDetail, findGoodDays, monthDays } from "@/lib/ngay-tot";
import { CHI } from "@/lib/lunar";
import { fadeVariants } from "../_components/motion";
import Button from "../_ui/Button";
import { useStoredState } from "../_lib/storage";
import WaitlistCta from "../_components/WaitlistCta";
import DonateCta from "../_components/DonateCta";
import { AiActions, AiBox, AiList, AiPara, AiStatus, INPUT, Panel, ProfileForm, Punchline, Row, Segmented, journalEntry, JOURNAL_KEY, personOf, pushJournal, useAiKind } from "./huyen-ui";

const WEEK = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const LEVEL_TONE = {
  "rat-tot": "border-white/60 bg-white/[0.16] text-white",
  tot: "border-white/30 bg-white/[0.08] text-stone-100",
  binh: "border-white/[0.06] bg-white/[0.02] text-stone-300",
  xau: "border-white/[0.04] bg-black/30 text-stone-500",
  "rat-xau": "border-blood-500/25 bg-blood-500/[0.05] text-stone-500",
};
const iso = ({ y, m, d }) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const sameDay = (a, b) => a && b && a.y === b.y && a.m === b.m && a.d === b.d;
const todayYmd = () => { const t = new Date(); return { y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate() }; };

function MonthGrid({ view, setView, selected, onPick, person }) {
  const days = useMemo(() => monthDays(view.y, view.m, person), [view.y, view.m, person]);
  const lead = (new Date(view.y, view.m - 1, 1).getDay() + 6) % 7; // T2 dau tuan
  const today = todayYmd();
  const step = (k) => {
    const d = new Date(view.y, view.m - 1 + k, 1);
    setView({ y: d.getFullYear(), m: d.getMonth() + 1 });
  };
  return (
    <Panel
      title={`Tháng ${view.m}/${view.y}`}
      action={(
        <div className="flex items-center gap-1">
          <Button size="icon" variant="ghost" icon={ChevronLeft} aria-label="Tháng trước" onClick={() => step(-1)} />
          <Button size="sm" variant="ghost" onClick={() => { setView({ y: today.y, m: today.m }); onPick(today); }}>Hôm nay</Button>
          <Button size="icon" variant="ghost" icon={ChevronRight} aria-label="Tháng sau" onClick={() => step(1)} />
        </div>
      )}
    >
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] uppercase tracking-wider text-stone-500">
        {WEEK.map((w) => <div key={w} className="py-1">{w}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1" role="grid" aria-label={`Lịch tháng ${view.m}/${view.y}`}>
        {Array.from({ length: lead }, (_, i) => <div key={`e${i}`} />)}
        {days.map((d) => {
          const on = sameDay(d, selected);
          const isToday = sameDay(d, today);
          return (
            <button
              key={d.d}
              type="button"
              role="gridcell"
              aria-selected={on}
              aria-label={`${d.d}/${d.m}, âm ${d.lunarDay}/${d.lunarMonth}`}
              onClick={() => onPick(d)}
              className={`relative flex aspect-square flex-col items-center justify-center rounded-xl border text-sm transition-transform active:scale-95 ${LEVEL_TONE[d.level]} ${on ? "ring-2 ring-white/80" : ""}`}
            >
              <span className={`leading-none ${isToday ? "font-semibold underline decoration-2 underline-offset-4" : ""}`}>{d.d}</span>
              <span className="mt-0.5 text-[9px] leading-none opacity-70">{d.lunarDay === 1 ? `${d.lunarDay}/${d.lunarMonth}` : d.lunarDay}</span>
              {d.good && <span aria-hidden="true" className="absolute right-1 top-1 size-1.5 rounded-full bg-white/80" />}
              {d.clash && <span aria-hidden="true" className="absolute left-1 top-1 size-1.5 rounded-full bg-red-400/80" />}
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-stone-500">
        <span className="inline-flex items-center gap-1"><span className="size-1.5 rounded-full bg-white/80" /> Hoàng đạo</span>
        {person && <span className="inline-flex items-center gap-1"><span className="size-1.5 rounded-full bg-red-400/80" /> Xung tuổi bạn</span>}
        <span className="inline-flex items-center gap-1"><span className="size-3 rounded border border-white/60 bg-white/[0.16]" /> Rất tốt</span>
        <span className="inline-flex items-center gap-1"><span className="size-3 rounded border border-blood-500/25 bg-blood-500/[0.05]" /> Rất xấu</span>
      </div>
    </Panel>
  );
}

const VERDICT_TONE = {
  tot: "border-emerald-300/30 bg-emerald-400/[0.07] text-emerald-50",
  "trung-tinh": "border-amber-200/25 bg-amber-300/[0.06] text-amber-50",
  xau: "border-red-300/30 bg-red-500/[0.08] text-red-100",
};

/** Truc: "Nên" da loc theo ngay ky (viec bi ngay ky chan -> gach ngang + ghi ro ky gi) + "Kỵ" + 1 cau giai thich. */
function TrucAdvice({ adv }) {
  return (
    <span className="text-xs">
      Nên:{" "}
      {adv.nen.map((n, i) => (
        <span key={n.text}>
          {i > 0 && ", "}
          {n.blockedBy
            ? <><s className="text-stone-500 decoration-red-300/80">{n.text}</s> <span className="text-red-300">(kỵ {n.blockedBy})</span></>
            : n.text}
        </span>
      ))}
      {" · "}Kỵ: {adv.ky.join(", ")}
      {adv.note && <span className="mt-1 block text-red-200/90" data-testid="ngaytot-ky-note">{adv.note}</span>}
    </span>
  );
}

function DayPanel({ det }) {
  const adv = useMemo(() => dayAdvice(det), [det]);
  return (
    <Panel title={`${det.solar.weekday}, ${det.solar.d}/${det.solar.m}/${det.solar.y}`}>
      <div className="flex items-center gap-3">
        <div className="grid size-16 shrink-0 place-items-center rounded-2xl border border-white/20 bg-white/[0.05] text-center">
          <div>
            <div className="font-display text-2xl leading-none text-white">{det.lunar.day}</div>
            <div className="mt-1 text-[10px] text-stone-400">th {det.lunar.month}{det.lunar.leap ? " nhuận" : ""}</div>
          </div>
        </div>
        <div className="min-w-0 flex-1 text-sm">
          <div className="text-stone-100">Ngày {det.canChi} · {det.napAm.name}</div>
          <div className="text-xs text-stone-400">Tiết {det.term} · {det.than.good ? "Hoàng đạo" : "Hắc đạo"} {det.than.name}</div>
        </div>
        <div className="text-right">
          <div className="font-display text-3xl leading-none text-white tabular-nums">{det.score}</div>
          <div className="text-[11px] text-stone-400">{det.level.label}</div>
        </div>
      </div>
      <div className="mt-3 divide-y divide-white/[0.05]">
        <Row k={`Trực ${det.truc.name}`}><TrucAdvice adv={adv} /></Row>
        <Row k={`Sao ${det.sao.name} (${det.sao.good ? "tốt" : "xấu"})`}><span className="text-xs">{det.sao.note}</span></Row>
        <Row k={det.rel.name}><span className="text-xs">{det.rel.text}</span></Row>
        {det.ky.map((k) => <Row key={k.name} k={<span className="text-red-300">{k.name}</span>}><span className="text-xs">{k.note}</span></Row>)}
        <Row k="Giờ hoàng đạo"><span className="text-xs">{det.goodHours.map((h) => `${h.chi} (${h.hours})`).join(" · ")}</span></Row>
        <Row k="Hướng xuất hành"><span className="text-xs">Hỷ thần {det.hyThan} · Tài thần {det.taiThan}</span></Row>
        <Row k="Tuổi hợp ngày">{det.ageMatch.join(", ")}</Row>
        <Row k="Tuổi xung ngày"><span className="text-red-200/90">{det.ageClash.join(", ") || "–"}</span></Row>
      </div>
      {/* Ket luan cuoi (P0-4): tot / xau / trung tinh + viec quan trong nhat can tranh; ngay ky luon thang "Nên" */}
      <p className={`mt-3 rounded-xl border px-3 py-2 text-sm ${VERDICT_TONE[adv.verdict.tone]}`} data-testid="ngaytot-verdict">
        <span className="font-semibold">Kết luận cuối · </span>{adv.verdict.text}
      </p>
      {det.personal && (
        <p className={`mt-2 rounded-xl px-3 py-2 text-xs ${det.personal.clash ? "bg-blood-500/[0.08] text-red-200" : det.personal.delta > 0 ? "bg-white/[0.06] text-stone-100" : "bg-black/20 text-stone-300"}`}>
          Theo tuổi bạn: {det.personal.notes.join("; ")}.
        </p>
      )}
    </Panel>
  );
}

function FindDays({ person, onPick }) {
  const [act, setAct] = useStoredState("ngaytot.activity", "cuoi");
  const [range, setRange] = useState("60");
  const [found, setFound] = useState(null);
  const search = () => setFound(findGoodDays(act, { from: new Date(), days: Number(range), limit: 10, person }));
  return (
    <Panel title="Tìm ngày tốt theo việc">
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-xs text-stone-400">
          Việc định làm
          <select value={act} onChange={(e) => { setAct(e.target.value); setFound(null); }} className={INPUT}>
            {ACTIVITIES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
          </select>
        </label>
        <Segmented label="Khoảng thời gian" value={range} onChange={(v) => { setRange(v); setFound(null); }} options={[{ id: "30", label: "30 ngày" }, { id: "60", label: "60 ngày" }, { id: "120", label: "4 tháng" }]} />
        <Button size="sm" variant="primary" icon={Search} onClick={search} data-testid="ngaytot-find">Tìm</Button>
      </div>
      {found && (
        found.length === 0 ? (
          <p className="mt-3 text-sm text-stone-400">Không có ngày đủ đẹp trong khoảng này – thử khoảng dài hơn.</p>
        ) : (
          <ol className="mt-3 space-y-1.5">
            {found.map(({ detail: d, score }) => (
              <li key={d.jd}>
                <button type="button" onClick={() => onPick(d.solar)} className="flex w-full items-center gap-3 rounded-xl border border-white/[0.06] bg-black/20 px-3 py-2 text-left transition-colors hover:bg-white/[0.05]">
                  <span className="w-12 shrink-0 text-center"><span className="block font-display text-lg leading-none text-white">{d.solar.d}/{d.solar.m}</span><span className="text-[10px] text-stone-500">{d.solar.weekday}</span></span>
                  <span className="min-w-0 flex-1 text-xs text-stone-400">
                    <span className="text-stone-200">{d.canChi}</span> · âm {d.lunar.day}/{d.lunar.month} · trực {d.truc.name} · sao {d.sao.name}
                    <span className="block truncate">Giờ tốt: {d.goodHours.slice(0, 4).map((h) => h.chi).join(", ")}</span>
                  </span>
                  <span className="font-display text-xl tabular-nums text-white">{score}</span>
                </button>
              </li>
            ))}
          </ol>
        )
      )}
    </Panel>
  );
}

function DayAi({ data }) {
  return (
    <AiBox title="AI xem ngày cho bạn">
      <AiPara>{data.verdict}</AiPara>
      <AiPara label="Giải thích">{data.explain}</AiPara>
      <AiPara label="Chọn giờ">{data.hours}</AiPara>
      <AiList label="Nên làm" items={data.do} />
      <AiList label="Nên tránh" items={data.avoid} tone="red" />
      <AiPara label="Nếu buộc phải làm">{data.remedy}</AiPara>
      <Punchline text={data.punchline} />
    </AiBox>
  );
}

export default function NgayTot({ form, setForm, p }) {
  const person = useMemo(() => personOf(p), [p]);
  const [selected, setSelected] = useState(todayYmd);
  const [view, setView] = useState(() => ({ y: selected.y, m: selected.m }));
  const det = useMemo(() => dayDetail(selected, person), [selected, person]);
  const [act, setAct] = useState("");
  const [question, setQuestion] = useState("");
  const k = useAiKind("day");
  const [, setJournal] = useStoredState(JOURNAL_KEY, []);
  const pick = (d) => {
    setSelected({ y: d.y, m: d.m, d: d.d });
    setView({ y: d.y, m: d.m });
    k.reset();
  };
  const ask = async () => {
    const r = await k.run({ date: iso(selected), chi: person?.chi, menh: person?.menhElement, activity: act || undefined, question: question.trim() });
    if (r) {
      const label = ACTIVITIES.find((a) => a.id === act)?.label;
      setJournal((j) => pushJournal(j, journalEntry("day", `Xem ngày ${det.solar.d}/${det.solar.m}/${det.solar.y}${label ? ` · ${label}` : ""}`, r.verdict, { date: iso(selected), score: det.score })));
    }
  };

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-3">
        <MonthGrid view={view} setView={setView} selected={selected} onPick={pick} person={person} />
        <FindDays person={person} onPick={pick} />
      </div>
      <motion.div key={iso(selected)} variants={fadeVariants} initial="hidden" animate="show" className="flex flex-col gap-3">
        <DayPanel det={det} />
        <Panel title="Hỏi AI theo tuổi của bạn">
          {!p && (
            <div className="mb-3">
              <ProfileForm value={form} onChange={setForm} />
            </div>
          )}
          {p && <p className="mb-2 text-xs text-stone-400">Tuổi {p.canChi} (Chi {CHI[p.chi]}), mệnh {p.menh.name}.</p>}
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-xs text-stone-400">
              Việc định làm
              <select value={act} onChange={(e) => setAct(e.target.value)} className={INPUT}>
                <option value="">Xem chung</option>
                {ACTIVITIES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
              </select>
            </label>
            <label className="flex min-w-[160px] flex-1 flex-col gap-1 text-xs text-stone-400">
              Câu hỏi thêm (không bắt buộc)
              <input value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={200} placeholder="VD: Đi phỏng vấn giờ nào tốt?" className={INPUT} />
            </label>
          </div>
          <div className="mt-3">
            <AiActions k={k} onRun={ask} label="AI xem ngày này" againLabel="Hỏi lại AI" testId="ngaytot-ai" />
          </div>
        </Panel>
        <AiStatus k={k} onRetry={ask} loadingText="AI đang xem ngày…" />
        {k.ai.status === "done" && k.ai.data && <DayAi data={k.ai.data} />}
        {/* Do nhu cau bao cao ca nhan hoa (Monetization buoc 3) */}
        <WaitlistCta source="ngaytot-report" title="Báo cáo chuyên sâu cá nhân hóa" cta="Giữ chỗ"
          desc="Chọn ngày, giờ theo tuổi của bạn cho việc lớn (cưới hỏi, khai trương, động thổ…). Sắp ra mắt."
          disclaimer="Báo cáo chỉ mang tính tham khảo, giải trí – không thay cho tư vấn chuyên môn và không cam kết bất kỳ kết quả nào.">
          Báo cáo dựa trên lịch vạn sự truyền thống (trực, sao, hoàng đạo, tuổi xung/hợp) – là văn hóa dân gian để tham khảo. Hiện <b className="text-stone-100">xem ngày vẫn miễn phí</b>; báo cáo chưa mở bán – giá sẽ báo trước qua email.
        </WaitlistCta>
        <DonateCta from="ngaytot" />
      </motion.div>
    </div>
  );
}
