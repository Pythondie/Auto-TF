"use client";
// CTA + form waitlist dung chung (Monetization buoc 2-4): bam nut -> mo form ngay tai cho (khong modal -> khong bi Dock
// che tren mobile), nhap email + chon goi quan tam -> POST /api/waitlist. Chua thu tien, chua gui email tu dong.
// Mo form = 1 su kien "cta" (do luong); da dang ky -> nho tren may (localStorage) de hien "Đã đăng ký".
// Ban app cua hang (Microsoft Store / Google Play / app Tarot): an han (chinh sach thanh toan cua cua hang).
import { useId, useState } from "react";
import { BellRing, Check, Lock, Sparkles, X } from "lucide-react";
import { api } from "@/app/_lib/api";
import { track } from "@/app/_lib/track";
import { useStoredState } from "@/app/_lib/storage";
import Button from "@/app/_ui/Button";
import { WAITLIST_SOURCES } from "@/lib/waitlist";

const ICONS = { sparkles: Sparkles, bell: BellRing };

/**
 * @param {{ source: string, title: string, desc?: string, cta: string, icon?: "sparkles" | "bell",
 *           disclaimer?: string, children?: import("react").ReactNode, className?: string }} props
 * children: dong thong tin phu hien trong form (vd. han muc mien phi hien tai, nguon + gio gia).
 */
export default function WaitlistCta({ source, title, desc, cta, icon = "sparkles", disclaimer, children, className = "" }) {
  const def = WAITLIST_SOURCES[source];
  const id = useId();
  const [joined, setJoined] = useStoredState("waitlist.joined", {});
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [plan, setPlan] = useState(def?.plans[0]?.id || "");
  const [hp, setHp] = useState("");
  const [state, setState] = useState({ status: "idle", message: "" });
  if (!def) return null;
  const Icon = ICONS[icon] || Sparkles;
  const done = Boolean(joined && joined[source]);

  const show = () => {
    setOpen(true);
    track("cta", source);
  };
  const submit = async (e) => {
    e.preventDefault();
    if (state.status === "loading") return;
    setState({ status: "loading", message: "" });
    try {
      const r = await api("/api/waitlist", { method: "POST", body: JSON.stringify({ source, email, plan, hp }) });
      setJoined((j) => ({ ...(j && typeof j === "object" ? j : {}), [source]: plan }));
      setState({ status: "done", message: r.message || "Đã ghi nhận!" });
    } catch (err) {
      setState({ status: "error", message: err.message || "Chưa gửi được, thử lại sau." });
    }
  };
  const remove = async () => {
    if (!email) { setState({ status: "error", message: "Nhập email đã đăng ký để gỡ." }); return; }
    try {
      const r = await api("/api/waitlist", { method: "POST", body: JSON.stringify({ action: "remove", source, email }) });
      setJoined((j) => { const n = { ...(j && typeof j === "object" ? j : {}) }; delete n[source]; return n; });
      setState({ status: "idle", message: r.message || "Đã gỡ." });
    } catch (err) {
      setState({ status: "error", message: err.message || "Chưa gỡ được, thử lại sau." });
    }
  };

  return (
    <section className={`rounded-2xl border border-accent-300/20 bg-[linear-gradient(135deg,rgb(56_189_248/0.08),rgb(129_140_248/0.06))] p-3 ${className}`} data-testid={`waitlist-${source}`}
      data-store-hide="" data-ch-hide="tarot">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Icon className="size-5 shrink-0 text-sky-200" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-stone-100">{title}</h3>
          {desc && <p className="text-xs leading-relaxed text-stone-300">{desc}</p>}
        </div>
        {done && !open ? (
          <span className="inline-flex min-h-11 items-center gap-1.5 text-sm text-emerald-200"><Check className="size-4" aria-hidden="true" /> Đã đăng ký</span>
        ) : !open && (
          <Button size="md" variant="secondary" onClick={show} aria-expanded={open} aria-controls={`${id}-form`} data-testid={`waitlist-open-${source}`} className="max-sm:w-full">{cta}</Button>
        )}
        {open && <Button size="icon" variant="ghost" icon={X} aria-label="Đóng form" onClick={() => setOpen(false)} />}
      </div>
      {open && (
        <form id={`${id}-form`} onSubmit={submit} className="mt-3 flex flex-col gap-3" noValidate>
          {children && <div className="rounded-xl bg-black/25 px-3 py-2 text-xs leading-relaxed text-stone-300">{children}</div>}
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-xs text-stone-400">Bạn quan tâm gói nào?</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {def.plans.map((p) => (
                <label key={p.id} aria-label={p.label} className={`flex min-h-11 cursor-pointer items-start gap-2 rounded-xl border px-3 py-2 text-sm ${plan === p.id ? "border-sky-300/50 bg-sky-300/10 text-stone-100" : "border-white/10 text-stone-300 hover:bg-white/[0.04]"}`}>
                  <input type="radio" name={`${id}-plan`} value={p.id} checked={plan === p.id} onChange={() => setPlan(p.id)} className="mt-1 accent-sky-300" />
                  <span><span className="block font-medium">{p.label}</span><span className="block text-xs text-stone-400">{p.hint}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
          <label className="flex flex-col gap-1 text-xs text-stone-400">
            Email nhận thông báo ra mắt
            <input type="email" inputMode="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ban@gmail.com"
              className="h-11 rounded-xl border border-white/[0.1] bg-black/30 px-3 text-sm text-stone-100 placeholder:text-stone-500 focus:border-sky-300/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-300/40" data-testid={`waitlist-email-${source}`} />
          </label>
          {/* Bay bot: nguoi that khong thay o nay */}
          <input type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" value={hp} onChange={(e) => setHp(e.target.value)} className="hidden" name="website" />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" size="md" variant="primary" busy={state.status === "loading"} disabled={!email.includes("@")} data-testid={`waitlist-submit-${source}`} className="max-sm:w-full">Giữ chỗ miễn phí</Button>
            {done && <Button type="button" size="md" variant="ghost" onClick={remove}>Gỡ email</Button>}
          </div>
          {state.message && <p role="status" className={`text-sm ${state.status === "error" ? "text-red-200" : "text-emerald-200"}`} data-testid={`waitlist-msg-${source}`}>{state.message}</p>}
          <p className="text-[11px] leading-relaxed text-stone-400">
            <Lock className="mr-1 inline size-3 align-[-1px]" aria-hidden="true" />Chỉ lưu email + gói bạn chọn để báo 1 lần khi ra mắt. Không gửi quảng cáo, không chia sẻ cho ai. Gỡ bất cứ lúc nào bằng nút “Gỡ email”. Chưa thu tiền.
            {disclaimer ? ` ${disclaimer}` : ""}
          </p>
        </form>
      )}
    </section>
  );
}
