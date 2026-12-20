// Motion system v5 (Liquid Glass): token tap trung, nhanh giam chuyen dong / giam trong suot, vien chi bao segmented.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const glass = read("app/glass.css");
const globals = read("app/globals.css");

test("token chuyen dong + kinh co mat va nam trong khoang spec", () => {
  for (const t of ["--ease-out-soft", "--ease-in-out-soft", "--dur-press", "--dur-fast", "--dur-base", "--dur-slow", "--glass-bg-strong", "--glass-shadow", "--glass-highlight", "--text-primary", "--text-secondary", "--glass-press", "--glass-lift"]) {
    assert.match(glass, new RegExp(`${t}:`), `thieu token ${t}`);
  }
  assert.match(globals, /--ease-spring:\s*linear\(/);
  const ms = (name) => Number(glass.match(new RegExp(`--${name}:\\s*(\\d+)ms`))[1]);
  assert.ok(ms("dur-press") >= 120 && ms("dur-fast") <= 200, "phan hoi cham 120-200ms");
  assert.ok(ms("dur-base") >= 280 && ms("dur-base") <= 400, "doi trang thai 280-400ms");
  assert.ok(ms("dur-slow") >= 450 && ms("dur-slow") <= 650, "lop phu / xuat hien 450-650ms");
  const press = Number(glass.match(/--glass-press:\s*([\d.]+)/)[1]);
  assert.ok(press >= 0.96 && press <= 0.98, "nhan thu 0.96-0.98");
  // Khong ghi de mau theme nguoi dung tuy chinh
  assert.doesNotMatch(glass, /^\s*--glass-bg:/m);
  assert.doesNotMatch(glass, /^\s*--glass-border:/m);
});

test("moi chuyen dong moi co nhanh reduced-motion / reduced-transparency / khong backdrop-filter", () => {
  const rm = glass.slice(glass.lastIndexOf("@media (prefers-reduced-motion: reduce)"));
  for (const sel of [".lg-enter", ".lg-stagger > *", ".lg-seg-thumb[data-moving]", ".lg-knob", ".lg-nav"]) assert.ok(rm.includes(sel), `reduced-motion thieu ${sel}`);
  assert.match(glass, /@supports not \(\(backdrop-filter: blur\(1px\)\) or \(-webkit-backdrop-filter: blur\(1px\)\)\)/);
  assert.match(glass, /@media \(prefers-reduced-transparency: reduce\)/);
  assert.match(globals, /\.ui-dialog::backdrop \{ -webkit-backdrop-filter: none; backdrop-filter: none;/);
  // stagger: toi da 8 phan tu, phan con lai hien ngay
  assert.match(glass, /\.lg-stagger > :nth-child\(n \+ 9\) \{ animation: none; \}/);
  // hover chi tren thiet bi co con tro that
  assert.match(glass, /@media \(hover: hover\) and \(pointer: fine\) \{\s*\.lg-i:hover/);
});

test("chi animate transform / opacity: khong transition width / height / top / left trong lop kinh", () => {
  const v5 = glass.slice(glass.indexOf("MOTION SYSTEM v5 - tien ich"));
  assert.doesNotMatch(v5, /transition:[^;]*\b(width|height|top|left|margin)\b/);
  assert.doesNotMatch(v5, /@keyframes[^}]*\b(width|height|top|left):/);
});

test("segmented / tablist dang pill dung vien kinh truot (GlassThumb)", () => {
  const files = ["app/_apps/huyen-ui.js", "app/_apps/Calculator.js", "app/_apps/Phone.js", "app/_apps/Pomodoro.js", "app/_components/Toolbar.js", "app/cinema/_ui/CinemaHome.js"];
  for (const f of files) {
    const src = read(f);
    const seg = (src.match(/className=[^>]*\blg-seg\b/g) || []).length;
    const thumbs = (src.match(/<GlassThumb \/>/g) || []).length;
    assert.ok(seg > 0 && seg === thumbs, `${f}: moi khung lg-seg can dung 1 <GlassThumb />`);
  }
  const thumb = read("app/_components/glass/GlassThumb.js");
  assert.match(thumb, /aria-hidden="true"/);
  assert.doesNotMatch(thumb, /style=\{/, "khong style inline luc SSR (CSP)");
});

test("Modal: diem neo + sheet keo de dong tren dien thoai", () => {
  const modal = read("app/_ui/Modal.js");
  assert.match(modal, /--ui-origin/);
  assert.match(modal, /ui-sheet-grip/);
  assert.match(globals, /@keyframes ui-sheet-in/);
  assert.match(globals, /transform-origin: var\(--ui-origin, 50% 60%\)/);
});
