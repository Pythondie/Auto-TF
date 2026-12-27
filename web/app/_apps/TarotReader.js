"use client";

// Tarot: trai bai (12 kieu), ban tay lat bai (TarotStage), giai nghia tung la, AI luan giai (/api/tarot), lich su 20 lan,
// "La bai hom nay" (1 la / ngay / may - giu thoi quen quay lai) + nut "Bao cao noi dung AI" (chinh sach Google Play).
// Dung chung: tab Tarot cua cua so Huyen hoc + trang /tarot (= app "Tarot Oi", kenh ?ch=tarot - lib/store-channel.js).
// Rut bai tinh tren trinh duyet (lib/tarot, crypto.getRandomValues); chi khi bam "Luan giai bang AI" moi gui cau hoi + cac la.
import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Check, Flag, History, Loader2, RotateCcw, Shuffle, Sparkles, Trash2, UserCheck, WandSparkles } from "lucide-react";
import { CARD_BACK, DECK, SPREADS, cryptoInt, draw, explain, findCard, summarize } from "@/lib/tarot";
import { REPORT_REASONS } from "@/lib/ai-report";
import { TAROT_VALUE } from "@/lib/store-channel";
import { useStoredState } from "../_lib/storage";
import { useChannel } from "../_lib/channel";
import { api } from "../_lib/api";
import { fadeVariants } from "../_components/motion";
import Button, { buttonClass } from "../_ui/Button";
import TarotStage from "./TarotStage";
import { Panel } from "./huyen-ui";
import ShareStory from "./ShareStory";
import WaitlistCta from "../_components/WaitlistCta";
import DonateCta from "../_components/DonateCta";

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
          <h3 className="text-base text-amber-100">
            {item.card.name} <span className="text-xs italic text-stone-500">{item.card.en}</span>
            {item.reversed && <span className="ml-1.5 text-xs text-red-300">(ngược)</span>}
          </h3>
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
  const [hidden, setHidden] = useState(false);
  if (hidden) {
    return <p role="status" className="rounded-2xl border border-white/[0.08] px-4 py-3 text-sm text-stone-400">Đã ẩn nội dung AI này và gửi báo cáo. Cảm ơn bạn!</p>;
  }
  const excerpt = [data.summary, data.answer, ...(data.cards || []).map((c) => c.text)].filter(Boolean).join(" ").slice(0, 600);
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
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5">
        <p className="text-[11px] text-stone-500">Nội dung do AI tạo – chỉ để tham khảo, giải trí.</p>
        <AiReport source="tarot" excerpt={excerpt} onSent={() => setHidden(true)} />
      </div>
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

/** Noi dung anh story 9:16 cua 1 lan trai bai (co AI thi dung loi AI, khong thi tu khoa tung la). */
function tarotStory(reading, ai, notes) {
  const blocks = ai
    ? [{ title: "Thông điệp", text: ai.summary, maxLines: 5 }, { title: "Trả lời", text: ai.answer, maxLines: 6 }, { title: "Lời khuyên", text: (ai.advice || []).join(" · "), maxLines: 3 }]
    : [
      { title: "Các lá", text: reading.cards.map((c) => `${c.position}: ${c.card.name}${c.reversed ? " (ngược)" : ""} – ${(c.reversed ? c.card.keywords.rev : c.card.keywords.up).slice(0, 2).join(", ")}`).join(". "), maxLines: 7 },
      { title: "Tổng quan", text: notes.join(" "), maxLines: 5 },
    ];
  return {
    kicker: `Tarot · ${SPREADS[reading.spread]?.label || ""}`,
    question: reading.question,
    cards: reading.cards.map((c) => ({ img: c.card.img, name: c.card.name, reversed: c.reversed, position: c.position })),
    blocks,
    seed: reading.at,
  };
}

const SPREAD_GROUPS = [...new Set(Object.values(SPREADS).map((s) => s.group))];

/** Bo chon kieu trai: chip theo nhom, kem so la. */
function SpreadPicker({ value, onChange }) {
  return (
    <div role="radiogroup" aria-label="Kiểu trải bài" className="mt-1.5 flex flex-col gap-2">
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

export default function Tarot({ daily = true }) {
  const inApp = useChannel() === TAROT_VALUE; // app "Tarot Oi": khong co tai khoan -> khong dua link /tai-khoan
  const [spread, setSpread] = useStoredState("huyenhoc.spread", "three");
  const [question, setQuestion] = useState("");
  const [reading, setReading] = useState(null);
  const [flipped, setFlipped] = useState([]);
  const [pending, setPending] = useState([]); // hang doi la cho "ban tay" lat
  const [history, setHistory] = useStoredState("huyenhoc.tarotHistory", []);
  const [showHistory, setShowHistory] = useState(false);
  const [ai, setAi] = useState({ status: "idle", data: null, error: "" });
  const [humor, setHumor] = useStoredState("huyenhoc.humor", true);
  // Luot AI hom nay: { unlimited } (thanh vien da duyet / admin) | { limit, remaining } (khach / thanh vien: 3 luot / ngay)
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
      {daily && <DailyCard />}
      <Panel>
        {/* Luong rut bai DUY NHAT (P0-5): 1. cau hoi -> 2. kieu trai -> 3. "Xào & rút bài" (cham bo bai = cung hanh dong) */}
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex min-w-[180px] flex-1 flex-col gap-1 text-xs text-stone-400">
            1 · Câu hỏi của bạn (không bắt buộc)
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && shuffleDraw()}
              maxLength={300}
              placeholder="VD: Công việc tháng tới của mình thế nào?"
              className="h-9 rounded-xl border border-white/[0.08] bg-black/30 px-3 text-sm text-stone-100 placeholder:text-stone-600 focus:border-accent-400/50 focus:outline-none"
            />
          </label>
          <Button variant="ghost" size="sm" icon={History} aria-label="Lịch sử rút bài" aria-pressed={showHistory} onClick={() => setShowHistory((s) => !s)} />
        </div>
        <p className="mt-3 text-xs text-stone-400">2 · Chọn kiểu trải</p>
        <SpreadPicker value={SPREADS[spread] ? spread : "three"} onChange={setSpread} />
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
          <Button variant="primary" icon={Shuffle} onClick={shuffleDraw} className="max-sm:w-full" data-testid="tarot-draw">
            3 · Xào & rút {SPREADS[spread]?.positions.length || 3} lá
          </Button>
          <span className="text-xs text-stone-500">hoặc chạm vào bộ bài bên dưới</span>
        </div>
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
          <TarotStage gentle={inApp} reading={reading} flipped={flipped} pending={pending} onDealt={onDealt} onFlip={onFlip} onDone={onFlipDone} onShuffle={shuffleDraw} />
          {reading && (
          <>
          <div className="flex flex-wrap justify-center gap-2">
            {exhausted && inApp ? (
              <span className={buttonClass({ variant: "ghost", size: "sm" })} role="status" data-testid="tarot-ai-out">
                <WandSparkles className="size-4" aria-hidden="true" /> Hết lượt AI hôm nay · mai quay lại nhé
              </span>
            ) : exhausted ? (
              <a href="/tai-khoan" className={buttonClass({ variant: "primary", size: "sm" })} data-testid="tarot-ai-account">
                <UserCheck className="size-4" aria-hidden="true" /> Hết lượt hôm nay · Đăng ký tài khoản
              </a>
            ) : (
              <Button size="sm" variant="primary" icon={WandSparkles} busy={ai.status === "loading"} onClick={askAi} data-testid="tarot-ai" data-store-hide="">
                {ai.status === "done" ? "Luận giải lại bằng AI" : "Luận giải bằng AI"}
                {limited && <span className="ml-1 tabular-nums opacity-70">· còn {quota.remaining}/{quota.limit}</span>}
              </Button>
            )}
            <button
              type="button"
              aria-pressed={humor}
              data-store-hide=""
              onClick={() => setHumor(!humor)}
              title="AI chèn từ lóng / meme đang hot của giới trẻ cho bớt căng"
              className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs transition-colors ${humor ? "border-pink-300/40 bg-pink-300/[0.08] text-pink-100" : "border-white/[0.08] text-stone-400 hover:text-stone-200"}`}
            >
              <span aria-hidden="true">{humor ? "😆" : "😐"}</span> Pha trò: {humor ? "Bật" : "Tắt"}
            </button>
            {allOpen && <ShareStory filename="tarot" spec={() => tarotStory(reading, ai.data, notes)} />}
            <Button size="sm" variant="ghost" icon={RotateCcw} onClick={reset}>Trải lại</Button>
          </div>

          {ai.status === "loading" && <AiSkeleton />}
          {ai.status === "error" && (
            <div role="alert" className="rounded-2xl border border-blood-500/30 bg-blood-500/[0.06] px-4 py-3 text-sm text-red-200">
              {ai.error}
              {ai.code === "quota_exceeded" && inApp ? null : ai.code === "quota_exceeded" ? (
                <a href="/tai-khoan" className={buttonClass({ variant: "ghost", size: "sm", className: "ml-2" })}>
                  <UserCheck className="size-4" aria-hidden="true" /> Tài khoản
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
          {/* Do nhu cau bao cao chuyen sau (Monetization buoc 3): chi hien khi da lat het bai - luc nguoi dung quan tam nhat */}
          {allOpen && (
            <>
              <WaitlistCta source="tarot-report" title="Báo cáo chuyên sâu cá nhân hóa" cta="Giữ chỗ"
                desc="Phân tích dài theo câu hỏi & bối cảnh riêng của bạn, kèm gợi ý hành động. Sắp ra mắt."
                disclaimer="Báo cáo chỉ mang tính tham khảo, giải trí – không thay cho tư vấn chuyên môn và không cam kết bất kỳ kết quả nào.">
                Báo cáo sẽ đọc kỹ từng lá theo vị trí trong trải bài và câu hỏi của bạn. Hiện <b className="text-stone-100">rút bài + giải nghĩa vẫn miễn phí</b>; báo cáo chuyên sâu chưa mở bán – giá sẽ báo trước qua email.
              </WaitlistCta>
              <DonateCta from="tarot" />
            </>
          )}
          </>
          )}
        </>
      )}
    </div>
  );
}


/** Ngay theo gio Viet Nam "YYYY-MM-DD" (doi la luc 00:00 gio VN, khong phu thuoc mui gio may). */
function vnDay(d = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(d);
}

function prevDay(day) {
  const t = new Date(`${day}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() - 1);
  return t.toISOString().slice(0, 10);
}

/** "La bai hom nay": 1 la / ngay / may (luu localStorage), chuoi ngay lien tiep. Khong gui gi len may chu. */
export function DailyCard() {
  const [daily, setDaily] = useStoredState("huyenhoc.daily", null);
  const today = vnDay();
  const drawn = daily && daily.date === today ? findCard(daily.id) : null;
  const pick = () => {
    if (drawn) return;
    const card = DECK[cryptoInt(DECK.length)];
    const streak = daily?.date === prevDay(today) ? Math.min(9999, (Number(daily.streak) || 1) + 1) : 1;
    setDaily({ date: today, id: card.id, reversed: cryptoInt(1000) < 250, streak });
  };
  const d = drawn ? explain({ card: drawn, reversed: !!daily.reversed, position: "Thông điệp" }) : null;
  return (
    <section aria-labelledby="la-hom-nay-h" data-testid="tarot-daily" className="rounded-2xl border border-amber-300/20 bg-[radial-gradient(circle_at_0%_0%,rgba(251,191,36,0.08),transparent_60%)] p-4">
      <h2 id="la-hom-nay-h" className="flex items-center gap-1.5 text-sm font-medium text-amber-100">
        <Sparkles className="size-4" aria-hidden="true" /> Lá bài của bạn hôm nay
        {drawn && daily.streak >= 2 && <span className="ml-auto text-xs font-normal text-amber-200/80" data-testid="tarot-streak">🔥 {daily.streak} ngày liên tiếp</span>}
      </h2>
      <div className="mt-3 flex items-start gap-4">
        <button
          type="button"
          onClick={pick}
          disabled={!!drawn}
          aria-label={drawn ? `Lá hôm nay: ${drawn.name}${daily.reversed ? " (ngược)" : ""}` : "Lật lá bài hôm nay"}
          className="aspect-[7/12] w-20 shrink-0 overflow-hidden rounded-lg bg-black ring-1 ring-amber-300/50 shadow-[0_0_18px_-4px_rgba(251,191,36,0.55)] transition-transform enabled:hover:-translate-y-0.5 disabled:cursor-default"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- webp tinh da toi uu */}
          <img src={drawn ? drawn.img : CARD_BACK} alt="" decoding="async" className={`h-full w-full object-cover ${drawn && daily.reversed ? "rotate-180" : ""}`} />
        </button>
        {drawn ? (
          <motion.div key={daily.date} variants={fadeVariants} initial="hidden" animate="show" className="min-w-0 flex-1">
            <p className="text-base text-amber-100">{d.title}</p>
            <p className="mt-1 text-xs text-stone-400">{d.keywords.join(" · ")}</p>
            <p className="mt-2 text-sm leading-relaxed text-stone-300">{d.meaning}</p>
            {d.advice && <p className="mt-1.5 text-sm leading-relaxed text-stone-300"><span className="text-stone-500">Lời khuyên: </span>{d.advice}</p>}
            <p className="mt-2 text-[11px] text-stone-500">Mỗi ngày 1 lá · quay lại ngày mai để nhận thông điệp mới.</p>
          </motion.div>
        ) : (
          <div className="min-w-0 flex-1">
            {/* Khong con nut CTA rieng (trung voi "Xào & rút bài" - P0-5): cham vao la de lat, moi ngay 1 lan */}
            <p className="text-sm leading-relaxed text-stone-300">Hít một hơi thật sâu, nghĩ về ngày hôm nay của bạn rồi chạm vào lá bài để lật.</p>
            <button type="button" onClick={pick} data-testid="tarot-daily-draw"
              className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-1 text-sm text-amber-200 underline-offset-4 hover:text-amber-100 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
              <Sparkles className="size-4" aria-hidden="true" /> Lật lá hôm nay
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

/** Nut "Bao cao noi dung AI" (Google Play bat buoc voi app co noi dung AI): chon ly do -> gui admin -> an noi dung. */
export function AiReport({ source, excerpt, onSent }) {
  const channel = useChannel();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [state, setState] = useState({ status: "idle", error: "" });
  const send = async () => {
    if (!reason || state.status === "sending") return;
    setState({ status: "sending", error: "" });
    try {
      await api("/api/tarot", { method: "POST", body: JSON.stringify({ kind: "report", reason, note: note.trim(), excerpt, source, channel: channel || "web" }) });
      setState({ status: "idle", error: "" });
      onSent?.();
    } catch (err) {
      setState({ status: "error", error: err.message || "Chưa gửi được – thử lại sau." });
    }
  };
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} data-testid="ai-report" className="inline-flex min-h-9 items-center gap-1 rounded-full px-2 text-[11px] text-stone-400 transition-colors hover:text-red-200">
        <Flag className="size-3.5" aria-hidden="true" /> Báo cáo nội dung
      </button>
    );
  }
  return (
    <div className="w-full rounded-xl border border-white/[0.08] bg-black/30 p-3" data-testid="ai-report-form">
      <fieldset>
        <legend className="text-xs text-stone-300">Nội dung AI này có vấn đề gì?</legend>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {Object.entries(REPORT_REASONS).map(([id, label]) => (
            <label key={id} className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs ${reason === id ? "border-red-300/50 bg-red-300/[0.08] text-red-100" : "border-white/[0.1] text-stone-300"}`}>
              <input type="radio" name="ai-report-reason" value={id} checked={reason === id} onChange={() => setReason(id)} className="sr-only" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="mt-2 flex flex-col gap-1 text-xs text-stone-400">
        Ghi chú thêm (không bắt buộc)
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className="h-9 rounded-xl border border-white/[0.08] bg-black/30 px-3 text-sm text-stone-100 focus:border-accent-400/50 focus:outline-none" />
      </label>
      {state.status === "error" && <p role="alert" className="mt-2 text-xs text-red-200">{state.error}</p>}
      <div className="mt-2 flex gap-2">
        <Button size="sm" variant="primary" icon={Flag} busy={state.status === "sending"} disabled={!reason} onClick={send} data-testid="ai-report-send">Gửi báo cáo</Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Hủy</Button>
      </div>
    </div>
  );
}
