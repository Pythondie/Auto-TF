// Mau "that": khong ban tung toe - chi ri ra theo vet cao, chay xuong theo trong luc, cham dan (nhot), nho giot o mep duoi.
import { test } from "node:test";
import assert from "node:assert/strict";

const { bloodPlan, VB_W, VB_H } = await import("../lib/blood-plan.js");
const V = { axis: "v", marks: [20, 38, 57, 75].map((x) => ({ x1: x, y1: 86, x2: x, y2: 10 })) };
const H = { axis: "h", marks: [25, 40, 55, 70].map((y) => ({ x1: 86, y1: y, x2: 10, y2: y })) };

test("khung ve dung ti le la bai 7:12", () => {
  assert.equal(VB_W / VB_H, 7 / 12);
});

for (const [name, claw] of [["doc", V], ["ngang", H]]) {
  test(`vet cao ${name}: moi dong mau chay XUONG, gan nhu thang dung, khong hat nao bay nguoc len`, () => {
    for (let seed = 1; seed < 40; seed += 1) {
      const p = bloodPlan(claw, seed);
      assert.ok(p.rivulets.length >= 2);
      for (const r of p.rivulets) {
        assert.ok(r.y1 > r.y0, "chay xuong");
        assert.ok(Math.abs(r.x1 - r.x0) <= 2, "trong luc keo thang dung");
        assert.ok(r.y1 <= VB_H && r.x0 >= 0 && r.x0 <= VB_W);
        assert.ok(r.dur >= 1.2, "mau nhot -> chay cham");
        assert.ok(r.w >= 1.1 && r.w <= 2.2, "dong mau manh");
        for (let j = 1; j < r.pts.length; j += 1) assert.ok(r.pts[j][1] > r.pts[j - 1][1], "khong bao gio chay nguoc len");
      }
      assert.equal(p.sprays, undefined, "khong co hat ban toe");
    }
  });

  test(`vet cao ${name}: giot chi roi tu dong cham mep duoi, 1-2 giot, sau khi dong toi noi`, () => {
    for (let seed = 1; seed < 40; seed += 1) {
      const p = bloodPlan(claw, seed);
      assert.ok(p.drips.length >= 1 && p.drips.length <= 2);
      for (const d of p.drips) {
        const r = p.rivulets.find((x) => Math.abs(x.x1 - d.x) < 1e-9 && x.y1 >= VB_H - 1);
        assert.ok(r, "giot nam o cuoi 1 dong mau cham day");
        assert.ok(d.at >= r.delay + r.dur * 0.9);
      }
    }
  });
}

test("mau ri theo vet cao: hat ri xuat hien tu dau vet (noi mong cam vao) toi cuoi", () => {
  const p = bloodPlan(V, 7);
  assert.equal(p.cuts.length, 4);
  for (const k of [0, 1, 2, 3]) {
    const beads = p.beads.filter((b) => b.cut === k);
    assert.ok(beads.length >= 5);
    const sorted = [...beads].sort((a, b) => a.delay - b.delay);
    assert.ok(sorted[0].y > sorted[sorted.length - 1].y, "ri tu day (diem cam mong) len");
  }
});

test("xac dinh theo seed", () => {
  assert.deepEqual(bloodPlan(H, 11), bloodPlan(H, 11));
  assert.notDeepEqual(bloodPlan(H, 11), bloodPlan(H, 12));
});

test("vet quet doc vet cao dut quang, khong lien 1 vach ke thuoc", () => {
  for (let seed = 1; seed < 20; seed += 1) {
    const p = bloodPlan(V, seed);
    for (const k of [0, 1, 2, 3]) {
      const segs = p.smears.filter((m) => m.cut === k);
      assert.ok(segs.length >= 2, "it nhat 2 doan");
      for (const m of segs) assert.match(m.d, /^M[\d.]+ [\d.]+( L[\d.]+ [\d.]+)+ Z$/);
    }
  }
});
