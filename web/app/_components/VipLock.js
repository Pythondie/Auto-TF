// Man hinh khoa tinh nang VIP: ban xem truoc bi lam mo (blur) + kinh mo + nut "Mua VIP".
// Component thuan (khong state, khong motion, khong style inline) -> render duoc tu server (CSP nonce).
import Link from "next/link";
import { Crown, Lock, Sparkles } from "lucide-react";
import { GLASS_SURFACE, GlassLayers } from "./GlassPanel";

export default function VipLock({ title, description, perks = [], role = "guest", children }) {
  return (
    <section className="relative isolate overflow-hidden rounded-3xl border border-white/[0.06]" data-testid="vip-lock">
      {/* Ban xem truoc that cua tinh nang - lam mo, khong tuong tac duoc */}
      <div aria-hidden="true" inert className="pointer-events-none select-none blur-[6px] saturate-[0.8] opacity-70">
        {children}
      </div>
      <div className="absolute inset-0 grid place-items-center bg-[radial-gradient(ellipse_at_center,color-mix(in_srgb,var(--color-ink-950)_35%,transparent),color-mix(in_srgb,var(--color-ink-950)_90%,transparent)_75%)] p-4">
        <div className={`${GLASS_SURFACE} w-full max-w-md rounded-3xl p-6 text-center sm:p-8`}>
          <GlassLayers />
          <div className="relative z-10">
            <span className="mx-auto grid size-14 place-items-center rounded-full border border-accent-200/40 bg-gradient-to-b from-accent-200/20 to-accent-700/25 text-accent-100 shadow-[0_0_40px_-8px_var(--glow-color)]">
              <Lock className="size-6" />
            </span>
            <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.4em] text-accent-200/80">Độc quyền VIP</p>
            <h2 className="mt-2 font-display text-3xl text-stone-50">{title}</h2>
            {description && <p className="mt-3 text-sm leading-relaxed text-stone-400">{description}</p>}
            {perks.length > 0 && (
              <ul className="mx-auto mt-4 max-w-xs space-y-1.5 text-left text-sm text-stone-300">
                {perks.map((p) => (
                  <li key={p} className="flex items-start gap-2"><Sparkles className="mt-0.5 size-3.5 shrink-0 text-accent-200/80" />{p}</li>
                ))}
              </ul>
            )}
            <Link href="/pricing" prefetch={false} data-testid="vip-lock-buy"
              className="mt-6 inline-flex items-center gap-2 rounded-full border border-accent-100/40 bg-gradient-to-b from-accent-200 to-accent-600 px-6 py-3 text-sm font-semibold text-accent-950 shadow-[0_0_30px_-6px_color-mix(in_srgb,var(--color-accent-400)_90%,transparent)] transition hover:shadow-[0_0_40px_-4px_color-mix(in_srgb,var(--color-accent-400)_100%,transparent)]"
            >
              <Crown className="size-4" /> Mua VIP
            </Link>
            <p className="mt-3 text-xs text-stone-500">
              {role === "guest" ? "Đăng nhập bằng Telegram rồi chuyển khoản VietQR – admin duyệt trong ít phút." : "Tài khoản của bạn đang ở gói Free."}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
