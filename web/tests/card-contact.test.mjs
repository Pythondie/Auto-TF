// La Tarot = vat ran tren vai (lib/card-contact): ma sat Coulomb dinh / truot, mo men khi keo lech tam, tu dung yen.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createCardBody } from "../lib/card-contact.js";

const W = 120;
const H = 206;
const run = (body, secs, input) => { for (let t = 0; t < secs; t += 1 / 120) body.step(1 / 120, typeof input === "function" ? input(t) : input); };

test("chi an (khong keo) -> la khong truot, chi lun + nghieng nhe roi on dinh", () => {
  const b = createCardBody({ w: W, h: H });
  run(b, 0.6, { press: [{ x: 20, y: -40, n: 2 }] });
  assert.equal(b.state.x, 0);
  assert.equal(b.state.y, 0);
  assert.equal(b.state.th, 0);
  assert.ok(b.state.sink > 0.9);
  assert.ok(Math.abs(b.state.ax) > 1e-4 && Math.abs(b.state.ax) < 0.1, "nghieng nho ve phia bi an");
});

test("keo duoi nguong ma sat tinh -> dinh yen; vuot nguong -> truot", () => {
  const still = createCardBody({ w: W, h: H });
  run(still, 0.5, { pull: [{ x: 0, y: 0, fx: 0.5, fy: 0 }] }); // 0,5 < mu_s = 0,55
  assert.equal(still.state.x, 0);
  const slide = createCardBody({ w: W, h: H });
  run(slide, 0.3, { pull: [{ x: 0, y: 0, fx: 0.7, fy: 0 }] });
  assert.ok(slide.state.x > 1, `phai truot theo chieu keo: x=${slide.state.x}`);
  assert.ok(Math.abs(slide.state.y) < 1e-6);
});

test("an mong tang ma sat: cung luc keo, la bi ghim truot it hon", () => {
  const pull = [{ x: 0, y: 0, fx: 1.2, fy: 0 }];
  const free = createCardBody({ w: W, h: H });
  run(free, 0.3, { pull });
  const pinned = createCardBody({ w: W, h: H });
  run(pinned, 0.3, { pull, press: [{ x: 0, y: 0, n: 1.5 }] });
  assert.ok(pinned.state.x < free.state.x * 0.5, `${pinned.state.x} vs ${free.state.x}`);
});

test("keo lech tam -> vua truot vua xoay dung chieu (nhu day mep quyen sach)", () => {
  const b = createCardBody({ w: W, h: H });
  run(b, 0.3, { pull: [{ x: 0, y: H * 0.45, fx: 1, fy: 0 }] }); // keo sang phai o mep duoi
  assert.ok(b.state.x > 0);
  assert.ok(b.state.th < -1e-3, `mep duoi bi keo sang phai -> xoay nguoc chieu kim dong ho (th<0): ${b.state.th}`);
});

test("het luc -> ma sat ham lai, la dung yen han (resting) trong thoi gian ngan", () => {
  const b = createCardBody({ w: W, h: H });
  run(b, 0.05, { pull: [{ x: 30, y: 60, fx: 3, fy: -2 }] });
  assert.ok(!b.resting);
  let t = 0;
  while (!b.resting && t < 2) { b.step(1 / 120, {}); t += 1 / 120; }
  assert.ok(b.resting, "phai dung yen");
  assert.ok(t < 1, `dung sau ${t}s`);
  const x = b.state.x;
  run(b, 0.3, {});
  assert.equal(b.state.x, x, "da dung thi khong troi");
});

test("buoc lon / nho cho ket qua gan nhau (chia buoc con on dinh) va transform hop le", () => {
  const input = (t) => (t < 0.1 ? { pull: [{ x: 10, y: 50, fx: 1.5, fy: 0.3 }], press: [{ x: 0, y: -30, n: 0.5 }] } : {});
  const a = createCardBody({ w: W, h: H });
  for (let t = 0; t < 0.5; t += 1 / 30) a.step(1 / 30, input(t));
  const b = createCardBody({ w: W, h: H });
  for (let t = 0; t < 0.5; t += 1 / 240) b.step(1 / 240, input(t));
  assert.ok(Math.abs(a.state.x - b.state.x) < Math.max(2, Math.abs(b.state.x) * 0.15), `${a.state.x} vs ${b.state.x}`);
  assert.match(a.transform(), /^perspective\(900px\) translate\(-?[\d.]+px, -?[\d.]+px\) rotate\(-?[\d.]+rad\) rotateX\(-?[\d.]+rad\) rotateY\(-?[\d.]+rad\) scale\([\d.]+\)$/);
});
