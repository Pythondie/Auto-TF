"use client";

// Bo chon theme: the xem truoc SONG (moi the mang data-theme rieng -> hien dung mau / font / radius
// cua theme do, khong can style inline). Radio that (an) -> phim mui ten / Tab / Space dung chuan a11y.
import { Check, Keyboard } from "lucide-react";
import { useTheme } from "./ThemeProvider";

export default function ThemeSwitcher({ compact = false }) {
  const { theme, themes, setTheme } = useTheme();
  return (
    <fieldset data-testid="theme-switcher">
      <legend className="sr-only">Chọn giao diện</legend>
      <div className={`grid gap-2 ${compact ? "grid-cols-2" : "grid-cols-2 @lg:grid-cols-3 @3xl:grid-cols-5"}`}>
        {themes.map((t) => {
          const selected = t.id === theme;
          return (
            <label
              key={t.id}
              data-theme={t.id}
              data-testid={`theme-option-${t.id}`}
              className={[
                "group/theme relative isolate flex min-h-[7.5rem] cursor-pointer flex-col justify-between overflow-hidden rounded-panel p-3",
                "bg-[var(--bg)] font-sans text-stone-200 transition duration-200 ease-[var(--ease-standard)]",
                "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--ring)]",
                selected ? "neon-frame-active" : "neon-frame hover:-translate-y-0.5",
              ].join(" ")}
            >
              <input type="radio" name="ui-theme" value={t.id} checked={selected} onChange={() => setTheme(t.id)} className="sr-only" />
              <span aria-hidden="true" className="theme-bg pointer-events-none absolute inset-0 -z-10" />
              <span aria-hidden="true" className="pointer-events-none absolute -right-6 -top-8 -z-10 size-24 rounded-full bg-[var(--glow-a)] blur-2xl" />
              <span className="flex items-start justify-between gap-2">
                <span className="font-display text-lg leading-tight text-stone-100">{t.label}</span>
                <span aria-hidden="true" className={`grid size-5 shrink-0 place-items-center rounded-full border ${selected ? "border-accent-400 bg-accent-400 text-black" : "border-white/20"}`}>
                  {selected && <Check className="size-3" strokeWidth={3} />}
                </span>
              </span>
              <span className="mt-2 line-clamp-2 text-xs text-stone-400">{t.tagline}</span>
              <span aria-hidden="true" className="mt-2 flex items-center gap-1.5">
                <span className="size-3 rounded-full bg-accent-400" />
                <span className="size-3 rounded-full bg-blood-500" />
                <span className="size-3 rounded-full bg-stone-300" />
                <span className="ml-auto truncate font-mono text-xs text-stone-500">{t.fonts}</span>
              </span>
            </label>
          );
        })}
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-xs text-stone-500">
        <Keyboard className="size-3.5 shrink-0" aria-hidden="true" />
        Phím tắt: <kbd className="rounded border border-white/15 px-1 font-mono">Ctrl</kbd>+<kbd className="rounded border border-white/15 px-1 font-mono">Shift</kbd>+<kbd className="rounded border border-white/15 px-1 font-mono">T</kbd>
        <span className="text-stone-500">(hoặc Alt + Shift + T)</span>
      </p>
    </fieldset>
  );
}
