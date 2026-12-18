"use client";

// Admin tao / thu hoi MA TRUY CAP Cloud Android cho nguoi khong phai admin (luu Turso qua /api/phone/access).
// Chunk rieng: chi tai khi admin mo tab Cloud Android. Ma that chi hien 1 lan ngay sau khi tao (server chi luu hash).
import { useCallback, useEffect, useState } from "react";
import { Ban, Check, Copy, KeyRound, Plus, RefreshCw } from "lucide-react";
import { api } from "../../_lib/api";
import Button from "../../_ui/Button";

const API = "/api/phone/access";
const DAY_OPTS = [1, 3, 7, 30, 90];
const USE_OPTS = [1, 2, 5, 10, 50];
const STATUS = {
  active: { label: "Đang dùng được", cls: "border-emerald-400/30 bg-emerald-400/10 text-emerald-100" },
  used_up: { label: "Hết lượt nhập", cls: "border-amber-400/30 bg-amber-400/10 text-amber-100" },
  expired: { label: "Hết hạn", cls: "border-white/15 bg-white/[0.04] text-stone-400" },
  revoked: { label: "Đã thu hồi", cls: "border-blood-500/40 bg-blood-500/10 text-red-200" },
};
const fmtDate = (t) => new Date(t).toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const selectCls = "min-h-11 rounded-control border border-white/15 bg-black/40 px-3 text-sm text-stone-100 focus:border-white/40 focus:outline-none";

export default function CodesAdmin() {
  const [codes, setCodes] = useState(null);
  const [enabled, setEnabled] = useState(true);
  const [error, setError] = useState("");
  const [label, setLabel] = useState("");
  const [days, setDays] = useState(7);
  const [uses, setUses] = useState(1);
  const [busy, setBusy] = useState("");
  const [fresh, setFresh] = useState(null); // { code, id } - ma vua tao (hien 1 lan)
  const [copied, setCopied] = useState(false);

  const load = useCallback(() => api(`${API}?codes=1`).then((r) => {
    setEnabled(r.enabled !== false);
    setCodes(Array.isArray(r.codes) ? r.codes : []);
    setError("");
  }).catch((err) => {
    setCodes((list) => list || []);
    setError(err.message || "Không tải được danh sách mã.");
  }), []);
  useEffect(() => { load(); }, [load]);
  const reload = () => {
    if (busy) return;
    setBusy("load");
    load().finally(() => setBusy(""));
  };

  const create = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy("create");
    setError("");
    setCopied(false);
    try {
      const r = await api(API, { method: "POST", body: JSON.stringify({ action: "create", label: label.trim(), days, maxUses: uses }) });
      setFresh({ code: r.code, id: r.item?.id });
      setLabel("");
      setCodes((list) => [r.item, ...(list || [])]);
    } catch (err) {
      setError(err.message || "Không tạo được mã.");
    } finally {
      setBusy("");
    }
  };

  const revoke = async (item) => {
    if (busy) return;
    if (!window.confirm(`Thu hồi mã${item.label ? ` "${item.label}"` : ""}? Mọi trình duyệt đã nhập mã này sẽ mất quyền.`)) return;
    setBusy(`revoke:${item.id}`);
    setError("");
    try {
      await api(API, { method: "POST", body: JSON.stringify({ action: "revoke", id: item.id }) });
      setCodes((list) => (list || []).map((c) => (c.id === item.id ? { ...c, status: "revoked", revokedAt: Date.now() } : c)));
      if (fresh?.id === item.id) setFresh(null);
    } catch (err) {
      setError(err.message || "Không thu hồi được mã.");
    } finally {
      setBusy("");
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(fresh.code);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <details className="lg lg-2 rounded-[var(--glass-radius-lg)] p-4" data-testid="phone-codes-admin">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold text-stone-100">
        <KeyRound className="size-4" aria-hidden="true" />
        Mã truy cập cho người dùng
        {codes && <span className="ml-auto text-xs font-normal text-stone-400">{codes.filter((c) => c.status === "active").length} mã đang dùng được</span>}
      </summary>

      <p className="mt-2 text-xs leading-relaxed text-stone-400">
        Tạo mã để người không phải admin mở được Cloud Android: họ vào Điện thoại ảo → Cloud Android → nhập mã.
        Mỗi trình duyệt nhập mã tính 1 lượt. Thu hồi mã thì mọi người đã nhập mã đó mất quyền ngay.
      </p>

      {!enabled ? (
        <p role="status" className="mt-3 text-sm text-amber-100">Cần cấu hình Turso (TURSO_DATABASE_URL / TURSO_AUTH_TOKEN) để tạo mã trên web.</p>
      ) : (
        <form onSubmit={create} className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]" data-testid="phone-codes-form">
          <label className="sr-only" htmlFor="pc-label">Ghi chú (đưa cho ai)</label>
          <input id="pc-label" value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} placeholder="Ghi chú: đưa cho ai (tuỳ chọn)"
            className={`${selectCls} placeholder:text-stone-500`} data-testid="phone-codes-label" />
          <label className="sr-only" htmlFor="pc-days">Hạn dùng</label>
          <select id="pc-days" value={days} onChange={(e) => setDays(Number(e.target.value))} className={selectCls}>
            {DAY_OPTS.map((d) => <option key={d} value={d}>{d} ngày</option>)}
          </select>
          <label className="sr-only" htmlFor="pc-uses">Số trình duyệt được nhập</label>
          <select id="pc-uses" value={uses} onChange={(e) => setUses(Number(e.target.value))} className={selectCls}>
            {USE_OPTS.map((u) => <option key={u} value={u}>{u} lượt nhập</option>)}
          </select>
          <Button type="submit" variant="primary" icon={Plus} busy={busy === "create"} data-testid="phone-codes-create">Tạo mã</Button>
        </form>
      )}

      {fresh && (
        <div className="mt-3 rounded-xl border border-emerald-400/30 bg-emerald-400/10 p-3" role="status" data-testid="phone-codes-fresh">
          <p className="text-xs text-emerald-100">Mã mới – chỉ hiện <strong>một lần</strong>, hãy sao chép và gửi ngay:</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="select-all rounded-lg bg-black/40 px-3 py-2 font-mono text-lg tracking-widest text-stone-50" data-testid="phone-codes-value">{fresh.code}</code>
            <Button size="sm" icon={copied ? Check : Copy} onClick={copy}>{copied ? "Đã chép" : "Sao chép"}</Button>
            <Button size="sm" variant="ghost" onClick={() => setFresh(null)}>Ẩn</Button>
          </div>
        </div>
      )}

      {error && <p role="alert" className="mt-3 text-sm text-red-200">{error}</p>}

      <div className="mt-4 flex items-center justify-between gap-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-stone-400">Danh sách mã</h4>
        <Button size="sm" variant="ghost" icon={RefreshCw} busy={busy === "load"} onClick={reload}>Tải lại</Button>
      </div>
      {codes === null ? (
        <div className="skeleton motion-safe:animate-shimmer mt-2 h-16 rounded-xl" aria-label="Đang tải" />
      ) : codes.length === 0 ? (
        <p className="mt-2 text-sm text-stone-400">Chưa có mã nào.</p>
      ) : (
        <ul className="mt-2 divide-y divide-white/10" data-testid="phone-codes-list">
          {codes.map((c) => {
            const st = STATUS[c.status] || STATUS.expired;
            return (
              <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
                <span className="min-w-0 flex-1 truncate text-stone-100">{c.label || <span className="text-stone-500">(không ghi chú)</span>}</span>
                <span className={`rounded-full border px-2 py-0.5 text-[11px] ${st.cls}`}>{st.label}</span>
                <span className="w-full text-xs text-stone-400 sm:w-auto">
                  {c.uses}/{c.maxUses} lượt · hạn {fmtDate(c.expiresAt)}
                </span>
                {(c.status === "active" || c.status === "used_up") && (
                  <Button size="sm" variant="danger" icon={Ban} busy={busy === `revoke:${c.id}`} onClick={() => revoke(c)}>Thu hồi</Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </details>
  );
}
