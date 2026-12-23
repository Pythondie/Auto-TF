// Dung tai nguyen tinh cho the GitHub profile (web/lib/gh-profile) - chay tay khi doi anh / stack / ten:
//   cd tools/gh-profile && npm ci && npm run build [-- duong/dan/anh.jpg]
// Dau vao : web/lib/gh-profile/config.json, tools/gh-profile/avatar.jpg (tuy chon - thieu -> ve hinh nguoi mau "Sample photo")
// Dau ra  : web/lib/gh-profile/assets.generated.json
//   - fonts : JetBrains Mono 400/700, cat con dung bo ky tu can (ASCII in duoc + moi ky tu trong config), base64 woff2,
//             tach 2 mat latin / vietnamese kem unicode-range (trinh duyet tu ghep)
//   - icons : path SVG (viewBox 24) cua simple-icons cho stack + links
//   - avatar: luoi 40x40, moi o 0 = nen, 1..7 = do sang (1 toi nhat); the header tu dao bang mau theo che do sang / toi.
//             Nen: loang mau tu vien (nen tron), "avatarMask": "ellipse" (giu oval quanh dau - nen lon xon) hoac
//             "avatarMask": { "keep": "#D6A29D", "tol": 55, "light": true } (giu chu the theo mau - anh hoat hinh)
//             Muc sang: can bang histogram (anh chup) hoac "avatarLevels": "linear" (anh hoat hinh, mau phang)
// Thu vien chi dung o day (khong vao bundle web): sharp, simple-icons, subset-font, @fontsource/jetbrains-mono.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import sharp from "sharp";
import subsetFont from "subset-font";
import * as icons from "simple-icons";

const here = dirname(fileURLToPath(import.meta.url));
const libDir = join(here, "../../web/lib/gh-profile");
const cfg = JSON.parse(readFileSync(join(libDir, "config.json"), "utf8"));
const GRID = 40;

// ---------------------------------------------------------------- font
const fsDir = join(here, "node_modules/@fontsource/jetbrains-mono");
function ranges(weight) {
  const css = readFileSync(join(fsDir, `${weight}.css`), "utf8");
  const out = {};
  for (const block of css.split("@font-face").slice(1)) {
    const sub = block.match(/jetbrains-mono-([a-z-]+)-\d+-normal\.woff2/)?.[1];
    const range = block.match(/unicode-range:\s*([^;]+);/)?.[1];
    if (sub && range) out[sub] = range.trim();
  }
  return out;
}
const inRange = (cp, range) => range.split(",").some((part) => {
  const [a, b] = part.trim().replace(/^U\+/i, "").split("-");
  const lo = parseInt(a, 16);
  const hi = b ? parseInt(b, 16) : lo;
  return cp >= lo && cp <= hi;
});
const strings = [];
(function walk(v) {
  if (typeof v === "string") strings.push(v);
  else if (Array.isArray(v)) v.forEach(walk);
  else if (v && typeof v === "object") Object.values(v).forEach(walk);
})(cfg);
let ascii = "";
for (let c = 0x20; c < 0x7f; c++) ascii += String.fromCharCode(c);
const charset = [...new Set([...ascii, "·", "…", "–", ...strings.join("").normalize("NFC")])];

const fonts = {};
for (const weight of [400, 700]) {
  const r = ranges(weight);
  fonts[weight] = [];
  for (const sub of ["latin", "vietnamese"]) {
    const chars = charset.filter((ch) => inRange(ch.codePointAt(0), r[sub]));
    if (!chars.length) continue;
    const src = readFileSync(join(fsDir, `files/jetbrains-mono-${sub}-${weight}-normal.woff2`));
    const buf = await subsetFont(src, chars.join(""), { targetFormat: "woff2" });
    fonts[weight].push({ subset: sub, range: r[sub], woff2: buf.toString("base64") });
  }
}

// ---------------------------------------------------------------- icons
const iconOut = {};
const LINE = new Set(["code", "heart", "mail"]); // icon net ve san trong render.ts
for (const slug of [...cfg.stack.map((s) => s.icon), ...cfg.links.map((l) => l.icon)].filter((x) => x && !LINE.has(x))) {
  const key = `si${slug[0].toUpperCase()}${slug.slice(1)}`;
  const icon = icons[key];
  if (!icon) {
    console.warn(`! simple-icons khong co "${slug}" -> the se ve icon net don gian`);
    continue;
  }
  iconOut[slug] = { title: icon.title, path: icon.path };
}

// ---------------------------------------------------------------- avatar
async function avatarCells(file) {
  let img = sharp(file).rotate();
  const meta = await img.metadata();
  const w = meta.autoOrient?.width ?? meta.width;
  const h = meta.autoOrient?.height ?? meta.height;
  if (cfg.avatarCrop) {
    // avatarCrop: { left, top, size } theo ti le 0..1 cua canh ngan - cat sat tu toc toi cam
    const s = Math.min(w, h);
    const size = Math.round(cfg.avatarCrop.size * s);
    // top / left am: them le (mau den, nam ngoai chu the) de dua chu the vao giua khi anh bi cat sat mep
    const top = Math.round(cfg.avatarCrop.top * h);
    const left = Math.round(cfg.avatarCrop.left * w);
    const padT = Math.max(0, -top);
    const padL = Math.max(0, -left);
    if (padT || padL) img = sharp(await img.extend({ top: padT, left: padL, background: { r: 0, g: 0, b: 0 } }).toBuffer());
    img = img.extract({ left: left + padL, top: top + padT, width: size, height: size });
    img = sharp(await img.toBuffer());
  }
  const { data } = await img.resize(GRID, GRID, { fit: "cover", position: sharp.strategy.attention }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (i) => [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
  // Nen: loang tu vien anh, o nao gan mau nen trung binh cua vien -> o trong
  const border = [];
  for (let i = 0; i < GRID; i++) border.push(i, (GRID - 1) * GRID + i, i * GRID, i * GRID + GRID - 1);
  const avg = [0, 1, 2].map((k) => border.reduce((s, i) => s + px(i)[k], 0) / border.length);
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const bg = new Uint8Array(GRID * GRID);
  if (cfg.avatarMask === "ellipse") {
    // Anh nen khong tron (tuong / goi gan mau da): bo loang mau, giu hinh oval quanh dau - cat sat toc toi cam truoc
    for (let i = 0; i < GRID * GRID; i++) {
      const x = i % GRID;
      const y = (i - x) / GRID;
      if (((x - 19.5) / 18.5) ** 2 + ((y - 20) / 20.5) ** 2 > 1) bg[i] = 1;
    }
  }
  const lum = (i) => { const [r, g, b] = px(i); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const N4 = (i) => {
    const x = i % GRID;
    const y = (i - x) / GRID;
    return [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < GRID && b < GRID).map(([a, b]) => b * GRID + a);
  };
  if (cfg.avatarMask && typeof cfg.avatarMask === "object") {
    // Mat na theo MAU chu the (hop anh hoat hinh, nen lon xon): o gan mau "keep" (+ o rat sang neu "light", vd tai trang)
    // la chu the; vung khong phai chu the ma khong cham vien (mat, mui, mieng) duoc lap lai; chi giu mang lien thong lon nhat
    const keep = [1, 3, 5].map((k) => parseInt(cfg.avatarMask.keep.slice(k, k + 2), 16));
    const tol = cfg.avatarMask.tol ?? 55;
    const subject = (i) => dist(px(i), keep) < tol || (cfg.avatarMask.light && lum(i) > 205);
    const q = border.filter((i) => !subject(i));
    q.forEach((i) => { bg[i] = 1; });
    while (q.length) for (const j of N4(q.pop())) if (!bg[j] && !subject(j)) { bg[j] = 1; q.push(j); }
    const comp = new Int32Array(GRID * GRID).fill(-1);
    const sizes = [];
    for (let i = 0; i < GRID * GRID; i++) {
      if (bg[i] || comp[i] >= 0) continue;
      const id = sizes.length;
      let n = 0;
      const st = [i];
      comp[i] = id;
      while (st.length) { const c = st.pop(); n++; for (const j of N4(c)) if (!bg[j] && comp[j] < 0) { comp[j] = id; st.push(j); } }
      sizes.push(n);
    }
    const big = sizes.indexOf(Math.max(...sizes));
    for (let i = 0; i < GRID * GRID; i++) if (comp[i] !== big) bg[i] = 1;
  }
  // "avatarErase": [[x0, y0, x1, y1], ...] (o luoi, gom ca 2 dau) -> xoa thanh nen. Vd anh cat mat dinh dau: khoet giua
  // 2 tai de tai noi thanh 2 u tron thay vi dinh lien vao dau
  for (const [x0, y0, x1, y1] of cfg.avatarErase ?? []) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) bg[y * GRID + x] = 1;
  }
  const queue = cfg.avatarMask ? [] : border.filter((i) => dist(px(i), avg) < 42);
  queue.forEach((i) => { bg[i] = 1; });
  while (queue.length) {
    const i = queue.pop();
    const x = i % GRID;
    const y = (i - x) / GRID;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
      const j = ny * GRID + nx;
      if (!bg[j] && dist(px(j), avg) < 42 && dist(px(j), px(i)) < 26) { bg[j] = 1; queue.push(j); }
    }
  }
  // Do sang -> 7 muc theo phan vi (can bang histogram) de mat ro net du anh toi / sang
  const fg = [];
  for (let i = 0; i < GRID * GRID; i++) if (!bg[i]) fg.push(lum(i));
  fg.sort((a, b) => a - b);
  // "avatarLevels": "linear" -> chia deu khoang sang (hop anh hoat hinh mang mau phang: khong khuech dai nhieu tren mat)
  const lo = fg[Math.floor(fg.length * 0.02)] ?? 0;
  const hi = fg[Math.floor(fg.length * 0.98)] ?? 255;
  const cut = cfg.avatarLevels === "linear"
    ? [1, 2, 3, 4, 5, 6].map((k) => lo + ((hi - lo) * k) / 7)
    : [1, 2, 3, 4, 5, 6].map((k) => fg[Math.floor((k / 7) * (fg.length - 1))] ?? 0);
  let out = "";
  for (let i = 0; i < GRID * GRID; i++) out += bg[i] ? "0" : String(1 + cut.filter((c) => lum(i) > c).length);
  return out;
}

function silhouette() {
  // Hinh nguoi mau (dau + vai) - chi dung khi chua co avatar.jpg
  let out = "";
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const head = ((x - 19.5) / 8.5) ** 2 + ((y - 15) / 10.5) ** 2;
      const body = ((x - 19.5) / 17) ** 2 + ((y - 41) / 13) ** 2;
      if (head <= 1) out += String(Math.min(7, Math.max(3, Math.round(7 - head * 3 - (y - 6) / 9))));
      else if (body <= 1 && y > 27) out += String(Math.max(1, Math.round(3 - body * 2)));
      else out += "0";
    }
  }
  return out;
}

// Anh: tham so dong lenh (node build-assets.mjs duong/dan/anh.jpg) hoac tools/gh-profile/avatar.jpg
const avatarFile = process.argv[2] || join(here, "avatar.jpg");
const hasAvatar = existsSync(avatarFile);
const avatar = { size: GRID, sample: !hasAvatar, cells: hasAvatar ? await avatarCells(avatarFile) : silhouette() };

writeFileSync(join(libDir, "assets.generated.json"), `${JSON.stringify({ fonts, icons: iconOut, avatar })}\n`);
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
console.log(`fonts: ${Object.entries(fonts).map(([w, f]) => `${w}=${f.map((x) => `${x.subset}:${kb(x.woff2.length)}`).join("+")}`).join(" ")}`);
console.log(`icons: ${Object.keys(iconOut).length}  avatar: ${hasAvatar ? avatarFile : "sample silhouette"}`);
for (let y = 0; y < GRID; y += 2) console.log(avatar.cells.slice(y * GRID, y * GRID + GRID).replace(/0/g, " "));
