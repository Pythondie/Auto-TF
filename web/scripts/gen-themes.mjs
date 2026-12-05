#!/usr/bin/env node
// Sinh web/app/themes.css — bang mau cho cac theme cua WebOS (chay lai khi doi bang mau goc):
//   node web/scripts/gen-themes.mjs
//
// Y tuong: giao dien dung class Tailwind v4 (text-stone-200, bg-white/10, text-accent-300...) va moi class
// do bien dich thanh var(--color-*). Moi theme chi can GHI DE cac bien mau / font / radius / blur tren
// <html data-theme="..."> -> toan bo UI doi theo, chuyen theme khong can reload, khong them JS.
//  - Theme toi: doi hue / chroma cua tung ho mau (oklch).
//  - Theme sang (Co Tu): dao thang mau (50 <-> 950) + dat lai do sang theo bang co dinh.
//  - Tu kiem tra tuong phan: cac sac do dung lam chu (<= 500) duoc chinh do sang toi khi dat >= 4.5:1
//    tren nen trang VA tren lop kinh pho bien nhat (nen + 6% trang).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const TW = fs.readFileSync(path.join(here, "../node_modules/tailwindcss/theme.css"), "utf8");
const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];

// ---------- mau: oklch <-> sRGB ----------
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
function oklchToRgb([L, C, H]) {
  const h = (H * Math.PI) / 180;
  const a = C * Math.cos(h), b = C * Math.sin(h);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3, m = m_ ** 3, s = s_ ** 3;
  const lin = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return lin.map((c) => clamp(c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055, 0, 1));
}
function rgbToOklch([r, g, b]) {
  const lin = [r, g, b].map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const l = Math.cbrt(0.4122214708 * lin[0] + 0.5363325363 * lin[1] + 0.0514459929 * lin[2]);
  const m = Math.cbrt(0.2119034982 * lin[0] + 0.6806995451 * lin[1] + 0.1073969566 * lin[2]);
  const s = Math.cbrt(0.0883024619 * lin[0] + 0.2817188376 * lin[1] + 0.6299787005 * lin[2]);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(a, bb), ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360];
}
const hex = (h) => rgbToOklch([1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255));
const toHex = (lch) => "#" + oklchToRgb(lch).map((c) => Math.round(c * 255).toString(16).padStart(2, "0")).join("");
const lum = (lch) => {
  const [r, g, b] = oklchToRgb(lch).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (x, y) => { const [a, b] = [lum(x), lum(y)].sort((p, q) => q - p); return (a + 0.05) / (b + 0.05); };
const mix = (x, y, t) => { // tron trong sRGB (giong color-mix in srgb)
  const a = oklchToRgb(x), b = oklchToRgb(y);
  return rgbToOklch(a.map((v, i) => v * (1 - t) + b[i] * t));
};

function twScale(name) {
  const out = {};
  for (const s of SHADES) {
    const m = TW.match(new RegExp(`--color-${name}-${s}:\\s*oklch\\(([\\d.]+)% ([\\d.]+) ([\\d.]+|none)\\)`));
    if (!m) throw new Error(`thieu ${name}-${s}`);
    out[s] = [Number(m[1]) / 100, Number(m[2]), m[3] === "none" ? 0 : Number(m[3])];
  }
  return out;
}
const fromHex = (obj) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, hex(v)]));

// ---------- bang goc (theme mac dinh "Tro Tan") ----------
// Vang tro: dung lai cac ma vang dang dung trong giao dien (d4a64a, e9c46a, f0d290...) de giu tinh than cu
const ACCENT = fromHex({ 50: "#fbf3df", 100: "#f6e3b0", 200: "#efd496", 300: "#e5c06a", 400: "#d4a64a", 500: "#b8892f", 600: "#9a7128", 700: "#7a5716", 800: "#563d10", 900: "#33240a", 950: "#1c1305" });
// Do tham (huyet / ruou vang)
const BLOOD = fromHex({ 50: "#fdecee", 100: "#f9d2d7", 200: "#f3a9b3", 300: "#f07a86", 400: "#e04c5d", 500: "#c8283c", 600: "#a3223a", 700: "#7f1d2d", 800: "#5b0f1f", 900: "#3a0811", 950: "#22060c" });
// Than (nen cua so / bang lenh): xam than am, khong tim
const INK_TRO = fromHex({ 50: "#f5f2ee", 100: "#e7e1da", 200: "#cfc6bc", 300: "#a99e92", 400: "#7d7268", 500: "#5a514a", 600: "#3f3833", 700: "#2a2521", 800: "#1c1916", 900: "#13110f", 950: "#0b0a09" });
const TW_FAMILIES = ["stone", "rose", "red", "emerald", "violet", "sky", "slate"];
const BASE = { ...Object.fromEntries(TW_FAMILIES.map((f) => [f, twScale(f)])), accent: ACCENT, blood: BLOOD, ink: INK_TRO };

// ---------- bien doi ----------
const shift = (scale, fn) => Object.fromEntries(SHADES.map((s) => [s, fn(scale[s], s)]));
const hueTo = (H, cMul = 1, cAdd = 0, lAdd = 0) => ([L, C]) => [clamp(L + lAdd, 0, 1), clamp(C * cMul + cAdd, 0, 0.32), H];
const mirror = (scale) => Object.fromEntries(SHADES.map((s) => [s, scale[1000 - s]]));
// Theme sang: do sang co dinh theo sac do (chu 200-400 toi, nen 800-950 sang)
const LIGHT_L = { 50: 0.2, 100: 0.25, 200: 0.31, 300: 0.37, 400: 0.43, 500: 0.49, 600: 0.62, 700: 0.73, 800: 0.83, 900: 0.895, 950: 0.935 };
const lightFamily = (scale, H, cMul = 0.9, cMax = 0.2, cMin = 0) => shift(mirror(scale), ([, C, h], s) => [LIGHT_L[s], clamp(C * cMul, cMin, cMax), H ?? h]);

// Pha Le (den trang + Liquid Glass): MOI ho mau ve xam trung tinh (chroma 0) -> giao dien chi con trang / den / xam,
// rieng Trai Dat (hinh nen WebGL) giu mau tu nhien. Ca cac ho Tailwind it dung (amber, pink...) cung ve xam.
const NEUTRAL = twScale("neutral");
const gray = (scale) => shift(scale, ([L]) => [L, 0, 0]);
// Nhan (accent) = bac sang: nut chinh la kinh bac voi chu den, chu nhan manh gan trang
const ACCENT_MONO = fromHex({ 50: "#ffffff", 100: "#fafafa", 200: "#f4f4f4", 300: "#ebebeb", 400: "#dedede", 500: "#cfcfcf", 600: "#b3b3b3", 700: "#9a9a9a", 800: "#4a4a4a", 900: "#242424", 950: "#0a0a0a" });
const INK_MONO = fromHex({ 50: "#f5f5f5", 100: "#e5e5e5", 200: "#c8c8c8", 300: "#a0a0a0", 400: "#737373", 500: "#525252", 600: "#383838", 700: "#262626", 800: "#181818", 900: "#0e0e0e", 950: "#050505" });
const MONO_EXTRA_FAMILIES = ["amber", "orange", "yellow", "lime", "green", "teal", "cyan", "blue", "indigo", "purple", "fuchsia", "pink", "gray", "zinc", "neutral"];

const THEMES = {
  "pha-le": {
    label: "Pha Lê",
    scheme: "dark",
    bg: hex("#000000"),
    families: {
      stone: gray(NEUTRAL),
      accent: ACCENT_MONO,
      blood: gray(NEUTRAL),
      ink: INK_MONO,
      rose: gray(NEUTRAL),
      red: gray(NEUTRAL),
      emerald: gray(NEUTRAL),
      violet: gray(NEUTRAL),
      sky: gray(NEUTRAL),
      slate: gray(NEUTRAL),
      ...Object.fromEntries(MONO_EXTRA_FAMILIES.map((f) => [f, gray(twScale(f))])),
    },
    white: hex("#ffffff"),
    black: hex("#000000"),
  },
  "tro-tan": {
    label: "Tro Tàn",
    scheme: "dark",
    bg: hex("#0b0a09"),
    families: {
      stone: BASE.stone,
      accent: ACCENT,
      blood: BLOOD,
      ink: INK_TRO,
      rose: shift(BASE.rose, hueTo(18, 0.85)),
      red: shift(BASE.red, hueTo(24, 0.9)),
      emerald: shift(BASE.emerald, hueTo(160, 0.75)),
      violet: shift(BASE.violet, hueTo(350, 0.5)), // tim -> ruou vang tro (khong con neon)
      sky: shift(BASE.sky, hueTo(225, 0.6)),
      slate: shift(BASE.slate, hueTo(60, 0.4)),
    },
    white: hex("#ffffff"),
    black: hex("#000000"),
  },
  "huyet-nguyet": {
    label: "Huyết Nguyệt",
    scheme: "dark",
    bg: hex("#070203"),
    families: {
      stone: shift(BASE.stone, hueTo(15, 1, 0.014)),
      accent: shift(ACCENT, ([L, C]) => [clamp(L - 0.02, 0, 1), clamp(C * 1.55 + 0.03, 0, 0.24), 24]),
      blood: shift(BLOOD, hueTo(14, 1.1)),
      ink: shift(INK_TRO, ([L, C]) => [L * 0.92, C + 0.022, 18]),
      rose: shift(BASE.rose, hueTo(10, 1)),
      red: shift(BASE.red, hueTo(22, 1)),
      emerald: shift(BASE.emerald, hueTo(155, 0.7)),
      violet: shift(BASE.violet, hueTo(355, 0.7)),
      sky: shift(BASE.sky, hueTo(230, 0.55)),
      slate: shift(BASE.slate, hueTo(15, 0.6)),
    },
    white: hex("#fff5f5"),
    black: hex("#000000"),
  },
  "bang-gia": {
    label: "Băng Giá",
    scheme: "dark",
    bg: hex("#04070d"),
    families: {
      stone: shift(BASE.stone, ([L, C]) => [L, C * 0.5 + 0.014, 245]),
      accent: shift(ACCENT, ([L, C]) => [clamp(L + 0.04, 0, 1), C * 0.62, 218]),
      blood: shift(BLOOD, hueTo(6, 0.85)),
      ink: shift(INK_TRO, ([L, C]) => [L * 0.98, C * 0.6 + 0.02, 250]),
      rose: shift(BASE.rose, hueTo(4, 0.9)),
      red: shift(BASE.red, hueTo(12, 0.9)),
      emerald: shift(BASE.emerald, hueTo(178, 0.8)),
      violet: shift(BASE.violet, hueTo(262, 0.6)),
      sky: BASE.sky,
      slate: BASE.slate,
    },
    white: hex("#f5f9ff"),
    black: hex("#000000"),
  },
  "co-tu": {
    label: "Cổ Tự",
    scheme: "light",
    bg: hex("#eee1c3"),
    families: {
      stone: lightFamily(BASE.stone, 66, 1, 0.045, 0.03),
      accent: lightFamily(ACCENT, 62, 0.95, 0.14),
      blood: lightFamily(BLOOD, 24, 0.9, 0.17),
      ink: shift(mirror(INK_TRO), ([, C], s) => [{ 50: 0.18, 100: 0.24, 200: 0.32, 300: 0.42, 400: 0.52, 500: 0.62, 600: 0.74, 700: 0.84, 800: 0.885, 900: 0.92, 950: 0.95 }[s], C * 0.6 + 0.03, 80]),
      rose: lightFamily(BASE.rose, 18, 0.85),
      red: lightFamily(BASE.red, 26, 0.85),
      emerald: lightFamily(BASE.emerald, 150, 0.8),
      violet: lightFamily(BASE.violet, 330, 0.55),
      sky: lightFamily(BASE.sky, 230, 0.7),
      slate: lightFamily(BASE.slate, 70, 0.6, 0.04, 0.025),
    },
    white: hex("#3a2a1a"), // "trang" = muc nau -> bg-white/5 thanh vet muc nhat tren giay
    black: hex("#f6edd8"), // "den" = giay sang -> lop phu bg-black/60 thanh giay mo
  },
};

// ---------- kiem tra / chinh tuong phan ----------
const TEXT_SHADES = { stone: [50, 100, 200, 300, 400, 500], accent: [100, 200, 300, 400], blood: [300, 400], rose: [200, 300, 400], red: [300, 400], emerald: [200, 300, 400], violet: [200, 300], sky: [200, 300] };
const report = [];
for (const [id, t] of Object.entries(THEMES)) {
  const surface = mix(t.bg, t.white, 0.06); // lop kinh pho bien: nen + 6% "trang"
  const dir = t.scheme === "dark" ? 1 : -1; // toi: lam sang chu; sang: lam toi chu
  for (const [fam, shades] of Object.entries(TEXT_SHADES)) {
    for (const s of shades) {
      let c = t.families[fam][s];
      let guard = 0;
      while ((contrast(c, t.bg) < 4.6 || contrast(c, surface) < 4.6) && guard++ < 80) c = [clamp(c[0] + dir * 0.005, 0, 1), c[1], c[2]];
      t.families[fam][s] = c;
      report.push({ theme: id, color: `${fam}-${s}`, bg: +contrast(c, t.bg).toFixed(2), glass: +contrast(c, surface).toFixed(2) });
    }
  }
}

// ---------- token khong phai mau ----------
const fmt = ([L, C, H]) => `oklch(${(L * 100).toFixed(1)}% ${C.toFixed(4)} ${H.toFixed(1)})`;
const rgbTriple = (lch) => oklchToRgb(lch).map((c) => Math.round(c * 255)).join(" ");

const EXTRA = {
  // Liquid Glass toan phan: kinh trong (nen 5% trang), mo manh, bong sang mep tren dam, vien trang mong; font Inter cho
  // ca tieu de (gon kieu Apple) -> chi tai 1 ho font chu.
  "pha-le": {
    "--font-sans": '"Inter Variable", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
    "--font-display": '"Inter Variable", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
    "--display-weight": "600", "--display-tracking": "-0.025em",
    "--radius-lg": "0.75rem", "--radius-xl": "1.125rem", "--radius-2xl": "1.5rem", "--radius-3xl": "2rem",
    "--radius-tile": "24px", "--radius-panel": "32px", "--radius-window": "28px", "--radius-control": "9999px",
    "--blur-xl": "24px", "--blur-2xl": "36px", "--blur-3xl": "48px",
    "--glass-bg": "rgb(255 255 255 / 0.05)", "--lg-spec": "255 255 255", "--lg-fill": "255 255 255", "--lg-sheen": "0.16", "--lg-tint": "rgb(255 255 255 / 0.03)", "--glass-border": "rgb(255 255 255 / 0.2)", "--glow-color": "rgb(255 255 255 / 0.32)",
    "--glow-a": "rgb(255 255 255 / 0.07)", "--glow-b": "rgb(255 255 255 / 0.04)", "--glow-c": "rgb(255 255 255 / 0.05)", "--glow-d": "rgb(255 255 255 / 0.03)",
    "--horizon": "rgb(255 255 255 / 0.04)", "--noise-opacity": "0.02", "--noise-blend": "normal",
    "--clock-color": "#ffffff", "--clock-glow": "0 0 28px rgb(255 255 255 / 0.28), 0 1px 2px rgb(0 0 0 / 0.6)",
    "--selection-bg": "rgb(255 255 255 / 0.92)", "--selection-fg": "#000",
    "--ring": "rgb(255 255 255 / 0.9)",
    "--scrollbar-thumb": "rgb(255 255 255 / 0.24)", "--scrollbar-track": "transparent",
    "--frame-shadow": "0 0 0 1px var(--glass-border), 0 10px 36px -14px rgb(0 0 0 / 0.7), inset 0 1px 0 rgb(255 255 255 / 0.28)",
    "--frame-shadow-active": "0 0 0 1px rgb(255 255 255 / 0.42), 0 0 32px -10px var(--glow-color), 0 14px 40px -14px rgb(0 0 0 / 0.75), inset 0 1px 0 rgb(255 255 255 / 0.36)",
    "--shade": "0 0 0", "--hairline": "rgb(255 255 255 / 0.5)",
    "--rain-rgb": "235 235 235", "--rain-alpha": "0.8", "--rain-mode": "rain",
    "--text-halo": "rgb(0 0 0 / 0.85)",
    "--theme-color": "#000000",
  },
  "tro-tan": {
    "--font-sans": '"Inter Variable", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
    "--font-display": '"Cormorant Garamond Variable", "Cormorant Garamond", Garamond, "Times New Roman", serif',
    "--display-weight": "500", "--display-tracking": "0.01em",
    "--radius-lg": "0.5rem", "--radius-xl": "0.75rem", "--radius-2xl": "1rem", "--radius-3xl": "1.5rem",
    "--radius-tile": "22px", "--radius-panel": "28px", "--radius-window": "22px", "--radius-control": "9999px",
    "--blur-xl": "18px", "--blur-2xl": "26px", "--blur-3xl": "34px",
    "--glass-bg": "rgb(22 18 15 / 0.4)", "--lg-spec": "255 246 228", "--lg-fill": "255 246 228", "--lg-sheen": "0.09", "--lg-tint": "rgb(201 162 92 / 0.05)", "--glass-border": "rgb(232 213 168 / 0.16)", "--glow-color": "rgb(201 162 92 / 0.5)",
    "--glow-a": "rgb(160 40 40 / 0.13)", "--glow-b": "rgb(201 162 92 / 0.08)", "--glow-c": "rgb(120 30 30 / 0.12)", "--glow-d": "rgb(90 70 40 / 0.12)",
    "--horizon": "rgb(200 60 40 / 0.05)", "--noise-opacity": "0.035", "--noise-blend": "normal",
    "--clock-color": "#f6efe3", "--clock-glow": "0 0 22px rgb(212 166 74 / 0.35), 0 0 2px rgb(240 210 144 / 0.5)",
    "--selection-bg": "rgb(163 34 58 / 0.85)", "--selection-fg": "#fff",
    "--ring": "rgb(229 192 106 / 0.9)",
    "--scrollbar-thumb": "rgb(229 192 106 / 0.28)", "--scrollbar-track": "transparent",
    "--frame-shadow": "0 0 0 1px var(--glass-border), 0 0 24px -12px var(--glow-color), inset 0 1px 0 rgb(255 255 255 / 0.05)",
    "--frame-shadow-active": "0 0 0 1px color-mix(in srgb, var(--glow-color) 55%, var(--glass-border)), 0 0 34px -10px var(--glow-color), inset 0 1px 0 rgb(255 255 255 / 0.07)",
    "--shade": "0 0 0", "--hairline": "rgb(229 192 106 / 0.5)",
    "--rain-rgb": "206 200 190", "--rain-alpha": "1", "--rain-mode": "rain",
    "--text-halo": "rgb(0 0 0 / 0.9)",
    "--theme-color": "#0b0a09",
  },
  "huyet-nguyet": {
    "--font-sans": '"Inter Variable", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
    "--font-display": '"Grenze Gotisch Variable", "Grenze Gotisch", "UnifrakturMaguntia", Georgia, serif',
    "--display-weight": "600", "--display-tracking": "0.02em",
    "--radius-lg": "0.125rem", "--radius-xl": "0.25rem", "--radius-2xl": "0.375rem", "--radius-3xl": "0.5rem",
    "--radius-tile": "14px", "--radius-panel": "16px", "--radius-window": "14px", "--radius-control": "9999px",
    "--blur-xl": "16px", "--blur-2xl": "24px", "--blur-3xl": "32px",
    "--glass-bg": "rgb(26 5 9 / 0.44)", "--lg-spec": "255 226 226", "--lg-fill": "255 226 226", "--lg-sheen": "0.08", "--lg-tint": "rgb(220 20 40 / 0.06)", "--glass-border": "rgb(248 113 113 / 0.22)", "--glow-color": "rgb(220 20 40 / 0.6)",
    "--glow-a": "rgb(190 18 38 / 0.2)", "--glow-b": "rgb(120 6 20 / 0.24)", "--glow-c": "rgb(255 60 60 / 0.06)", "--glow-d": "rgb(90 0 10 / 0.25)",
    "--horizon": "rgb(220 20 40 / 0.1)", "--noise-opacity": "0.05", "--noise-blend": "normal",
    "--clock-color": "#ffe9e9", "--clock-glow": "0 0 20px rgb(220 20 40 / 0.65), 0 0 2px rgb(255 120 120 / 0.8)",
    "--selection-bg": "rgb(190 18 38 / 0.9)", "--selection-fg": "#fff",
    "--ring": "rgb(255 90 100 / 0.95)",
    "--scrollbar-thumb": "rgb(220 40 60 / 0.35)", "--scrollbar-track": "transparent",
    "--frame-shadow": "0 0 0 1px var(--glass-border), 0 0 20px -10px var(--glow-color), inset 0 1px 0 rgb(255 200 200 / 0.05)",
    "--frame-shadow-active": "0 0 0 1px color-mix(in srgb, var(--glow-color) 70%, var(--glass-border)), 0 0 30px -8px var(--glow-color), inset 0 1px 0 rgb(255 200 200 / 0.07)",
    "--shade": "0 0 0", "--hairline": "rgb(255 80 90 / 0.55)",
    "--rain-rgb": "200 40 52", "--rain-alpha": "0.9", "--rain-mode": "rain",
    "--text-halo": "rgb(0 0 0 / 0.9)",
    "--theme-color": "#070203",
  },
  "bang-gia": {
    "--font-sans": '"Lexend Variable", "Inter Variable", -apple-system, "Segoe UI", system-ui, sans-serif',
    "--font-display": '"Space Grotesk Variable", "Space Grotesk", "Lexend Variable", system-ui, sans-serif',
    "--display-weight": "500", "--display-tracking": "-0.01em",
    "--radius-lg": "0.625rem", "--radius-xl": "1rem", "--radius-2xl": "1.25rem", "--radius-3xl": "1.75rem",
    "--radius-tile": "22px", "--radius-panel": "30px", "--radius-window": "26px", "--radius-control": "9999px",
    "--blur-xl": "22px", "--blur-2xl": "32px", "--blur-3xl": "44px",
    "--glass-bg": "rgb(190 220 255 / 0.07)", "--lg-spec": "240 248 255", "--lg-fill": "240 248 255", "--lg-sheen": "0.14", "--lg-tint": "rgb(125 211 252 / 0.05)", "--glass-border": "rgb(210 235 255 / 0.3)", "--glow-color": "rgb(125 211 252 / 0.55)",
    "--glow-a": "rgb(56 189 248 / 0.16)", "--glow-b": "rgb(148 163 184 / 0.14)", "--glow-c": "rgb(186 230 253 / 0.08)", "--glow-d": "rgb(30 64 175 / 0.18)",
    "--horizon": "rgb(186 230 253 / 0.06)", "--noise-opacity": "0.025", "--noise-blend": "normal",
    "--clock-color": "#f0f9ff", "--clock-glow": "0 0 24px rgb(125 211 252 / 0.5), 0 0 2px rgb(224 242 254 / 0.9)",
    "--selection-bg": "rgb(56 140 220 / 0.85)", "--selection-fg": "#fff",
    "--ring": "rgb(186 230 253 / 0.95)",
    "--scrollbar-thumb": "rgb(186 230 253 / 0.3)", "--scrollbar-track": "transparent",
    "--frame-shadow": "0 0 0 1px var(--glass-border), 0 0 30px -12px var(--glow-color), inset 0 1px 0 rgb(255 255 255 / 0.18)",
    "--frame-shadow-active": "0 0 0 1px color-mix(in srgb, var(--glow-color) 60%, var(--glass-border)), 0 0 40px -10px var(--glow-color), inset 0 1px 0 rgb(255 255 255 / 0.22)",
    "--shade": "2 6 16", "--hairline": "rgb(224 242 254 / 0.6)",
    "--rain-rgb": "235 245 255", "--rain-alpha": "1", "--rain-mode": "snow",
    "--text-halo": "rgb(2 6 16 / 0.9)",
    "--theme-color": "#04070d",
  },
  "co-tu": {
    "--font-sans": '"EB Garamond Variable", "EB Garamond", Garamond, Georgia, serif',
    "--font-display": '"EB Garamond Variable", "EB Garamond", Garamond, Georgia, serif',
    "--display-weight": "500", "--display-tracking": "0.015em",
    "--radius-lg": "0.25rem", "--radius-xl": "0.375rem", "--radius-2xl": "0.5rem", "--radius-3xl": "0.75rem",
    "--radius-tile": "16px", "--radius-panel": "18px", "--radius-window": "14px", "--radius-control": "9999px",
    "--blur-xl": "10px", "--blur-2xl": "14px", "--blur-3xl": "18px",
    "--glass-bg": "rgb(252 245 228 / 0.62)", "--lg-spec": "255 253 245", "--lg-fill": "96 64 32", "--lg-sheen": "0.45", "--lg-tint": "rgb(150 100 40 / 0.04)", "--glass-border": "rgb(110 76 40 / 0.28)", "--glow-color": "rgb(150 100 40 / 0.28)",
    "--glow-a": "rgb(160 110 50 / 0.16)", "--glow-b": "rgb(120 80 40 / 0.12)", "--glow-c": "rgb(190 150 90 / 0.14)", "--glow-d": "rgb(110 60 30 / 0.1)",
    "--horizon": "rgb(120 80 40 / 0.08)", "--noise-opacity": "0.16", "--noise-blend": "multiply",
    "--clock-color": "#3a2614", "--clock-glow": "0 1px 0 rgb(255 250 235 / 0.7)",
    "--selection-bg": "rgb(140 90 30 / 0.3)", "--selection-fg": "#2a1a0c",
    "--ring": "rgb(122 66 20 / 0.9)",
    "--scrollbar-thumb": "rgb(110 76 40 / 0.4)", "--scrollbar-track": "rgb(110 76 40 / 0.06)",
    "--frame-shadow": "0 0 0 1px var(--glass-border), 0 10px 26px -14px rgb(70 45 20 / 0.45), inset 0 1px 0 rgb(255 255 255 / 0.6)",
    "--frame-shadow-active": "0 0 0 1px rgb(110 76 40 / 0.45), 0 16px 36px -14px rgb(70 45 20 / 0.55), inset 0 1px 0 rgb(255 255 255 / 0.7)",
    "--shade": "70 45 20", "--hairline": "rgb(122 80 30 / 0.45)",
    "--rain-rgb": "120 86 50", "--rain-alpha": "0.75", "--rain-mode": "dust",
    "--text-halo": "rgb(255 250 235 / 0.85)",
    "--theme-color": "#eee1c3",
  },
};

// ---------- xuat CSS ----------
const DEFAULT_ID = "pha-le"; // = DEFAULT_THEME trong lib/themes.js
let css = `/* TU SINH boi web/scripts/gen-themes.mjs — khong sua tay. ${Object.keys(THEMES).length} theme: ${Object.values(THEMES).map((t) => t.label).join(" · ")}\n`
  + `   Ap dung bang <html data-theme="...">. Moi gia tri chu (<= 500) da kiem tra tuong phan >= 4.5:1 tren nen + lop kinh. */\n@layer base {\n`;
for (const [id, t] of Object.entries(THEMES)) {
  const sel = id === DEFAULT_ID ? `:root, [data-theme="${id}"]` : `[data-theme="${id}"]`;
  css += `  ${sel} {\n    color-scheme: ${t.scheme};\n    --bg: ${toHex(t.bg)};\n`;
  css += `    --color-white: ${fmt(t.white)};\n    --color-black: ${fmt(t.black)};\n`;
  for (const [fam, scale] of Object.entries(t.families)) {
    for (const s of SHADES) css += `    --color-${fam}-${s}: ${fmt(scale[s])};\n`;
  }
  for (const [k, v] of Object.entries(EXTRA[id])) css += `    ${k}: ${v};\n`;
  css += `    --text-rgb: ${rgbTriple(t.families.stone[200])};\n  }\n`;
}
css += "}\n";
fs.writeFileSync(path.join(here, "../app/themes.css"), css);

// @theme mac dinh (Pha Le) -> Tailwind sinh class text-accent-300, bg-ink-900, rounded-panel, font-display...
const tro = THEMES[DEFAULT_ID];
let tokens = `/* TU SINH boi web/scripts/gen-themes.mjs — token mac dinh (theme ${tro.label}) de Tailwind tao class; themes.css ghi de theo theme */\n@theme {\n`;
for (const fam of ["accent", "blood", "ink"]) for (const s of SHADES) tokens += `  --color-${fam}-${s}: ${fmt(tro.families[fam][s])};\n`;
for (const k of ["--font-display", "--radius-tile", "--radius-panel", "--radius-window", "--radius-control"]) tokens += `  ${k}: ${EXTRA[DEFAULT_ID][k]};\n`;
tokens += "}\n";
fs.writeFileSync(path.join(here, "../app/theme-tokens.css"), tokens);

// Danh sach theme cho JS (nhan, mau the-color, mau xem truoc) -> lib/themes.js dung chung client + server
const meta = Object.fromEntries(Object.entries(THEMES).map(([id, t]) => [id, {
  label: t.label, scheme: t.scheme, themeColor: EXTRA[id]["--theme-color"],
  swatch: [toHex(t.bg), toHex(t.families.accent[400]), toHex(t.families.blood[500]), toHex(t.families.stone[200])],
}]));
fs.writeFileSync(path.join(here, "../lib/themes.generated.json"), JSON.stringify(meta, null, 2) + "\n");

const worst = Object.keys(THEMES).map((id) => {
  const r = report.filter((x) => x.theme === id);
  const min = r.reduce((m, x) => Math.min(m, x.bg, x.glass), 99);
  return `${id}: chu thap nhat ${min.toFixed(2)}:1`;
});
console.log("themes.css OK —", worst.join(" · "));
