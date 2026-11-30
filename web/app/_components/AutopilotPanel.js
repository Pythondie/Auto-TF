"use client";

// Autopilot cua Sanh Automation (chi admin): chay hang loat, hen gio chay, tu chay lai job loi.
// Du lieu luu Turso phia server; bo thuc thi la nhip /api/cron/tick (GitHub Actions) + lan lam moi cua Sanh.
import { useMemo, useState } from "react";
import { Bot, CalendarPlus, FastForward, RotateCcw, Trash2, TriangleAlert } from "lucide-react";
import { isActive } from "@/lib/runs";
import { TZ_LABEL, formatDateTime } from "@/lib/schedule";
import { api } from "../_lib/api";
import Button from "../_ui/Button";
import Tooltip from "../_ui/Tooltip";

const pad = (n) => String(n).padStart(2, "0");
/** Gia tri mac dinh cho <input type="datetime-local">: 1 gio nua, lam tron phut (gio may nguoi dung). */
function defaultWhen() {
  const d = new Date(Date.now() + 60 * 60_000);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const FIELD = "h-9 min-w-0 rounded-control border border-white/12 bg-black/30 px-2.5 text-sm text-stone-200 outline-offset-2 transition-colors hover:border-white/25 focus-visible:border-accent-400/60";

function Section({ icon: Icon, title, hint, children }) {
  return (
    <section className="min-w-0 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5">
      <h4 className="flex items-center gap-2 text-sm font-semibold text-stone-200">
        <Icon className="size-4 shrink-0 text-accent-300" strokeWidth={1.75} aria-hidden="true" />
        {title}
      </h4>
      {hint && <p className="mt-1 text-xs leading-relaxed text-stone-500">{hint}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

export default function AutopilotPanel({ automations, runs, states, autopilot, catalog, onChange, onBatchDone }) {
  const [picked, setPicked] = useState(() => new Set());
  const [busy, setBusy] = useState(""); // "batch" | "schedule" | "retry:<id>" | "unschedule:<id>"
  const [armed, setArmed] = useState(false);
  const [notice, setNotice] = useState(null); // { ok, text }
  const [form, setForm] = useState(() => ({ workflow: "", when: defaultWhen(), repeat: "once" }));

  const runnable = useMemo(
    () => automations.filter((a) => a.dispatchable !== false && (!states[a.id] || states[a.id] === "active")),
    [automations, states],
  );
  const nameOf = (id) => automations.find((a) => a.id === id)?.name || id;
  const unavailable = autopilot?.error;
  const settings = autopilot?.settings || {};
  const schedules = (autopilot?.schedules || []).filter((s) => s.status === "pending");
  const recent = (autopilot?.schedules || []).filter((s) => s.status !== "pending" && s.lastRunAt).slice(-3);
  const tickVar = autopilot?.state?.ATF_TICK?.value;

  const say = (ok, text) => setNotice({ ok, text });

  async function post(body) {
    const data = await api("/api/workflows/autopilot", { method: "POST", body: JSON.stringify(body) });
    if (data.autopilot) onChange(data.autopilot);
    return data;
  }

  async function runBatch() {
    const ids = [...picked].filter((id) => runnable.some((a) => a.id === id) && !isActive(runs[id]));
    if (!ids.length) return;
    if (!armed) {
      setArmed(true);
      setTimeout(() => setArmed(false), 3500);
      return;
    }
    setArmed(false);
    setBusy("batch");
    try {
      const data = await api("/api/workflows/batch", { method: "POST", body: JSON.stringify({ ids }) });
      const okCount = data.results.filter((r) => r.ok).length;
      const failed = data.results.filter((r) => !r.ok);
      say(failed.length === 0, `Đã kích hoạt ${okCount}/${data.results.length} workflow${failed.length ? ` · lỗi: ${failed.map((r) => `${r.name} (${r.error})`).join("; ")}` : ""}`);
      setPicked(new Set());
      onBatchDone?.();
    } catch (err) {
      say(false, err.message);
    } finally {
      setBusy("");
    }
  }

  async function addSchedule(e) {
    e.preventDefault();
    const runAt = new Date(form.when).getTime();
    if (!form.workflow || !Number.isFinite(runAt)) return say(false, "Chọn workflow và thời điểm.");
    setBusy("schedule");
    try {
      const data = await post({ action: "schedule", workflow: form.workflow, runAt, repeat: form.repeat });
      say(true, `Đã hẹn ${nameOf(form.workflow)} lúc ${formatDateTime(runAt)} (${TZ_LABEL})${form.repeat === "daily" ? ", lặp hằng ngày" : ""}${data.tick && !data.tick.ok ? ` · lưu ý: ${data.tick.error}` : ""}`);
      setForm((f) => ({ ...f, when: defaultWhen() }));
    } catch (err) {
      say(false, err.message);
    } finally {
      setBusy("");
    }
  }

  async function unschedule(id) {
    setBusy(`unschedule:${id}`);
    try {
      await post({ action: "unschedule", id });
      say(true, "Đã hủy lịch hẹn");
    } catch (err) {
      say(false, err.message);
    } finally {
      setBusy("");
    }
  }

  async function setRetry(a, enabled, maxRetries) {
    setBusy(`retry:${a.id}`);
    try {
      await post({ action: "retry", workflow: a.id, enabled, maxRetries });
      say(true, enabled ? `Tự chạy lại ${a.name} khi lỗi (tối đa ${maxRetries} lần)` : `Đã tắt tự chạy lại ${a.name}`);
    } catch (err) {
      say(false, err.message);
    } finally {
      setBusy("");
    }
  }

  const pickedCount = [...picked].filter((id) => runnable.some((a) => a.id === id)).length;

  return (
    <details className="group rounded-panel border border-white/[0.08] bg-white/[0.02] backdrop-blur-md open:bg-white/[0.03]" data-testid="autopilot-panel">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-panel px-4 py-3 outline-offset-2 [&::-webkit-details-marker]:hidden">
        <Bot className="size-5 shrink-0 text-violet-300/80" strokeWidth={1.75} aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-stone-100">Autopilot · Zero-Touch</span>
          <span className="block truncate text-xs text-stone-500">
            {automations.length} workflow {catalog?.fallback ? "(danh sách dự phòng)" : "tự phát hiện trong repo"} · {schedules.length} lịch hẹn · {Object.values(settings).filter((s) => s.autoRetry).length} tự chạy lại
          </span>
        </span>
        <span aria-hidden="true" className="text-xs text-stone-500 transition-transform duration-200 group-open:rotate-180">▾</span>
      </summary>

      <div className="space-y-3 px-4 pb-4">
        {catalog?.fallback && (
          <p className="flex items-start gap-2 rounded-xl border border-accent-400/25 bg-accent-400/[0.06] px-3 py-2 text-xs text-accent-200">
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            Không quét được danh sách workflow từ GitHub ({catalog.error}) – đang hiện danh sách dự phòng.
          </p>
        )}
        {notice && (
          <p role="status" className={`rounded-xl border px-3 py-2 text-xs ${notice.ok ? "border-emerald-400/25 bg-emerald-400/[0.06] text-emerald-200" : "border-blood-500/30 bg-blood-500/[0.07] text-red-200"}`}>
            {notice.text}
          </p>
        )}

        <div className="grid gap-3 @3xl:grid-cols-3">
          <Section icon={FastForward} title="Chạy hàng loạt" hint="Chọn nhiều workflow rồi kích hoạt một lượt (bấm 2 lần để xác nhận).">
            <fieldset className="space-y-1.5">
              <legend className="sr-only">Chọn workflow để chạy hàng loạt</legend>
              {runnable.length === 0 && <p className="text-xs text-stone-500">Không có workflow nào chạy tay được.</p>}
              {runnable.map((a) => (
                <label key={a.id} className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-lg px-1.5 text-sm text-stone-300 hover:bg-white/[0.04]">
                  <input
                    type="checkbox"
                    className="size-4 accent-[var(--color-accent-400)]"
                    checked={picked.has(a.id)}
                    disabled={isActive(runs[a.id])}
                    onChange={(e) => setPicked((s) => {
                      const next = new Set(s);
                      if (e.target.checked) next.add(a.id);
                      else next.delete(a.id);
                      return next;
                    })}
                  />
                  <span className="min-w-0 flex-1 truncate">{a.name}</span>
                  {isActive(runs[a.id]) && <span className="text-xs text-violet-300">đang chạy</span>}
                </label>
              ))}
            </fieldset>
            <Button
              size="sm"
              variant={armed ? "primary" : "secondary"}
              icon={FastForward}
              busy={busy === "batch"}
              disabled={!pickedCount}
              onClick={runBatch}
              onBlur={() => setArmed(false)}
              className="mt-3 w-full"
            >
              {armed ? `Xác nhận chạy ${pickedCount}` : pickedCount ? `Chạy ${pickedCount} workflow` : "Chọn workflow để chạy"}
            </Button>
          </Section>

          <Section icon={CalendarPlus} title="Hẹn giờ chạy" hint={`Giờ theo máy bạn · hiển thị ${TZ_LABEL}. Chạy đúng giờ khi Sảnh đang mở; nếu không, nhịp GitHub Actions mỗi giờ (phút 05).`}>
            {unavailable ? (
              <p className="text-xs text-stone-500">{unavailable}</p>
            ) : (
              <>
                <form onSubmit={addSchedule} className="grid gap-2">
                  <label className="grid gap-1 text-xs text-stone-500">
                    Workflow
                    <select className={FIELD} value={form.workflow} onChange={(e) => setForm((f) => ({ ...f, workflow: e.target.value }))} required>
                      <option value="">— chọn —</option>
                      {automations.filter((a) => a.dispatchable !== false).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                    </select>
                  </label>
                  <div className="grid grid-cols-[1fr_auto] gap-2">
                    <label className="grid min-w-0 gap-1 text-xs text-stone-500">
                      Thời điểm
                      <input type="datetime-local" className={FIELD} value={form.when} onChange={(e) => setForm((f) => ({ ...f, when: e.target.value }))} required />
                    </label>
                    <label className="grid gap-1 text-xs text-stone-500">
                      Lặp
                      <select className={FIELD} value={form.repeat} onChange={(e) => setForm((f) => ({ ...f, repeat: e.target.value }))}>
                        <option value="once">1 lần</option>
                        <option value="daily">Hằng ngày</option>
                      </select>
                    </label>
                  </div>
                  <Button type="submit" size="sm" icon={CalendarPlus} busy={busy === "schedule"}>Thêm lịch hẹn</Button>
                </form>
                {schedules.length > 0 && (
                  <ul className="mt-3 space-y-1.5" aria-label="Lịch hẹn đang chờ">
                    {schedules.map((s) => (
                      <li key={s.id} className="flex items-center gap-2 rounded-lg border border-white/[0.06] bg-black/20 px-2.5 py-1.5 text-xs">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-stone-200">{nameOf(s.workflow)}</span>
                          <span className="font-mono text-stone-500">{formatDateTime(s.runAt)}{s.repeat === "daily" ? " · hằng ngày" : ""}</span>
                        </span>
                        <Tooltip label="Hủy lịch hẹn" side="left">
                          <Button size="icon" variant="ghost" icon={Trash2} aria-label={`Hủy lịch hẹn ${nameOf(s.workflow)}`}
                            busy={busy === `unschedule:${s.id}`} onClick={() => unschedule(s.id)} className="size-9" />
                        </Tooltip>
                      </li>
                    ))}
                  </ul>
                )}
                {recent.map((s) => (
                  <p key={s.id} className="mt-2 truncate text-xs text-stone-500">
                    {s.status === "done" ? "✓" : "✗"} {nameOf(s.workflow)} · {formatDateTime(s.lastRunAt)}{s.lastError ? ` · ${s.lastError}` : ""}
                  </p>
                ))}
                {schedules.length > 0 && tickVar !== "1" && (
                  <p className="mt-2 text-xs text-accent-200/80">Chưa bật được nhịp mỗi giờ (biến ATF_TICK) – lịch vẫn chạy khi bảo trì hằng ngày hoặc khi mở Sảnh.</p>
                )}
              </>
            )}
          </Section>

          <Section icon={RotateCcw} title="Tự chạy lại khi lỗi" hint="Job thất bại trong 24h được chạy lại (chỉ job lỗi) ngay khi workflow kết thúc.">
            {unavailable ? (
              <p className="text-xs text-stone-500">{unavailable}</p>
            ) : (
              <ul className="space-y-1.5">
                {automations.map((a) => {
                  const cfg = settings[a.id] || { autoRetry: false, maxRetries: 1 };
                  const pending = busy === `retry:${a.id}`;
                  return (
                    <li key={a.id} className="flex min-h-9 items-center gap-2 text-sm">
                      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-lg px-1.5 text-stone-300 hover:bg-white/[0.04]">
                        <input type="checkbox" role="switch" className="size-4 accent-[var(--color-accent-400)]"
                          checked={cfg.autoRetry} disabled={pending}
                          onChange={(e) => setRetry(a, e.target.checked, cfg.maxRetries)} />
                        <span className="min-w-0 flex-1 truncate">{a.name}</span>
                      </label>
                      <select aria-label={`Số lần chạy lại tối đa của ${a.name}`} className={`${FIELD} h-8 w-16 px-1.5 text-xs`}
                        value={cfg.maxRetries} disabled={pending || !cfg.autoRetry}
                        onChange={(e) => setRetry(a, true, Number(e.target.value))}>
                        {[1, 2, 3].map((n) => <option key={n} value={n}>{n}×</option>)}
                      </select>
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>
        </div>
      </div>
    </details>
  );
}
