// Lua dot phan mat sau con lai (lib/burn-field + lib/burn-render): kiem chung cac tinh chat vat ly co ban.
import { test } from "node:test";
import assert from "node:assert/strict";
import { BURN_MAX_S, PAPER_GONE, burnField, edgeAt, kelvinRGB, radiance, spreadSpeed, SPEEDS, tearEdges, tornEdge } from "../lib/burn-field.js";
import { createBurn } from "../lib/burn-render.js";

const V = { axis: "v", pull: [0, -1], marks: [31, 45, 59, 72].map((x) => ({ x1: x, y1: 86, x2: x, y2: 10 })) };
const H = { axis: "h", pull: [1, 0], marks: [30, 43, 57, 70].map((y) => ({ x1: 14, y1: y, x2: 90, y2: y })) };

test("mep rach phu het chieu dai la (0 -> 100%), nam trong la; TornBack + lua dung chung mep", () => {
  const e = tornEdge(40, 7, "v");
  assert.equal(e[0][1], 0);
  assert.equal(e[e.length - 1][1], 100);
  assert.ok(e.every(([x]) => x >= 0 && x <= 100 && Math.abs(x - 40) <= 2.5));
  assert.equal(tearEdges(V, 5).length, 4);
  assert.deepEqual(tearEdges(V, 5)[0], tornEdge(31, 5, "v"));
  assert.ok(Math.abs(edgeAt(e, 50, "v") - 40) <= 2.5);
});

test("burnField: phan giua (bi giat di) khong con giay; 2 dai mep deu chay het trong BURN_MAX_S", () => {
  const w = 70, h = 120;
  const f = burnField({ w, h, claw: V, seed: 3 });
  const at = (xp, yp) => f.t[Math.floor((yp / 100) * h) * w + Math.floor((xp / 100) * w)];
  assert.equal(at(50, 50), PAPER_GONE, "giua cac vet cao da bi xe");
  assert.ok(at(5, 50) >= 0 && at(95, 50) >= 0, "2 dai mep con giay");
  let paper = 0;
  for (let i = 0; i < f.t.length; i += 1) if (f.t[i] !== PAPER_GONE) { paper += 1; assert.ok(f.t[i] <= BURN_MAX_S + 0.05); assert.ok(f.gone[i] > f.t[i]); }
  assert.ok(paper > w * h * 0.4);
  assert.equal(f.ignite.length, 2);
});

test("lua leo len nhanh hon nhieu so voi lan xuong (cung chieu vs nguoc chieu doi luu)", () => {
  assert.ok(spreadSpeed(1, 1, SPEEDS) > 4 * spreadSpeed(-1, 1, SPEEDS));
  assert.ok(spreadSpeed(0, 1, SPEEDS) > spreadSpeed(-1, 1, SPEEDS));
  // vet cao ngang: dai TREN chay len (nhanh), dai DUOI chay xuong (cham)
  const w = 70, h = 120;
  const f = burnField({ w, h, claw: H, seed: 9 });
  const row = (yp) => { let s = 0, n = 0; const y = Math.floor((yp / 100) * h); for (let x = 5; x < w - 5; x += 1) { const t = f.t[y * w + x]; if (t !== PAPER_GONE) { s += t; n += 1; } } return s / n; };
  const upTime = row(30 - 18) - row(30 - 4); // 14% chieu cao phia tren mep tren
  const downTime = row(70 + 18) - row(70 + 4); // 14% chieu cao phia duoi mep duoi
  assert.ok(upTime > 0 && downTime > 0);
  assert.ok(downTime > 2.5 * upTime, `xuong ${downTime.toFixed(2)}s vs len ${upTime.toFixed(2)}s`);
});

test("mau vat den: nguoi -> do tham, nong -> vang; do sang ∝ T^4", () => {
  const [r1, g1, b1] = kelvinRGB(900);
  const g2 = kelvinRGB(1800)[1];
  assert.ok(r1 > g1 && g1 >= b1);
  assert.ok(g2 > g1);
  assert.equal(kelvinRGB(1200)[2], 0);
  assert.ok(Math.abs(radiance(3000, 1500) - 16) < 1e-9);
});

// canvas gia toi thieu (logic mo phong, khong ve that)
function fakeCanvas(w, h) {
  const ctx = new Proxy({
    createImageData: (a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }),
    createRadialGradient: () => ({ addColorStop() {} }),
  }, { get: (o, k) => (k in o ? o[k] : () => {}), set: () => true });
  return { width: w, height: h, getContext: () => ctx };
}

test("createBurn: co lua / tan lua / tro, tan lua nguoi dan, lua tat han va giay chay het", () => {
  const burn = createBurn({ w: 60, h: 103, claw: V, seed: 4, back: {}, makeCanvas: fakeCanvas, pad: { l: 20, t: 60, r: 20, b: 20 } });
  let maxFlames = 0, sawAsh = false, sawEmber = false, emberCooled = false;
  const firstEmber = new Map();
  while (!burn.done && burn.time < 12) {
    burn.step(1 / 60);
    const s = burn.inspect();
    maxFlames = Math.max(maxFlames, s.flames.length);
    if (s.ash.length) sawAsh = true;
    for (const e of s.embers) {
      sawEmber = true;
      if (!firstEmber.has(e)) firstEmber.set(e, { T: e.T, y: e.y });
      else if (e.T < firstEmber.get(e).T - 100) emberCooled = true;
    }
    for (const f of s.flames) if (f.age > 0.1) assert.ok(f.vy < 0, "ngon lua boc len (luc day noi)");
  }
  assert.ok(burn.done, `chua tat sau ${burn.time.toFixed(1)}s`);
  assert.ok(burn.time < 9);
  assert.ok(maxFlames > 20);
  assert.ok(sawAsh && sawEmber && emberCooled);
  const m = burn.inspect().mask;
  for (let i = 3; i < m.length; i += 4) assert.equal(m[i], 0, "giay chay het - lo mat bai");
});
