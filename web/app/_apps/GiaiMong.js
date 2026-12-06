"use client";

// Giai mong: ke giac mo -> nghia bieu tuong hien ngay (tu dien ngoai tuyen lib/dream-dict) + AI giai chi tiet
// (dan gian + tam ly hoc). Khong co "con so" / so de. Luu vao Nhat ky.
import { useDeferredValue, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { DREAM_SYMBOLS, lookupDream } from "@/lib/dream-dict";
import { fadeVariants } from "../_components/motion";
import { useStoredState } from "../_lib/storage";
import ShareStory from "./ShareStory";
import { AiActions, AiBox, AiList, AiPara, AiStatus, Panel, Punchline, Segmented, TEXTAREA, journalEntry, JOURNAL_KEY, pushJournal, useAiKind } from "./huyen-ui";

const MOODS = [
  { id: "vui", label: "😊 Vui" },
  { id: "binh", label: "😶 Bình thường" },
  { id: "hoang", label: "😵 Hoang mang" },
  { id: "so", label: "😨 Sợ" },
  { id: "buon", label: "😢 Buồn" },
];
const IDEAS = ["Mơ thấy rắn quấn quanh người", "Mơ rụng răng", "Mơ bị ai đó đuổi theo", "Mơ thấy người yêu cũ", "Mơ đi thi mà quên bài", "Mơ bay lơ lửng trên trời"];

function DreamAi({ data }) {
  return (
    <AiBox title="AI giải mộng">
      <AiPara>{data.summary}</AiPara>
      {data.symbols?.length > 0 && (
        <div className="space-y-2">
          {data.symbols.map((s) => (
            <div key={s.name} className="rounded-xl bg-black/25 px-3 py-2">
              <div className="text-sm text-white">{s.name}</div>
              {s.folk && <p className="mt-0.5 text-xs text-stone-300"><span className="text-stone-500">Dân gian: </span>{s.folk}</p>}
              {s.psych && <p className="mt-0.5 text-xs text-stone-300"><span className="text-stone-500">Tâm lý: </span>{s.psych}</p>}
            </div>
          ))}
        </div>
      )}
      <AiPara label="Giấc mơ nói gì về bạn">{data.mood}</AiPara>
      <AiList label="Lời khuyên" items={data.advice} />
      <Punchline text={data.punchline} />
    </AiBox>
  );
}

export default function GiaiMong() {
  const [text, setText] = useStoredState("giaimong.draft", "");
  const [mood, setMood] = useState("binh");
  const deferred = useDeferredValue(text);
  const hits = useMemo(() => lookupDream(deferred), [deferred]);
  const k = useAiKind("dream");
  const [, setJournal] = useStoredState(JOURNAL_KEY, []);
  const ask = async () => {
    const t = text.trim();
    if (t.length < 8) return;
    const r = await k.run({ text: t, mood });
    if (r) setJournal((j) => pushJournal(j, journalEntry("dream", t.length > 70 ? `${t.slice(0, 70)}…` : t, r.summary, { mood })));
  };
  const story = () => ({
    kicker: "Giải mộng",
    question: text.trim().slice(0, 160),
    title: k.ai.data?.symbols?.map((s) => s.name).slice(0, 3).join(" · ") || hits.map((h) => h.name).slice(0, 3).join(" · ") || "Giấc mơ đêm qua",
    blocks: k.ai.data
      ? [{ title: "Thông điệp", text: k.ai.data.summary, maxLines: 6 }, { title: "Về bạn", text: k.ai.data.mood, maxLines: 5 }, { title: "Lời khuyên", text: (k.ai.data.advice || []).join(" · "), maxLines: 4 }]
      : hits.slice(0, 3).map((h) => ({ title: h.name, text: h.text, maxLines: 4 })),
    seed: text.length * 7919,
  });

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-3">
        <Panel title="Kể lại giấc mơ">
          <textarea
            value={text}
            onChange={(e) => { setText(e.target.value.slice(0, 800)); if (k.ai.status !== "idle") k.reset(); }}
            placeholder="Đêm qua mình mơ thấy…"
            aria-label="Nội dung giấc mơ"
            className={TEXTAREA}
            rows={5}
          />
          <div className="mt-1 flex flex-wrap gap-1.5">
            {!text && IDEAS.map((s) => (
              <button key={s} type="button" onClick={() => setText(s)} className="rounded-full border border-white/[0.08] px-2.5 py-1 text-xs text-stone-400 transition-colors hover:text-stone-100">{s}</button>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs text-stone-400">Khi tỉnh dậy bạn thấy</span>
            <Segmented label="Cảm xúc khi tỉnh dậy" value={mood} onChange={setMood} options={MOODS} />
          </div>
          <div className="mt-3">
            <AiActions k={k} onRun={ask} label="AI giải mộng" againLabel="Giải lại" disabled={text.trim().length < 8} testId="giaimong-ai">
              {(hits.length > 0 || k.ai.data) && <ShareStory filename="giai-mong" spec={story} />}
            </AiActions>
          </div>
        </Panel>
        <AiStatus k={k} onRetry={ask} loadingText="AI đang đọc giấc mơ của bạn…" />
        {k.ai.status === "done" && k.ai.data && <DreamAi data={k.ai.data} />}
      </div>

      <Panel title={hits.length ? "Biểu tượng trong giấc mơ" : "Từ điển giấc mơ"}>
        {hits.length > 0 ? (
          <motion.ul variants={fadeVariants} initial="hidden" animate="show" className="space-y-2">
            {hits.map((h) => (
              <li key={h.id} className="rounded-xl border border-white/[0.06] bg-black/20 px-3 py-2">
                <div className="text-sm text-white">{h.name}</div>
                <p className="mt-0.5 text-xs leading-relaxed text-stone-300">{h.text}</p>
              </li>
            ))}
          </motion.ul>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {DREAM_SYMBOLS.map((s) => (
              <button key={s.id} type="button" onClick={() => setText((t) => (t ? `${t} ${s.keys[0]}` : `Mơ thấy ${s.keys[0]}`))} className="rounded-full border border-white/[0.07] bg-white/[0.02] px-2.5 py-1 text-xs text-stone-300 transition-colors hover:bg-white/[0.07]">
                {s.name}
              </button>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
