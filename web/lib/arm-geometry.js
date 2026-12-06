// Hinh hoc canh tay quy (thuan, khong DOM - dung chung client, test duoc):
// goc ban tay, diem co tay, chon phia chui ra, ke hoach cao la bai, duong cong canh tay uon eo + vien thon.
// Quy uoc ban tay goc (CreepyHand): co tay o goc, ngon chi +y. Goc quay duong = theo chieu kim dong ho (toa do man hinh).

const AXIS = { top: [0, 1], bottom: [0, -1], left: [1, 0], right: [-1, 0] };
/** Phap tuyen huong vao trong san khau cua tung mep. */
export const INWARD = AXIS;
export const SIDES = Object.keys(AXIS);
const z = (v) => v || 0; // bo -0

export function rotate(x, y, deg) {
  const r = (deg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return { x: x * c - y * s, y: x * s + y * c };
}

/** Goc quay ban tay de ngon chi theo huong (dx, dy). */
export const angleOf = (dx, dy) => z((Math.atan2(-dx, dy) * 180) / Math.PI);

/** Diem co tay de diem `frac` cua khung ban tay (rong w, cao h) nam dung `p` khi ban tay quay `deg`. */
export function wristFor(p, frac, wrist, w, h, deg) {
  const o = rotate((frac.x - wrist.x) * w, (frac.y - wrist.y) * h, deg);
  return { x: p.x - o.x, y: p.y - o.y };
}

/** Goc vai: diem ngoai mep san khau (W x H) noi canh tay chui vao. */
export function anchorOf(side, along, W, H, out = 70) {
  if (side === "top") return { x: along, y: -out };
  if (side === "bottom") return { x: along, y: H + out };
  if (side === "left") return { x: -out, y: along };
  return { x: W + out, y: along };
}

/**
 * Phia canh tay chui ra cho 1 la (toa do theo san khau): la trai nhat -> trai, phai nhat -> phai,
 * con lai theo hang (tren / duoi) hoac xen ke chan le. 1 la -> ngau nhien.
 */
export function sideFor(card, all, stage, i, rand = Math.random) {
  if (all.length <= 1) return SIDES[Math.floor(rand() * SIDES.length) % SIDES.length];
  const cx = (c) => c.left + c.width / 2;
  const xs = all.map(cx);
  const x = cx(card);
  if (x <= Math.min(...xs) + 4) return "left";
  if (x >= Math.max(...xs) - 4) return "right";
  const v = (card.top + card.height / 2) / stage.height;
  if (v < 0.4) return "top";
  if (v > 0.65) return "bottom";
  return i % 2 ? "bottom" : "top";
}

/** Diem tren la: a = ti le doc truc tinh tu mep phia canh tay, b = ti le ngang truc. */
export function cardPoint(rect, side, a, b) {
  const { left, top, width: w, height: h } = rect;
  if (side === "top") return { x: left + b * w, y: top + a * h };
  if (side === "bottom") return { x: left + b * w, y: top + (1 - a) * h };
  if (side === "left") return { x: left + a * w, y: top + b * h };
  return { x: left + (1 - a) * w, y: top + b * h };
}

/**
 * Ke hoach cao 1 la: ban tay chui tu `side`, ngon chi vao la; cam mong o phia xa (from) roi keo ve phia canh tay (to).
 * tips / center / wrist: ti le trong khung ban tay (CreepyHand RAKE_TIPS / RAKE / WRIST).
 * -> { theta, axis: "v"|"h", wFar, wNear (diem co tay), marks: [{x1,y1,x2,y2}] (% cua la), pull: [dx,dy] (huong giat) }
 */
export function rakePlan({ rect, side, hw, hh, tips, center, wrist, from = 0.86, to = 0.1 }) {
  const [dx, dy] = AXIS[side];
  const theta = angleOf(dx, dy);
  const axis = dx === 0 ? "v" : "h";
  const pFar = cardPoint(rect, side, from, 0.5);
  const pNear = cardPoint(rect, side, to, 0.5);
  const pct = (p) => ({ x: ((p.x - rect.left) / rect.width) * 100, y: ((p.y - rect.top) / rect.height) * 100 });
  const clamp = (v) => Math.max(4, Math.min(96, v));
  const marks = tips.map((t) => {
    const o = rotate((t.x - center.x) * hw, (t.y - center.y) * hh, theta);
    const a = pct(pFar);
    const b = pct(pNear);
    if (axis === "v") {
      const x = clamp(a.x + (o.x / rect.width) * 100);
      return { x1: x, y1: a.y, x2: x, y2: b.y };
    }
    const y = clamp(a.y + (o.y / rect.height) * 100);
    return { x1: a.x, y1: y, x2: b.x, y2: y };
  });
  return {
    theta,
    axis,
    wFar: wristFor(pFar, center, wrist, hw, hh, theta),
    wNear: wristFor(pNear, center, wrist, hw, hh, theta),
    marks,
    pull: [z(-dx), z(-dy)],
  };
}

/** Diem + tiep tuyen tren duong cong bac 3 (p0..p3) tai t. */
export function cubic(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  const da = -3 * u * u;
  const db = 3 * u * u - 6 * u * t;
  const dc = 6 * u * t - 3 * t * t;
  const dd = 3 * t * t;
  return {
    x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    y: a * p0.y + b * p1.y + c * p2.y + d * p3.y,
    tx: da * p0.x + db * p1.x + dc * p2.x + dd * p3.x,
    ty: da * p0.y + db * p1.y + dc * p2.y + dd * p3.y,
  };
}

/** Ham easing cubic-bezier(x1, y1, x2, y2) nhu CSS. */
export function bezierEase(x1, y1, x2, y2) {
  const f = (t, a, b) => 3 * a * (1 - t) * (1 - t) * t + 3 * b * (1 - t) * t * t + t * t * t;
  const df = (t, a, b) => 3 * a * (1 - t) * (1 - 3 * t) + 3 * b * t * (2 - 3 * t) + 3 * t * t;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let k = 0; k < 8; k += 1) {
      const e = f(t, x1, x2) - x;
      if (Math.abs(e) < 1e-5) break;
      const d = df(t, x1, x2);
      if (Math.abs(d) < 1e-6) break;
      t = Math.max(0, Math.min(1, t - e / d));
    }
    return f(t, y1, y2);
  };
}

function normals(pts, sgn) {
  return pts.map((p, j) => {
    const a = pts[Math.max(j - 1, 0)];
    const b = pts[Math.min(j + 1, pts.length - 1)];
    const tx = b.x - a.x;
    const ty = b.y - a.y;
    const l = Math.hypot(tx, ty) || 1;
    return { x: (-ty / l) * sgn, y: (tx / l) * sgn };
  });
}
const f1 = (v) => v.toFixed(1);

/**
 * Dai vien doc canh tay: tu mep a toi mep b (don vi nua be rong, -1..1; duong = phia `sgn`).
 * width(s): be rong day du tai s (0 = vai, 1 = co tay). -> chuoi path "M .. L .. Z".
 */
export function bandPath(pts, width, sgn, a, b) {
  const ns = normals(pts, sgn);
  const last = pts.length - 1;
  const edge = (k) => pts.map((p, j) => {
    const h = width(j / last) / 2;
    return `${f1(p.x + ns[j].x * h * k)} ${f1(p.y + ns[j].y * h * k)}`;
  });
  const l = edge(a);
  const r = edge(b).reverse();
  return `M${l[0]} L${[...l.slice(1), ...r].join(" L")} Z`;
}

/** Duong chay doc canh tay o do lech `k` (gan, tinh mach). from/to: khoang s (0..1) can ve. */
export function linePath(pts, width, sgn, k, from = 0, to = 1) {
  const ns = normals(pts, sgn);
  const last = pts.length - 1;
  const seg = [];
  pts.forEach((p, j) => {
    const s = j / last;
    if (s < from || s > to) return;
    const h = width(s) / 2;
    seg.push(`${f1(p.x + ns[j].x * h * k)} ${f1(p.y + ns[j].y * h * k)}`);
  });
  return seg.length > 1 ? `M${seg[0]} L${seg.slice(1).join(" L")}` : "";
}

const knob = (q, c, w) => Math.exp(-(((q - c) / w) ** 2));
/**
 * Dang 1 canh tay tai thoi diem t (giay): vai A (lac nhe ngoai mep) -> co tay W, tiep tuyen o co tay = huong ban tay d
 * (quay them r do). Song uon chay doc than, bien do 0 o vai & co tay. -> { pts, width(q) } (q: 0 vai .. 1 co tay).
 */
export function armShape({ A, W, d, r = 0, wristW, t = 0, amp = 1, ph = [0, 0, 0], w1 = 2.4, w2 = 4, ns = 30 }) {
  const dv = rotate(d[0], d[1], r);
  const sway = Math.sin(t * 0.7 + ph[0]) * 10;
  const a = { x: A.x - d[1] * sway, y: A.y + d[0] * sway };
  const L = Math.hypot(W.x - a.x, W.y - a.y) || 1;
  const u = { x: (W.x - a.x) / L, y: (W.y - a.y) / L };
  const m = { x: d[0] * 0.45 + u.x * 0.55, y: d[1] * 0.45 + u.y * 0.55 };
  const ml = Math.hypot(m.x, m.y) || 1;
  const B1 = { x: a.x + (m.x / ml) * L * 0.4, y: a.y + (m.y / ml) * L * 0.4 };
  const B2 = { x: W.x - dv.x * L * 0.36, y: W.y - dv.y * L * 0.36 };
  const B3 = { x: W.x + dv.x * 3, y: W.y + dv.y * 3 };
  const A0 = Math.min(30, Math.max(8, L * 0.1)) * amp;
  const pts = [];
  for (let k = 0; k <= ns; k += 1) {
    const q = k / ns;
    const c = cubic(a, B1, B2, B3, q);
    const tl = Math.hypot(c.tx, c.ty) || 1;
    const env = 1.9 * Math.sin(Math.PI * q) * (1 - q) ** 0.7;
    const off = A0 * env * (0.7 * Math.sin(t * w1 + q * 6 + ph[1]) + 0.3 * Math.sin(t * w2 - q * 10 + ph[2]));
    pts.push({ x: c.x + (-c.ty / tl) * off, y: c.y + (c.tx / tl) * off });
  }
  // xuong gay: to o vai, thon ve co tay, 2 u khop (khuyu + khop thu 2 quai di), u nhe o co tay
  const width = (q) => wristW * (1.5 - 0.5 * q) * (0.94 + 0.3 * knob(q, 0.34, 0.045) + 0.24 * knob(q, 0.64, 0.04) + 0.06 * knob(q, 0.97, 0.05));
  return { pts, width };
}

/** Nep nhan ngang than tay tai q (khop xuong): 3 cung ngan cat ngang, hoi lech nhau. */
export function creasePath(pts, width, sgn, q) {
  const ns = normals(pts, sgn);
  const last = pts.length - 1;
  return [-0.03, 0, 0.028].map((o, n) => {
    const j = Math.max(1, Math.min(last - 1, Math.round((q + o) * last)));
    const p = pts[j];
    const t = { x: pts[j + 1].x - pts[j - 1].x, y: pts[j + 1].y - pts[j - 1].y };
    const tl = Math.hypot(t.x, t.y) || 1;
    const h = width(j / last) / 2;
    const a = { x: p.x + ns[j].x * h * -0.78, y: p.y + ns[j].y * h * -0.78 };
    const b = { x: p.x + ns[j].x * h * (0.5 - n * 0.12), y: p.y + ns[j].y * h * (0.5 - n * 0.12) };
    const bow = 1.6 + n;
    return `M${f1(a.x)} ${f1(a.y)} Q${f1(p.x + (t.x / tl) * bow)} ${f1(p.y + (t.y / tl) * bow)} ${f1(b.x)} ${f1(b.y)}`;
  }).join(" ");
}

/**
 * Bo loc chuyen dong bac 2 ("second-order dynamics", t3ssel8r): y duoi theo dich x nhu khoi co quan tinh.
 * f = tan so tu nhien (Hz, toc do bat kip), z = he so tat dan (<1 vuot nhe, 1 vua khit), r = phan ung ban dau
 * (>1 vuot truoc, <0 lay da). Van toc lien tuc giua cac doan tween -> het khung "dung - giat"; tich phan theo dt that
 * (semi-implicit Euler + k2 on dinh) nen 30 / 60 / 120 Hz chay giong nhau, buoc dt lon cung khong no.
 */
export function follower({ f = 3, z = 0.8, r = 1 } = {}) {
  let k1 = 0;
  let k2 = 0;
  let k3 = 0;
  const set = (p) => {
    const w = 2 * Math.PI * p.f;
    k1 = p.z / (Math.PI * p.f);
    k2 = 1 / (w * w);
    k3 = (p.r * p.z) / w;
  };
  set({ f, z, r });
  const s = {
    y: 0,
    v: 0,
    xp: 0,
    tune(p) { set({ f, z, r, ...p }); },
    reset(x) { s.y = x; s.v = 0; s.xp = x; },
    step(x, dt) {
      if (!(dt > 0)) return s.y;
      const n = Math.max(1, Math.ceil(dt / (1 / 120)));
      const T = dt / n;
      const xd = (x - s.xp) / dt;
      for (let i = 0; i < n; i += 1) {
        const xi = s.xp + ((x - s.xp) * (i + 1)) / n;
        const k2s = Math.max(k2, (T * T) / 2 + (T * k1) / 2, T * k1);
        s.y += T * s.v;
        s.v += (T * (xi + k3 * xd - s.y - k1 * s.v)) / k2s;
      }
      s.xp = x;
      return s.y;
    },
  };
  return s;
}
