// Truong "thoi diem lua toi" cho phan mat sau con lai cua la bai bi xe (thuan, xac dinh theo seed - test duoc).
//
// Vat ly (giay mong dung thang, khong khi tinh):
//  - Lua lan NGUOC CHIEU dong doi luu (xuong duoi / ngang) chi nho dan nhiet qua lop khi 1–3 mm truoc mep -> cham,
//    vung xem truoc (chay sem) hep. Lua lan CUNG CHIEU (len tren) co ngon lua phu len giay chua chay, sấy truoc ca
//    chieu dai ngon lua -> nhanh hon nhieu (thi nghiem giay mong: len ~4 cm/s, xuong ~0.16 cm/s), vung sem rong.
//  - Giay khong dong nhat (soi, do day) -> mep chay loang lo, co "ngon tay" vuot len truoc chu khong thang hang.
//  - Mep xe xo soi bat lua truoc nhu ngoi day dan, tu 1 diem lan doc mep.
// Thoi gian bi nen (la bai that chay het mat ca phut) nhung GIU TI LE toc do theo huong + hinh dang mat lua.
//
// Cach tinh: Dijkstra 8 huong tren luoi tho (3 px / o) voi toc do phu thuoc huong di chuyen so voi phuong thang
// dung man hinh x he so nhien lieu nhieu (fbm) -> noi suy len luoi min (1 px CSS / o) + nhieu nho cho mep rang cua.

export const BURN_MAX_S = 2.2; // thoi diem lua toi o cuoi cung (sau khi nen thoi gian)
export const CHAR_S = 0.62; // than den ton tai bao lau sau mat lua truoc khi vun ra
export const CRUMBLE_S = 0.5; // do tre ngau nhien them khi than vun (loang lo, khong vun thang hang)
export const PAPER_GONE = -1e9; // o khong con giay (phan da bi xe di)

/** So gia ngau nhien xac dinh trong [0, 1) (dung chung voi mep rach cua TarotStage). */
export const seeded = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/** Mep rach rang cua cua o tai c (%) doc truc vet cao: [[x%, y%], ...] tu 0 toi 100 (gom ca diem cuoi 100). */
export function tornEdge(c, seed, axis) {
  const pts = [];
  const at = (t) => {
    const j = Math.max(0, Math.min(100, c + (seeded(seed + t) - 0.5) * 5));
    pts.push(axis === "v" ? [j, t] : [t, j]);
  };
  for (let t = 0; t < 100; t += 6) at(t);
  at(100);
  return pts;
}

/** Vi tri ngang (%) cua mep rach tai vi tri doc `along` (%) - noi suy tuyen tinh. */
export function edgeAt(pts, along, axis) {
  const a = axis === "v" ? 1 : 0;
  const c = 1 - a;
  for (let i = 1; i < pts.length; i += 1) {
    if (pts[i][a] >= along) {
      const p = pts[i - 1];
      const q = pts[i];
      const k = (along - p[a]) / (q[a] - p[a] || 1);
      return p[c] + (q[c] - p[c]) * k;
    }
  }
  return pts[pts.length - 1][c];
}

/** Cac mep rach (theo thu tu) cua 1 vet cao - TornBack dung cung ham nay nen mep giay chay khop mep dai bi giat. */
export function tearEdges(claw, seed) {
  const cuts = claw.marks.map((m) => (claw.axis === "v" ? m.x1 : m.y1)).sort((a, b) => a - b);
  return cuts.map((c, k) => tornEdge(c, seed + k * 31, claw.axis));
}

// ------------------------------------------------------------------ nhieu
function hash2(x, y, s) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function valueNoise(x, y, s) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash2(xi, yi, s);
  const b = hash2(xi + 1, yi, s);
  const c = hash2(xi, yi + 1, s);
  const d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** fbm 3 quang tam, ket qua ~[0, 1]. */
export function fbm(x, y, s) {
  return (valueNoise(x, y, s) * 0.57 + valueNoise(x * 2.03, y * 2.03, s + 7) * 0.29 + valueNoise(x * 4.1, y * 4.1, s + 13) * 0.14);
}

// O nhieu dung chung (256 x 256, lap tuan hoan, dac trung ~8 px) tinh 1 lan cho ca trang -> luoi min chi tra bang
// (khong tinh lai hang tram nghin lan nhieu moi la). Lay mau voi buoc >= 1 o -> khong can noi suy.
const TILE = 256;
let tile = null;
function noiseTile() {
  if (tile) return tile;
  tile = new Float32Array(TILE * TILE);
  const f = 1 / 8;
  for (let y = 0; y < TILE; y += 1) {
    for (let x = 0; x < TILE; x += 1) {
      // tuan hoan: tron 4 ban sao lech chu ky (mep o khop nhau)
      const u = x / TILE;
      const v = y / TILE;
      const a = fbm(x * f, y * f, 51);
      const b = fbm((x - TILE) * f, y * f, 51);
      const c = fbm(x * f, (y - TILE) * f, 51);
      const d = fbm((x - TILE) * f, (y - TILE) * f, 51);
      tile[y * TILE + x] = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
    }
  }
  // chuan hoa ve [0, 1] (tron lam co bien do)
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of tile) { if (v < lo) lo = v; if (v > hi) hi = v; }
  for (let i = 0; i < tile.length; i += 1) tile[i] = (tile[i] - lo) / (hi - lo || 1);
  return tile;
}
/** Nhieu tra bang: scale = so o tile / px (>= 1), (ox, oy) = do lech theo seed. */
const tileAt = (T, x, y, scale, ox, oy) => T[((Math.floor(y * scale) + oy) & (TILE - 1)) * TILE + ((Math.floor(x * scale) + ox) & (TILE - 1))];

/** Lam nong truoc (goi luc ranh khi mo san khau): dung o nhieu + JIT de la dau tien khong giat. */
export function warmBurnField() {
  noiseTile();
  burnField({ w: 24, h: 40, claw: { axis: "v", marks: [{ x1: 40, y1: 80, x2: 40, y2: 10 }, { x1: 60, y1: 80, x2: 60, y2: 10 }] }, seed: 1 });
}

// ------------------------------------------------------------------ hang doi uu tien (min-heap) cho Dijkstra
class Heap {
  constructor(cap) { this.k = new Float64Array(cap); this.v = new Int32Array(cap); this.size = 0; }
  push(key, val) {
    const { k, v } = this;
    if (this.size >= k.length) { // hiem: noi rong
      const nk = new Float64Array(k.length * 2); nk.set(k); this.k = nk;
      const nv = new Int32Array(v.length * 2); nv.set(v); this.v = nv;
      return this.push(key, val);
    }
    let i = this.size;
    this.size += 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= key) break;
      k[i] = k[p]; v[i] = v[p]; i = p;
    }
    k[i] = key; v[i] = val;
  }
  pop() {
    const { k, v } = this;
    const top = v[0];
    this.size -= 1;
    const n = this.size;
    if (n > 0) {
      const lastK = k[n];
      const lastV = v[n];
      let i = 0;
      for (;;) {
        let m = i * 2 + 1;
        if (m >= n) break;
        if (m + 1 < n && k[m + 1] < k[m]) m += 1;
        if (k[m] >= lastK) break;
        k[i] = k[m]; v[i] = v[m]; i = m;
      }
      k[i] = lastK; v[i] = lastV;
    }
    return top;
  }
}

/** Toc do lan (px/s) theo huong (dx, dy) tren man hinh (y xuong duoi). up = -dy/|d| in [-1, 1]. */
export function spreadSpeed(up, w, speeds) {
  const { up: vu, lat, down } = speeds;
  return (up >= 0 ? lat + (vu - lat) * up * up : lat + (lat - down) * up) * w;
}

export const SPEEDS = { up: 1.5, lat: 0.34, down: 0.17 }; // x be rong la (px/s): len ~8x xuong (giu chieu cua so lieu that)
const FUSE = { up: 2.6, lat: 1.5, down: 0.9 }; // mep xe xo soi: bat lua nhanh doc mep

/**
 * w, h: kich thuoc luoi min (thuong = kich thuoc CSS cua la, 1 px / o). claw: { axis, marks } nhu blood-plan.
 * Tra ve Float32Array (w*h):
 *   t      thoi diem (s) lua toi o; PAPER_GONE = phan bi xe mat (khong con giay)
 *   up     huong mat lua di toi o (-1 xuong .. 1 len) -> do rong vung sem + chieu cao ngon lua
 *   gone   thoi diem than vun ra (o thanh lo)
 *   speck  gan nut than con hong am i trong lop than (0 = khong)
 *   speed  toc do mat lua tai o (px/s sau khi nen thoi gian)
 * va tMax (lua toi o cuoi), ignite: [{ x, y, at }] (diem bat lua dau tien moi mep, px).
 */
export function burnField({ w, h, claw, seed = 1 }) {
  const n = w * h;
  const t = new Float32Array(n).fill(PAPER_GONE);
  const up = new Float32Array(n);
  const gone = new Float32Array(n).fill(PAPER_GONE);
  const speck = new Float32Array(n);
  const speed = new Float32Array(n); // toc do mat lua tai o (px/s, da nen thoi gian) -> do rong vung sấy / duong hong theo KHOANG CACH that
  const axis = claw.axis === "h" ? "h" : "v";
  const edges = tearEdges(claw, seed);
  if (!edges.length) return { w, h, t, up, gone, speck, speed, tMax: 0, ignite: [] };
  const lo = edges[0];
  const hi = edges[edges.length - 1];

  // ---- luoi tho (3 px / o)
  const S = 3;
  const cw = Math.ceil(w / S);
  const ch = Math.ceil(h / S);
  const cn = cw * ch;
  const side = new Int8Array(cn); // -1 phan con lai phia lo, 1 phia hi, 0 da bi xe
  const fuel = new Float32Array(cn);
  const time = new Float32Array(cn).fill(Infinity);
  const dirUp = new Float32Array(cn);
  // toa do o tho: px + % doc truc (along) / ngang truc (across)
  const PX = new Float32Array(cn);
  const PY = new Float32Array(cn);
  const AL = new Float32Array(cn);
  const AC = new Float32Array(cn);
  for (let cy = 0; cy < ch; cy += 1) {
    for (let cx = 0; cx < cw; cx += 1) {
      const i = cy * cw + cx;
      const x = Math.min(w, (cx + 0.5) * S);
      const y = Math.min(h, (cy + 0.5) * S);
      PX[i] = x; PY[i] = y;
      AL[i] = axis === "v" ? (y / h) * 100 : (x / w) * 100;
      AC[i] = axis === "v" ? (x / w) * 100 : (y / h) * 100;
    }
  }
  for (let cy = 0; cy < ch; cy += 1) {
    for (let cx = 0; cx < cw; cx += 1) {
      const i = cy * cw + cx;
      const x = PX[i];
      const y = PY[i];
      const a = AL[i];
      const c = AC[i];
      side[i] = c < edgeAt(lo, a, axis) ? -1 : c > edgeAt(hi, a, axis) ? 1 : 0;
      // giay khong dong nhat: he so 0.55 .. 1.45 (vet loang co kich thuoc ~ 1/7 be rong la)
      fuel[i] = 0.55 + 0.9 * fbm((x / w) * 7, (y / w) * 7, seed + 101);
    }
  }

  // ---- mep xe bat lua: tu 1 diem tren moi mep (ngau nhien 25–75% doc mep) lan nhanh doc mep
  const heap = new Heap(cn * 4);
  const ignite = [];
  const sizeAlong = axis === "v" ? h : w;
  [[lo, -1], [hi, 1]].forEach(([edge, sd], e) => {
    const a0 = 25 + seeded(seed * 3 + e * 17) * 50;
    const delay = seeded(seed * 5 + e * 23) * 0.08;
    let fAt = Infinity;
    let fx = 0;
    let fy = 0;
    for (let i = 0; i < cn; i += 1) {
      {
        if (side[i] !== sd) continue;
        const a = AL[i];
        const dist = (Math.abs(AC[i] - edgeAt(edge, a, axis)) / 100) * (axis === "v" ? w : h);
        if (dist > S * 1.6) continue;
        const da = ((a - a0) / 100) * sizeAlong; // > 0: ve phia duoi (v) / phai (h)
        const v = (axis === "v" ? (da < 0 ? FUSE.up : FUSE.down) : FUSE.lat) * w;
        const at = delay + Math.abs(da) / v;
        if (at < time[i]) {
          time[i] = at;
          dirUp[i] = axis === "v" ? (da < 0 ? 1 : -1) : 0;
          heap.push(at, i);
        }
        if (at < fAt) { fAt = at; fx = PX[i]; fy = PY[i]; }
      }
    }
    if (Number.isFinite(fAt)) ignite.push({ at: fAt, x: fx, y: fy });
  });

  // ---- Dijkstra: lua lan vao phan giay con lai
  const NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const NBV = NB.map(([dx, dy]) => { const len = Math.hypot(dx, dy); const u = -dy / len; return { dx, dy, u, step: len * S, v: spreadSpeed(u, w, SPEEDS) * 0.5 }; });
  const done = new Uint8Array(cn);
  while (heap.size) {
    const i = heap.pop();
    if (done[i]) continue;
    done[i] = 1;
    const cx = i % cw;
    const cy = (i - cx) / cw;
    for (let d = 0; d < 8; d += 1) {
      const { dx, dy, u, step, v: vd } = NBV[d];
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= cw || ny >= ch) continue;
      const j = ny * cw + nx;
      if (done[j] || side[j] === 0) continue;
      const nt = time[i] + step / (vd * (fuel[i] + fuel[j]));
      if (nt < time[j]) {
        time[j] = nt;
        dirUp[j] = dirUp[i] * 0.35 + u * 0.65; // huong mat lua (lam muot)
        heap.push(nt, j);
      }
    }
  }

  // ---- nen thoi gian: o cuoi cung chay luc BURN_MAX_S (giu nguyen ti le toc do giua cac huong)
  let raw = 0;
  for (let i = 0; i < cn; i += 1) if (side[i] && Number.isFinite(time[i]) && time[i] > raw) raw = time[i];
  const k = raw > BURN_MAX_S ? BURN_MAX_S / raw : 1;

  // ---- luoi min: noi suy song tuyen + nhieu nho (mep chay rang cua o muc soi giay)
  // vi tri mep theo tung hang / cot doc truc (khong tim lai moi o)
  const nAlong = axis === "v" ? h : w;
  const loE = new Float32Array(nAlong);
  const hiE = new Float32Array(nAlong);
  for (let a = 0; a < nAlong; a += 1) {
    const ap = ((a + 0.5) / nAlong) * 100;
    loE[a] = edgeAt(lo, ap, axis);
    hiE[a] = edgeAt(hi, ap, axis);
  }
  let outT = 0;
  let outU = 0;
  const coarseAt = (fx, fy) => { // -> outT, outU (NaN neu khong co o tho hop le)
    const gx = Math.max(0, Math.min(cw - 1, fx / S - 0.5));
    const gy = Math.max(0, Math.min(ch - 1, fy / S - 0.5));
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const x1 = Math.min(cw - 1, x0 + 1);
    const y1 = Math.min(ch - 1, y0 + 1);
    const ax = gx - x0;
    const ay = gy - y0;
    let st = 0;
    let su = 0;
    let ws = 0;
    const add = (xx, yy, wt) => {
      const j = yy * cw + xx;
      if (wt > 0 && side[j] && Number.isFinite(time[j])) { st += time[j] * wt; su += dirUp[j] * wt; ws += wt; }
    };
    add(x0, y0, (1 - ax) * (1 - ay));
    add(x1, y0, ax * (1 - ay));
    add(x0, y1, (1 - ax) * ay);
    add(x1, y1, ax * ay);
    outT = ws ? st / ws : NaN;
    outU = ws ? su / ws : 0;
  };
  const T = noiseTile();
  const o1 = Math.floor(seeded(seed + 202) * TILE);
  const o2 = Math.floor(seeded(seed + 303) * TILE);
  const o3 = Math.floor(seeded(seed + 404) * TILE);
  let tMax = 0;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const ai = axis === "v" ? y : x;
      const c = axis === "v" ? ((x + 0.5) / w) * 100 : ((y + 0.5) / h) * 100;
      if (c >= loE[ai] && c <= hiE[ai]) continue; // phan da bi xe
      coarseAt(x + 0.5, y + 0.5);
      if (!Number.isFinite(outT)) continue;
      const i = y * w + x;
      const tt = Math.max(0, outT * k + (tileAt(T, x, y, 3.6, o1, o1 >> 1) - 0.5) * 0.08);
      t[i] = tt;
      up[i] = Math.max(-1, Math.min(1, outU));
      speed[i] = spreadSpeed(up[i], w, SPEEDS) / k;
      // than vun loang lo: nhieu kich thuoc ~ vai px
      gone[i] = tt + CHAR_S + tileAt(T, x, y, 2.6, o2, o2 >> 2) * CRUMBLE_S;
      // than giay nut thanh gan manh con hong am i (vet nut = duong song cua nhieu ridged), khong phai dom loang
      const ridge = 1 - Math.abs(2 * tileAt(T, x, y, 1.3, o3, o3 >> 3) - 1);
      speck[i] = ridge > 0.9 ? (ridge - 0.9) / 0.1 : 0;
      if (tt > tMax) tMax = tt;
    }
  }
  return { w, h, t, up, gone, speck, speed, tMax, ignite: ignite.map((g) => ({ x: g.x, y: g.y, at: g.at * k })) };
}

// ------------------------------------------------------------------ mau vat den (blackbody)
/** Sac do (chua tinh do sang) cua vat den o nhiet do K (xap xi Tanner Helland) -> [r, g, b] 0..255. */
export function kelvinRGB(K) {
  const t = Math.max(1000, Math.min(40000, K)) / 100;
  const r = t <= 66 ? 255 : 329.698727446 * (t - 60) ** -0.1332047592;
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * (t - 60) ** -0.0755148492;
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  // < 1000 K: xap xi tren khong dinh nghia -> giam dan xanh luc ve do tham (vat nung do sam)
  const cold = K < 1000 ? Math.max(0, (K - 700) / 300) : 1;
  const c = (v) => Math.round(Math.max(0, Math.min(255, v)));
  return [c(r), c(g * cold), c(b * cold)];
}

/** Do sang tuong doi theo dinh luat Stefan–Boltzmann (∝ T^4), chuan hoa ve 1 tai ref. */
export const radiance = (K, ref = 1500) => (K / ref) ** 4;
