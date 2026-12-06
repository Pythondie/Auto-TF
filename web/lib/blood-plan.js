// Ke hoach mau cho 1 la bai bi cao (thuan, xac dinh theo seed). Dua tren hanh vi that cua mau
// (phan tich vet mau): nhot gap 3–4 lan nuoc, dac lai khi dung yen -> KHONG ban tung toe; chi
//  1) ri ra doc vet cao, dam nhat o diem mong cam vao (dau vet) roi manh dan;
//  2) chay xuong theo trong luc thanh dong manh, dau dong phinh tron, cham dan roi dung (dong lai);
//  3) dong nao cham mep duoi thi don lai thanh giot, roi 1–2 giot tron (giot bay la hinh cau, khong phai hinh nuoc mat).
// Don vi: khung 70 x 120 (dung ti le la 7:12). Dau vao: claw = { axis: "v"|"h", marks: [{x1,y1,x2,y2}] (% la; 1 = noi mong cam vao) }.

export const VB_W = 70;
export const VB_H = 120;

function rng(seed) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const r2 = (v) => Math.round(v * 100) / 100;

export function bloodPlan(claw, seed = 1) {
  const rand = rng(seed);
  const between = (a, b) => a + (b - a) * rand();
  const cuts = claw.marks.map((m) => ({ x1: (m.x1 / 100) * VB_W, y1: (m.y1 / 100) * VB_H, x2: (m.x2 / 100) * VB_W, y2: (m.y2 / 100) * VB_H }));

  // 1) Ri doc vet cao: hat to o dau vet, nho dan ve cuoi, xuat hien theo nhip mong keo qua
  const beads = [];
  cuts.forEach((c, k) => {
    const n = 6 + Math.floor(rand() * 3);
    for (let j = 0; j < n; j += 1) {
      const t = j / (n - 1);
      const jit = (rand() - 0.5) * 0.8;
      const vertical = claw.axis === "v";
      beads.push({
        cut: k,
        x: r2(c.x1 + (c.x2 - c.x1) * t + (vertical ? jit : 0)),
        y: r2(c.y1 + (c.y2 - c.y1) * t + (vertical ? 0 : jit)),
        r: r2(1.35 - t * 0.6 + rand() * 0.25),
        delay: r2(0.04 + t * 0.34 + rand() * 0.04),
      });
    }
  });

  // 1b) Vet mau quet doc vet cao: dut quang (mong nay nhe), dam o dau roi manh dan, mep khong deu
  const smears = [];
  cuts.forEach((c, k) => {
    const len = Math.hypot(c.x2 - c.x1, c.y2 - c.y1) || 1;
    const tx = (c.x2 - c.x1) / len;
    const ty = (c.y2 - c.y1) / len;
    let t0 = 0;
    while (t0 < 0.97) {
      const t1 = Math.min(1, t0 + between(0.18, 0.42));
      const n = 8;
      const L = [];
      const R = [];
      for (let j = 0; j <= n; j += 1) {
        const t = t0 + ((t1 - t0) * j) / n;
        const edge = Math.sin((Math.PI * j) / n) ** 0.4; // bo tron 2 dau doan
        const half = (0.95 - 0.5 * t) * (0.7 + 0.6 * rand()) * edge * 0.9 + 0.08;
        const x = c.x1 + (c.x2 - c.x1) * t;
        const y = c.y1 + (c.y2 - c.y1) * t;
        L.push(`${r2(x - ty * half)} ${r2(y + tx * half)}`);
        R.push(`${r2(x + ty * half)} ${r2(y - tx * half)}`);
      }
      smears.push({ cut: k, d: `M${L.join(" L")} L${R.reverse().join(" L")} Z`, delay: r2(0.05 + t0 * 0.34) });
      t0 = t1 + between(0.03, 0.12);
    }
  });

  // 2) Dong chay xuong
  const starts = [];
  if (claw.axis === "v") {
    cuts.forEach((c) => {
      const low = c.y1 >= c.y2 ? { x: c.x1, y: c.y1 } : { x: c.x2, y: c.y2 };
      starts.push(low);
    });
  } else {
    cuts.forEach((c) => {
      const lo = Math.min(c.x1, c.x2);
      const hi = Math.max(c.x1, c.x2);
      const a = between(0.12, 0.45);
      const b = between(0.55, 0.9);
      for (const f of [a, b]) starts.push({ x: lo + (hi - lo) * f, y: c.y1 });
    });
  }
  // 1–2 dong du dai de cham day (uu tien dong bat dau thap nhat), con lai dong lai giua chung
  const order = starts.map((s, i) => [s.y + rand() * 25, i]).sort((p, q) => q[0] - p[0]).map(([, i]) => i);
  const reach = new Set(order.slice(0, rand() < 0.5 ? 1 : 2));
  const rivulets = starts.map((s, i) => {
    const x0 = clamp(s.x, 1.5, VB_W - 1.5);
    const y0 = s.y + 0.6;
    const y1 = reach.has(i) ? VB_H : clamp(y0 + between(5, 30), y0 + 3, VB_H - 4);
    const speed = between(11, 17); // don vi / giay luc dau, sau do cham dan (ease)
    const x1 = clamp(x0 + (rand() - 0.5) * 3, 1, VB_W - 1);
    // hoi ngoan ngoeo theo tho giay, nhung luon di xuong
    const steps = 5;
    const pts = [];
    for (let j = 0; j <= steps; j += 1) {
      const f = j / steps;
      const wob = j === 0 || j === steps ? 0 : (rand() - 0.5) * 0.9;
      pts.push([r2(x0 + (x1 - x0) * f + wob), r2(y0 + (y1 - y0) * f)]);
    }
    return {
      x0: r2(x0),
      y0: r2(y0),
      x1: r2(x1),
      y1: r2(y1),
      d: `M${pts.map((q) => q.join(" ")).join(" L")}`,
      pts,
      w: r2(between(1.15, 1.8)),
      delay: r2(between(0.3, 0.95)),
      dur: r2(clamp((y1 - y0) / speed, 1.2, 6)),
    };
  });

  // 3) Giot roi tu dong cham day
  const drips = rivulets.filter((r) => r.y1 >= VB_H).map((r) => ({ x: r.x1, at: r2(r.delay + r.dur + 0.2), size: r2(between(4, 6)) }));

  return { cuts, beads, smears, rivulets, drips };
}
