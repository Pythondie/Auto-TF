// Mo phong vat ran 3D cho 3 dong xu Kinh Dich roi vao mam (thuan JS, tat dinh theo seed, chay 1 lan luc tung).
//
// He toa do (px, s): x sang phai, y huong ve nguoi xem (chieu sau mat mam), z huong len. Mat mam: z = 0, thanh mam:
// hinh tru ban kinh TRAY.R. Dong xu = hinh tru det ban kinh r, day h; khoi luong 1; tensor quan tinh dia mong:
// Ixx = Iyy = (3r^2 + h^2) / 12, Izz = r^2 / 2.
//
// Moi buoc (1/480 s): trong luc -> do va cham (mat mam, thanh mam, xu-xu) -> giai xung luc lap (PGS, Coulomb:
// |jt| <= mu * jn, he so hoi phuc e chi ap khi va dap du manh) -> tich phan ban an (semi-implicit Euler, quaternion)
// -> day ra khoi vat can. Diem tiep xuc mat mam gom diem thap nhat GIAI TICH cua 2 vanh xu (lan tron, dao vong nhu
// dia Euler) + cac diem mau tren vanh (on dinh khi nam phang). Xu dung im du lau -> ngu (dong bang).
//
// Ket qua dung mat da gieo: dong xu doi xung qua phep quay 180 do quanh 1 duong kinh, nen quy dao HINH HOC giu
// nguyen khi lat nguoc huong ban dau - chi doi nhan mat. Mo phong 1 lan, xu nao ra sai mat thi ve voi q * qx(pi)
// (flip) suot quy dao -> chuyen dong van dung vat ly, mat ngua / sap ra dung ket qua gieo (khong "nan" quy dao).

export const COIN = { r: 26, h: 3.4 };
/** 52 px ~ dong Can Long ~25 mm -> 1 m ~ 2080 px -> g = 9.81 m/s^2 ~ 20400 px/s^2. */
export const G = 20400;
export const TRAY = { R: 112 };
export const FPS = 120; // tan so luu khung de phat lai
const DT = 1 / 480;
const SUB = Math.round(1 / (DT * FPS)); // buoc mo phong / khung luu
const MAT = {
  floor: { e: 0.52, mu: 0.24 }, // dong thau tren go son mai
  wall: { e: 0.45, mu: 0.25 },
  coin: { e: 0.55, mu: 0.2 }, // kim loai - kim loai: nay hon, tron hon
};
const E_MIN_V = 120; // px/s (~6 g dt): duoi muc nay coi nhu tiep xuc nghi (khong nay) -> tranh nhay lien tuc
const WIN = 56; // buoc (~0,12 s): cua so do dung yen
const MAX_T = 3;
const MARGIN = 0.6; // px: bat tiep xuc truoc khi cham (speculative) -> khong rung khi nam yen
const BETA = 0.25; // Baumgarte: tra lai do lun / buoc
const SLOP = 0.04;

/** PRNG mulberry32 (tat dinh). */
export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- quaternion [w, x, y, z]
export function qmul(a, b) {
  return [
    a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
    a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
    a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
    a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0],
  ];
}
export function qaxis(ax, ay, az, ang) {
  const l = Math.hypot(ax, ay, az) || 1;
  const s = Math.sin(ang / 2) / l;
  return [Math.cos(ang / 2), ax * s, ay * s, az * s];
}
/** Ma tran quay (hang chinh) tu quaternion don vi. */
export function qmat(q, m = new Float64Array(9)) {
  const [w, x, y, z] = q;
  m[0] = 1 - 2 * (y * y + z * z); m[1] = 2 * (x * y - w * z); m[2] = 2 * (x * z + w * y);
  m[3] = 2 * (x * y + w * z); m[4] = 1 - 2 * (x * x + z * z); m[5] = 2 * (y * z - w * x);
  m[6] = 2 * (x * z - w * y); m[7] = 2 * (y * z + w * x); m[8] = 1 - 2 * (x * x + y * y);
  return m;
}
/** Lat dong xu 180 do quanh truc x cua chinh no (doi mat, giu nguyen hinh hoc). */
export const FLIP = [0, 1, 0, 0];

// ---- diem mau tren than xu (khung vat): 16 diem / vanh x 2 mat (mat mam, thanh mam)
const RIM_N = 16;
function samplePoints(r, h) {
  const rim = [];
  for (const s of [1, -1]) {
    for (let k = 0; k < RIM_N; k += 1) { const a = (k / RIM_N) * Math.PI * 2; rim.push(r * Math.cos(a), r * Math.sin(a), (s * h) / 2); }
  }
  // dia giua (day 0) cho va cham xu-xu: 24 diem vanh + vong trong + tam
  const mid = [0, 0, 0];
  for (let k = 0; k < 24; k += 1) { const a = (k / 24) * Math.PI * 2; mid.push(r * Math.cos(a), r * Math.sin(a), 0); }
  for (let k = 0; k < 8; k += 1) { const a = ((k + 0.5) / 8) * Math.PI * 2; mid.push(0.6 * r * Math.cos(a), 0.6 * r * Math.sin(a), 0); }
  return { rim: Float64Array.from(rim), mid: Float64Array.from(mid) };
}

function makeBody(b) {
  const o = {
    px: b.p[0], py: b.p[1], pz: b.p[2], vx: b.v[0], vy: b.v[1], vz: b.v[2], wx: b.w[0], wy: b.w[1], wz: b.w[2],
    q: [...b.q], R: null, asleep: false, touch: false, lastTouch: -1, snap: null,
  };
  o.R = qmat(o.q);
  return o;
}

// Bang tiep xuc (struct of arrays, cap phat 1 lan)
const CAP = 1024;
const C = {
  a: new Int16Array(CAP), b: new Int16Array(CAP), // b: chi so xu | -1 mat mam | -2 thanh mam
  ax: new Float64Array(CAP), ay: new Float64Array(CAP), az: new Float64Array(CAP), // canh tay don tu tam A
  bx: new Float64Array(CAP), by: new Float64Array(CAP), bz: new Float64Array(CAP), // ... tu tam B
  nx: new Float64Array(CAP), ny: new Float64Array(CAP), nz: new Float64Array(CAP),
  t1x: new Float64Array(CAP), t1y: new Float64Array(CAP), t1z: new Float64Array(CAP),
  t2x: new Float64Array(CAP), t2y: new Float64Array(CAP), t2z: new Float64Array(CAP),
  pen: new Float64Array(CAP), e: new Float64Array(CAP), mu: new Float64Array(CAP),
  kn: new Float64Array(CAP), k1: new Float64Array(CAP), k2: new Float64Array(CAP),
  jn: new Float64Array(CAP), j1: new Float64Array(CAP), j2: new Float64Array(CAP), tg: new Float64Array(CAP),
  live: new Uint8Array(CAP), // B con thuc (dong) hay coi nhu tinh
};

/**
 * Mo phong 1 lan tung. init: [{ p, v, q, w }] trang thai luc roi tay. Tra ve
 * { frames: Float32Array (khung x xu x 7: px py pz qw qx qy qz), n, duration, faces: [+1 | -1], events, settled }.
 * events: [{ t, coin, other: chi so xu | -1 mat mam | -2 thanh mam, speed }] (de tong hop am va dap).
 */
export function simulate(init, { r = COIN.r, h = COIN.h, R = TRAY.R } = {}) {
  const bodies = init.map(makeBody);
  const N = bodies.length;
  const { rim, mid } = samplePoints(r, h);
  const ia = 12 / (3 * r * r + h * h); // 1 / Ixx (= 1 / Iyy)
  const ic = 2 / (r * r); // 1 / Izz
  const hh = h / 2;
  const reach = Math.hypot(r, hh);
  const frames = [];
  const events = [];
  const lastEv = new Map();
  const record = () => { for (const b of bodies) frames.push(b.px, b.py, b.pz, b.q[0], b.q[1], b.q[2], b.q[3]); };

  // I^-1 (the gioi) * (o x d) roi cham (o x d): I^-1 = ia * I + (ic - ia) * n n^T, n = truc xu (cot 3 cua R)
  let gx = 0; let gy = 0; let gz = 0; // ket qua invI (tam)
  const invI = (B, ux, uy, uz) => {
    const n0 = B.R[2]; const n1 = B.R[5]; const n2 = B.R[8];
    const k = (ic - ia) * (n0 * ux + n1 * uy + n2 * uz);
    gx = ia * ux + k * n0; gy = ia * uy + k * n1; gz = ia * uz + k * n2;
  };
  const kFor = (B, ox, oy, oz, dx, dy, dz) => {
    const cx = oy * dz - oz * dy; const cy = oz * dx - ox * dz; const cz = ox * dy - oy * dx;
    invI(B, cx, cy, cz);
    return 1 + cx * gx + cy * gy + cz * gz;
  };
  const impulse = (B, ox, oy, oz, jx, jy, jz) => {
    B.vx += jx; B.vy += jy; B.vz += jz;
    invI(B, oy * jz - oz * jy, oz * jx - ox * jz, ox * jy - oy * jx);
    B.wx += gx; B.wy += gy; B.wz += gz;
  };
  let nc = 0;
  const add = (ai, bi, ox, oy, oz, qx, qy, qz, nx, ny, nz, pen, mat) => {
    if (nc >= CAP) return;
    const i = nc;
    nc += 1;
    C.a[i] = ai; C.b[i] = bi; C.ax[i] = ox; C.ay[i] = oy; C.az[i] = oz; C.bx[i] = qx; C.by[i] = qy; C.bz[i] = qz;
    C.nx[i] = nx; C.ny[i] = ny; C.nz[i] = nz; C.pen[i] = pen; C.e[i] = mat.e; C.mu[i] = mat.mu;
  };

  let t = 0;
  let step = 0;
  record();
  while (t < MAX_T) {
    // 1. ngoai luc: trong luc + can khong khi rat nho (xu nang, nho)
    const da = 1 - 0.04 * DT;
    for (const b of bodies) {
      if (b.asleep) continue;
      b.vz -= G * DT;
      b.vx *= da; b.vy *= da; b.vz *= da;
      b.touch = false;
    }
    // 2. do va cham
    nc = 0;
    for (let i = 0; i < N; i += 1) {
      const b = bodies[i];
      if (b.asleep) continue;
      const m = b.R;
      if (b.pz < reach + 1) {
        // mat mam: diem thap nhat giai tich tren moi vanh (lan tron) + diem mau tren vanh (nam phang on dinh)
        const n0 = m[2]; const n1 = m[5]; const n2 = m[8];
        const len = Math.sqrt(Math.max(0, 1 - n2 * n2));
        if (len > 0.02) {
          const dx = (n2 * n0) / len; const dy = (n2 * n1) / len; const dz = (n2 * n2 - 1) / len;
          for (let s = -1; s <= 1; s += 2) {
            const ox = s * hh * n0 + r * dx; const oy = s * hh * n1 + r * dy; const oz = s * hh * n2 + r * dz;
            if (b.pz + oz < MARGIN) add(i, -1, ox, oy, oz, 0, 0, 0, 0, 0, 1, -(b.pz + oz), MAT.floor);
          }
        }
        for (let k = 0; k < rim.length; k += 3) {
          const oz = m[6] * rim[k] + m[7] * rim[k + 1] + m[8] * rim[k + 2];
          if (b.pz + oz >= MARGIN) continue;
          add(i, -1, m[0] * rim[k] + m[1] * rim[k + 1] + m[2] * rim[k + 2], m[3] * rim[k] + m[4] * rim[k + 1] + m[5] * rim[k + 2], oz, 0, 0, 0, 0, 0, 1, -(b.pz + oz), MAT.floor);
        }
      }
      // thanh mam (tru dung, cao vo han -> xu khong vang khoi mam)
      if (Math.hypot(b.px, b.py) > R - reach - 1) {
        for (let k = 0; k < rim.length; k += 3) {
          const ox = m[0] * rim[k] + m[1] * rim[k + 1] + m[2] * rim[k + 2];
          const oy = m[3] * rim[k] + m[4] * rim[k + 1] + m[5] * rim[k + 2];
          const x = b.px + ox; const y = b.py + oy;
          const rho = Math.hypot(x, y);
          if (rho > R - MARGIN) add(i, -2, ox, oy, m[6] * rim[k] + m[7] * rim[k + 1] + m[8] * rim[k + 2], 0, 0, 0, -x / rho, -y / rho, 0, rho - R, MAT.wall);
        }
      }
    }
    // xu - xu: moi xu = dia bo tron (dia giua day 0 + cau ban kinh h/2). Diem mau tren dia giua cua A -> khoang
    // cach giai tich toi dia giua cua B (chieu len mat B, kep trong ban kinh r). Cham khi < h (+ le).
    for (let i = 0; i < N; i += 1) {
      const A = bodies[i];
      const ma = A.R;
      for (let j = 0; j < N; j += 1) {
        if (i === j) continue;
        const B = bodies[j];
        if (A.asleep && B.asleep) continue;
        const dx = A.px - B.px; const dy = A.py - B.py; const dz = A.pz - B.pz;
        if (dx * dx + dy * dy + dz * dz > (2 * r + h + MARGIN) ** 2) continue;
        // xu dang ngu ma co xu thuc ke ben -> danh thuc (2 chieu diem-dia deu duoc xet, cung lang xuong roi cung ngu)
        if (A.asleep && Math.hypot(B.vx, B.vy, B.vz) > 60) { A.asleep = false; A.snap = null; }
        if (A.asleep) continue;
        const m = B.R;
        const bnx = m[2]; const bny = m[5]; const bnz = m[8];
        const side = dx * bnx + dy * bny + dz * bnz >= 0 ? 1 : -1; // A nam phia nao cua mat B
        for (let k = 0; k < mid.length; k += 3) {
          const ox = ma[0] * mid[k] + ma[1] * mid[k + 1];
          const oy = ma[3] * mid[k] + ma[4] * mid[k + 1];
          const oz = ma[6] * mid[k] + ma[7] * mid[k + 1];
          const wx = dx + ox; const wy = dy + oy; const wz = dz + oz; // diem, tu tam B
          const lz = bnx * wx + bny * wy + bnz * wz;
          if (lz > h + MARGIN || lz < -h - MARGIN) continue;
          // chieu len mat B, kep vao dia
          let cx = wx - lz * bnx; let cy = wy - lz * bny; let cz = wz - lz * bnz;
          const rho = Math.hypot(cx, cy, cz);
          if (rho > r) { const s2 = r / rho; cx *= s2; cy *= s2; cz *= s2; }
          let nx = wx - cx; let ny = wy - cy; let nz = wz - cz;
          let d = Math.hypot(nx, ny, nz);
          if (d > h + MARGIN) continue;
          if (rho <= r) { nx = bnx * side; ny = bny * side; nz = bnz * side; d = Math.abs(lz); if (lz * side < 0) d = -d; } else { nx /= d; ny /= d; nz /= d; }
          const pen = h - d;
          // diem tiep xuc: be mat A (lui h/2 nguoc phap tuyen), canh tay don tu tam A va tu tam B
          add(i, j, ox - nx * hh, oy - ny * hh, oz - nz * hh, cx + nx * hh, cy + ny * hh, cz + nz * hh, nx, ny, nz, pen, MAT.coin);
        }
      }
    }
    // 3. chuan bi: xu ngu bi va manh -> danh thuc; tinh khoi luong hieu dung, van toc dich (nay)
    for (let c = 0; c < nc; c += 1) {
      const bi = C.b[c];
      if (bi >= 0 && bodies[bi].asleep) {
        const A = bodies[C.a[c]];
        if (Math.hypot(A.vx, A.vy, A.vz) > 60) { bodies[bi].asleep = false; bodies[bi].snap = null; }
      }
    }
    for (let c = 0; c < nc; c += 1) {
      const A = bodies[C.a[c]];
      const bi = C.b[c];
      const B = bi >= 0 && !bodies[bi].asleep ? bodies[bi] : null;
      C.live[c] = B ? 1 : 0;
      const nx = C.nx[c]; const ny = C.ny[c]; const nz = C.nz[c];
      // 2 tiep tuyen
      let ux; let uy; let uz;
      if (Math.abs(nx) < 0.9) { ux = 0; uy = nz; uz = -ny; } else { ux = -nz; uy = 0; uz = nx; }
      const ul = Math.hypot(ux, uy, uz);
      ux /= ul; uy /= ul; uz /= ul;
      C.t1x[c] = ux; C.t1y[c] = uy; C.t1z[c] = uz;
      C.t2x[c] = ny * uz - nz * uy; C.t2y[c] = nz * ux - nx * uz; C.t2z[c] = nx * uy - ny * ux;
      const ox = C.ax[c]; const oy = C.ay[c]; const oz = C.az[c];
      let kn = kFor(A, ox, oy, oz, nx, ny, nz);
      let k1 = kFor(A, ox, oy, oz, ux, uy, uz);
      let k2 = kFor(A, ox, oy, oz, C.t2x[c], C.t2y[c], C.t2z[c]);
      let vx = A.vx + A.wy * oz - A.wz * oy;
      let vy = A.vy + A.wz * ox - A.wx * oz;
      let vz = A.vz + A.wx * oy - A.wy * ox;
      if (B) {
        const qx = C.bx[c]; const qy = C.by[c]; const qz = C.bz[c];
        kn += kFor(B, qx, qy, qz, nx, ny, nz);
        k1 += kFor(B, qx, qy, qz, ux, uy, uz);
        k2 += kFor(B, qx, qy, qz, C.t2x[c], C.t2y[c], C.t2z[c]);
        vx -= B.vx + B.wy * qz - B.wz * qy;
        vy -= B.vy + B.wz * qx - B.wx * qz;
        vz -= B.vz + B.wx * qy - B.wy * qx;
      }
      C.kn[c] = 1 / kn; C.k1[c] = 1 / k1; C.k2[c] = 1 / k2;
      C.jn[c] = 0; C.j1[c] = 0; C.j2[c] = 0;
      const vn = vx * nx + vy * ny + vz * nz;
      // van toc dich: nay (va dap manh) | khe ho con lai cho phep tien lai (speculative) | day ra khi lun (Baumgarte)
      const pen = C.pen[c];
      const bias = pen < 0 ? pen / DT : Math.min(60, (BETA * Math.max(0, pen - SLOP)) / DT);
      C.tg[c] = vn < -E_MIN_V ? Math.max(-C.e[c] * vn, bias) : bias;
      if (pen < 0 && vn > pen / DT) continue; // chua cham, cung khong lao toi -> khong tinh la cham
      A.touch = true;
      if (B) B.touch = true;
      if (vn < -E_MIN_V * 1.5) {
        const ai = C.a[c];
        const key = bi >= 0 ? `${Math.min(ai, bi)}-${Math.max(ai, bi)}` : `${ai}${bi}`;
        const prev = lastEv.get(key);
        if (prev === undefined || t - prev > 0.03) {
          lastEv.set(key, t);
          events.push({ t, coin: ai, other: bi, speed: -vn });
        } else if (prev === t) {
          const ev = events.findLast((e) => e.t === t && (e.coin === ai || e.other === ai));
          if (ev && -vn > ev.speed) ev.speed = -vn;
        }
      }
    }
    // PGS: giai lap xung luc phap tuyen (>= 0) + ma sat Coulomb (non tron |jt| <= mu jn)
    for (let it = 0; it < 6; it += 1) {
      for (let c = 0; c < nc; c += 1) {
        const A = bodies[C.a[c]];
        const B = C.live[c] ? bodies[C.b[c]] : null;
        const ox = C.ax[c]; const oy = C.ay[c]; const oz = C.az[c];
        const qx = C.bx[c]; const qy = C.by[c]; const qz = C.bz[c];
        let vx = A.vx + A.wy * oz - A.wz * oy;
        let vy = A.vy + A.wz * ox - A.wx * oz;
        let vz = A.vz + A.wx * oy - A.wy * ox;
        if (B) { vx -= B.vx + B.wy * qz - B.wz * qy; vy -= B.vy + B.wz * qx - B.wx * qz; vz -= B.vz + B.wx * qy - B.wy * qx; }
        const nx = C.nx[c]; const ny = C.ny[c]; const nz = C.nz[c];
        const vn = vx * nx + vy * ny + vz * nz;
        const jn = Math.max(0, C.jn[c] + (C.tg[c] - vn) * C.kn[c]);
        const dj = jn - C.jn[c];
        C.jn[c] = jn;
        // ma sat: dung van toc tiep tuyen truoc xung phap tuyen (sai khac nho, re hon tinh lai)
        const t1x = C.t1x[c]; const t1y = C.t1y[c]; const t1z = C.t1z[c];
        const t2x = C.t2x[c]; const t2y = C.t2y[c]; const t2z = C.t2z[c];
        let j1 = C.j1[c] - (vx * t1x + vy * t1y + vz * t1z) * C.k1[c];
        let j2 = C.j2[c] - (vx * t2x + vy * t2y + vz * t2z) * C.k2[c];
        const lim = C.mu[c] * jn;
        const jl = Math.hypot(j1, j2);
        if (jl > lim) { const s = lim / jl; j1 *= s; j2 *= s; }
        const d1 = j1 - C.j1[c];
        const d2 = j2 - C.j2[c];
        C.j1[c] = j1; C.j2[c] = j2;
        const Jx = nx * dj + t1x * d1 + t2x * d2;
        const Jy = ny * dj + t1y * d1 + t2y * d2;
        const Jz = nz * dj + t1z * d1 + t2z * d2;
        if (Jx === 0 && Jy === 0 && Jz === 0) continue;
        impulse(A, ox, oy, oz, Jx, Jy, Jz);
        if (B) impulse(B, qx, qy, qz, -Jx, -Jy, -Jz);
      }
    }
    // 4. tich phan + can lan / xoay khi tiep xuc (tieu tan nang luong nhu dia Euler that)
    for (const b of bodies) {
      if (b.asleep) continue;
      if (b.touch) {
        const k = 1 - 0.7 * DT;
        b.wx *= k; b.wy *= k; b.wz *= k;
      }
      b.px += b.vx * DT; b.py += b.vy * DT; b.pz += b.vz * DT;
      const { wx, wy, wz } = b;
      const q = b.q;
      const q0 = q[0]; const q1 = q[1]; const q2 = q[2]; const q3 = q[3];
      q[0] += 0.5 * DT * (-wx * q1 - wy * q2 - wz * q3);
      q[1] += 0.5 * DT * (wx * q0 + wy * q3 - wz * q2);
      q[2] += 0.5 * DT * (-wx * q3 + wy * q0 + wz * q1);
      q[3] += 0.5 * DT * (wx * q2 - wy * q1 + wz * q0);
      const ql = Math.hypot(q[0], q[1], q[2], q[3]);
      q[0] /= ql; q[1] /= ql; q[2] /= ql; q[3] /= ql;
      qmat(q, b.R);
    }
    // 5. lun sau (va dap rat manh): chieu vi tri ra ngoai, phan con lai do Baumgarte lo
    for (let i = 0; i < N; i += 1) {
      let best = 0; let bx = 0; let by = 0; let bz = 0;
      for (let c = 0; c < nc; c += 1) {
        if (C.a[c] !== i || C.pen[c] < 0.8) continue;
        const amt = (C.pen[c] - 0.6) * (C.b[c] >= 0 ? 0.5 : 1);
        if (amt > best) { best = amt; bx = C.nx[c]; by = C.ny[c]; bz = C.nz[c]; }
      }
      if (best) { const b = bodies[i]; b.px += bx * best; b.py += by * best; b.pz += bz * best; }
    }
    // 6. ngu: do dich chuyen THAT trong cua so ~0,12 s (vi tri + huong) - khong bi gai van toc 1 buoc o tiep xuc
    //    vanh-vanh lam lo; xu dung yen (< 0,25 px, < 0,4 do) va dang cham vat khac -> dong bang
    if (step % WIN === 0) {
      for (const b of bodies) {
        if (b.asleep) continue;
        const s0 = b.snap;
        b.snap = [b.px, b.py, b.pz, b.q[0], b.q[1], b.q[2], b.q[3]];
        if (!s0 || t - b.lastTouch > 0.03) continue;
        const dp = Math.hypot(b.px - s0[0], b.py - s0[1], b.pz - s0[2]);
        const dq = Math.abs(b.q[0] * s0[3] + b.q[1] * s0[4] + b.q[2] * s0[5] + b.q[3] * s0[6]);
        const ang = 2 * Math.acos(Math.min(1, dq));
        // xu chong len xu con rung vi mo (PGS chua hoi tu het) -> sau 1,4 s noi nguong (van duoi muc mat thay)
        const loose = t > 1.4 ? 3 : 1;
        if (dp < 0.25 * loose && ang < 0.007 * loose) { b.asleep = true; b.vx = 0; b.vy = 0; b.vz = 0; b.wx = 0; b.wy = 0; b.wz = 0; }
      }
    }
    for (const b of bodies) if (b.touch) b.lastTouch = t;
    t += DT;
    step += 1;
    if (step % SUB === 0) record();
    if (bodies.every((b) => b.asleep)) break;
    // xu dung canh (hiem, ~1/6000 o xu that) hoac ket -> bo som, thu seed khac
    if (t > 2.4 && bodies.some((b) => !b.asleep && Math.abs(b.R[8]) < 0.3)) break;
  }
  // het gio: xu da nam (phang / dua nghieng) ma van con rung vi mo -> dong bang tai cho
  for (const b of bodies) if (!b.asleep && t - b.lastTouch < 0.05 && Math.abs(b.R[8]) > 0.6 && Math.hypot(b.vx, b.vy, b.vz) < 30) b.asleep = true;
  if (step % SUB) record();
  // cat duoi: bo cac khung cuoi khong con chuyen dong thay duoc (< 0,35 px, < 0,3 do) -> thoi luong = luc xu thuc su nam yen
  let n = frames.length / (7 * N);
  const moved = (f) => {
    for (let k = 0; k < 7 * N; k += 1) {
      const d = Math.abs(frames[f * 7 * N + k] - frames[(n - 1) * 7 * N + k]);
      if (d > (k % 7 < 3 ? 0.35 : 0.003)) return true;
    }
    return false;
  };
  let last = n - 1;
  while (last > 0 && !moved(last - 1)) last -= 1;
  n = Math.min(n, last + 2);
  frames.length = n * 7 * N;
  const faces = bodies.map((b) => (b.R[8] >= 0 ? 1 : -1));
  // xu nam phang hoac dua nghieng vao xu khac (van thay ro mat) - khong chap nhan xu dung canh
  const settled = bodies.every((b) => b.asleep && Math.abs(b.R[8]) > 0.6);
  return { frames: new Float32Array(frames), n, coins: N, duration: (n - 1) / FPS, faces, events, settled };
}

/** Trang thai luc hat tay tung: xu chum o long nam tay, bay xoe ra, lao xuong, xoay lon nhao nhieu truc. */
export function throwState(rand, { x = 0, y = 0, z = 130, count = 3 } = {}) {
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const side = i - (count - 1) / 2;
    const q0 = qaxis(rand() - 0.5, rand() - 0.5, rand() - 0.5, rand() * Math.PI * 2);
    const spin = 18 + rand() * 30; // rad/s (~3-8 vong/s)
    const ax = [rand() - 0.5, rand() - 0.5, (rand() - 0.5) * 0.4];
    const al = Math.hypot(...ax) || 1;
    out.push({
      p: [x + side * 9 + (rand() - 0.5) * 6, y + (rand() - 0.5) * 8, z + side * 3 + (rand() - 0.5) * 6],
      v: [side * (90 + rand() * 80) + (rand() - 0.5) * 70, (rand() - 0.5) * 120, -(260 + rand() * 300)],
      q: q0,
      w: [(ax[0] / al) * spin, (ax[1] / al) * spin, (ax[2] / al) * spin + (rand() - 0.5) * 12],
    });
    // + xoay quanh chinh truc xu (ngon tay hat lech tam): cham mam xong xu con quay, dao vong nhu dia Euler
    const n = qmat(q0);
    const sp = (rand() < 0.5 ? -1 : 1) * (14 + rand() * 26);
    const o = out[out.length - 1];
    o.w = [o.w[0] + n[2] * sp, o.w[1] + n[5] * sp, o.w[2] + n[8] * sp];
  }
  separate(out);
  return out;
}

/** Khoang ho nho nhat giua 2 xu (dia bo tron), < 0 = dang chong lan. Xap xi bang diem mau tren dia giua. */
function gap(A, B, r = COIN.r, h = COIN.h) {
  const ma = qmat(A.q);
  const m = qmat(B.q);
  let best = Infinity;
  for (let k = 0; k <= 24; k += 1) {
    const a = (k / 24) * Math.PI * 2;
    const rr = k === 24 ? 0 : r;
    const lx0 = rr * Math.cos(a); const ly0 = rr * Math.sin(a);
    const wx = A.p[0] + ma[0] * lx0 + ma[1] * ly0 - B.p[0];
    const wy = A.p[1] + ma[3] * lx0 + ma[4] * ly0 - B.p[1];
    const wz = A.p[2] + ma[6] * lx0 + ma[7] * ly0 - B.p[2];
    const lz = m[2] * wx + m[5] * wy + m[8] * wz;
    let cx = wx - lz * m[2]; let cy = wy - lz * m[5]; let cz = wz - lz * m[8];
    const rho = Math.hypot(cx, cy, cz);
    if (rho > r) { cx *= r / rho; cy *= r / rho; cz *= r / rho; }
    best = Math.min(best, Math.hypot(wx - cx, wy - cy, wz - cz) - h);
  }
  return best;
}

/** Xu trong nam tay nam chong nhung khong lan vao nhau: tach dan theo truc noi tam cho toi khi co khe ho. */
function separate(list) {
  for (let it = 0; it < 80; it += 1) {
    let moved = false;
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        const A = list[i];
        const B = list[j];
        if (Math.min(gap(A, B), gap(B, A)) > 0.8) continue;
        let dx = A.p[0] - B.p[0]; let dy = A.p[1] - B.p[1]; let dz = A.p[2] - B.p[2];
        const l = Math.hypot(dx, dy, dz) || 1;
        dx /= l; dy /= l; dz /= l;
        for (let k = 0; k < 3; k += 1) { const d = [dx, dy, dz][k] * 0.75; A.p[k] += d; B.p[k] -= d; }
        moved = true;
      }
    }
    if (!moved) break;
  }
}

/**
 * Tung 3 xu cho ket qua `want` (+1 = mat chu / ngua, -1 = mat sap) moi xu. Thu toi da vai seed neu xu dung canh /
 * dua vao nhau khong nam phang. Tra ve ket qua simulate + flips: [bool] (xu nao ve lat 180 do).
 */
export function tossCoins(want, seed, release) {
  let sim = null;
  for (let k = 0; k < 8; k += 1) {
    sim = simulate(throwState(rng(seed * 7919 + k * 104729 + 1), { ...release, count: want.length }));
    if (sim.settled) break;
  }
  return { ...sim, flips: sim.faces.map((f, i) => f !== want[i]) };
}

/** Lay trang thai xu c o thoi diem t (noi suy tuyen tinh vi tri + nlerp quaternion). */
export function sampleAt(sim, c, t, out = { p: [0, 0, 0], q: [1, 0, 0, 0] }) {
  const f = Math.max(0, Math.min(sim.n - 1, t * FPS));
  const i0 = Math.floor(f);
  const i1 = Math.min(sim.n - 1, i0 + 1);
  const a = f - i0;
  const F = sim.frames;
  const o0 = (i0 * sim.coins + c) * 7;
  const o1 = (i1 * sim.coins + c) * 7;
  for (let k = 0; k < 3; k += 1) out.p[k] = F[o0 + k] + (F[o1 + k] - F[o0 + k]) * a;
  const d = F[o0 + 3] * F[o1 + 3] + F[o0 + 4] * F[o1 + 4] + F[o0 + 5] * F[o1 + 5] + F[o0 + 6] * F[o1 + 6];
  const s = d < 0 ? -1 : 1;
  let l = 0;
  for (let k = 0; k < 4; k += 1) { out.q[k] = F[o0 + 3 + k] + (s * F[o1 + 3 + k] - F[o0 + 3 + k]) * a; l += out.q[k] * out.q[k]; }
  l = Math.sqrt(l);
  for (let k = 0; k < 4; k += 1) out.q[k] /= l;
  return out;
}
