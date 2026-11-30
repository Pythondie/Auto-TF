"use client";

// Trinh tuy bien giao dien cua VIP: chon mau -> ap NGAY len toan trang (bien CSS qua CSSOM, hop CSP nonce),
// bam Luu -> POST /api/me/theme (server kiem tra VIP + sanitize nghiem) -> luu users.theme_config (Turso).
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Crown, Loader2, Palette, RotateCcw, Save, Sparkles } from "lucide-react";
import { GLASS_SURFACE, GlassLayers } from "../../../_components/GlassPanel";
import { api } from "../../../_lib/api";
import { applyTheme, setThemeConfig, usePlan } from "../../../_lib/plan";
import { THEME_DEFAULTS, THEME_PRESETS, THEME_RANGES, sanitizeThemeConfig } from "@/lib/theme";

const FIELDS = [
  { key: "glassBg", alpha: "glassAlpha", label: "Nền kính", cssVar: "--glass-bg", hint: "Màu & độ đậm của mọi tấm kính, cửa sổ, Dock." },
  { key: "glassBorder", alpha: "borderAlpha", label: "Viền kính", cssVar: "--glass-border", hint: "Đường viền sáng mảnh quanh tấm kính." },
  { key: "glow", alpha: "glowAlpha", label: "Ánh sáng", cssVar: "--glow-color", hint: "Quầng sáng khi rê chuột, huy hiệu VIP và nền." },
];

const same = (a, b) => Object.keys(THEME_DEFAULTS).every((k) => a?.[k] === b?.[k]);

/** Ban xem truoc: vai tam kinh / nut dung chung bien CSS toan cuc (khong style inline). */
export function ThemePreview() {
  return (
    <div className="grid gap-4 p-1 sm:grid-cols-2" data-testid="theme-preview">
      <div className={`${GLASS_SURFACE} rounded-2xl p-5`}>
        <GlassLayers />
        <div className="relative z-10">
          <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-stone-500">Xem trước</p>
          <h3 className="mt-2 font-display text-2xl text-stone-50">Đêm Gothic</h3>
          <p className="mt-2 text-sm leading-relaxed text-stone-400">Kính mờ, viền sáng và quầng sáng đổi theo lựa chọn của bạn – trên mọi trang.</p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-accent-100/60 bg-gradient-to-b from-accent-100 to-accent-500 px-2 font-mono text-[10px] font-bold leading-5 text-accent-950 vip-badge">
              <Crown className="size-3" strokeWidth={2.5} />VIP
            </span>
            <span className="rounded-full border border-[var(--glass-border)] px-3 py-1 text-xs text-stone-300">Viền kính</span>
            <span className="rounded-full px-3 py-1 text-xs text-stone-100 shadow-[0_0_24px_-4px_var(--glow-color)]">Ánh sáng</span>
          </div>
        </div>
      </div>
      <div className="glass-fill relative overflow-hidden rounded-2xl border border-[var(--glass-border)] p-5 backdrop-blur-2xl">
        <div aria-hidden="true" className="glass-edge" />
        <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-stone-500">Cửa sổ</p>
        <div className="mt-3 space-y-2">
          {["Rạp phim", "Thư viện", "Trạm Game"].map((t, i) => (
            <div key={t} className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-black/20 px-3 py-2 text-sm text-stone-300">
              {t}
              <span className={`size-2 rounded-full ${i === 0 ? "bg-accent-200 shadow-[0_0_10px_var(--glow-color)]" : "bg-stone-600"}`} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ColorRow({ field, cfg, onChange }) {
  const [min, max] = THEME_RANGES[field.alpha];
  return (
    <div className="rounded-2xl border border-white/[0.06] bg-black/20 p-4">
      <div className="flex items-center gap-3">
        <label className="relative grid size-11 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-xl border border-white/15 shadow-[inset_0_1px_0_color-mix(in_srgb,var(--color-white)_10%,transparent)]">
          <input type="color" value={cfg[field.key]} onChange={(e) => onChange({ [field.key]: e.target.value.toLowerCase() })}
            aria-label={`Chọn màu ${field.label}`} data-testid={`color-${field.key}`}
            className="absolute -inset-2 size-[calc(100%+1rem)] cursor-pointer border-0 bg-transparent p-0"
          />
        </label>
        <div className="min-w-0 flex-1">
          <p className="flex items-baseline justify-between gap-2 text-sm text-stone-100">
            {field.label}
            <code className="font-mono text-[11px] text-stone-500">{field.cssVar}</code>
          </p>
          <p className="truncate text-xs text-stone-500">{field.hint}</p>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <span className="w-16 shrink-0 font-mono text-[10px] uppercase tracking-[0.15em] text-stone-500">Độ đậm</span>
        <input type="range" min={min} max={max} step={0.01} value={cfg[field.alpha]}
          onChange={(e) => onChange({ [field.alpha]: Number(e.target.value) })}
          aria-label={`Độ đậm ${field.label}`} data-testid={`alpha-${field.alpha}`}
          className="h-1 flex-1 cursor-pointer accent-amber-300"
        />
        <span className="w-10 text-right font-mono text-xs tabular-nums text-stone-400">{Math.round(cfg[field.alpha] * 100)}%</span>
      </div>
    </div>
  );
}

export default function ThemeCustomizer({ initial, canSave }) {
  const plan = usePlan();
  const saved = plan.themeConfig ?? initial ?? null; // ban da luu (null = mac dinh)
  const [cfg, setCfg] = useState(() => ({ ...(saved || THEME_DEFAULTS) }));
  const [status, setStatus] = useState({ busy: false, error: "", ok: "" });
  const touched = useRef(false);

  // Ap ngay khi chinh (xem truoc toan trang); roi trang ma chua luu -> tra ve theme da luu
  useEffect(() => {
    if (touched.current) applyTheme(cfg);
  }, [cfg]);
  useEffect(() => () => applyTheme(), []);

  const dirty = !same(cfg, saved || THEME_DEFAULTS);
  const activePreset = useMemo(() => THEME_PRESETS.find((p) => same(p.config, cfg))?.id || null, [cfg]);

  function update(patch) {
    touched.current = true;
    setStatus((s) => ({ ...s, ok: "", error: "" }));
    setCfg((c) => ({ ...c, ...patch }));
  }

  async function persist(themeConfig) {
    setStatus({ busy: true, error: "", ok: "" });
    try {
      if (themeConfig) sanitizeThemeConfig(themeConfig); // bao loi som; server van kiem tra lai
      const res = await api("/api/me/theme", { method: "POST", body: JSON.stringify({ themeConfig }) });
      setThemeConfig(res.themeConfig);
      touched.current = false;
      setCfg({ ...(res.themeConfig || THEME_DEFAULTS) });
      setStatus({ busy: false, error: "", ok: themeConfig ? "Đã lưu – theme áp dụng trên mọi thiết bị của bạn." : "Đã trả về giao diện mặc định." });
    } catch (err) {
      setStatus({ busy: false, error: err.message || "Không lưu được – thử lại.", ok: "" });
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className={`${GLASS_SURFACE} rounded-3xl p-5 sm:p-6`}>
        <GlassLayers />
        <div className="relative z-10 space-y-5">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-full border border-accent-200/30 bg-accent-300/10 text-accent-100 shadow-[0_0_24px_-6px_var(--glow-color)]">
              <Palette className="size-5" />
            </span>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-accent-200/80">Đặc quyền VIP</p>
              <p className="text-sm text-stone-300">Đổi màu – thấy ngay trên toàn trang. Bấm Lưu để giữ lại.</p>
            </div>
          </div>

          <div>
            <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.3em] text-stone-500">Bảng màu dựng sẵn</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {THEME_PRESETS.map((p) => (
                <button key={p.id} type="button" onClick={() => update({ ...p.config })} data-testid={`preset-${p.id}`}
                  aria-pressed={activePreset === p.id}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs transition ${activePreset === p.id
                    ? "border-accent-200/50 bg-accent-300/10 text-accent-50"
                    : "border-white/10 bg-white/[0.03] text-stone-300 hover:border-white/20"}`}
                >
                  <span aria-hidden="true" className={`theme-swatch theme-swatch-${p.id} size-4 shrink-0 rounded-full border border-white/20`} />
                  <span className="truncate">{p.label}</span>
                  {activePreset === p.id && <Check className="ml-auto size-3.5 shrink-0" />}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {FIELDS.map((f) => <ColorRow key={f.key} field={f} cfg={cfg} onChange={update} />)}
          </div>

          {canSave ? (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button type="button" onClick={() => persist(cfg)} disabled={status.busy || !dirty} data-testid="theme-save"
                className="inline-flex items-center gap-2 rounded-full border border-accent-100/40 bg-gradient-to-b from-accent-200 to-accent-600 px-5 py-2.5 text-sm font-semibold text-accent-950 shadow-[0_0_24px_-6px_color-mix(in_srgb,var(--color-accent-400)_90%,transparent)] transition disabled:cursor-not-allowed disabled:opacity-50"
              >
                {status.busy ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} Lưu theme
              </button>
              <button type="button" onClick={() => persist(null)} disabled={status.busy || (!saved && !dirty)} data-testid="theme-reset"
                className="inline-flex items-center gap-2 rounded-full border border-white/10 px-4 py-2.5 text-sm text-stone-300 transition hover:border-white/20 disabled:opacity-40"
              >
                <RotateCcw className="size-4" /> Mặc định
              </button>
              {dirty && !status.busy && <span className="text-xs text-accent-200/80">Chưa lưu</span>}
            </div>
          ) : (
            <p className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-stone-400">
              Phiên admin chỉ xem thử được – theme được lưu theo tài khoản VIP (đăng nhập Telegram).
            </p>
          )}
          {status.error && <p role="alert" className="text-sm text-rose-300">{status.error}</p>}
          {status.ok && <p role="status" data-testid="theme-ok" className="flex items-center gap-1.5 text-sm text-emerald-300"><Sparkles className="size-4" />{status.ok}</p>}
        </div>
      </div>

      <div className="space-y-4">
        <ThemePreview />
        <p className="text-xs leading-relaxed text-stone-500">
          Theme chỉ gồm mã màu và độ đậm, được kiểm tra trên máy chủ trước khi lưu vào tài khoản. Hết hạn VIP thì giao diện tự trở về mặc định.
          {" "}<Link href="/" prefetch={false} className="text-accent-200/80 underline decoration-accent-200/30 underline-offset-2">Về Sảnh</Link> để xem theme trên màn hình chính.
        </p>
      </div>
    </div>
  );
}
