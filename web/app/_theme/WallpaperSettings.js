"use client";

// He thong > Giao dien: bat / tat hinh nen vu tru song + kinh khuc xa "giot nuoc". Luu localStorage (wallpaper.v1).
import { useEffect, useState } from "react";
import { Droplets, Orbit } from "lucide-react";
import { refractSupported, setWallpaperPrefs, SPACE_THEMES, useWallpaperPrefs } from "../_lib/wallpaper";
import { useTheme } from "./ThemeProvider";

function Toggle({ id, icon: Icon, label, hint, checked, onChange, disabled }) {
  return (
    <div className="flex items-start gap-3 py-1.5">
      <Icon className="mt-0.5 size-4 shrink-0 text-stone-500" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p id={`${id}-label`} className="text-sm text-stone-200">{label}</p>
        <p id={`${id}-hint`} className="text-xs text-stone-500">{hint}</p>
      </div>
      <button
        type="button"
        role="switch"
        data-testid={id}
        aria-checked={checked}
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-hint`}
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

export default function WallpaperSettings() {
  const { theme } = useTheme();
  const { space, refract } = useWallpaperPrefs();
  const [canRefract, setCanRefract] = useState(null);
  useEffect(() => setCanRefract(refractSupported()), []);
  const spaceTheme = SPACE_THEMES.has(theme);

  return (
    <div data-testid="wallpaper-settings" className="mt-3 border-t border-white/[0.06] pt-2">
      <Toggle
        id="wp-space"
        icon={Orbit}
        label="Hình nền vũ trụ sống"
        hint={spaceTheme
          ? "Trái Đất xoay, Mặt Trăng, sao lấp lánh, tinh vân và sao băng."
          : "Chỉ có ở theme tối — Cổ Tự giữ nền giấy để chữ dễ đọc."}
        checked={space}
        onChange={(v) => setWallpaperPrefs({ space: v })}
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
