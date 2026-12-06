// Mo phong 3 dong xu (lib/coin-physics): kiem chung tinh xac dinh + cac rang buoc vat ly co ban.
import { test } from "node:test";
import assert from "node:assert/strict";
import { COIN, FPS, TRAY, rng, sampleAt, simulate, throwState, tossCoins } from "../lib/coin-physics.js";

const RELEASE = { x: 0, y: 6, z: 130 };
const SEEDS = [1, 7, 42, 99, 314, 2024];

test("cung seed -> cung ket qua tung tung khung (phat lai / dong bo giong nhau)", () => {
  const a = simulate(throwState(rng(42), RELEASE));
  const b = simulate(throwState(rng(42), RELEASE));
  assert.equal(a.n, b.n);
  assert.deepEqual(a.faces, b.faces);
  assert.ok(a.frames.every((v, i) => v === b.frames[i]));
});

test("xu nam yen trong mam, khong lot san, khong vuot thanh mam; thoi gian hop ly", () => {
  for (const seed of SEEDS) {
    const sim = simulate(throwState(rng(seed), RELEASE));
    assert.equal(sim.coins, 3);
    assert.ok(sim.duration > 0.2 && sim.duration <= 3.05, `seed ${seed}: ${sim.duration}s`);
    assert.equal(sim.n, Math.round(sim.duration * FPS) + 1);
    const F = sim.frames;
    for (let f = 0; f < sim.n; f += 1) {
      for (let c = 0; c < 3; c += 1) {
        const o = (f * 3 + c) * 7;
        assert.ok(F[o + 2] > -1.5, `seed ${seed} lot san: z=${F[o + 2]}`);
        assert.ok(Math.hypot(F[o], F[o + 1]) < TRAY.R - COIN.h / 2 + 1.5, `seed ${seed} vuot thanh mam`);
        const q = Math.hypot(F[o + 3], F[o + 4], F[o + 5], F[o + 6]);
        assert.ok(Math.abs(q - 1) < 1e-3, "quaternion phai chuan hoa");
      }
    }
  }
});

test("tossCoins: mat hien ra (sau lat 180 do) dung que can gieo, xu nam phang", () => {
  const wants = [[1, 1, 1], [-1, -1, -1], [1, -1, 1], [-1, 1, -1]];
  wants.forEach((want, k) => {
    const sim = tossCoins(want, 11 + k * 13, RELEASE);
    assert.ok(sim.settled, "phai nam yen");
    const shown = sim.faces.map((f, i) => (sim.flips[i] ? -f : f));
    assert.deepEqual(shown, want);
    // khung cuoi: xu nam (gan) phang, sat mat mam
    for (let c = 0; c < 3; c += 1) {
      const s = sampleAt(sim, c, sim.duration);
      const [, x, y] = s.q;
      const nz = 1 - 2 * (x * x + y * y); // thanh phan z cua truc xu
      assert.ok(Math.abs(nz) > 0.6, `xu ${c} dung canh`);
      assert.ok(s.p[2] < COIN.r, `xu ${c} lo lung: z=${s.p[2]}`);
    }
  });
});

test("su kien va dap: theo thoi gian, toc do duong, doi tuong hop le (xu | -1 mat | -2 thanh)", () => {
  const sim = simulate(throwState(rng(7), RELEASE));
  assert.ok(sim.events.length > 0);
  let t = -1;
  for (const e of sim.events) {
    assert.ok(e.t >= t);
    t = e.t;
    assert.ok(e.speed > 0);
    assert.ok(e.coin >= 0 && e.coin < 3);
    assert.ok(e.other === -1 || e.other === -2 || (e.other >= 0 && e.other < 3 && e.other !== e.coin));
  }
  // cu dap dau tien la xuong mat mam (tha tu tren cao)
  assert.ok(sim.events.some((e) => e.other === -1));
});

test("sampleAt noi suy giua 2 khung va kep trong [0, duration]", () => {
  const sim = simulate(throwState(rng(3), RELEASE));
  const a = sampleAt(sim, 0, 0);
  const F = sim.frames;
  assert.ok(Math.abs(a.p[2] - F[2]) < 1e-6);
  const end = sampleAt(sim, 0, sim.duration + 5);
  const o = ((sim.n - 1) * 3) * 7;
  assert.ok(Math.abs(end.p[0] - F[o]) < 1e-4);
});

test("ty le nam yen cao tren nhieu seed (xu khong ket / rung mai)", () => {
  let ok = 0;
  for (let s = 0; s < 40; s += 1) if (simulate(throwState(rng(1000 + s), RELEASE)).settled) ok += 1;
  assert.ok(ok >= 36, `chi ${ok}/40 nam yen`);
});
