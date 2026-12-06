// Tiep xuc vat ly giua mong vuot quy - la Tarot - mat vai (thuan JS, khong phu thuoc DOM).
//
// La bai = vat ran phang (m = 1) nam tren vai. Ma sat vai - la tinh tren LUOI 4 x 6 diem phan bo tai: moi diem chiu
// 1 phan trong luong + luc an cua mong (diem gan mong chiu nhieu hon), luc ma sat Coulomb nguoc chieu van toc dia
// tai TAM AP LUC -> keo lech tam thi la vua truot vua xoay (nhu day quyen sach), luc nho hon nguong ma sat tinh thi
// la dung yen (dinh); vuot nguong thi truot voi mu_k, mo men ma sat quay = sum(mu N_k |r_k - tam ap luc|).
// Ngoai ra la co 2 goc nghieng nho (lun xuong vai noi bi an, mep bi giat vong len) - he lo xo - giam chan bac 2
// (do cung cua giay + vai), khong phai tween.
//
// Don vi: px, s. Ty le the gioi giong mam xu: la 7 cm ~ chieu ngang the -> g quy ra px/s^2 theo be rong la.

const MU_S = 0.55; // nguong tinh (giay can bong tren vai ni)
const MU_K = 0.42; // truot
const V_EPS = 1.5; // px/s: duoi muc nay coi nhu dung (dung nguong ma sat tinh)
const GX = 4;
const GY = 6;

/**
 * w, h: kich thuoc la (px). Tra ve { state, step(dt, input), transform() }.
 * input: { press: [{ x, y, n }] (diem an trong khung la, tam = 0, n = boi so trong luong),
 *          pull: [{ x, y, fx, fy }] (luc keo tai diem, don vi trong luong) }
 */
export function createCardBody({ w, h }) {
  const g = 9.81 * (w / 0.07); // px/s^2 (la ~7 cm)
  const I = (w * w + h * h) / 12;
  const pts = [];
  for (let j = 0; j < GY; j += 1) for (let i = 0; i < GX; i += 1) pts.push([((i + 0.5) / GX - 0.5) * w, ((j + 0.5) / GY - 0.5) * h]);
  const s = {
    x: 0, y: 0, th: 0, vx: 0, vy: 0, w: 0,
    // nghieng (rad) quanh truc ngang (ax) / doc (ay) + van toc goc
    ax: 0, ay: 0, vax: 0, vay: 0,
    sink: 0, // do lun tong (0..1) -> bong do sat lai
    slip: 0, // toc do truot hien tai (px/s)
  };
  const stepOnce = (dt, input) => {
    const press = input.press || [];
    const pull = input.pull || [];
    const c = Math.cos(s.th);
    const sn = Math.sin(s.th);
    // tai phap tuyen tren tung diem luoi: trong luong chia deu + luc an phan bo theo khoang cach toi mong
    const load = new Float64Array(pts.length).fill(1 / pts.length);
    let pressTotal = 0;
    let px = 0;
    let py = 0;
    for (const p of press) {
      pressTotal += p.n;
      px += p.x * p.n;
      py += p.y * p.n;
      let sw = 0;
      const wk = pts.map(([x, y]) => { const v = Math.exp(-((x - p.x) ** 2 + (y - p.y) ** 2) / (0.18 * w * w)); sw += v; return v; });
      wk.forEach((v, k) => { load[k] += (p.n * v) / sw; });
    }
    // luc ngoai (keo) + mo men, quy ve khung the gioi
    let fx = 0;
    let fy = 0;
    let tq = 0;
    for (const p of pull) {
      const rx = c * p.x - sn * p.y;
      const ry = sn * p.x + c * p.y;
      fx += p.fx * g;
      fy += p.fy * g;
      tq += (rx * p.fy - ry * p.fx) * g;
    }
    // ma sat vai (dang xung luc, on dinh voi buoc lon): luc ma sat dat tai TAM AP LUC (trong tam tai phan bo) ->
    // keo lech khoi tam ap luc sinh mo men (la xoay quanh cho bi an). Dinh / truot theo nguong Coulomb.
    let N = 0;
    let cx = 0;
    let cy = 0;
    load.forEach((l, k) => { N += l; cx += pts[k][0] * l; cy += pts[k][1] * l; });
    cx /= N;
    cy /= N;
    let Mr = 0; // canh tay don ma sat quay: sum(N_k |r_k - c|)
    load.forEach((l, k) => { Mr += l * Math.hypot(pts[k][0] - cx, pts[k][1] - cy); });
    N *= g;
    Mr *= g;
    const rcx = c * cx - sn * cy; // tam ap luc, khung the gioi
    const rcy = sn * cx + c * cy;
    // tinh tien. Dinh hay truot xet theo van toc TRUOC buoc (la dang dung -> nguong tinh mu_s), khong phai sau khi cong luc
    const stuck = Math.hypot(s.vx, s.vy) < V_EPS;
    let vx = s.vx + fx * dt;
    let vy = s.vy + fy * dt;
    const v = Math.hypot(vx, vy);
    const fmax = (stuck ? MU_S : MU_K) * N * dt; // xung ma sat toi da trong buoc
    let jx;
    let jy;
    if (v <= fmax) { jx = -vx; jy = -vy; vx = 0; vy = 0; } else { jx = (-vx / v) * fmax; jy = (-vy / v) * fmax; vx += jx; vy += jy; }
    // quay: mo men keo + mo men cua ma sat tinh tien (dat o tam ap luc), roi ma sat quay
    const spinStuck = Math.abs(s.w) < 0.02;
    let wv = s.w + ((tq + (rcx * jy - rcy * jx) / dt) / I) * dt;
    const tmax = (spinStuck ? MU_S : MU_K) * Mr * dt / I;
    if (Math.abs(wv) <= tmax) wv = 0; else wv -= Math.sign(wv) * tmax;
    s.vx = vx;
    s.vy = vy;
    s.w = wv;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.th += s.w * dt;
    s.slip = Math.hypot(s.vx, s.vy);
    // nghieng: noi bi an lun xuong (vai lom), luc keo lam mep phia keo vong len (giay cong) - lo xo bac 2
    const kT = 900; // do cung (1/s^2)
    const cT = 2 * 0.45 * Math.sqrt(kT); // giam chan ~0,45 (nay nhe 1 nhip)
    let tax = 0;
    let tay = 0;
    if (pressTotal > 0) {
      tax = ((py / pressTotal) / h) * 0.06 * Math.min(1, pressTotal);
      tay = (-(px / pressTotal) / w) * 0.06 * Math.min(1, pressTotal);
    }
    for (const p of pull) {
      const m = Math.hypot(p.fx, p.fy);
      tax -= Math.sign(p.fy || 0) * Math.min(0.12, m * 0.05);
      tay += Math.sign(p.fx || 0) * Math.min(0.12, m * 0.05);
    }
    s.vax += (kT * (tax - s.ax) - cT * s.vax) * dt;
    s.vay += (kT * (tay - s.ay) - cT * s.vay) * dt;
    s.ax += s.vax * dt;
    s.ay += s.vay * dt;
    s.sink += ((Math.min(1, pressTotal) - s.sink) * Math.min(1, dt * 30));
  };
  return {
    state: s,
    /** Tich phan dt giay (chia buoc nho 1/480 s). */
    step(dt, input = {}) {
      const n = Math.max(1, Math.ceil(dt * 480));
      for (let i = 0; i < n; i += 1) stepOnce(dt / n, input);
    },
    /** Dung yen han chua (de dung vong lap). */
    get resting() {
      return Math.hypot(s.vx, s.vy) < 0.5 && Math.abs(s.w) < 0.004 && Math.abs(s.vax) + Math.abs(s.vay) < 0.004 && Math.abs(s.ax) + Math.abs(s.ay) < 0.002;
    },
    /** CSS transform: truot + xoay + nghieng 3D (phoi canh) + lun nhe. */
    transform() {
      const k = 1 - s.sink * 0.012;
      return `perspective(900px) translate(${s.x.toFixed(2)}px, ${s.y.toFixed(2)}px) rotate(${s.th.toFixed(4)}rad) rotateX(${s.ax.toFixed(4)}rad) rotateY(${s.ay.toFixed(4)}rad) scale(${k.toFixed(4)})`;
    },
  };
}
