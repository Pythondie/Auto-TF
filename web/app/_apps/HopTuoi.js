"use client";

// Hop tuoi doi lua (va ban be / lam an): 2 ngay sinh -> diem 10 theo 5 tieu chi (lib/hop-tuoi), cung hoang dao,
// nam cuoi dep (Kim Lau / Tam Tai) + AI luan vui. Tinh tren may; AI chi nhan can chi / menh / diem (khong ngay sinh).
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeftRight, HeartHandshake } from "lucide-react";
import { matchCouple, weddingYears } from "@/lib/hop-tuoi";
import { solarToLunar } from "@/lib/lunar";
import { fadeVariants } from "../_components/motion";
import { EmptyState } from "../_ui/States";
import Button from "../_ui/Button";
import { useStoredState } from "../_lib/storage";
import ShareStory from "./ShareStory";
import { AiActions, AiBox, AiList, AiPara, AiStatus, INPUT, Panel, Punchline, Segmented, journalEntry, JOURNAL_KEY, pushJournal, useAiKind } from "./huyen-ui";

const RELATIONS = [{ id: "doi", label: "Đôi lứa" }, { id: "ban", label: "Bạn bè" }, { id: "laman", label: "Làm ăn" }];
const PLACEHOLDER = {
  doi: "VD: Bọn mình hay cãi nhau vì chuyện tiền, làm sao để hợp hơn?",
  ban: "VD: Tụi mình có nên đi du lịch chung hay thuê nhà chung không?",
  laman: "VD: Có nên góp vốn mở quán cà phê với người này không?",
};
const FIX_LABEL = { doi: "Giữ lửa & hóa giải", ban: "Giữ tình bạn", laman: "Hóa giải khi hợp tác" };
// So diem kieu Viet: 2,5 thay vi 2.5.
const num = (n) => Number(n).toLocaleString("vi-VN", { maximumFractionDigits: 2 });

function PersonForm({ title, value, onChange }) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-white/[0.06] bg-black/20 p-3">
      <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-stone-500">{title}</div>
      <input value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value.slice(0, 30) })} placeholder="Tên / biệt danh" aria-label={`Tên ${title}`} className={INPUT} />
      <div className="flex flex-wrap items-center gap-2">
        <input type="date" min="1900-01-01" max="2100-12-31" value={value.birth} aria-label={`Ngày sinh ${title}`} onChange={(e) => onChange({ ...value, birth: e.target.value })} className={`${INPUT} flex-1`} />
        <Segmented label={`Giới tính ${title}`} value={value.gender} onChange={(gender) => onChange({ ...value, gender })} options={[{ id: "male", label: "Nam" }, { id: "female", label: "Nữ" }]} />
      </div>
    </div>
  );
}

function ScoreRing({ total, label }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative grid size-36 place-items-center">
      <svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="60" cy="60" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="8" />
        <motion.circle
          cx="60" cy="60" r={r} fill="none" stroke="white" strokeWidth="8" strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - total / 10) }}
          transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <div className="text-center">
        <div className="font-display text-4xl leading-none text-white tabular-nums">{num(total)}</div>
        <div className="mt-1 text-xs text-stone-400">/10 · {label}</div>
      </div>
    </div>
  );
}

function MatchAi({ data, relation }) {
  return (
    <AiBox title="AI luận hợp tuổi">
      <AiPara>{data.summary}</AiPara>
      <AiPara label="Tính cách">{data.traits}</AiPara>
      <AiList label="Điểm hợp" items={data.good} />
      <AiList label="Dễ va chạm" items={data.clash} tone="red" />
      <AiList label={FIX_LABEL[relation] || FIX_LABEL.doi} items={data.fix} />
      <AiPara label="Trả lời">{data.answer}</AiPara>
      <Punchline text={data.punchline} />
    </AiBox>
  );
}

export default function HopTuoi({ form }) {
  const [a, setA] = useStoredState("hoptuoi.a", { name: "", birth: "", gender: "male" });
  const [b, setB] = useStoredState("hoptuoi.b", { name: "", birth: "", gender: "female" });
  const [relation, setRelation] = useStoredState("hoptuoi.relation", "doi");
  const [question, setQuestion] = useState("");
  const k = useAiKind("match");
  const [, setJournal] = useStoredState(JOURNAL_KEY, []);
  const m = useMemo(() => matchCouple(a, b, relation), [a, b, relation]);
  const years = useMemo(() => {
    if (!m || relation !== "doi" || m.a.gender === m.b.gender) return null;
    const t = new Date();
    return weddingYears(m, solarToLunar(t.getDate(), t.getMonth() + 1, t.getFullYear()).year, 4);
  }, [m, relation]);
  const nameA = a.name || "Người A";
  const nameB = b.name || "Người B";

  const fillMine = () => form?.birth && setA({ ...a, birth: form.birth, gender: form.gender });
  const swap = () => { setA(b); setB(a); k.reset(); };
  const brief = (p, name) => ({ name, gender: p.gender, canChi: p.canChi, menh: p.menh.name, cung: p.baTrach.name, sign: p.sign.name });
  const ask = async () => {
    if (!m) return;
    const r = await k.run({ a: brief(m.a, a.name), b: brief(m.b, b.name), total: m.total, criteria: m.criteria.map(({ label, score, max, text }) => ({ label, score, max, text })), relation, question: question.trim() });
    if (r) setJournal((j) => pushJournal(j, journalEntry("match", `Hợp tuổi ${RELATIONS.find((x) => x.id === relation)?.label.toLowerCase()} ${nameA} & ${nameB} · ${num(m.total)}/10`, r.summary)));
  };
  const story = () => ({
    kicker: `Hợp tuổi · ${RELATIONS.find((x) => x.id === relation)?.label}`,
    title: `${nameA} & ${nameB}`,
    subtitle: `${m.a.canChi} (${m.a.menh.name}) – ${m.b.canChi} (${m.b.menh.name})`,
    blocks: [
      { title: `${num(m.total)}/10 · ${m.verdict.label}`, text: m.verdict.text, maxLines: 3 },
      { title: "Chi tiết", text: m.criteria.map((c) => `${c.label}: ${num(c.score)}/${num(c.max)}`).join(" · "), maxLines: 4 },
      ...(k.ai.data ? [{ title: "AI luận", text: k.ai.data.summary, maxLines: 6 }, { title: FIX_LABEL[relation] || FIX_LABEL.doi, text: (k.ai.data.fix || []).join(" · "), maxLines: 4 }] : [{ title: "Cung hoàng đạo", text: m.zodiac.text, maxLines: 3 }]),
    ],
    seed: m.total * 1000 + m.a.lunar.year + m.b.lunar.year,
  });

  return (
    <div className="flex flex-col gap-3">
      <Panel>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <Segmented label="Quan hệ" value={relation} onChange={(v) => { setRelation(v); k.reset(); }} options={RELATIONS} />
          <div className="flex gap-1">
            {form?.birth && <Button size="sm" variant="ghost" onClick={fillMine}>Dùng ngày sinh của tôi</Button>}
            <Button size="icon" variant="ghost" icon={ArrowLeftRight} aria-label="Đổi chỗ hai người" onClick={swap} />
          </div>
        </div>
        <div className="grid gap-2 md:grid-cols-2">
          <PersonForm title="Người thứ nhất" value={a} onChange={(v) => { setA(v); k.reset(); }} />
          <PersonForm title="Người thứ hai" value={b} onChange={(v) => { setB(v); k.reset(); }} />
        </div>
      </Panel>

      {!m ? (
        <Panel><EmptyState compact icon={HeartHandshake} title="Nhập ngày sinh hai người" /></Panel>
      ) : (
        <motion.div key={`${relation}${a.birth}${a.gender}${b.birth}${b.gender}`} variants={fadeVariants} initial="hidden" animate="show" className="flex flex-col gap-3">
          <div className="grid gap-3 md:grid-cols-[auto_minmax(0,1fr)]">
            <Panel className="flex flex-col items-center justify-center gap-2 text-center">
              <ScoreRing total={m.total} label={m.verdict.label} />
              <p className="max-w-[240px] text-sm text-stone-200">{m.verdict.text}</p>
              <div className="text-xs text-stone-400">{nameA}: {m.a.canChi} · {m.a.menh.name}<br />{nameB}: {m.b.canChi} · {m.b.menh.name}</div>
            </Panel>
            <Panel title={`${m.criteria.length} tiêu chí`}>
              <ul className="space-y-2.5">
                {m.criteria.map((c) => (
                  <li key={c.id}>
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="text-stone-200">{c.label}</span>
                      <span className="tabular-nums text-stone-400">{num(c.score)}/{num(c.max)}</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                      <motion.div className={`h-full rounded-full ${c.score / c.max >= 0.75 ? "bg-white" : c.score / c.max >= 0.5 ? "bg-white/60" : "bg-red-400/70"}`} initial={{ width: 0 }} animate={{ width: `${(c.score / c.max) * 100}%` }} transition={{ duration: 0.8 }} />
                    </div>
                    <p className="mt-1 text-xs text-stone-400">{c.text}</p>
                  </li>
                ))}
                <li className="border-t border-white/[0.05] pt-2 text-xs text-stone-400">
                  <span className="text-stone-200">Cung hoàng đạo:</span> {m.zodiac.text}.
                </li>
              </ul>
            </Panel>
          </div>

          {years && (
            <Panel title="Năm cưới đẹp">
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {years.map((y) => (
                  <div key={y.year} className={`rounded-xl border px-3 py-2 ${y.ok ? "border-white/30 bg-white/[0.06]" : "border-white/[0.05] bg-black/20"}`}>
                    <div className="flex items-baseline justify-between"><span className="font-display text-lg text-white">{y.year}</span><span className="text-xs text-stone-400">{y.canChi}</span></div>
                    <div className={`text-xs ${y.ok ? "text-stone-100" : "text-red-200/80"}`}>{y.ok ? "Nên cưới" : "Nên tránh"}</div>
                    <ul className="mt-1 space-y-0.5 text-[11px] text-stone-400">{y.notes.map((n) => <li key={n}>{n}</li>)}</ul>
                  </div>
                ))}
              </div>
            </Panel>
          )}

          <Panel title="Hỏi AI">
            <input value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={200} placeholder={PLACEHOLDER[relation]} aria-label="Câu hỏi cho AI" className={`${INPUT} w-full`} />
            <div className="mt-3">
              <AiActions k={k} onRun={ask} label="AI luận hợp tuổi" againLabel="Luận lại" testId="hoptuoi-ai">
                <ShareStory filename="hop-tuoi" spec={story} />
              </AiActions>
            </div>
          </Panel>
          <AiStatus k={k} onRetry={ask} loadingText="AI đang xem hai bạn có hợp nhau không…" />
          {k.ai.status === "done" && k.ai.data && <MatchAi data={k.ai.data} relation={relation} />}
        </motion.div>
      )}
    </div>
  );
}
