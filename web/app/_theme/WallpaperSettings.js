"use client";

// He thong > Giao dien: chon hinh nen (anh toi gian 4K / Trai Dat / tat), anh den trang, kinh khuc xa "giot nuoc".
// Luu localStorage (wallpaper.v1).
import { useEffect, useState } from "react";
import { Check, Contrast, Droplets, Earth, Image as ImageIcon, Shuffle, Slash } from "lucide-react";
import { refractSupported, setWallpaperPrefs, SPACE_THEMES, useWallpaperPrefs } from "../_lib/wallpaper";
import { WALLPAPERS, wallpaperUrl } from "@/lib/wallpapers";
import { useTheme } from "./ThemeProvider";

function Toggle({ id, icon: Icon, label, hint, checked, onChange, disabled }) {
  return (
    <div className="flex items-start gap-3 py-1.5">
      <Icon className="mt-0.5 size-4 shrink-0 text-stone-500" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p id={`${id}-label`} className="text-sm text-stone-200">{label}</p>
        {hint && <p id={`${id}-hint`} className="text-xs text-stone-500">{hint}</p>}
      </div>
      <button
        type="button"
        role="switch"
        data-testid={id}
        aria-checked={checked}
        aria-labelledby={`${id}-label`}
        aria-describedby={hint ? `${id}-hint` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={[
          "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-300",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-300 disabled:opacity-50",
          checked ? "border-emerald-400/30 bg-emerald-500/25" : "border-white/10 bg-white/[0.06]",
        ].join(" ")}
      >
        <span
          aria-hidden="true"
          className={[
            "inline-block size-4 rounded-full bg-stone-100 shadow transition-transform duration-300 ease-[var(--ease-spring)]",
            checked ? "translate-x-[22px]" : "translate-x-[3px]",
          ].join(" ")}
        />
      </button>
    </div>
  );
}

const SPECIAL = [
  { id: "random", label: "Ngẫu nhiên", icon: Shuffle },
  { id: "earth", label: "Trái Đất", icon: Earth },
  { id: "none", label: "Tắt", icon: Slash },
];

function Tile({ selected, label, onSelect, children, mono }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={label}
      title={label}
      onClick={onSelect}
      className={[
        "group/wp relative isolate aspect-video overflow-hidden rounded-xl border bg-white/[0.04] transition duration-200",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)]",
        selected ? "border-white/70 shadow-[0_0_0_1px_rgb(255_255_255/0.5),0_0_18px_-6px_var(--glow-color)]" : "border-white/10 hover:border-white/30",
        mono ? "grayscale" : "",
      ].join(" ")}
    >
      {children}
      {selected && (
        <span aria-hidden="true" className="absolute right-1 top-1 grid size-4 place-items-center rounded-full bg-white text-black">
          <Check className="size-3" strokeWidth={3} />
        </span>
      )}
    </button>
  );
}

export default function WallpaperSettings() {
  const { theme } = useTheme();
  const { bg, mono, refract } = useWallpaperPrefs();
  const [canRefract, setCanRefract] = useState(null);
  useEffect(() => setCanRefract(refractSupported()), []);
  const spaceTheme = SPACE_THEMES.has(theme);

  return (
    <div data-testid="wallpaper-settings" className="mt-3 border-t border-white/[0.06] pt-2">
      <div className="flex items-start gap-3 py-1.5">
        <ImageIcon className="mt-0.5 size-4 shrink-0 text-stone-500" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p id="wp-bg-label" className="text-sm text-stone-200">Hình nền</p>
          {!spaceTheme && <p className="text-xs text-stone-500">Chỉ có ở theme tối — Cổ Tự giữ nền giấy để chữ dễ đọc.</p>}
        </div>
      </div>
      <div role="radiogroup" aria-labelledby="wp-bg-label" data-testid="wp-bg" className="grid grid-cols-3 gap-1.5 pb-2 @md:grid-cols-4">
        {SPECIAL.map(({ id, label, icon: Icon }) => (
          <Tile key={id} label={label} selected={bg === id} onSelect={() => setWallpaperPrefs({ bg: id, space: id !== "none" })}>
            <span className="flex size-full flex-col items-center justify-center gap-1 text-stone-300">
              <Icon className="size-4" aria-hidden="true" />
              <span className="text-[11px] leading-none">{label}</span>
            </span>
          </Tile>
        ))}
        {WALLPAPERS.map((w) => (
          <Tile key={w.id} label={w.label} mono={mono} selected={bg === w.id} onSelect={() => setWallpaperPrefs({ bg: w.id, space: true })}>
            {/* eslint-disable-next-line @next/next/no-img-element -- thumbnail nho, da qua /_next/image */}
            <img src={wallpaperUrl(w.src, 256, 60)} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
          </Tile>
        ))}
      </div>
      <Toggle
        id="wp-mono"
        icon={Contrast}
        label="Ảnh nền đen trắng"
        checked={mono}
        onChange={(v) => setWallpaperPrefs({ mono: v })}
      />
      <Toggle
        id="wp-refract"
        icon={Droplets}
        label="Kính giọt nước (khúc xạ)"
        hint={canRefract === false
          ? "Cần Chrome / Edge / Opera — trình duyệt này dùng kính mờ thường."
          : "Viền kính bẻ cong ảnh nền như giọt nước, tách màu nhẹ ở mép."}
        checked={refract && canRefract !== false}
        disabled={canRefract === false}
        onChange={(v) => setWallpaperPrefs({ refract: v })}
      />
    </div>
  );
}
