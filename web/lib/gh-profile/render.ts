// Ve the SVG dong cho README GitHub profile - moi thu lam tu o vuong nhu bieu do dong gop (thuan, test duoc).
// Luat cua GitHub (the duoc nap nhu <img> qua camo): KHONG JavaScript, KHONG hover, KHONG file ngoai -> chi CSS keyframes
// ben trong SVG, font JetBrains Mono nhung base64. The khong biet khi nao duoc cuon toi nen moi the LAP: dung -> giu ->
// xoa -> dung lai (chu ky T giay), trang thai nghi luon la the hoan chinh; prefers-reduced-motion -> dung yen, hien du.
import { createHash } from "node:crypto";
import { langCells, levels, streaks, type GhData } from "./data";

export type Theme = "light" | "dark";
export type Font = { subset: string; range: string; woff2: string };
export type Assets = {
  fonts: Record<string, Font[]>;
  icons: Record<string, { title: string; path: string }>;
  avatar: { size: number; sample: boolean; cells: string };
};
export type Config = {
  username: string;
  name: string;
  role: string;
  location: string;
  about: { message: string; when: string }[];
  stack: { name: string; icon: string }[];
  projects: { name: string; url: string; description: string; language: string; tags: string[] }[];
  links: { label: string; icon: string; url: string }[];
};

type Pal = { bg: string; border: string; text: string; sub: string; sq: string[] };
export const PALETTE: Record<Theme, Pal> = {
  light: { bg: "#FBF3EC", border: "#EAD3CC", text: "#1E0B0C", sub: "#7A5E5A", sq: ["#F1E2DD", "#F7C6BF", "#F08A80", "#E1141A", "#9A0B10"] },
  dark: { bg: "#140A0B", border: "#2E1A1C", text: "#FBF3EC", sub: "#A98F8B", sq: ["#24100F", "#5A0D12", "#9A1218", "#E1141A", "#FF5A5E"] },
};

export const FULL = 1280;
export const HALF = 630;
const T = 12; // giay / chu ky dung-giu-xoa

// ------------------------------------------------------------------ tien ich
export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const r1 = (n: number) => Math.round(n * 10) / 10;
const chw = (size: number) => size * 0.6; // JetBrains Mono: moi ky tu rong 0.6em
const fit = (s: string, size: number, maxW: number) => {
  const max = Math.floor(maxW / chw(size));
  return [...s].length <= max ? s : `${[...s].slice(0, Math.max(1, max - 1)).join("").trimEnd()}…`;
};
function wrap(s: string, size: number, maxW: number, lines: number) {
  const max = Math.floor(maxW / chw(size));
  const out: string[] = [];
  let cur = "";
  for (const w of s.split(/\s+/)) {
    if (!cur) cur = w;
    else if (`${cur} ${w}`.length <= max) cur += ` ${w}`;
    else { out.push(cur); cur = w; }
  }
  if (cur) out.push(cur);
  if (out.length > lines) out.splice(lines - 1, out.length, out.slice(lines - 1).join(" "));
  return out.map((l) => fit(l, size, maxW));
}
export const shortHash = (s: string) => createHash("sha1").update(s).digest("hex").slice(0, 7);
const fmt = (n: number) => (n >= 1e6 ? `${r1(n / 1e6)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}k` : n >= 1e3 ? `${r1(n / 1e3)}k` : String(n));
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const md = (iso: string) => (iso ? `${MONTHS[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}` : "");
/** Khoang ngay: cung nam -> "Dec 14 - Dec 20", khac nam -> them nam. */
const range = (a: string, b: string) => (a.slice(0, 4) === b.slice(0, 4) ? `${md(a)} - ${md(b)}` : `${md(a)}, ${a.slice(0, 4)} - ${md(b)}, ${b.slice(0, 4)}`);
function seeded(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
}
const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a: string, b: string, t: number) => `#${hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
/** 7 sac do tu nhat toi dam cua bang mau (dung cho anh khuon mat). */
export function ramp(p: Pal) {
  const stops = p.sq.slice(1);
  return Array.from({ length: 7 }, (_, k) => {
    const t = (k / 6) * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(t));
    return mix(stops[i], stops[i + 1], t - i);
  });
}
const VI = /[\u0102\u0103\u0110\u0111\u0128\u0129\u0168\u0169\u01A0\u01A1\u01AF\u01B0\u0300-\u0309\u0323\u1EA0-\u1EF9\u20AB]/;

// ------------------------------------------------------------------ khung the
class Card {
  private delays = new Set<number>();
  readonly body: string[] = [];
  readonly w: number;
  readonly h: number;
  readonly theme: Theme;
  readonly p: Pal;
  constructor(w: number, h: number, theme: Theme) {
    this.w = w;
    this.h = h;
    this.theme = theme;
    this.p = PALETTE[theme];
  }
  /** Lop tre animation (luong tu 0.02 s) - dung chung lop thay vi style inline cho file nho. */
  d(sec: number) {
    const n = Math.max(0, Math.round(sec * 50));
    this.delays.add(n);
    return `d${n}`;
  }
  add(s: string) { this.body.push(s); return this; }
  text(x: number, y: number, s: string, size: number, opt: { cls?: string; anchor?: "middle" | "end"; fill?: string; extra?: string } = {}) {
    return `<text x="${r1(x)}" y="${r1(y)}" font-size="${size}"${opt.anchor ? ` text-anchor="${opt.anchor}"` : ""}${opt.fill ? ` fill="${opt.fill}"` : ""}${opt.cls ? ` class="${opt.cls}"` : ""}${opt.extra ?? ""}>${esc(s)}</text>`;
  }
  /** Tieu de nho: 3 o vuong + chu (giong nhan ```label``` cua GitHub). */
  title(label: string, x = 32, y = 46, right = "") {
    const sq = [2, 3, 4].map((l, i) => `<rect x="${x + i * 14}" y="${y - 12}" width="10" height="10" rx="2" fill="${this.p.sq[l]}" class="p ${this.d(0.05 + i * 0.08)}"/>`).join("");
    this.add(sq + this.text(x + 50, y - 2, label, 18, { cls: `b f ${this.d(0.3)}` }));
    if (right) this.add(this.text(this.w - 32, y - 2, right, 14, { cls: `s f ${this.d(0.4)}`, anchor: "end" }));
  }
  sample(label = "Sample data") {
    const w = label.length * 7.8 + 22;
    this.add(`<g><rect x="${r1(this.w - w - 20)}" y="${this.h - 40}" width="${r1(w)}" height="24" rx="6" fill="${this.p.sq[0]}" stroke="${this.p.border}"/>${this.text(this.w - 20 - w / 2, this.h - 23, label, 13, { cls: "s", anchor: "middle" })}</g>`);
  }
  render(title: string, fonts: Assets["fonts"], extraCss = "") {
    const body = this.body.join("");
    const p = this.p;
    const faces = Object.entries(fonts)
      .filter(([w]) => w === "400" || /class="(?:[^"]* )?b[ "]/.test(body))
      .flatMap(([w, list]) => list.filter((f) => f.subset !== "vietnamese" || VI.test(body.normalize("NFC")))
        .map((f) => `@font-face{font-family:JBM;font-weight:${w};src:url(data:font/woff2;base64,${f.woff2}) format("woff2");unicode-range:${f.range}}`));
    const css = [
      ...faces,
      `text{font-family:JBM,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;fill:${p.text}}`,
      `.s{fill:${p.sub}}.b{font-weight:700}`,
      `.p,.fl{transform-box:fill-box;transform-origin:center}`,
      `.p{animation:pop ${T}s infinite backwards}.f{animation:fade ${T}s infinite backwards}.fl{animation:flip ${T}s infinite backwards}`,
      `.dr{animation:drop ${T}s infinite backwards}`,
      `@keyframes pop{0%{opacity:0;transform:scale(.25)}4%{opacity:1;transform:scale(1)}86%{opacity:1;transform:scale(1)}91%,100%{opacity:0;transform:scale(.25)}}`,
      `@keyframes fade{0%{opacity:0}5%{opacity:1}86%{opacity:1}91%,100%{opacity:0}}`,
      `@keyframes flip{0%{opacity:0;transform:scaleX(0)}1%{opacity:1}5%{transform:scaleX(1)}86%{opacity:1;transform:scaleX(1)}90%{transform:scaleX(0)}91%,100%{opacity:0;transform:scaleX(0)}}`,
      `@keyframes drop{0%{opacity:0;transform:translateY(-90px)}4%{opacity:1;transform:translateY(0)}86%{opacity:1;transform:translateY(0)}91%,100%{opacity:0;transform:translateY(0)}}`,
      extraCss,
      [...this.delays].sort((a, b) => a - b).map((n) => `.d${n}{animation-delay:${(n / 50).toFixed(2)}s}`).join(""),
      `@media (prefers-reduced-motion:reduce){*{animation:none!important}}`,
    ].join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${this.w}" height="${this.h}" viewBox="0 0 ${this.w} ${this.h}" role="img" aria-label="${esc(title)}"><title>${esc(title)}</title><style>${css}</style><rect x=".5" y=".5" width="${this.w - 1}" height="${this.h - 1}" rx="18" fill="${p.bg}" stroke="${p.border}"/>${body}</svg>`;
  }
}

// Icon net don gian khi simple-icons khong co logo (viewBox 24)
const LINE_ICONS: Record<string, string> = {
  code: "M8 6 2 12l6 6M16 6l6 6-6 6M14 3l-4 18",
  heart: "M12 20s-7.5-4.6-9.3-9.2C1.4 7.4 3.6 4 7 4c2.1 0 3.7 1.2 5 3 1.3-1.8 2.9-3 5-3 3.4 0 5.6 3.4 4.3 6.8C19.5 15.4 12 20 12 20z",
  mail: "M3 5h18v14H3zM3 6l9 7 9-7",
};
function icon(a: Assets, slug: string, x: number, y: number, size: number, color: string, fallback = "code") {
  const s = size / 24;
  const si = slug ? a.icons[slug] : undefined;
  if (si) return `<path transform="translate(${r1(x)} ${r1(y)}) scale(${s.toFixed(3)})" d="${si.path}" fill="${color}"/>`;
  const d = LINE_ICONS[slug] ?? LINE_ICONS[fallback];
  return `<path transform="translate(${r1(x)} ${r1(y)}) scale(${s.toFixed(3)})" d="${d}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
}

// ------------------------------------------------------------------ font 5x7 cho ten
const GLYPHS: Record<string, string> = {
  A: "01110100011000111111100011000110001", B: "11110100011000111110100011000111110", C: "01110100011000010000100001000101110",
  D: "11100100101000110001100011001011100", E: "11111100001000011110100001000011111", F: "11111100001000011110100001000010000",
  G: "01110100011000010111100011000101111", H: "10001100011000111111100011000110001", I: "01110001000010000100001000010001110",
  J: "00111000100001000010000101001001100", K: "10001100101010011000101001001010001", L: "10000100001000010000100001000011111",
  M: "10001110111010110101100011000110001", N: "10001100011100110101100111000110001", O: "01110100011000110001100011000101110",
  P: "11110100011000111110100001000010000", Q: "01110100011000110001101011001001101", R: "11110100011000111110101001001010001",
  S: "01111100001000001110000010000111110", T: "11111001000010000100001000010000100", U: "10001100011000110001100011000101110",
  V: "10001100011000110001100010101000100", W: "10001100011000110101101011010101010", X: "10001100010101000100010101000110001",
  Y: "10001100010101000100001000010000100", Z: "11111000010001000100010001000011111", "0": "01110100011001110101110011000101110",
  "1": "00100011000010000100001000010001110", "2": "01110100010000100010001000100011111", "3": "11111000100010000010000011000101110",
  "4": "00010001100101010010111110001000010", "5": "11111100001111000001000011000101110", "6": "00110010001000011110100011000101110",
  "7": "11111000010001000100010000100001000", "8": "01110100011000101110100011000101110", "9": "01110100011000101111000010001001100",
  "-": "00000000000000011111000000000000000", ".": "00000000000000000000000000110001100", " ": "00000000000000000000000000000000000",
};
export function nameBitmap(name: string) {
  const chars = [...name.toUpperCase()].filter((c) => GLYPHS[c]).slice(0, 8);
  const cols = Math.max(1, chars.length * 6 - 1);
  const on = new Set<string>();
  chars.forEach((c, i) => {
    for (let k = 0; k < 35; k++) if (GLYPHS[c][k] === "1") on.add(`${i * 6 + (k % 5)},${Math.floor(k / 5)}`);
  });
  return { cols, rows: 7, on };
}

// ------------------------------------------------------------------ cac the
function header(cfg: Config, a: Assets, theme: Theme) {
  const c = new Card(FULL, 420, theme);
  const { p } = c;
  // Trai: anh mat 40x40 - dao sac theo che do de luon doc ra khuon mat (sang: diem toi = dam; toi: diem sang = sang)
  const shades = ramp(p);
  const n = a.avatar.size;
  const cell = 360 / n;
  const rects: string[] = [];
  for (let i = 0; i < n * n; i++) {
    const x = i % n;
    const y = (i - x) / n;
    const lv = +a.avatar.cells[i];
    const fill = lv === 0 ? p.sq[0] : theme === "light" ? shades[7 - lv] : shades[lv - 1];
    const dist = Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5);
    rects.push(`<rect x="${r1(40 + x * cell)}" y="${r1(30 + y * cell)}" width="${r1(cell - 1.4)}" height="${r1(cell - 1.4)}" rx="1.6" fill="${fill}" class="p ${c.d(dist * 0.05)}"/>`);
  }
  c.add(rects.join(""));
  // Phai: ten bang font 5x7 tren nen bieu do dong gop ngau nhien; dung o cua ten sang dan trai -> phai roi vet sang quet qua
  const bm = nameBitmap(cfg.name);
  const cols = bm.cols + 2;
  const rows = bm.rows + 2;
  const gx = 460;
  const gy = 70;
  const cs = Math.min(18, Math.floor((780 / cols) * 10) / 10);
  const rnd = seeded(cfg.name);
  const base: string[] = [];
  const lit: string[] = [];
  const clip: string[] = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const r = rnd();
      const lv = r < 0.55 ? 0 : r < 0.97 ? 1 : 2; // nen thua + nhat de chu sang (muc 4) noi ro
      const pos = `x="${r1(gx + x * cs)}" y="${r1(gy + y * cs)}" width="${r1(cs - 3)}" height="${r1(cs - 3)}" rx="2.5"`;
      base.push(`<rect ${pos} fill="${p.sq[lv]}" class="p ${c.d(0.1 + x * 0.025 + y * 0.01)}"/>`);
      if (bm.on.has(`${x - 1},${y - 1}`)) {
        lit.push(`<rect ${pos} fill="${p.sq[4]}" class="p ${c.d(1.7 + x * 0.045 + y * 0.012)}"/>`);
        clip.push(`<rect ${pos}/>`);
      }
    }
  }
  const gw = cols * cs;
  const gh = rows * cs;
  c.add(base.join("") + lit.join(""));
  c.add(`<defs><clipPath id="nm">${clip.join("")}</clipPath><linearGradient id="sw"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".6"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>`);
  c.add(`<g clip-path="url(#nm)"><rect class="sw" x="${gx - 180}" y="${gy}" width="160" height="${r1(gh)}" fill="url(#sw)"/></g>`);
  c.add(c.text(gx, gy - 22, `github.com/${cfg.username}`, 16, { cls: `s f ${c.d(0.4)}` }));
  c.add(c.text(gx, gy + gh + 64, fit(cfg.role, 40, 780), 40, { cls: `b f ${c.d(4.1)}` }));
  const ly = gy + gh + 110;
  c.add([0, 1, 2, 3].map((k) => `<rect x="${gx + (k % 2) * 9}" y="${ly - 20 + Math.floor(k / 2) * 9}" width="7" height="7" rx="1.5" fill="${p.sq[k === 3 ? 2 : 4]}" class="p ${c.d(4.3 + k * 0.05)}"/>`).join(""));
  c.add(c.text(gx + 30, ly - 3, fit(cfg.location, 24, 740), 24, { cls: `s f ${c.d(4.4)}` }));
  if (a.avatar.sample) c.sample("Sample photo");
  const sweep = `.sw{animation:sweep ${T}s infinite}@keyframes sweep{0%,36%{opacity:0;transform:translateX(0)}37%{opacity:1;transform:translateX(0)}52%{opacity:1;transform:translateX(${Math.round(gw + 200)}px)}53%,100%{opacity:0;transform:translateX(${Math.round(gw + 200)}px)}}`;
  return c.render(`${cfg.name} - ${cfg.role}, ${cfg.location}`, a.fonts, sweep);
}

function about(cfg: Config, a: Assets, theme: Theme) {
  const rows = cfg.about.slice(0, 6);
  const step = 58;
  const top = 116;
  const c = new Card(FULL, top + (rows.length - 1) * step + 50, theme);
  const { p } = c;
  c.add([2, 3, 4].map((l, i) => `<rect x="${32 + i * 20}" y="28" width="12" height="12" rx="3" fill="${p.sq[l]}"/>`).join(""));
  c.add(c.text(110, 39, `~/${cfg.username} $ git log --graph --decorate`, 16, { cls: "s" }));
  c.add(`<rect x="0" y="62" width="${FULL}" height="1" fill="${p.border}"/>`);
  const span = 2.16;
  const per = rows.length > 1 ? span / (rows.length - 1) : 0;
  if (rows.length > 1) c.add(`<rect class="gr" x="66" y="${top - 6}" width="2" height="${(rows.length - 1) * step}" fill="${p.sub}" opacity=".55"/>`);
  rows.forEach((r, i) => {
    const y = top + i * step;
    const d = 0.3 + i * per;
    const hash = shortHash(r.message);
    c.add(`<rect x="60" y="${y - 13}" width="14" height="14" rx="3" fill="${p.sq[i === 0 ? 4 : 3]}" class="p ${c.d(d)}"/>`);
    let x = 100;
    const parts = [c.text(x, y, hash, 20, { fill: p.sq[3], cls: `f ${c.d(d)}` })];
    x += chw(20) * 8;
    if (i === 0) {
      parts.push(c.text(x, y, "(HEAD -> main)", 20, { fill: p.sq[4], cls: `b f ${c.d(d + 0.05)}` }));
      x += chw(20) * 15;
    }
    const whenW = chw(18) * r.when.length;
    parts.push(c.text(x, y, fit(r.message, 20, FULL - 40 - whenW - 30 - x), 20, { cls: `f ${c.d(d + 0.1)}` }));
    parts.push(c.text(FULL - 40, y, r.when, 18, { cls: `s f ${c.d(d + 0.15)}`, anchor: "end" }));
    c.add(parts.join(""));
  });
  const css = `.gr{transform-box:fill-box;transform-origin:50% 0;animation:grow ${T}s infinite backwards .3s}@keyframes grow{0%{transform:scaleY(0)}18%{transform:scaleY(1)}86%{transform:scaleY(1);opacity:.55}91%,100%{transform:scaleY(1);opacity:0}}`;
  return c.render(`About ${cfg.name}: ${rows.map((r) => r.message).join("; ")}`, a.fonts, css);
}

function stack(cfg: Config, a: Assets, theme: Theme) {
  const items = cfg.stack.slice(0, 16);
  const rowsN = Math.max(1, Math.ceil(items.length / 8));
  const c = new Card(FULL, 78 + rowsN * 134 + 12, theme);
  const { p } = c;
  c.title("stack", 32, 46, `${items.length} tools`);
  items.forEach((s, i) => {
    const x = 38 + (i % 8) * 152;
    const y = 78 + Math.floor(i / 8) * 134;
    c.add(`<g class="fl ${c.d(0.3 + i * 0.12)}"><rect x="${x}" y="${y}" width="140" height="120" rx="12" fill="${p.sq[0]}" stroke="${p.border}"/>${icon(a, s.icon, x + 50, y + 20, 40, p.text)}${c.text(x + 70, y + 98, fit(s.name, 16, 128), 16, { anchor: "middle" })}</g>`);
  });
  return c.render(`Stack: ${items.map((s) => s.name).join(", ")}`, a.fonts);
}

export const towerBlocks = (n: number) => (n <= 0 ? 0 : Math.min(12, 1 + Math.round(Math.log10(n) * 3.5)));

function stats(cfg: Config, a: Assets, data: GhData, theme: Theme) {
  const c = new Card(HALF, 380, theme);
  const { p } = c;
  c.title("stats", 32, 46, "commits: last 12 months");
  const cols: [string, number][] = [["commits", data.commits], ["PRs", data.prs], ["issues", data.issues], ["stars", data.stars], ["repos", data.repos]];
  const baseY = 300;
  cols.forEach(([label, v], i) => {
    const cx = 75 + i * 120;
    const nb = towerBlocks(v);
    const blocks: string[] = [];
    for (let b = 0; b < nb; b++) {
      const lv = b === nb - 1 ? 4 : 1 + Math.min(2, Math.floor((b / Math.max(1, nb - 1)) * 3));
      blocks.push(`<rect x="${cx - 36}" y="${baseY - (b + 1) * 18}" width="72" height="14" rx="3" fill="${p.sq[lv]}" class="dr ${c.d(0.4 + i * 0.3 + b * 0.08)}"/>`);
    }
    if (!nb) blocks.push(`<rect x="${cx - 36}" y="${baseY - 4}" width="72" height="4" rx="2" fill="${p.border}"/>`);
    c.add(blocks.join(""));
    c.add(c.text(cx, baseY - Math.max(1, nb) * 18 - 14, fmt(v), 24, { cls: `b f ${c.d(0.5 + i * 0.3 + nb * 0.08)}`, anchor: "middle" }));
    c.add(c.text(cx, baseY + 30, label, 15, { cls: "s", anchor: "middle" }));
  });
  if (data.sample) c.sample();
  return c.render(`GitHub stats for ${cfg.username}: ${cols.map(([l, v]) => `${v} ${l}`).join(", ")}`, a.fonts);
}

function languages(cfg: Config, a: Assets, data: GhData, theme: Theme) {
  const c = new Card(HALF, 380, theme);
  const { p } = c;
  const list = langCells(data.languages);
  c.title("languages", 32, 46, "1 square = 1%");
  const colors = [p.sq[3], p.sq[4], p.sq[2], p.sq[1], p.sub];
  const owner: number[] = [];
  list.forEach((l, k) => { for (let i = 0; i < l.cells; i++) owner.push(k); });
  const cells: string[] = [];
  for (let i = 0; i < 100; i++) {
    const x = 40 + (i % 10) * 28;
    const y = 72 + Math.floor(i / 10) * 28;
    cells.push(`<rect x="${x}" y="${y}" width="24" height="24" rx="4" fill="${p.sq[0]}"/>`);
    if (owner[i] !== undefined) cells.push(`<rect x="${x}" y="${y}" width="24" height="24" rx="4" fill="${colors[owner[i]]}" class="p ${c.d(0.3 + i * 0.025)}"/>`);
  }
  c.add(cells.join(""));
  let start = 0;
  list.forEach((l, k) => {
    const y = 96 + k * 50;
    const d = 0.3 + (start + l.cells / 2) * 0.025;
    start += l.cells;
    c.add(`<rect x="350" y="${y - 15}" width="18" height="18" rx="4" fill="${colors[k]}" class="p ${c.d(d)}"/>`);
    c.add(c.text(380, y, fit(l.name, 18, 150), 18, { cls: `b f ${c.d(d)}` }));
    c.add(c.text(HALF - 32, y, `${l.pct < 0.1 ? "<0.1" : l.pct.toFixed(1)}%`, 16, { cls: `s f ${c.d(d + 0.1)}`, anchor: "end" }));
  });
  if (!list.length) c.add(c.text(350, 110, "No public code yet", 16, { cls: "s" }));
  if (data.sample) c.sample();
  return c.render(`Languages: ${list.map((l) => `${l.name} ${l.pct.toFixed(1)}%`).join(", ") || "none"}`, a.fonts);
}

function streak(cfg: Config, a: Assets, data: GhData, theme: Theme) {
  const c = new Card(FULL, 340, theme);
  const { p } = c;
  const st = streaks(data.days);
  const lv = levels(data.days);
  c.title("streak", 32, 46, `${st.total.toLocaleString("en-US")} contributions in the last year`);
  const step = 17;
  const gx = 40;
  const gy = 110;
  const startDow = data.days.length ? new Date(`${data.days[0].date}T00:00:00Z`).getUTCDay() : 0;
  const cells: string[] = [];
  const glow: string[] = [];
  const longest = new Map(st.longestDates.map((d, i) => [d, i]));
  const per = st.longestDates.length ? Math.min(0.12, 2.6 / st.longestDates.length) : 0;
  let lastMonth = -1;
  let lastLabel = -9;
  data.days.forEach((day, i) => {
    const slot = i + startDow;
    const col = Math.floor(slot / 7);
    const row = slot % 7;
    const x = gx + col * step;
    const y = gy + row * step;
    const m = +day.date.slice(5, 7) - 1;
    if (row === 0 || i === 0) {
      if (m !== lastMonth && col < 52 && col - lastLabel >= 3) {
        cells.push(c.text(x, gy - 10, MONTHS[m], 13, { cls: "s" }));
        lastLabel = col;
      }
      lastMonth = m;
    }
    cells.push(`<rect x="${x}" y="${y}" width="13.5" height="13.5" rx="3" fill="${p.sq[lv[i]]}" class="p ${c.d(0.1 + col * 0.025)}"/>`);
    const k = longest.get(day.date);
    if (k !== undefined) glow.push(`<rect x="${x - 1.5}" y="${y - 1.5}" width="16.5" height="16.5" rx="4" fill="${p.sq[4]}" stroke="${p.text}" stroke-opacity=".35" class="p ${c.d(1.6 + k * per)}"/>`);
  });
  c.add(cells.join("") + glow.join(""));
  // Chu giai muc mau
  const lx = gx + 53 * step - 5 * 17 - 50;
  c.add(c.text(lx - 10, 262, "Less", 13, { cls: "s", anchor: "end" }) + p.sq.map((col, i) => `<rect x="${lx + i * 17}" y="250" width="13.5" height="13.5" rx="3" fill="${col}"/>`).join("") + c.text(lx + 5 * 17 + 6, 262, "More", 13, { cls: "s" }));
  c.add(`<rect x="972" y="80" width="1" height="236" fill="${p.border}"/>`);
  const panel: [string, string, string][] = [
    ["Total contributions", st.total.toLocaleString("en-US"), data.days.length ? range(data.days[0].date, data.days[data.days.length - 1].date) : ""],
    ["Current streak", `${st.current.len} day${st.current.len === 1 ? "" : "s"}`, st.current.len ? range(st.current.start, st.current.end) : "start one today"],
    ["Longest streak", `${st.longest.len} day${st.longest.len === 1 ? "" : "s"}`, st.longest.len ? range(st.longest.start, st.longest.end) : "-"],
  ];
  panel.forEach(([label, value, sub], i) => {
    const y = 100 + i * 80;
    const d = 0.8 + i * 0.35;
    c.add(c.text(1000, y, label, 14, { cls: `s f ${c.d(d)}` }) + c.text(1000, y + 32, value, 28, { cls: `b f ${c.d(d + 0.1)}`, fill: i === 2 ? p.sq[4] : undefined }) + c.text(1000, y + 54, sub, 13, { cls: `s f ${c.d(d + 0.2)}` }));
  });
  if (data.sample) c.sample();
  return c.render(`Contribution streak: ${st.total} contributions, current ${st.current.len} days, longest ${st.longest.len} days`, a.fonts);
}

function projectsHead(cfg: Config, a: Assets, theme: Theme) {
  const c = new Card(FULL, 120, theme);
  const { p } = c;
  c.title("projects", 32, 46, "click a card to open");
  c.add(c.text(32, 92, `${cfg.projects.length} things I've built`, 28, { cls: `b f ${c.d(0.5)}` }));
  const rnd = seeded("projects");
  for (let y = 0; y < 3; y++) for (let x = 0; x < 16; x++) c.add(`<rect x="${FULL - 40 - (16 - x) * 16}" y="${62 + y * 16}" width="12" height="12" rx="2.5" fill="${p.sq[Math.floor(rnd() * 5)]}" class="p ${c.d(0.2 + x * 0.05 + y * 0.03)}"/>`);
  return c.render(`Projects: ${cfg.projects.map((x) => x.name).join(", ")}`, a.fonts);
}

function project(cfg: Config, a: Assets, theme: Theme, i: number) {
  const pr = cfg.projects[i];
  const c = new Card(HALF, 210, theme);
  const { p } = c;
  const rnd = seeded(pr.name);
  for (let y = 0; y < 3; y++) for (let x = 0; x < 5; x++) c.add(`<rect x="${HALF - 32 - (5 - x) * 14}" y="${28 + y * 14}" width="10" height="10" rx="2" fill="${p.sq[1 + Math.floor(rnd() * 4)]}" class="p ${c.d(0.1 + (x + y) * 0.07)}"/>`);
  c.add(c.text(32, 62, fit(pr.name, 26, HALF - 150), 26, { cls: `b f ${c.d(0.3)}` }));
  c.add(c.text(32, 90, fit(pr.url.replace(/^https?:\/\//, ""), 14, HALF - 150), 14, { cls: `s f ${c.d(0.4)}` }));
  wrap(pr.description, 17, HALF - 64, 2).forEach((l, k) => c.add(c.text(32, 126 + k * 24, l, 17, { cls: `f ${c.d(0.6 + k * 0.1)}` })));
  c.add(`<rect x="32" y="172" width="12" height="12" rx="3" fill="${p.sq[3]}" class="p ${c.d(0.9)}"/>` + c.text(52, 183, pr.language, 15, { cls: `s f ${c.d(0.9)}` }));
  let x = HALF - 32;
  [...pr.tags].slice(0, 3).reverse().forEach((t, k) => {
    const w = t.length * 8.4 + 20;
    x -= w;
    c.add(`<g class="f ${c.d(1.1 + k * 0.1)}"><rect x="${r1(x)}" y="165" width="${r1(w)}" height="26" rx="6" fill="${p.sq[0]}" stroke="${p.border}"/>${c.text(x + w / 2, 183, t, 14, { cls: "s", anchor: "middle" })}</g>`);
    x -= 8;
  });
  return c.render(`${pr.name}: ${pr.description}`, a.fonts);
}

function link(cfg: Config, a: Assets, theme: Theme, i: number) {
  const l = cfg.links[i];
  const c = new Card(300, 96, theme);
  const { p } = c;
  c.add(`<g class="p ${c.d(0.2)}">${icon(a, l.icon, 28, 32, 32, p.text, l.label.toLowerCase() === "donate" ? "heart" : "code")}</g>`);
  c.add(c.text(78, 58, fit(l.label, 22, 150), 22, { cls: `b f ${c.d(0.4)}` }));
  for (let k = 0; k < 3; k++) c.add(`<rect x="${236 + k * 14}" y="42" width="10" height="10" rx="2" fill="${p.sq[2 + k]}" class="p ${c.d(0.5 + k * 0.1)}"/>`);
  return c.render(`${l.label}: ${l.url}`, a.fonts);
}

function footer(cfg: Config, a: Assets, theme: Theme) {
  const c = new Card(FULL, 180, theme);
  const { p } = c;
  const cmd = "git push origin main";
  c.add(c.text(40, 58, "$", 22, { fill: p.sq[3], cls: "b" }));
  c.add(`<defs><clipPath id="ty"><rect class="ty" x="68" y="30" width="${r1(chw(22) * cmd.length + 4)}" height="40"/></clipPath></defs>`);
  c.add(`<g clip-path="url(#ty)">${c.text(68, 58, cmd, 22)}</g>`);
  c.add(c.text(40, 106, "Writing objects:", 18, { cls: `s f ${c.d(1.4)}` }));
  for (let i = 0; i < 30; i++) c.add(`<rect x="${250 + i * 20}" y="${92}" width="16" height="16" rx="3" fill="${p.sq[i < 10 ? 2 : i < 22 ? 3 : 4]}" class="p ${c.d(1.6 + i * 0.05)}"/>`);
  c.add(`<rect x="250" y="92" width="596" height="16" rx="3" fill="none" stroke="${p.border}"/>`);
  c.add(c.text(870, 106, "100%", 18, { cls: `b f ${c.d(3.1)}` }));
  c.add(c.text(40, 150, "Everything up-to-date", 22, { cls: `b f ${c.d(3.5)}`, fill: p.sq[4] }));
  c.add(c.text(FULL - 40, 150, `${cfg.username} · made of squares`, 14, { cls: `s f ${c.d(3.7)}`, anchor: "end" }));
  const css = `.ty{transform-box:fill-box;transform-origin:0 0;animation:type ${T}s infinite backwards .2s}@keyframes type{0%{transform:scaleX(0);animation-timing-function:steps(${cmd.length},end)}10%{transform:scaleX(1)}86%{transform:scaleX(1)}91%,100%{transform:scaleX(0)}}`;
  return c.render(`$ ${cmd} - Everything up-to-date`, a.fonts, css);
}

// ------------------------------------------------------------------ danh muc the
export function cardNames(cfg: Config) {
  return [
    "header", "about", "stack", "stats", "languages", "streak", "projects",
    ...cfg.projects.slice(0, 4).map((_, i) => `project-${i + 1}`),
    ...cfg.links.slice(0, 4).map((_, i) => `link-${i + 1}`),
    "footer",
  ];
}

export function renderCard(name: string, theme: Theme, cfg: Config, a: Assets, data: GhData): string | null {
  if (!cardNames(cfg).includes(name)) return null;
  const idx = Number(name.split("-")[1]) - 1;
  switch (name.replace(/-\d$/, "")) {
    case "header": return header(cfg, a, theme);
    case "about": return about(cfg, a, theme);
    case "stack": return stack(cfg, a, theme);
    case "stats": return stats(cfg, a, data, theme);
    case "languages": return languages(cfg, a, data, theme);
    case "streak": return streak(cfg, a, data, theme);
    case "projects": return projectsHead(cfg, a, theme);
    case "project": return project(cfg, a, theme, idx);
    case "link": return link(cfg, a, theme, idx);
    case "footer": return footer(cfg, a, theme);
    default: return null;
  }
}

/** Ten file `<the>-<light|dark>.svg` -> [the, theme] (hop le) hoac null. */
export function parseCardFile(file: string, cfg: Config): [string, Theme] | null {
  const m = /^([a-z]+(?:-[1-4])?)-(light|dark)\.svg$/.exec(file);
  return m && cardNames(cfg).includes(m[1]) ? [m[1], m[2] as Theme] : null;
}

// ------------------------------------------------------------------ README.md
export function readme(cfg: Config, base: string) {
  const pic = (name: string, alt: string, width: string) =>
    `<picture><source media="(prefers-color-scheme: dark)" srcset="${base}/gh-card/${name}-dark.svg"><img alt="${esc(alt)}" src="${base}/gh-card/${name}-light.svg" width="${width}"></picture>`;
  const linked = (url: string, inner: string) => `<a href="${esc(url)}">${inner}</a>`;
  const projects = cfg.projects.slice(0, 4);
  const links = cfg.links.slice(0, 4);
  const pairs: string[] = [];
  for (let i = 0; i < projects.length; i += 2) {
    pairs.push(projects.slice(i, i + 2).map((pr, k) => linked(pr.url, pic(`project-${i + k + 1}`, `${pr.name}: ${pr.description}`, "49%"))).join("\n"));
  }
  return [
    `<!-- The ve dong boi https://github.com/Pythondie/Auto-TF (web/lib/gh-profile) - sua noi dung trong config.json o do. -->`,
    `<div align="center">`,
    "",
    pic("header", `${cfg.name} - ${cfg.role}, ${cfg.location}`, "100%"),
    "",
    pic("about", `About ${cfg.name}`, "100%"),
    "",
    pic("stack", `Stack: ${cfg.stack.map((s) => s.name).join(", ")}`, "100%"),
    "",
    `${pic("stats", `GitHub stats of ${cfg.username}`, "49%")}\n${pic("languages", "Most used languages", "49%")}`,
    "",
    pic("streak", "Contribution streak", "100%"),
    "",
    pic("projects", "Projects", "100%"),
    "",
    pairs.join("\n\n"),
    "",
    links.map((l, i) => linked(l.url, pic(`link-${i + 1}`, l.label, "23%"))).join("\n"),
    "",
    pic("footer", "git push origin main - Everything up-to-date", "100%"),
    "",
    `</div>`,
    "",
  ].join("\n");
}
