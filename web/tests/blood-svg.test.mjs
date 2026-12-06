// Mau ve san thanh anh SVG tinh (filter "uot" nam trong anh) -> trinh duyet raster 1 lan, sau do chi transform / opacity.
import { test } from "node:test";
import assert from "node:assert/strict";

const { bloodPlan, VB_W, VB_H } = await import("../lib/blood-plan.js");
const B = await import("../lib/blood-svg.js");
const claw = { axis: "v", marks: [20, 38, 57, 75].map((x) => ({ x1: x, y1: 86, x2: x, y2: 10 })) };
const plan = bloodPlan(claw, 5);

test("anh vet cao: 1 SVG ca la, co filter uot, du hat + vet quet", () => {
  const s = B.cutsSvg(plan);
  assert.match(s, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 70 120"/);
  assert.match(s, /<filter id="w"/);
  assert.match(s, /feSpecularLighting/);
  assert.equal((s.match(/<circle /g) || []).length, plan.beads.length);
  assert.equal((s.match(/<path d="M[^"]+Z"/g) || []).length, plan.smears.length);
});

test("anh dong chay: khung om sat dong, dau tron nam o day khung (luc truot xuong la dau dong)", () => {
  for (const r of plan.rivulets) {
    const { svg, box } = B.rivuletSvg(r);
    assert.ok(box.y <= r.y0 && box.y + box.h >= r.y1, "om tron chieu doc");
    assert.ok(box.x <= Math.min(...r.pts.map((p) => p[0])) && box.x + box.w >= Math.max(...r.pts.map((p) => p[0])));
    assert.ok(box.w <= 12, "khung hep -> raster nhe");
    assert.match(svg, new RegExp(`viewBox="${box.x} ${box.y} ${box.w} ${box.h}"`));
    assert.match(svg, new RegExp(`<circle cx="${r.x1}" cy="${r.y1}"`));
  }
});

test("anh mau trong ranh luc dang cao: dam o dau vet, manh dan (3 lop dai ngan)", () => {
  const s = B.clawSvg(plan.cuts, "v", 5);
  assert.equal((s.match(/stroke-dasharray="0.5 2"/g) || []).length, 4);
  assert.equal((s.match(/stroke-dasharray="0.8 2"/g) || []).length, 4);
  assert.equal((s.match(/pathLength="1"/g) || []).length, 12);
});

test("dataUri ma hoa an toan (khong lot dau # / < chua ma hoa)", () => {
  const u = B.dataUri(B.cutsSvg(plan));
  assert.match(u, /^data:image\/svg\+xml;charset=utf-8,/);
  assert.ok(!/[#<>"]/.test(u.slice(30)));
  assert.equal(VB_W, 70);
  assert.equal(VB_H, 120);
});
