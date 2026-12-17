"use client";

// Chat AI: tro chuyen nhieu luot, chon model mien phi (Tokns: GPT-6 Luna · Claude Haiku 5.5 · DeepSeek V4.1 Flash ·
// GLM 5.3 Flash) hoac "Tu dong". Goi /api/tarot { kind: "chat", messages, model } (luot rieng 15 / ngay cho khach).
// Cuoc tro chuyen CHI luu tren may (localStorage, toi da 40 tin) - may chu khong luu; moi lan gui kem lich su gan nhat.
import { useEffect, useRef, useState } from "react";
import { Bot, Copy, NotebookPen, SendHorizontal, Trash2, UserRound } from "lucide-react";
import { api } from "../_lib/api";
import { useStoredState } from "../_lib/storage";
import Button from "../_ui/Button";
import { toast } from "../_ui/toast";
import { AiStatus, Segmented, TEXTAREA } from "./huyen-ui";

const DEFAULT_MODELS = [{ id: "auto", label: "Tự động" }];
const MAX_KEEP = 40;
const MAX_INPUT = 4000;
const SEND_TURNS = 16; // so tin gan nhat gui kem (server cung cat lai)
const SUGGESTIONS = [
  "Giải thích lãi kép bằng ví dụ dễ hiểu",
  "Lên thực đơn ăn sạch 3 ngày cho người bận rộn",
  "Viết email xin nghỉ phép 2 ngày thật lịch sự",
  "So sánh học lập trình Python và JavaScript cho người mới",
];

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success("Đã sao chép");
  } catch {
    toast.error("Không sao chép được");
  }
}

function Bubble({ m, onNote }) {
  const mine = m.role === "user";
  return (
    <li className={`flex gap-2 ${mine ? "flex-row-reverse" : ""}`}>
      <span className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-full ${mine ? "bg-white/[0.08] text-stone-300" : "bg-violet-400/15 text-violet-200"}`} aria-hidden="true">
        {mine ? <UserRound className="size-4" /> : <Bot className="size-4" />}
      </span>
      <div className={`min-w-0 max-w-[85%] rounded-2xl px-3 py-2 ${mine ? "bg-white/[0.07] text-stone-100" : "border border-violet-300/15 bg-violet-400/[0.05] text-stone-200"}`}>
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{m.content}</p>
        {!mine && (
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1">
            {m.model && <span className="text-[11px] text-stone-500">{m.model}</span>}
            <span className="ml-auto flex gap-1">
              <Button size="sm" variant="ghost" icon={Copy} onClick={() => copy(m.content)} aria-label="Sao chép câu trả lời">Chép</Button>
              <Button size="sm" variant="ghost" icon={NotebookPen} onClick={() => onNote(m.content)} aria-label="Lưu vào Ghi chú">Ghi chú</Button>
            </span>
          </div>
        )}
      </div>
    </li>
  );
}

export default function ChatAI() {
  const [msgs, setMsgs] = useStoredState("chatai.messages", []);
  const [model, setModel] = useStoredState("chatai.model", "auto");
  const [, setNotes] = useStoredState("notes.items", []);
  const [input, setInput] = useState("");
  const [models, setModels] = useState(DEFAULT_MODELS);
  const [quota, setQuota] = useState(null);
  const [off, setOff] = useState(false);
  const [state, setState] = useState({ status: "idle", error: "" });
  const listRef = useRef(null);
  const list = Array.isArray(msgs) ? msgs : [];

  useEffect(() => {
    let alive = true;
    api("/api/tarot?kind=chat").then((r) => {
      if (!alive) return;
      setQuota(r.quota || null);
      if (Array.isArray(r.models) && r.models.length) setModels(r.models.filter((x) => x && typeof x.id === "string" && typeof x.label === "string"));
      if (r.ai === false) setOff(true);
    }).catch(() => {});
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [list.length, state.status]);

  const current = models.some((x) => x.id === model) ? model : "auto";
  const limited = quota && !quota.unlimited && Number.isInteger(quota.remaining);
  const exhausted = limited && quota.remaining <= 0;
  const busy = state.status === "loading";

  const send = async (history) => {
    setState({ status: "loading", error: "" });
    try {
      const payload = history.slice(-SEND_TURNS).map(({ role, content }) => ({ role, content }));
      const res = await api("/api/tarot", { method: "POST", body: JSON.stringify({ kind: "chat", model: current, messages: payload }) });
      if (res.quota) setQuota(res.quota);
      const reply = { role: "assistant", content: String(res.reading?.text || ""), model: String(res.reading?.model || ""), at: Date.now() };
      setMsgs([...history, reply].slice(-MAX_KEEP));
      setState({ status: "idle", error: "" });
    } catch (err) {
      if (err.data?.quota) setQuota(err.data.quota);
      setState({ status: "error", error: err.message || "AI chưa trả lời được", code: err.code });
    }
  };

  const submit = (text = input) => {
    const t = text.trim().slice(0, MAX_INPUT);
    if (!t || busy || exhausted) return;
    const history = [...list, { role: "user", content: t, at: Date.now() }].slice(-MAX_KEEP);
    setMsgs(history);
    setInput("");
    send(history);
  };
  // Thu lai: gui lai lich su hien tai (tin cuoi la cua nguoi dung chua co tra loi)
  const retry = () => {
    if (list.length && list[list.length - 1].role === "user") send(list);
  };
  const clear = () => {
    setMsgs([]);
    setState({ status: "idle", error: "" });
  };
  const toNote = (body) => {
    const q = [...list].reverse().find((m) => m.role === "user")?.content || "Chat AI";
    setNotes((l) => [{ id: `n${Date.now().toString(36)}`, title: `Chat AI: ${q.slice(0, 40).replace(/\s+/g, " ")}`, body, pinned: false, updated: Date.now() }, ...(Array.isArray(l) ? l : [])]);
    toast.success("Đã lưu vào Ghi chú");
  };
  const onKey = (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-3 py-2">
        <Segmented label="Chọn model AI" value={current} onChange={setModel} options={models} />
        {list.length > 0 && <Button size="sm" variant="ghost" icon={Trash2} onClick={clear}>Cuộc mới</Button>}
      </div>

      <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-3" aria-live="polite">
        {list.length === 0 ? (
          <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-6 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-violet-400/15 text-violet-200"><Bot className="size-6" aria-hidden="true" /></span>
            <h2 className="text-base font-medium text-stone-100">Hỏi gì cũng được</h2>
            <p className="text-xs leading-relaxed text-stone-400">
              {off ? "Chat AI đang tạm tắt – quay lại sau nhé." : "Chọn model ở trên (Tự động = model nào rảnh trả lời trước). Cuộc trò chuyện chỉ lưu trên máy bạn, máy chủ không lưu."}
            </p>
            {!off && (
              <ul className="flex w-full flex-col gap-1.5">
                {SUGGESTIONS.map((s) => (
                  <li key={s}>
                    <button type="button" onClick={() => submit(s)} disabled={busy || exhausted} className="w-full rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2 text-left text-xs text-stone-300 transition-colors hover:border-violet-300/30 hover:text-stone-100 disabled:opacity-50">{s}</button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {list.map((m, i) => <Bubble key={`${m.at || 0}-${i}`} m={m} onNote={toNote} />)}
          </ul>
        )}
        <div className="mt-3">
          <AiStatus k={{ ai: state }} onRetry={retry} loadingText="AI đang trả lời…" />
        </div>
      </div>

      <form className="border-t border-white/[0.06] p-3" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value.slice(0, MAX_INPUT))}
          onKeyDown={onKey}
          rows={2}
          placeholder={off ? "Chat AI đang tạm tắt" : "Nhập tin nhắn… (Enter để gửi, Shift + Enter xuống dòng)"}
          aria-label="Tin nhắn"
          disabled={off}
          className={`${TEXTAREA} min-h-[56px]`}
        />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-stone-500">
            {limited ? `Còn ${quota.remaining}/${quota.limit} tin hôm nay` : "AI có thể sai – kiểm tra lại thông tin quan trọng."}
          </span>
          <span className="flex gap-2">
            {exhausted ? (
              <a href="/tai-khoan" className="text-sm text-stone-200 underline underline-offset-4">Hết lượt hôm nay · Đăng ký tài khoản</a>
            ) : (
              <Button type="submit" size="sm" variant="primary" icon={SendHorizontal} busy={busy} disabled={off || !input.trim()} data-testid="chatai-send">Gửi</Button>
            )}
          </span>
        </div>
      </form>
    </div>
  );
}
