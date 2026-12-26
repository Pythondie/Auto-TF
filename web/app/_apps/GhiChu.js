"use client";

// Ghi chu & Viec can lam. Danh sach viec DUNG CHUNG voi Pomodoro (khoa pomodoro.tasks: { id, text, est, spent, done }
// + them due / priority / noteId) -> them / xong viec o day hien ngay ben Pomodoro va nguoc lai; bam "Tập trung"
// dat viec dang lam roi mo Pomodoro. Ghi chu: ghim, tim kiem, tach dong "- ..." thanh viec, AI tom tat / sua chinh ta.
import { useEffect, useMemo, useState } from "react";
import { CalendarClock, Check, CheckSquare, Flag, ListPlus, NotebookPen, Pin, Plus, Search, Sparkles, Timer, Trash2, WandSparkles } from "lucide-react";
import { useStoredState } from "../_lib/storage";
import { linesToTasks } from "@/lib/todo-text";
import { api } from "../_lib/api";
import { useDesktop } from "../_desktop/DesktopContext";
import Button from "../_ui/Button";
import { EmptyState } from "../_ui/States";
import { toast } from "../_ui/toast";
import { INPUT, Panel, Segmented, TEXTAREA } from "./huyen-ui";

const TABS = [{ id: "todo", label: "Việc cần làm", icon: CheckSquare }, { id: "note", label: "Ghi chú", icon: NotebookPen }];
const PRIORITY = { 0: "Thường", 1: "Quan trọng", 2: "Gấp" };
const newId = (p) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const todayIso = () => new Date().toLocaleDateString("sv-SE");
const asList = (v) => (Array.isArray(v) ? v : []);

function dueLabel(due) {
  if (!due) return null;
  const t = todayIso();
  if (due < t) return { text: `Quá hạn ${due.slice(8, 10)}/${due.slice(5, 7)}`, tone: "text-red-300" };
  if (due === t) return { text: "Hôm nay", tone: "text-white" };
  return { text: `${due.slice(8, 10)}/${due.slice(5, 7)}`, tone: "text-stone-400" };
}

function Todos({ notes }) {
  const [tasks, setTasks] = useStoredState("pomodoro.tasks", []);
  const [, setActive] = useStoredState("pomodoro.activeTask", null);
  const { openApp } = useDesktop();
  const [draft, setDraft] = useState("");
  const [due, setDue] = useState("");
  const [prio, setPrio] = useState(0);
  const [view, setView] = useState("open");
  const list = useMemo(() => asList(tasks), [tasks]);
  const add = (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setTasks([...list, { id: newId("t"), text: text.slice(0, 120), est: 1, spent: 0, done: false, due: due || undefined, priority: prio || undefined, created: Date.now() }]);
    setDraft("");
    setDue("");
    setPrio(0);
  };
  const patch = (id, p) => setTasks(list.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const remove = (id) => setTasks(list.filter((x) => x.id !== id));
  const focus = (t) => {
    setActive(t.id);
    openApp("pomodoro");
    toast.success("Đã chọn việc để tập trung", { description: t.text });
  };
  const shown = useMemo(() => {
    const l = list.filter((t) => (view === "open" ? !t.done : view === "done" ? t.done : true));
    return l.sort((a, b) => (a.done - b.done) || ((b.priority || 0) - (a.priority || 0)) || String(a.due || "9").localeCompare(String(b.due || "9")));
  }, [list, view]);
  const open = list.filter((t) => !t.done).length;
  const noteTitle = (id) => asList(notes).find((n) => n.id === id)?.title;

  return (
    <div className="flex flex-col gap-3">
      <Panel>
        <form onSubmit={add} className="flex flex-wrap items-end gap-2">
          <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={120} placeholder="Thêm việc cần làm…" aria-label="Việc cần làm" className={`${INPUT} min-w-[180px] flex-1`} />
          <input type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Hạn" className={INPUT} />
          <Segmented label="Mức ưu tiên" value={String(prio)} onChange={(v) => setPrio(Number(v))} options={Object.entries(PRIORITY).map(([id, label]) => ({ id, label }))} />
          <Button type="submit" size="sm" variant="primary" icon={Plus}>Thêm</Button>
        </form>
      </Panel>
      <Panel
        title={`${open} việc chưa xong`}
        action={<Segmented label="Hiển thị" value={view} onChange={setView} options={[{ id: "open", label: "Chưa xong" }, { id: "done", label: "Đã xong" }, { id: "all", label: "Tất cả" }]} />}
      >
        {shown.length === 0 ? (
          <EmptyState compact icon={CheckSquare} title={view === "done" ? "Chưa xong việc nào" : "Không còn việc nào"} />
        ) : (
          <ul className="space-y-1.5">
            {shown.map((t) => {
              const d = dueLabel(t.due);
              const from = t.noteId && noteTitle(t.noteId);
              return (
                <li key={t.id} className="group flex items-center gap-2 rounded-xl border border-white/[0.05] bg-black/20 px-2 py-1.5">
                  <button type="button" role="checkbox" aria-checked={Boolean(t.done)} aria-label={t.done ? "Đánh dấu chưa xong" : "Đánh dấu xong"} onClick={() => patch(t.id, { done: !t.done })} className={`grid size-5 shrink-0 place-items-center rounded-md border transition-colors ${t.done ? "border-white bg-white text-black" : "border-white/30 hover:border-white/70"}`}>
                    {t.done && <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className={`truncate text-sm ${t.done ? "text-stone-500 line-through" : "text-stone-100"}`}>
                      {t.priority > 0 && <Flag className={`mr-1 inline size-3.5 ${t.priority === 2 ? "text-red-300" : "text-amber-200"}`} aria-label={PRIORITY[t.priority]} />}
                      {t.text}
                    </div>
                    <div className="flex flex-wrap gap-x-2 text-[11px] text-stone-500">
                      {d && <span className={`inline-flex items-center gap-0.5 ${d.tone}`}><CalendarClock className="size-3" aria-hidden="true" />{d.text}</span>}
                      {t.spent > 0 && <span>🍅 {t.spent}/{t.est || 1}</span>}
                      {from && <span>từ “{from}”</span>}
                    </div>
                  </div>
                  {!t.done && <Button size="icon" variant="ghost" icon={Timer} aria-label="Tập trung với Pomodoro" onClick={() => focus(t)} />}
                  <Button size="icon" variant="ghost" icon={Trash2} aria-label="Xóa việc" onClick={() => remove(t.id)} />
                </li>
              );
            })}
          </ul>
        )}
        {list.some((t) => t.done) && view !== "open" && (
          <Button size="sm" variant="ghost" icon={Trash2} className="mt-2" onClick={() => setTasks(list.filter((t) => !t.done))}>Xóa các việc đã xong</Button>
        )}
      </Panel>
    </div>
  );
}

function Notes({ notes, setNotes }) {
  const list = asList(notes);
  const [sel, setSel] = useState(list[0]?.id || null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState("");
  const [tasks, setTasks] = useStoredState("pomodoro.tasks", []);
  const cur = list.find((n) => n.id === sel) || null;
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return list
      .filter((n) => !needle || `${n.title} ${n.body}`.toLowerCase().includes(needle))
      .sort((a, b) => (Number(Boolean(b.pinned)) - Number(Boolean(a.pinned))) || b.updated - a.updated);
  }, [list, q]);
  const create = () => {
    const n = { id: newId("n"), title: "", body: "", pinned: false, updated: Date.now() };
    setNotes([n, ...list]);
    setSel(n.id);
  };
  const patchNote = (id, p) => setNotes((l) => asList(l).map((n) => (n.id === id ? { ...n, ...p, updated: Date.now() } : n)));
  const patch = (p) => patchNote(sel, p);
  const remove = () => {
    const old = cur;
    setNotes(list.filter((n) => n.id !== sel));
    setSel(null);
    toast("Đã xóa ghi chú", { action: { label: "Hoàn tác", onClick: () => { setNotes((l) => [old, ...asList(l)]); setSel(old.id); } } });
  };
  const toTasks = () => {
    const items = linesToTasks(cur.body);
    if (!items.length) return toast.info("Không thấy dòng nào dạng “- việc cần làm”");
    setTasks([...asList(tasks), ...items.map((text) => ({ id: newId("t"), text: text.slice(0, 120), est: 1, spent: 0, done: false, noteId: cur.id, created: Date.now() }))]);
    toast.success(`Đã thêm ${items.length} việc`, { description: "Xem ở tab Việc cần làm hoặc Pomodoro." });
    return undefined;
  };
  const ai = async (mode) => {
    if (!cur?.body?.trim() || busy) return;
    setBusy(mode);
    try {
      const body = mode === "summary" ? { mode, text: cur.body, length: "ngan" } : { mode: "rewrite", goal: "chinhta", text: cur.body };
      const res = await api("/api/tarot", { method: "POST", body: JSON.stringify({ kind: "write", ...body }) });
      const r = res.reading;
      const { id, body: before } = cur;
      if (mode === "summary") patchNote(id, { body: `${before}\n\n— Tóm tắt —\n${r.tldr ? `${r.tldr}\n` : ""}${(r.items || []).map((x) => `• ${x}`).join("\n")}` });
      else patchNote(id, { body: r.text });
      toast.success(mode === "summary" ? "Đã thêm tóm tắt" : "Đã sửa chính tả", { action: { label: "Hoàn tác", onClick: () => patchNote(id, { body: before }) } });
    } catch (err) {
      toast.error(err.message || "AI chưa xử lý được");
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="grid h-full gap-3 md:grid-cols-[minmax(0,240px)_minmax(0,1fr)]">
      <Panel className="flex min-h-0 flex-col">
        <div className="flex gap-1.5">
          <label className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-stone-500" aria-hidden="true" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm…" aria-label="Tìm ghi chú" className={`${INPUT} w-full pl-8`} />
          </label>
          <Button size="icon" variant="primary" icon={Plus} aria-label="Ghi chú mới" onClick={create} />
        </div>
        <ul className="mt-2 min-h-0 flex-1 space-y-1 overflow-y-auto">
          {shown.map((n) => (
            <li key={n.id}>
              <button type="button" onClick={() => setSel(n.id)} aria-current={n.id === sel} className={`w-full rounded-xl px-2.5 py-2 text-left transition-colors ${n.id === sel ? "bg-white/[0.09]" : "hover:bg-white/[0.04]"}`}>
                <div className="flex items-center gap-1 truncate text-sm text-stone-100">{n.pinned && <Pin className="size-3 shrink-0" aria-label="Đã ghim" />}{n.title || "Không tiêu đề"}</div>
                <div className="truncate text-[11px] text-stone-500">{new Date(n.updated).toLocaleDateString("vi-VN")} · {n.body.slice(0, 60) || "…"}</div>
              </button>
            </li>
          ))}
          {shown.length === 0 && <li className="px-2 py-4 text-center text-xs text-stone-500">{list.length ? "Không có ghi chú khớp" : "Chưa có ghi chú"}</li>}
        </ul>
      </Panel>
      {cur ? (
        <Panel className="flex min-h-0 flex-col">
          <div className="flex items-center gap-1.5">
            <input value={cur.title} onChange={(e) => patch({ title: e.target.value.slice(0, 100) })} placeholder="Tiêu đề" aria-label="Tiêu đề ghi chú" className="h-9 min-w-0 flex-1 bg-transparent text-base text-white placeholder:text-stone-600 focus:outline-none" />
            <Button size="icon" variant="ghost" icon={Pin} aria-label={cur.pinned ? "Bỏ ghim" : "Ghim"} aria-pressed={Boolean(cur.pinned)} className={cur.pinned ? "text-white" : ""} onClick={() => patch({ pinned: !cur.pinned })} />
            <Button size="icon" variant="ghost" icon={Trash2} aria-label="Xóa ghi chú" onClick={remove} />
          </div>
          <textarea value={cur.body} onChange={(e) => patch({ body: e.target.value.slice(0, 20000) })} placeholder={"Viết gì đó…\n- dòng bắt đầu bằng gạch đầu dòng có thể chuyển thành việc cần làm"} aria-label="Nội dung ghi chú" className={`${TEXTAREA} mt-2 min-h-[260px] flex-1`} />
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" icon={ListPlus} onClick={toTasks}>Tạo việc từ “- …”</Button>
            <Button size="sm" variant="ghost" icon={Sparkles} busy={busy === "summary"} onClick={() => ai("summary")} data-store-hide="">AI tóm tắt</Button>
            <Button size="sm" variant="ghost" icon={WandSparkles} busy={busy === "fix"} onClick={() => ai("fix")} data-store-hide="">AI sửa chính tả</Button>
          </div>
        </Panel>
      ) : (
        <Panel className="grid place-items-center">
          <EmptyState compact icon={NotebookPen} title="Chọn hoặc tạo ghi chú" action={<Button size="sm" variant="primary" icon={Plus} onClick={create}>Ghi chú mới</Button>} />
        </Panel>
      )}
    </div>
  );
}

export default function GhiChu({ payload, onTab }) {
  const [tab, setTab] = useStoredState("notes.tab", "todo");
  // Bao tab dang xem cho Sanh -> URL / tieu de trang theo tab (P0-3)
  useEffect(() => { onTab?.(tab); }, [tab, onTab]);
  const [notes, setNotes] = useStoredState("notes.items", []);
  useEffect(() => {
    if (TABS.some((t) => t.id === payload?.tab)) setTab(payload.tab);
  }, [payload, setTab]);
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-white/[0.06] px-3 py-2">
        <Segmented label="Mục" value={tab} onChange={setTab} options={TABS} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {tab === "todo" ? <Todos notes={notes} /> : <Notes notes={notes} setNotes={setNotes} />}
      </div>
    </div>
  );
}
