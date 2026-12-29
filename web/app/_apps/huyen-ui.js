"use client";

// Khoi giao dien dung chung cho cac muc Huyen hoc (Tu vi, Ngay tot, Hop tuoi, Giai mong, Nhat ky...)
// + hook goi AI theo loai (luot rieng tung loai qua /api/tarot { kind }).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { UserCheck, Loader2, RotateCcw, WandSparkles } from "lucide-react";
import { profile as buildProfile } from "@/lib/tuvi";
import { useStoredState } from "../_lib/storage";
import { api } from "../_lib/api";
import Button, { buttonClass } from "../_ui/Button";
import GlassThumb from "../_components/glass/GlassThumb";

export const INPUT = "h-9 rounded-xl border border-white/[0.08] bg-black/30 px-3 text-sm text-stone-100 placeholder:text-stone-600 [color-scheme:dark] focus:border-accent-400/50 focus:outline-none";
export const TEXTAREA = "min-h-[96px] w-full resize-y rounded-xl border border-white/[0.08] bg-black/30 px-3 py-2 text-sm leading-relaxed text-stone-100 placeholder:text-stone-600 focus:border-accent-400/50 focus:outline-none";

export function Segmented({ value, onChange, options, label, className = "" }) {
  // Thanh muc cuon ngang (Huyen hoc 9 muc, 360px chi thay ~4): muc dang chon luon nam trong khung nhin (Task 57 - mo
  // /?app=huyenhoc&tab=quesang truoc day muc "Quẻ sáng" o ngoai mep phai, nguoi dung khong biet dang o muc nao).
  // Chi cuon CHINH thanh nay (scrollLeft), khong cuon trang; lan dau: ngay lap tuc, sau do: muot (tru giam chuyen dong).
  const boxRef = useRef(null);
  const firstRef = useRef(true);
  useEffect(() => {
    const box = boxRef.current;
    const el = box?.querySelector('[aria-checked="true"]');
    const first = firstRef.current;
    firstRef.current = false;
    if (!box || !el || box.scrollWidth <= box.clientWidth + 1) return;
    const left = el.getBoundingClientRect().left - box.getBoundingClientRect().left + box.scrollLeft; // khong phu thuoc offsetParent
    const right = left + el.offsetWidth;
    if (left >= box.scrollLeft && right <= box.scrollLeft + box.clientWidth) return;
    const smooth = !first && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    box.scrollTo({ left: Math.max(0, left - (box.clientWidth - el.offsetWidth) / 2), behavior: smooth ? "smooth" : "auto" });
  }, [value]);
  return (
    <div ref={boxRef} role="radiogroup" aria-label={label} className={`lg-seg inline-flex max-w-full overflow-x-auto rounded-full border border-white/[0.07] bg-black/30 p-0.5 [scrollbar-width:none] ${className}`}>
      <GlassThumb />
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={[
            "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs transition-colors",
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

export const Panel = ({ title, children, className = "", action = null }) => (
  <section className={`rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3 ${className}`}>
    {(title || action) && (
      <div className="mb-2 flex items-center justify-between gap-2">
        {title && <h3 className="text-[11px] font-medium uppercase tracking-[0.14em] text-stone-500">{title}</h3>}
        {action}
      </div>
    )}
    {children}
  </section>
);

export const Row = ({ k, children }) => (
  <div className="flex items-baseline justify-between gap-3 py-0.5 text-sm">
    <span className="shrink-0 text-stone-500">{k}</span>
    <span className="text-right text-stone-200">{children}</span>
  </div>
);

// ------------------------------------------------------------------ ho so (ngay sinh + gioi tinh)
export function ProfileForm({ value, onChange }) {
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

/** Ho so ngay sinh dung chung (luu tren may, khong gui di). -> [form, setForm, profile|null] */
export function useProfile() {
  const [form, setForm] = useStoredState("huyenhoc.profile", { birth: "", gender: "male" });
  const p = useMemo(() => buildProfile(form.birth, form.gender), [form.birth, form.gender]);
  return [form, setForm, p];
}

/** Nguoi xem cho lib/ngay-tot ({ chi, menhElement }) tu ho so. */
export const personOf = (p) => (p ? { chi: p.chi, menhElement: p.menh.element } : null);

/**
 * Goi AI theo loai: { quota, limited, exhausted, ai, run(body), reset, humor, setHumor }.
 * ai = { status: idle|loading|done|error, data, error, code }.
 */
export function useAiKind(kind) {
  const [quota, setQuota] = useState(null);
  const [ai, setAi] = useState({ status: "idle", data: null, error: "" });
  const [humor, setHumor] = useStoredState("huyenhoc.humor", true);
  useEffect(() => {
    let alive = true;
    api(`/api/tarot?kind=${kind}`).then((r) => alive && setQuota(r.quota || null)).catch(() => {});
    return () => { alive = false; };
  }, [kind]);
  const run = useCallback(async (body) => {
    setAi({ status: "loading", data: null, error: "" });
    try {
      const res = await api("/api/tarot", { method: "POST", body: JSON.stringify({ ...body, kind, humor }) });
      if (res.quota) setQuota(res.quota);
      setAi({ status: "done", data: res.reading, error: "" });
      return res.reading;
    } catch (err) {
      if (err.data?.quota) setQuota(err.data.quota);
      setAi({ status: "error", data: null, error: err.message || "Không gọi được AI", code: err.code });
      return null;
    }
  }, [kind, humor]);
  const reset = useCallback(() => setAi({ status: "idle", data: null, error: "" }), []);
  const limited = quota && !quota.unlimited && Number.isInteger(quota.remaining);
  return { quota, limited, exhausted: limited && quota.remaining <= 0, ai, run, reset, humor, setHumor };
}

/** Hang nut: goi AI (kem so luot con lai) + Pha tro + nut phu. */
export function AiActions({ k, onRun, label, againLabel, disabled = false, humorToggle = true, children, testId }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {k.exhausted ? (
        <a href="/tai-khoan" className={buttonClass({ variant: "primary", size: "sm" })}>
          <UserCheck className="size-4" aria-hidden="true" /> Hết lượt hôm nay · Đăng ký tài khoản
        </a>
      ) : (
        <Button size="sm" variant="primary" icon={WandSparkles} busy={k.ai.status === "loading"} disabled={disabled} onClick={onRun} data-testid={testId} data-store-hide="">
          {k.ai.status === "done" ? againLabel || label : label}
          {k.limited && <span className="ml-1 tabular-nums opacity-70">· còn {k.quota.remaining}/{k.quota.limit}</span>}
        </Button>
      )}
      {humorToggle && (
        <button
          type="button"
          aria-pressed={k.humor}
          data-store-hide=""
          onClick={() => k.setHumor(!k.humor)}
          title="AI chèn từ lóng / meme đang hot của giới trẻ cho bớt căng"
          className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs transition-colors ${k.humor ? "border-pink-300/40 bg-pink-300/[0.08] text-pink-100" : "border-white/[0.08] text-stone-400 hover:text-stone-200"}`}
        >
          <span aria-hidden="true">{k.humor ? "😆" : "😐"}</span> Pha trò: {k.humor ? "Bật" : "Tắt"}
        </button>
      )}
      {children}
    </div>
  );
}

/** Trang thai dang chay / loi cua AI (null khi idle / done). */
export function AiStatus({ k, onRetry, loadingText = "AI đang luận giải…" }) {
  if (k.ai.status === "loading") {
    return (
      <div className="rounded-2xl border border-violet-300/20 p-4" role="status">
        <div className="flex items-center gap-2 text-sm text-violet-200"><Loader2 className="size-4 animate-spin" aria-hidden="true" /> {loadingText}</div>
        <div className="mt-3 space-y-2">
          {[92, 80, 86, 60].map((w) => <div key={w} className="h-3 animate-pulse rounded bg-white/[0.06]" style={{ width: `${w}%` }} />)}
        </div>
      </div>
    );
  }
  if (k.ai.status !== "error") return null;
  return (
    <div role="alert" className="rounded-2xl border border-blood-500/30 bg-blood-500/[0.06] px-4 py-3 text-sm text-red-200">
      {k.ai.error}
      {k.ai.code === "quota_exceeded" ? (
        <a href="/tai-khoan" className={buttonClass({ variant: "ghost", size: "sm", className: "ml-2" })}><UserCheck className="size-4" aria-hidden="true" /> Tài khoản</a>
      ) : (
        <Button size="sm" variant="ghost" icon={RotateCcw} className="ml-2" onClick={onRetry}>Thử lại</Button>
      )}
    </div>
  );
}

/** Khung ket qua AI tim nhat (dong bo voi Tarot / Kinh Dich). */
export function AiBox({ title = "Luận giải của AI", children }) {
  return (
    <section aria-live="polite" className="rounded-2xl border border-violet-300/25 bg-[radial-gradient(circle_at_0%_0%,color-mix(in_srgb,var(--color-violet-400)_10%,transparent),transparent_60%)] p-4">
      <h3 className="flex items-center gap-1.5 text-sm font-medium text-violet-200"><WandSparkles className="size-4" aria-hidden="true" /> {title}</h3>
      <div className="mt-2 space-y-3 text-sm leading-relaxed text-stone-300">{children}</div>
    </section>
  );
}

export const AiPara = ({ label, children }) => (children ? (
  <div>
    {label && <div className="text-[11px] font-medium uppercase tracking-[0.12em] text-stone-500">{label}</div>}
    <p className="mt-0.5 text-sm leading-relaxed text-stone-200">{children}</p>
  </div>
) : null);

export const AiList = ({ label, items, tone = "emerald" }) => (items?.length ? (
  <div>
    {label && <div className="text-[11px] font-medium uppercase tracking-[0.12em] text-stone-500">{label}</div>}
    <ul className="mt-1 space-y-1">
      {items.map((a) => (
        <li key={a} className="flex gap-2 text-sm text-stone-300">
          <span aria-hidden="true" className={tone === "red" ? "text-red-300" : "text-emerald-300"}>{tone === "red" ? "✕" : "✓"}</span>{a}
        </li>
      ))}
    </ul>
  </div>
) : null);

export const Punchline = ({ text }) => (text ? (
  <p className="rounded-xl border border-pink-300/20 bg-pink-300/[0.05] px-3 py-2 text-sm text-pink-100"><span aria-hidden="true">😆 </span>{text}</p>
) : null);

// ------------------------------------------------------------------ nhat ky (dung chung moi muc)
export const JOURNAL_KEY = "huyenhoc.journal";
/** Them 1 muc nhat ky (giai mong / hop tuoi / xem ngay / que sang): { kind, title, summary, data? }. Toi da 150 muc. */
export function journalEntry(kind, title, summary, data = null) {
  return { id: `${kind}-${Date.now().toString(36)}`, at: Date.now(), kind, title: String(title).slice(0, 140), summary: String(summary || "").slice(0, 600), data };
}
export const pushJournal = (list, entry) => [entry, ...(Array.isArray(list) ? list : [])].slice(0, 150);
