// Theme tuy bien cua VIP (/settings/theme): dung chung client + server (KHONG chua secret).
//  - Server: sanitizeThemeConfig() kiem tra NGHIEM truoc khi luu cot users.theme_config (Turso)
//    -> chi mau hex + so trong khoang cho phep, khong the chen CSS tuy y (url(), expression...).
//  - Client: themeVars() -> gia tri cho cac bien CSS toan cuc, ghi qua CSSOM (style.setProperty)
//    nen van hop CSP nonce (khong dung thuoc tinh style inline trong HTML).

export const THEME_VARS = ["--glass-bg", "--glass-border", "--glow-color"];

// Mac dinh "Cyberpunk Gothic": kinh den rat trong, vien tim nhat, quang neon tim (khop globals.css)
export const THEME_DEFAULTS = Object.freeze({
  glassBg: "#08060e",
  glassAlpha: 0.45,
  glassBorder: "#c4b5fd",
  borderAlpha: 0.22,
  glow: "#b026ff",
  glowAlpha: 0.65,
});

// Khoang gia tri hop le cua do trong suot (giu giao dien con doc duoc)
export const THEME_RANGES = Object.freeze({
  glassAlpha: [0.2, 0.95],
  borderAlpha: [0, 0.6],
  glowAlpha: [0, 1],
});

export const THEME_PRESETS = Object.freeze([
  { id: "gothic", label: "Cyberpunk Gothic", config: THEME_DEFAULTS },
  { id: "gold", label: "Hoàng kim", config: { glassBg: "#1c150b", glassAlpha: 0.72, glassBorder: "#f0d290", borderAlpha: 0.22, glow: "#f0d290", glowAlpha: 0.8 } },
  { id: "blood", label: "Huyết nguyệt", config: { glassBg: "#22090f", glassAlpha: 0.74, glassBorder: "#fb7185", borderAlpha: 0.2, glow: "#e11d48", glowAlpha: 0.7 } },
  { id: "frost", label: "Băng lam", config: { glassBg: "#0b1220", glassAlpha: 0.62, glassBorder: "#bae6fd", borderAlpha: 0.22, glow: "#7dd3fc", glowAlpha: 0.75 } },
  { id: "jade", label: "Ngọc lục bảo", config: { glassBg: "#071611", glassAlpha: 0.68, glassBorder: "#a7f3d0", borderAlpha: 0.2, glow: "#34d399", glowAlpha: 0.7 } },
  { id: "amethyst", label: "Thạch anh tím", config: { glassBg: "#140d22", glassAlpha: 0.7, glassBorder: "#ddd6fe", borderAlpha: 0.2, glow: "#a78bfa", glowAlpha: 0.75 } },
]);

const HEX_RE = /^#[0-9a-f]{6}$/;
const COLOR_KEYS = ["glassBg", "glassBorder", "glow"];
const ALPHA_KEYS = Object.keys(THEME_RANGES);

export class ThemeError extends Error {}

/**
 * Kiem tra + chuan hoa cau hinh theme. Nem ThemeError neu sai kieu / ngoai khoang.
 * Ket qua chi gom dung 6 khoa da biet (bo moi khoa la).
 */
export function sanitizeThemeConfig(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new ThemeError("Cấu hình theme không hợp lệ");
  const out = {};
  for (const key of COLOR_KEYS) {
    const v = String(input[key] ?? "").trim().toLowerCase();
    if (!HEX_RE.test(v)) throw new ThemeError(`Màu “${key}” phải có dạng #rrggbb`);
    out[key] = v;
  }
  for (const key of ALPHA_KEYS) {
    const n = Number(input[key]);
    const [min, max] = THEME_RANGES[key];
    if (!Number.isFinite(n) || n < min || n > max) throw new ThemeError(`Độ trong “${key}” phải trong khoảng ${min}–${max}`);
    out[key] = Math.round(n * 100) / 100;
  }
  return out;
}

/** Doc an toan (du lieu hong / cu -> null thay vi nem loi). */
export function parseThemeConfig(raw) {
  if (!raw) return null;
  try {
    return sanitizeThemeConfig(typeof raw === "string" ? JSON.parse(raw) : raw);
  } catch {
    return null;
  }
}

function rgb(hex, alpha) {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255} / ${alpha})`;
}

/** Cau hinh (da sanitize) -> { "--glass-bg": "rgb(...)", ... } + mang sang nen chinh (--glow-a). */
export function themeVars(config) {
  const c = parseThemeConfig(config) || THEME_DEFAULTS;
  return {
    "--glass-bg": rgb(c.glassBg, c.glassAlpha),
    "--glass-border": rgb(c.glassBorder, c.borderAlpha),
    "--glow-color": rgb(c.glow, c.glowAlpha),
    // Quang sang lon tren nen Gothic theo mau glow (nhat hon de khong choi)
    "--glow-a": rgb(c.glow, Math.round(c.glowAlpha * 0.5 * 100) / 100),
  };
}

export const CUSTOM_THEME_VARS = [...THEME_VARS, "--glow-a"];
