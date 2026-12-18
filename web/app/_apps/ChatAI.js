"use client";

// Chat AI: tro chuyen nhieu luot, chon model mien phi cua Tokns (danh sach do server tra ve - lib/tokns FREE_MODELS)
// hoac "Tu dong". Goi /api/tarot { kind: "chat", messages, model, attachments? } (luot rieng 15 / ngay cho khach).
// Dinh kem (chat-attach.js): anh (nen JPEG ngay tren may), PDF, tep chu - chi gui cung tin nhan hien tai; anh / PDF do
// Gemini doc. Bam nut kep giay, dan anh (Ctrl + V) hoac keo tha tep vao khung chat.
// Cuoc tro chuyen CHI luu tren may (localStorage, toi da 40 tin; chi luu TEN tep, khong luu noi dung tep) - may chu khong luu.
import { useEffect, useRef, useState } from "react";
import { Bot, Copy, FileText, ImageIcon, NotebookPen, Paperclip, SendHorizontal, Trash2, UserRound, X } from "lucide-react";
import { api } from "../_lib/api";
import { useStoredState } from "../_lib/storage";
import Button from "../_ui/Button";
import { toast } from "../_ui/toast";
import { AiStatus, Segmented, TEXTAREA } from "./huyen-ui";
import { ACCEPT, MAX_IMAGES, MAX_TEXT_TOTAL, MAX_TEXTS, readAttachment, toPayload } from "./chat-attach";

const DEFAULT_MODELS = [{ id: "auto", label: "Tự động" }];
const MAX_KEEP = 40;
const MAX_INPUT = 4000;
const SEND_TURNS = 16; // so tin gan nhat gui kem (server cung cat lai)
const MAX_ATTACH_CHARS = 3_100_000; // tong base64 anh + PDF (server chan 3,2 trieu)
const DEFAULT_ASK = "Hãy xem tệp đính kèm và cho tôi biết nội dung chính.";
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

const sizeOf = (list) => list.reduce((n, a) => n + (a.data?.length || 0), 0);
/** Tin cu co tep: gui kem ghi chu ten tep (khong gui lai noi dung) de AI biet ngu canh. */
const historyText = (m) => (m.files?.length ? `${m.content}\n[Đã đính kèm: ${m.files.map((f) => f.name).join(", ")}]` : m.content);

/** Anh xem truoc (data URL vua nen tren may) - nen CSS thay <img> (khong qua toi uu anh cua Next). */
const Thumb = ({ src, label = "", className = "" }) => (
  <span
    role={label ? "img" : undefined}
    aria-label={label || undefined}
    aria-hidden={label ? undefined : "true"}
    className={`block shrink-0 bg-center bg-no-repeat ${className}`}
    style={{ backgroundImage: `url("${src}")` }}
  />
);

function FileChip({ f, onRemove }) {
  const Icon = f.kind === "image" ? ImageIcon : FileText;
  return (
    <span className="inline-flex max-w-[220px] items-center gap-1.5 rounded-lg border border-white/[0.08] bg-black/30 py-1 pl-1 pr-2 text-[11px] text-stone-300">
      {f.preview ? <Thumb src={f.preview} className="size-7 rounded bg-cover" /> : <Icon className="size-4 shrink-0 text-stone-400" aria-hidden="true" />}
      <span className="truncate">{f.name}</span>
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label={`Bỏ ${f.name}`} className="grid size-5 shrink-0 place-items-center rounded text-stone-500 hover:bg-white/10 hover:text-stone-100">
          <X className="size-3.5" aria-hidden="true" />
        </button>
      )}
    </span>
  );
}

function Bubble({ m, previews, onNote }) {
  const mine = m.role === "user";
  const shots = previews?.[m.at] || [];
  return (
    <li className={`flex gap-2 ${mine ? "flex-row-reverse" : ""}`}>
      <span className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-full ${mine ? "bg-white/[0.08] text-stone-300" : "bg-violet-400/15 text-violet-200"}`} aria-hidden="true">
        {mine ? <UserRound className="size-4" /> : <Bot className="size-4" />}
      </span>
      <div className={`min-w-0 max-w-[85%] rounded-2xl px-3 py-2 ${mine ? "bg-white/[0.07] text-stone-100" : "border border-violet-300/15 bg-violet-400/[0.05] text-stone-200"}`}>
        {shots.length > 0 && (
          <div className="mb-1.5 flex flex-wrap gap-1.5">
            {shots.map((src, i) => <Thumb key={i} src={src} label={`Ảnh đính kèm ${i + 1}`} className="size-32 rounded-lg bg-black/30 bg-contain sm:size-40" />)}
          </div>
        )}
        {mine && m.files?.length > 0 && (
          <div className="mb-1.5 flex flex-wrap gap-1">
            {m.files.filter((f) => !(f.kind === "image" && shots.length)).map((f, i) => <FileChip key={i} f={f} />)}
          </div>
        )}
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
  const [attach, setAttach] = useState([]); // dinh kem dang soan
  const [reading, setReading] = useState(false); // dang xu ly tep
  const [previews, setPreviews] = useState({}); // at -> [data URL] (chi trong phien, khong luu)
  const [dragOver, setDragOver] = useState(false);
  const [models, setModels] = useState(DEFAULT_MODELS);
  const [quota, setQuota] = useState(null);
  const [off, setOff] = useState(false);
  const [state, setState] = useState({ status: "idle", error: "" });
  const listRef = useRef(null);
  const fileRef = useRef(null);
  const lastAttach = useRef(null); // dinh kem cua lan gui gan nhat (de "Thu lai")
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
  const visual = attach.some((a) => a.kind !== "text");

  /** Them tep (chon / dan / keo tha): kiem tra so luong + dung luong, nen anh. */
  const addFiles = async (files) => {
    const incoming = Array.from(files || []);
    if (!incoming.length || off || reading) return; // dang doc lo truoc -> bo qua (tranh ghi de danh sach)
    setReading(true);
    let next = attach;
    for (const file of incoming) {
      try {
        const kind = String(file.type).startsWith("image/") ? "image" : /pdf$/i.test(file.type) || /\.pdf$/i.test(file.name) ? "pdf" : "text";
        if (kind === "image" && next.filter((a) => a.kind === "image").length >= MAX_IMAGES) throw new Error(`Tối đa ${MAX_IMAGES} ảnh mỗi tin nhắn`);
        if (kind === "pdf" && next.some((a) => a.kind === "pdf")) throw new Error("Mỗi tin nhắn chỉ kèm 1 PDF");
        if (kind === "text" && next.filter((a) => a.kind === "text").length >= MAX_TEXTS) throw new Error(`Tối đa ${MAX_TEXTS} tệp chữ mỗi tin nhắn`);
        let a = await readAttachment(file);
        if (a.kind === "text") {
          // Server gioi han TONG cac tep chu 30.000 ky tu -> cat tep moi theo phan con lai
          const room = MAX_TEXT_TOTAL - next.reduce((n, x) => n + (x.kind === "text" ? x.text.length : 0), 0);
          if (room < 200) throw new Error(`Đã đủ ${MAX_TEXT_TOTAL.toLocaleString("vi-VN")} ký tự tệp chữ cho tin nhắn này`);
          if (a.text.length > room) a = { ...a, text: a.text.slice(0, room), cut: true };
        }
        if (sizeOf([...next, a]) > MAX_ATTACH_CHARS) throw new Error("Tổng dung lượng đính kèm quá lớn – bớt ảnh hoặc dùng PDF nhỏ hơn");
        if (a.cut) toast.info(`"${a.name}" dài – chỉ gửi ${a.text.length.toLocaleString("vi-VN")} ký tự đầu`);
        next = [...next, { ...a, id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}` }];
      } catch (err) {
        toast.error(err.message || "Không đọc được tệp");
      }
    }
    setAttach(next);
    setReading(false);
  };

  const send = async (history, files) => {
    lastAttach.current = files;
    setState({ status: "loading", error: "" });
    try {
      const payload = history.slice(-SEND_TURNS).map((m, i, arr) => ({ role: m.role, content: i === arr.length - 1 ? m.content : historyText(m) }));
      const body = { kind: "chat", model: current, messages: payload, ...(files?.length ? { attachments: toPayload(files) } : {}) };
      const res = await api("/api/tarot", { method: "POST", body: JSON.stringify(body) });
      if (res.quota) setQuota(res.quota);
      const reply = { role: "assistant", content: String(res.reading?.text || ""), model: String(res.reading?.model || ""), at: Date.now() };
      setMsgs([...history, reply].slice(-MAX_KEEP));
      setState({ status: "idle", error: "" });
    } catch (err) {
      if (err.data?.quota) setQuota(err.data.quota);
      setState({ status: "error", error: err.status === 413 ? "Tệp đính kèm quá lớn – thử ảnh nhỏ hơn hoặc ít ảnh hơn." : err.message || "AI chưa trả lời được", code: err.code });
    }
  };

  const submit = (text = input) => {
    const files = attach;
    const t = (text.trim() || (files.length ? DEFAULT_ASK : "")).slice(0, MAX_INPUT);
    if (!t || busy || exhausted || reading) return;
    const at = Date.now();
    const userMsg = { role: "user", content: t, at, ...(files.length ? { files: files.map(({ kind, name }) => ({ kind, name })) } : {}) };
    const shots = files.filter((a) => a.preview).map((a) => a.preview);
    if (shots.length) setPreviews((p) => ({ ...p, [at]: shots }));
    const history = [...list, userMsg].slice(-MAX_KEEP);
    setMsgs(history);
    setInput("");
    setAttach([]);
    send(history, files);
  };
  // Thu lai: gui lai lich su hien tai (tin cuoi la cua nguoi dung chua co tra loi) + dinh kem cua lan do
  const retry = () => {
    if (list.length && list[list.length - 1].role === "user") send(list, lastAttach.current || []);
  };
  const clear = () => {
    setMsgs([]);
    setPreviews({});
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
  const onPaste = (e) => {
    const files = Array.from(e.clipboardData?.files || []);
    if (files.length) {
      e.preventDefault();
      addFiles(files);
    }
  };
  const onDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    addFiles(e.dataTransfer?.files);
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
              {off ? "Chat AI đang tạm tắt – quay lại sau nhé." : "Chọn model ở trên (Tự động = model nào rảnh trả lời trước). Gửi kèm ảnh, PDF hoặc tệp chữ bằng nút kẹp giấy, dán ảnh hoặc kéo thả. Cuộc trò chuyện chỉ lưu trên máy bạn, máy chủ không lưu."}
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
            {list.map((m, i) => <Bubble key={`${m.at || 0}-${i}`} m={m} previews={previews} onNote={toNote} />)}
          </ul>
        )}
        <div className="mt-3">
          <AiStatus k={{ ai: state }} onRetry={retry} loadingText={lastAttach.current?.some((a) => a.kind !== "text") ? "AI đang xem tệp…" : "AI đang trả lời…"} />
        </div>
      </div>

      <form
        className={`border-t p-3 transition-colors ${dragOver ? "border-violet-300/50 bg-violet-400/[0.06]" : "border-white/[0.06]"}`}
        onSubmit={(e) => { e.preventDefault(); submit(); }}
        onDragOver={(e) => { e.preventDefault(); if (!dragOver) setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
      >
        {attach.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5" data-testid="chatai-attachments">
            {attach.map((a) => <FileChip key={a.id} f={a} onRemove={() => setAttach((l) => l.filter((x) => x.id !== a.id))} />)}
          </div>
        )}
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value.slice(0, MAX_INPUT))}
          onKeyDown={onKey}
          onPaste={onPaste}
          rows={2}
          placeholder={off ? "Chat AI đang tạm tắt" : dragOver ? "Thả tệp vào đây…" : "Nhập tin nhắn… (Enter để gửi, Shift + Enter xuống dòng)"}
          aria-label="Tin nhắn"
          disabled={off}
          className={`${TEXTAREA} min-h-[56px]`}
        />
        <input ref={fileRef} type="file" multiple accept={ACCEPT} className="hidden" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-2">
            <Button size="sm" variant="ghost" icon={Paperclip} busy={reading} disabled={off || busy} onClick={() => fileRef.current?.click()} aria-label="Đính kèm ảnh hoặc tệp" data-testid="chatai-attach">Tệp</Button>
            <span className="text-[11px] text-stone-500">
              {visual ? "Ảnh / PDF do Gemini đọc" : limited ? `Còn ${quota.remaining}/${quota.limit} tin hôm nay` : "AI có thể sai – kiểm tra lại thông tin quan trọng."}
            </span>
          </span>
          <span className="flex gap-2">
            {exhausted ? (
              <a href="/tai-khoan" className="text-sm text-stone-200 underline underline-offset-4">Hết lượt hôm nay · Đăng ký tài khoản</a>
            ) : (
              <Button type="submit" size="sm" variant="primary" icon={SendHorizontal} busy={busy} disabled={off || reading || (!input.trim() && !attach.length)} data-testid="chatai-send">Gửi</Button>
            )}
          </span>
        </div>
      </form>
    </div>
  );
}
