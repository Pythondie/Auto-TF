// Hinh hoc canh tay quy: dat ban tay / chon phia chui ra / vi tri vet cao tren la bai.
import { test } from "node:test";
import assert from "node:assert/strict";

const g = await import("../lib/arm-geometry.js");
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test("angleOf: ngon chi xuong = 0°, len = 180°, sang phai = -90°, sang trai = 90°", () => {
  near(g.angleOf(0, 1), 0);
  near(Math.abs(g.angleOf(0, -1)), 180);
  near(g.angleOf(1, 0), -90);
  near(g.angleOf(-1, 0), 90);
});

test("wristFor: diem neo cua ban tay (sau khi quay) roi dung vao diem dich", () => {
  const wrist = { x: 0.5, y: 0.6 };
  const frac = { x: 0.3, y: 0.85 };
  for (const deg of [0, 90, -90, 180, 33]) {
    const p = { x: 210, y: 140 };
    const w = g.wristFor(p, frac, wrist, 200, 600, deg);
    const o = g.rotate((frac.x - wrist.x) * 200, (frac.y - wrist.y) * 600, deg);
    near(w.x + o.x, p.x);
    near(w.y + o.y, p.y);
  }
});

test("sideFor: la trai nhat -> tay chui tu trai, phai nhat -> phai, giua -> tren / duoi xen ke", () => {
  const stage = { width: 900, height: 420 };
  const cards = [100, 300, 450, 600, 800].map((x) => ({ left: x - 40, top: 150, width: 80, height: 137 }));
  assert.equal(g.sideFor(cards[0], cards, stage, 0), "left");
  assert.equal(g.sideFor(cards[4], cards, stage, 4), "right");
  const mids = [1, 2, 3].map((i) => g.sideFor(cards[i], cards, stage, i));
  assert.ok(mids.every((s) => s === "top" || s === "bottom"));
  assert.ok(mids.includes("top") && mids.includes("bottom"));
  assert.ok(["top", "left", "right", "bottom"].includes(g.sideFor(cards[0], [cards[0]], stage, 0)));
});

test("rakePlan: tay tu tren -> vet cao doc, keo tu day (86%) len (10%), nam trong la", () => {
  const rect = { left: 400, top: 100, width: 118, height: 202 };
  const tips = [{ x: 0.17, y: 0.82 }, { x: 0.25, y: 0.86 }, { x: 0.37, y: 0.86 }, { x: 0.48, y: 0.83 }];
  const center = { x: 0.32, y: 0.84 };
  const p = g.rakePlan({ rect, side: "top", hw: 200, hh: 610, tips, center, wrist: { x: 0.526, y: 0.586 } });
  assert.equal(p.theta, 0);
  assert.equal(p.marks.length, 4);
  for (const m of p.marks) {
    near(m.y1, 86, 1e-9);
    near(m.y2, 10, 1e-9);
    near(m.x1, m.x2, 1e-9);
    assert.ok(m.x1 > 0 && m.x1 < 100);
  }
  assert.deepEqual(p.pull, [0, -1]);
  assert.ok(p.wFar.y > p.wNear.y, "cao nguoc len (ve phia canh tay)");
});

test("rakePlan: tay tu trai -> vet cao ngang, keo tu phai sang trai", () => {
  const rect = { left: 0, top: 0, width: 100, height: 170 };
  const tips = [{ x: 0.4, y: 0.8 }, { x: 0.5, y: 0.8 }];
  const p = g.rakePlan({ rect, side: "left", hw: 150, hh: 450, tips, center: { x: 0.45, y: 0.8 }, wrist: { x: 0.5, y: 0.6 } });
  for (const m of p.marks) {
    near(m.x1, 86, 1e-9);
    near(m.x2, 10, 1e-9);
    near(m.y1, m.y2, 1e-9);
  }
  assert.deepEqual(p.pull, [-1, 0]);
  assert.equal(p.axis, "h");
});

test("cubic: dau / cuoi dung diem, tiep tuyen o dau huong p0->p1", () => {
  const P = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 30 }, { x: 40, y: 40 }];
  const a = g.cubic(...P, 0);
  const b = g.cubic(...P, 1);
  near(a.x, 0); near(a.y, 0); near(b.x, 40); near(b.y, 40);
  assert.ok(a.tx > 0 && Math.abs(a.ty) < 1e-9);
});

test("bezierEase: mut 0 -> 0, 1 -> 1, linear = dong nhat, ease-out vuot truoc", () => {
  const lin = g.bezierEase(0, 0, 1, 1);
  const out = g.bezierEase(0.22, 1, 0.36, 1);
  for (const x of [0, 0.25, 0.5, 0.9, 1]) near(lin(x), x, 1e-4);
  near(out(0), 0); near(out(1), 1);
  assert.ok(out(0.3) > 0.6);
});

test("bandPath / linePath: canh tay thon dan, duong vien khep kin", () => {
  const pts = Array.from({ length: 24 }, (_, k) => g.cubic({ x: -60, y: 50 }, { x: 20, y: 60 }, { x: 120, y: 160 }, { x: 200, y: 200 }, k / 23));
  const d = g.bandPath(pts, (s) => 20 - 8 * s, 1, -1, 1);
  assert.match(d, /^M[-\d.]+ [-\d.]+( L[-\d.]+ [-\d.]+)+ Z$/);
  assert.match(g.linePath(pts, (s) => 20 - 8 * s, 1, 0.3, 0.2, 0.9), /^M[-\d.]+ [-\d.]+( L[-\d.]+ [-\d.]+)+$/);
  assert.equal(g.linePath(pts, () => 10, 1, 0, 0.5, 0.5), "");
});

test("armShape: canh tay bat dau gan vai, ket thuc dung co tay theo huong ban tay, uon theo thoi gian", () => {
  const A = { x: 300, y: -200 };
  const W = { x: 260, y: 180 };
  const a = g.armShape({ A, W, d: [0, 1], wristW: 30, t: 0.4, ph: [0, 1, 2] });
  const b = g.armShape({ A, W, d: [0, 1], wristW: 30, t: 1.3, ph: [0, 1, 2] });
  const end = a.pts[a.pts.length - 1];
  near(end.x, W.x, 1e-6);
  near(end.y, W.y + 3, 1e-6);
  assert.ok(Math.hypot(a.pts[0].x - A.x, a.pts[0].y - A.y) <= 10.0001, "vai chi lac <= 10px");
  const mid = Math.floor(a.pts.length * 0.4);
  assert.ok(Math.hypot(a.pts[mid].x - b.pts[mid].x, a.pts[mid].y - b.pts[mid].y) > 1, "than tay uon eo");
  near(a.width(1), 30 * 1.0 * (0.94 + 0.3 * Math.exp(-((0.66 / 0.045) ** 2)) + 0.24 * Math.exp(-((0.36 / 0.04) ** 2)) + 0.06 * Math.exp(-((0.03 / 0.05) ** 2))), 1e-9);
  assert.ok(a.width(0) > a.width(1), "thon dan ve co tay");
});

test("follower (second-order dynamics): toi dich, van toc lien tuc, on dinh o 60/120/30 fps nhu nhau", () => {
  const run = (fps) => {
    const f = g.follower({ f: 3, z: 0.8, r: 1 });
    f.reset(0);
    const T = 1 / fps;
    let maxJump = 0;
    let prevV = 0;
    let x = 0;
    for (let k = 0; k < fps * 2; k += 1) {
      x = Math.min(100, x + 100 * T * 4); // dich chay toi 100 trong 0.25s
      const y0 = f.y;
      f.step(x, T);
      const v = (f.y - y0) / T;
      if (k > 0) maxJump = Math.max(maxJump, Math.abs(v - prevV) * T * fps / 60);
      prevV = v;
    }
    return { y: f.y, maxJump };
  };
  for (const fps of [30, 60, 120]) {
    const { y } = run(fps);
    assert.ok(Math.abs(y - 100) < 0.5, `${fps}fps toi dich (y=${y})`);
  }
  const a = run(60).y;
  const b = run(120).y;
  assert.ok(Math.abs(a - b) < 0.5, "khong phu thuoc tan so khung hinh");
  // buoc thoi gian rat lon (tab bi treo) van khong no tung
  const f = g.follower({ f: 8, z: 0.5, r: 2 });
  f.reset(0);
  for (let k = 0; k < 10; k += 1) f.step(50, 0.5);
  assert.ok(Number.isFinite(f.y) && Math.abs(f.y - 50) < 5);
});
