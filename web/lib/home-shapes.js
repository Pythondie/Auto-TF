// Hinh vien bien dang cho chuong "Một ngày" tren trang chu: moi khung gio mot hinh (tron = mat troi/trang sang,
// luc giac = dong vang, trang giay gap goc = viet, trang khuyet = dem). Tu dung bang toan (khong asset ngoai):
// moi hinh la duong gap khep kin, lay mau DEU theo chieu dai thanh N diem, cung chieu kim dong ho (toa do man
// hinh, y huong xuong), bat dau o diem cao nhat -> noi suy tung diem giua 2 hinh la ra phep bien hinh muot.
// Ham thuan, khong DOM -> test duoc (tests/home-fx.test.mjs).

const TAU = Math.PI * 2;

function arc(cx, cy, r, a0, a1, steps) {
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return out;
}

/** Duong gap (toa do toan hoc, y huong len) cua tung hinh, ban kinh ~1. */
function outline(name) {
  switch (name) {
    case "hexagon":
      return Array.from({ length: 6 }, (_, i) => [Math.cos(Math.PI / 2 + (i * TAU) / 6), Math.sin(Math.PI / 2 + (i * TAU) / 6)]);
    case "square":
      // To lich (vuong)
      return [[-0.82, 0.82], [0.82, 0.82], [0.82, -0.82], [-0.82, -0.82]];
    case "page":
      // To giay gap goc tren phai
      return [[-0.68, 0.94], [0.3, 0.94], [0.68, 0.56], [0.68, -0.94], [-0.68, -0.94]];
    case "crescent": {
      // Trang khuyet mo ve ben phai: vanh ngoai (tam 0, r=1) tru vanh trong (tam c, r=ri)
      const c = 0.45, ri = 0.82;
      const x = (1 - ri * ri + c * c) / (2 * c);
      const y = Math.sqrt(Math.max(0, 1 - x * x));
      const phi = Math.atan2(y, x);
      const inner = Math.atan2(y, x - c);
      return [...arc(0, 0, 1, phi, TAU - phi, 64), ...arc(c, 0, ri, TAU - inner, inner, 48)];
    }
    case "star": {
      // Sao 4 canh (lap lanh) - du phong cho chuong them sau nay
      const pts = [];
      for (let i = 0; i < 8; i++) {
        const r = i % 2 ? 0.34 : 1;
        const a = Math.PI / 2 + (i * TAU) / 8;
        pts.push([r * Math.cos(a), r * Math.sin(a)]);
      }
      return pts;
    }
    case "circle":
    default:
      return arc(0, 0, 1, 0, TAU, 96).slice(0, -1);
  }
}

function signedArea(pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    s += x0 * y1 - x1 * y0;
  }
  return s / 2;
}

/** Lay mau deu N diem theo chieu dai duong gap khep kin, bat dau tu dinh `start`. */
function resample(pts, n, start) {
  const ring = [...pts.slice(start), ...pts.slice(0, start)];
  ring.push(ring[0]);
  const seg = [];
  let total = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const d = Math.hypot(ring[i + 1][0] - ring[i][0], ring[i + 1][1] - ring[i][1]);
    seg.push(d);
    total += d;
  }
  const out = [];
  let i = 0, acc = 0;
  for (let k = 0; k < n; k++) {
    const want = (total * k) / n;
    while (i < seg.length - 1 && acc + seg[i] < want) acc += seg[i++];
    const t = seg[i] ? (want - acc) / seg[i] : 0;
    out.push([ring[i][0] + (ring[i + 1][0] - ring[i][0]) * t, ring[i][1] + (ring[i + 1][1] - ring[i][1]) * t]);
  }
  return out;
}

/**
 * N diem cua hinh `name` trong toa do man hinh [-1, 1] (y huong xuong), cung chieu kim dong ho tren man hinh,
 * diem dau = dinh cao nhat (gan truc giua nhat neu ngang nhau).
 * @param {string} name circle | hexagon | page | square | crescent | star
 * @param {number} [n]
 */
export function shapePoints(name, n = 96) {
  // Toan hoc (y len) CUNG chieu kim dong ho (dien tich < 0) -> lat y sang man hinh van cung chieu khi nhin
  let pts = outline(name).map(([x, y]) => [x, y]);
  if (signedArea(pts) > 0) pts = pts.reverse();
  let start = 0;
  pts.forEach(([x, y], i) => {
    const [bx, by] = pts[start];
    if (y > by + 1e-6 || (Math.abs(y - by) <= 1e-6 && Math.abs(x) < Math.abs(bx))) start = i;
  });
  return resample(pts, n, start).map(([x, y]) => [x, -y]);
}

/** Noi suy 2 bo diem cung so luong (t: 0 -> a, 1 -> b). */
export function lerpPoints(a, b, t) {
  const k = Math.min(1, Math.max(0, t));
  if (k === 0) return a.map((p) => [...p]);
  if (k === 1) return b.map((p) => [...p]);
  return a.map(([x, y], i) => [x + (b[i][0] - x) * k, y + (b[i][1] - y) * k]);
}

/** Chuoi d cua <path> (khep kin), phong to `scale` (viewBox -110 -110 220 220 khi scale = 100). */
export function pathOf(points, scale = 100) {
  return `M${points.map(([x, y]) => `${(x * scale).toFixed(1)} ${(y * scale).toFixed(1)}`).join("L")}Z`;
}

/** Duong cong easing cho buoc chuyen hinh (cham dau, cham cuoi). */
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
