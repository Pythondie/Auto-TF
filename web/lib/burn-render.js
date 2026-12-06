// Lua dot phan mat sau con lai cua la bai bi xe - mo phong + ve bang Canvas 2D (khong React, khong WebGL).
// Chay duoc ca trong trinh duyet lan Node (@napi-rs/canvas) de ve thu tung khung hinh.
//
// Giay (luoi 1 px CSS / o, truong thoi gian tu lib/burn-field), theo thu tu tu ngoai vao mat lua:
//   giay nguyen -> vung sấy (nau vang -> nau sam; rong khi lua leo len, hep khi lua lan xuong / ngang)
//   -> duong than hong mong (~1100–1300 K, phat sang) -> than den (con dom do am i nguoi dan ~0.2 s)
//   -> than gion vun ra thanh lo loang lo (mep lo hong le roi tat), roi thanh tro bay.
// Hat (toa do px CSS cua canvas, buoc thoi gian that):
//   ngon lua  : sinh doc mep chay, noi len do luc day noi (gia toc ~5 x be rong la / s^2), keo dai theo van toc,
//               mau theo nhiet do vat den (goc vang-trang ~1700 K -> dinh do cam ~950 K), goc xanh mo (chemiluminescence),
//               "phut phut" ~12 Hz (tan so xoay vong xoay hinh xuyen cua ngon lua nho: f ≈ 1.5/√D) + luoi lua troi theo nhieu.
//   khoi      : xam nhat (khoi giay), boc len cham hon lua, no rong (khuech tan), mo dan.
//   tan lua   : hat nho bay theo luong nong roi nguoi theo Newton (T = T0·e^(-t/τ)), sang ∝ T^4 (Stefan–Boltzmann),
//               tat khi < ~800 K; vet keo ngan = nhoe chuyen dong.
//   tro       : manh than nhe, bi luong nong nang len roi roi cham (luc can lon), chao lieu + lat (lat = co ngang).
//   anh lua   : quang sang am toa ra mat bai, dao dong 1–4 Hz ±15% (anh lua that, khong nhap nhay nhu den hong).
import { CHAR_S, CRUMBLE_S, PAPER_GONE, burnField, fbm, kelvinRGB, radiance } from "./burn-field";

const LUT_MIN = 700;
const LUT_STEP = 10;
const LUT = Array.from({ length: 160 }, (_, i) => kelvinRGB(LUT_MIN + i * LUT_STEP));
const kelvin = (K) => LUT[Math.max(0, Math.min(LUT.length - 1, Math.round((K - LUT_MIN) / LUT_STEP)))];
const SPRITE_K = Array.from({ length: 27 }, (_, i) => 800 + i * 50); // 800..2100 K
const PUFF_HZ = 12;

function xorshift(seed) {
  let s = (seed * 2654435761) >>> 0 || 0x9e3779b9;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

function radialSprite(makeCanvas, size, [r, g, b], stops) {
  const c = makeCanvas(size, size);
  const x = c.getContext("2d");
  const grd = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([at, a]) => grd.addColorStop(at, `rgba(${r},${g},${b},${a})`));
  x.fillStyle = grd;
  x.fillRect(0, 0, size, size);
  return c;
}

/** Bo chon mau ngau nhien co dinh kich thuoc (reservoir sampling) - lay mau deu cac o dang chay. */
function reservoir(cap) {
  return { xs: new Float32Array(cap), ys: new Float32Array(cap), us: new Float32Array(cap), n: 0, seen: 0, cap };
}
function offer(r, x, y, u, rand) {
  r.seen += 1;
  if (r.n < r.cap) { r.xs[r.n] = x; r.ys[r.n] = y; r.us[r.n] = u; r.n += 1; return; }
  const j = Math.floor(rand() * r.seen);
  if (j < r.cap) { r.xs[j] = x; r.ys[j] = y; r.us[j] = u; }
}

/**
 * w, h: kich thuoc CSS cua la (so nguyen). pad: le canvas quanh la (px CSS) cho lua / khoi / tro bay ra ngoai.
 * back: anh mat sau (HTMLImageElement / Image cua node-canvas). makeCanvas(w, h): tao canvas phu.
 * quality 0..1: ngan sach hat (nhieu la cung chay -> giam).
 */
export function createBurn({ w, h, claw, seed = 1, back, makeCanvas, pad = { l: 0, t: 0, r: 0, b: 0 }, quality = 1, radius = 12 }) {
  const field = burnField({ w, h, claw, seed });
  const { t: tb, up, gone, speck, speed } = field;
  // Do rong theo KHOANG CACH that -> doi ra thoi gian theo toc do tai cho:
  //  vung sấy: 2 px khi lua lan nguoc chieu doi luu (chi dan nhiet qua 1–3 mm khi) .. 16 px khi lua leo len (ngon lua phu len giay)
  //  duong than hong: ~1.3 px (≈ 1 mm tren la that) - mong va sac, khong phai dai cam day
  const n0 = w * h;
  const tsArr = new Float32Array(n0);
  const gwArr = new Float32Array(n0);
  for (let i = 0; i < n0; i += 1) {
    const v = Math.max(1, speed[i]);
    tsArr[i] = (2 + 14 * Math.max(0, up[i]) ** 1.5) / v;
    gwArr[i] = 1.3 / v;
  }
  const n = w * h;
  const rand = xorshift(seed * 977 + 13);
  const cw = w + pad.l + pad.r;
  const ch = h + pad.t + pad.b;
  const ox = pad.l;
  const oy = pad.t;
  const W = w; // be rong la (px) - don vi cua moi gia toc / van toc

  // ---- canvas phu (luoi giay 1 px / o) + anh sprite ve san (khong tao gradient moi khung)
  const mk = (cwid, chei) => { const c = makeCanvas(cwid, chei); return { c, x: c.getContext("2d") }; };
  const mask = mk(w, h);
  const over = mk(w, h);
  const emis = mk(w, h);
  const halo = mk(Math.max(2, Math.ceil(w / 5)), Math.max(2, Math.ceil(h / 5)));
  halo.x.imageSmoothingEnabled = true;
  halo.x.imageSmoothingQuality = "high";
  const maskD = mask.x.createImageData(w, h);
  const overD = over.x.createImageData(w, h);
  const emisD = emis.x.createImageData(w, h);
  const tex = new Uint8Array(n);
  for (let i = 0; i < n; i += 1) tex[i] = Math.floor(rand() * 9);
  const flameSprites = SPRITE_K.map((K) => radialSprite(makeCanvas, 32, kelvin(K), [[0, 1], [0.35, 0.55], [0.7, 0.14], [1, 0]]));
  const blueSprite = radialSprite(makeCanvas, 16, [70, 110, 255], [[0, 0.9], [0.5, 0.3], [1, 0]]);
  const smokeSprite = radialSprite(makeCanvas, 48, [158, 152, 146], [[0, 1], [0.45, 0.5], [1, 0]]);
  const spriteFor = (K) => flameSprites[Math.max(0, Math.min(flameSprites.length - 1, Math.round((K - 800) / 50)))];

  // ---- hat
  const flames = [];
  const smoke = [];
  const embers = [];
  const ash = [];
  const CAP = { flame: Math.round(220 * quality), smoke: Math.round(46 * quality), ember: Math.round(34 * quality), ash: Math.round(70 * quality) };
  const acc = { flame: 0, smoke: 0, ember: 0, ash: 0 };
  const fz = reservoir(96);
  const sz = reservoir(28);
  const az = reservoir(32);
  let now = 0;
  let prev = 0;
  let flameN = 0;
  let light = { x: ox + w / 2, y: oy + h / 2, i: 0 };
  let paperLeft = true;
  const ignited = new Set();
  const lastGone = field.tMax + CHAR_S + CRUMBLE_S + 0.06;

  function spawnEmber(x, y, burst = 1) {
    if (embers.length >= CAP.ember) return;
    const T0 = 1450 + rand() * 300;
    embers.push({
      x, y, px: x, py: y,
      vx: (rand() - 0.5) * 0.9 * W * burst, vy: -(0.5 + rand() * 0.9) * W * burst,
      age: 0, T0, T: T0, tau: 0.4 + rand() * 0.5, size: 0.7 + rand() * 0.9, ph: rand() * 6.28,
    });
  }

  // ---- thu tu chay: o giay xep theo thoi diem lua toi (bucket sort O(n)) -> moi khung chi duyet "cua so dang chay"
  //      [head, tail): o truoc head da xong han (lo thung), o tu tail chua bi nong toi (giay nguyen).
  const SETTLE = CHAR_S + CRUMBLE_S + 0.08;
  let tsMax = 0;
  let paperN = 0;
  for (let i = 0; i < n; i += 1) if (tb[i] !== PAPER_GONE) { paperN += 1; if (tsArr[i] > tsMax) tsMax = tsArr[i]; }
  const order = new Uint32Array(paperN);
  {
    const B = 240;
    const nb = Math.ceil((field.tMax + 0.01) * B) + 1;
    const count = new Uint32Array(nb + 1);
    for (let i = 0; i < n; i += 1) if (tb[i] !== PAPER_GONE) count[Math.min(nb - 1, Math.floor(tb[i] * B)) + 1] += 1;
    for (let k = 1; k <= nb; k += 1) count[k] += count[k - 1];
    for (let i = 0; i < n; i += 1) if (tb[i] !== PAPER_GONE) order[count[Math.min(nb - 1, Math.floor(tb[i] * B))]++] = i;
  }
  let head = 0;
  let tail = 0;
  {
    const M = maskD.data;
    for (let i = 0; i < n; i += 1) M[i * 4 + 3] = tb[i] === PAPER_GONE ? 0 : 255;
  }
  const EMIS = LUT.map(([r, g, b], i) => { const k = Math.min(1, radiance(LUT_MIN + i * LUT_STEP, 1250)); return [r * k, g * k, b * k]; });
  const emisAt = (K) => EMIS[Math.max(0, Math.min(EMIS.length - 1, Math.round((K - LUT_MIN) / LUT_STEP)))];
  mask.x.putImageData(maskD, 0, 0);
  let dirty = null; // { x0, y0, x1, y1 } vung doi trong khung truoc (de day len GPU ca vung vua xong han)

  // ---- 1 buoc giay: cap nhat lop giay + chon mau cac o dang chay
  function stepPaper() {
    fz.n = 0; fz.seen = 0; sz.n = 0; sz.seen = 0; az.n = 0; az.seen = 0;
    const M = maskD.data;
    const O = overD.data;
    const E = emisD.data;
    let fsum = 0;
    let lx = 0;
    let ly = 0;
    let lw = 0;
    let x0 = w;
    let y0 = h;
    let x1 = -1;
    let y1 = -1;
    const tongueT = now * 2.6;
    while (tail < paperN && tb[order[tail]] <= now + tsMax) tail += 1;
    // o da xong han: lo hoan toan, khong phat sang -> ghi 1 lan roi bo khoi cua so
    while (head < tail && now - tb[order[head]] > SETTLE && gone[order[head]] < now - 0.05) {
      const i = order[head];
      const p = i * 4;
      M[p + 3] = 0; O[p + 3] = 0; E[p] = 0; E[p + 1] = 0; E[p + 2] = 0; E[p + 3] = 0;
      const x = i % w;
      const y = (i - x) / w;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      head += 1;
    }
    for (let q = head; q < tail; q += 1) {
      const i = order[q];
      const p = i * 4;
      const s = now - tb[i];
      const g = gone[i];
      const left = g - now; // > 0: giay / than con
      const ts = tsArr[i];
      const x = i % w;
      const y = (i - x) / w;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      M[p + 3] = left <= 0 ? 0 : left >= 0.035 ? 255 : Math.round((left / 0.035) * 255);
      if (s < -ts) { O[p + 3] = 0; E[p + 3] = 0; continue; }
      if (s < 0) {
        // nau hoa: cellulose bat dau nhiet phan
        const k = (s + ts) / ts;
        const k2 = k * k;
        O[p] = 150 - 95 * k2; O[p + 1] = 98 - 72 * k2; O[p + 2] = 46 - 38 * k2; O[p + 3] = Math.round(k ** 1.5 * 240);
      } else {
        const c = tex[i];
        const fresh = s < 0.06 ? 1 - s / 0.06 : 0; // than vua hinh thanh con nau
        O[p] = 13 + c + fresh * 30; O[p + 1] = 10 + c * 0.8 + fresh * 14; O[p + 2] = 9 + c * 0.6; O[p + 3] = 250;
      }
      // phat sang: duong than hong o mat lua + gan nut con hong trong than + mep lo vun
      let e = 0;
      let K = 1250;
      const gw = gwArr[i];
      const d = (s - gw * 0.6) / gw;
      if (d > -3 && d < 3) { e = Math.exp(-d * d); K = 1150 + 200 * e; }
      if (s > 0 && left > 0 && speck[i] > 0) {
        const sp = speck[i] * Math.exp(-s / 0.3) * 0.9;
        if (sp > e) { e = sp; K = 900 + 250 * sp; }
      }
      if (s > CHAR_S * 0.5 && left > -0.02 && left < 0.07) {
        const rim = (1 - Math.abs(left - 0.02) / 0.05) * 0.5;
        if (rim > e) { e = rim; K = 950; }
      }
      if (e > 0.004 && left > -0.02) {
        const col = emisAt(K);
        E[p] = col[0] * e; E[p + 1] = col[1] * e; E[p + 2] = col[2] * e; E[p + 3] = 255;
      } else E[p + 3] = 0;

      // vung co ngon lua: ngay sau mat lua, khi giay con
      if (s >= 0 && s < 0.18 && left > 0) {
        // luoi lua: nhieu troi theo thoi gian doc mep -> co ngon cao, co cho gan tat (khong deu tam tap)
        const tongue = Math.max(0, fbm((x + y) * 0.09 - tongueT, tongueT * 0.6 + (x - y) * 0.02, 991) * 1.9 - 0.55);
        const wgt = Math.exp(-s / 0.06) * tongue;
        if (rand() < wgt) {
          offer(fz, x, y, up[i], rand);
          fsum += 1; lx += x; ly += y; lw += 1;
        }
      }
      if (s >= 0.08 && left > 0 && rand() < 0.25) offer(sz, x, y, up[i], rand);
      if (left <= 0 && g > prev) offer(az, x, y, tex[i], rand); // vua vun trong buoc nay
    }
    flameN = fsum;
    if (lw) light = { x: ox + lx / lw, y: oy + ly / lw, i: Math.min(1, Math.sqrt(lw) / 38) };
    else light.i = Math.max(0, light.i - 0.08);
    paperLeft = head < paperN || now < lastGone;
    // chi day len GPU vung vua doi (gop ca vung khung truoc: o vua chuyen trang thai cuoi)
    const cur = x1 >= 0 ? { x0, y0, x1, y1 } : null;
    const box = cur && dirty ? { x0: Math.min(cur.x0, dirty.x0), y0: Math.min(cur.y0, dirty.y0), x1: Math.max(cur.x1, dirty.x1), y1: Math.max(cur.y1, dirty.y1) } : cur || dirty;
    dirty = cur;
    if (box) {
      const bw = box.x1 - box.x0 + 1;
      const bh = box.y1 - box.y0 + 1;
      mask.x.putImageData(maskD, 0, 0, box.x0, box.y0, bw, bh);
      over.x.putImageData(overD, 0, 0, box.x0, box.y0, bw, bh);
      emis.x.putImageData(emisD, 0, 0, box.x0, box.y0, bw, bh);
    }
  }

  function spawn(dt) {
    const puff = 1 + 0.25 * Math.sin(now * Math.PI * 2 * PUFF_HZ);
    acc.flame += Math.min(560 * quality, flameN * 1.6) * dt * puff;
    acc.smoke += Math.min(40 * quality, sz.seen * 0.012) * dt;
    acc.ember += Math.min(26 * quality, flameN * 0.035) * dt;
    acc.ash += Math.min(50 * quality, az.seen * 0.03 / Math.max(dt, 1 / 240)) * dt;
    while (acc.flame >= 1) {
      acc.flame -= 1;
      if (!fz.n || flames.length >= CAP.flame) continue;
      const j = Math.floor(rand() * fz.n);
      const u = fz.us[j];
      const big = 0.75 + 0.7 * Math.max(0, u); // lua leo len cao hon lua lan xuong
      flames.push({
        x: ox + fz.xs[j] + (rand() - 0.5) * 1.4, y: oy + fz.ys[j] + (rand() - 0.5) * 1.4,
        vx: (rand() - 0.5) * 0.12 * W, vy: -(0.25 + rand() * 0.25) * W,
        age: 0, life: (0.24 + rand() * 0.24) * big, r0: W * (0.02 + rand() * 0.02) * big, T0: 1700 + rand() * 300, ph: rand() * 6.28, big,
      });
    }
    while (acc.smoke >= 1) {
      acc.smoke -= 1;
      if (!sz.n || smoke.length >= CAP.smoke) continue;
      const j = Math.floor(rand() * sz.n);
      smoke.push({ x: ox + sz.xs[j], y: oy + sz.ys[j] - 2, vx: (rand() - 0.5) * 0.1 * W, vy: -(0.1 + rand() * 0.1) * W, age: 0, life: 1.3 + rand() * 0.9, r0: W * (0.03 + rand() * 0.03), ph: rand() * 6.28 });
    }
    while (acc.ember >= 1) {
      acc.ember -= 1;
      if (!fz.n) continue;
      const j = Math.floor(rand() * fz.n);
      spawnEmber(ox + fz.xs[j], oy + fz.ys[j]);
    }
    while (acc.ash >= 1) {
      acc.ash -= 1;
      if (!az.n || ash.length >= CAP.ash) continue;
      const j = Math.floor(rand() * az.n);
      const hot = rand() < 0.45 ? 0.5 + rand() * 0.5 : 0;
      ash.push({
        x: ox + az.xs[j], y: oy + az.ys[j], vx: (rand() - 0.5) * 0.12 * W, vy: -(0.08 + rand() * 0.3) * W,
        age: 0, life: 1.2 + rand() * 0.9, size: 1.2 + rand() * 2.4, shade: 22 + az.us[j] * 4 + rand() * 18,
        hot, spin: rand() * 6.28, spinW: 5 + rand() * 9, flut: 5 + rand() * 6, ph: rand() * 6.28, asp: 0.45 + rand() * 0.5,
      });
    }
  }

  function stepParticles(dt) {
    const decay = (k) => Math.exp(-k * dt);
    // ngon lua: luc day noi + can + xoay nhieu ngang
    for (let k = flames.length - 1; k >= 0; k -= 1) {
      const f = flames[k];
      f.age += dt;
      if (f.age >= f.life) { flames[k] = flames[flames.length - 1]; flames.pop(); continue; }
      f.vy += -6.5 * W * f.big * dt;
      f.vx += Math.sin(f.ph + f.age * 26 + f.y * 0.11) * 1.5 * W * dt;
      const dr = decay(2.2);
      f.vx *= dr; f.vy *= dr;
      f.x += f.vx * dt; f.y += f.vy * dt;
    }
    for (let k = smoke.length - 1; k >= 0; k -= 1) {
      const s = smoke[k];
      s.age += dt;
      if (s.age >= s.life) { smoke[k] = smoke[smoke.length - 1]; smoke.pop(); continue; }
      s.vy += -1.5 * W * dt;
      s.vx += Math.sin(s.ph + s.age * 3.1 + s.y * 0.03) * 0.5 * W * dt;
      const dr = decay(1.9);
      s.vx *= dr; s.vy *= dr;
      s.x += s.vx * dt; s.y += s.vy * dt;
    }
    for (let k = embers.length - 1; k >= 0; k -= 1) {
      const e = embers[k];
      e.age += dt;
      e.T = 300 + (e.T0 - 300) * Math.exp(-e.age / e.tau); // nguoi theo Newton
      if (e.T < 800 || e.age > 3) { embers[k] = embers[embers.length - 1]; embers.pop(); continue; }
      e.px = e.x; e.py = e.y;
      e.vy += (-2.6 * W * Math.exp(-e.age / 0.45) + 0.55 * W) * dt; // trong luong nong -> roi ra thi chim dan
      e.vx += Math.sin(e.ph + e.age * 9) * 1.1 * W * dt;
      const dr = decay(1.3);
      e.vx *= dr; e.vy *= dr;
      e.x += e.vx * dt; e.y += e.vy * dt;
    }
    for (let k = ash.length - 1; k >= 0; k -= 1) {
      const a = ash[k];
      a.age += dt;
      if (a.age >= a.life) { ash[k] = ash[ash.length - 1]; ash.pop(); continue; }
      a.vy += (1.3 * W - 1.9 * W * Math.exp(-a.age / 0.35)) * dt; // nang len trong luong nong -> roi
      a.vx += Math.sin(a.ph + a.age * a.flut) * 0.9 * W * dt; // chao lieu
      const dr = decay(2.7); // manh mong: luc can lon -> van toc tan cung nho
      a.vx *= dr; a.vy *= dr;
      a.x += a.vx * dt; a.y += a.vy * dt;
      a.spin += a.spinW * dt;
      a.hot *= decay(2.8);
    }
  }

  function step(dt) {
    const d = Math.max(0, Math.min(dt, 1 / 20)); // tab bi treo / tut khung: khong nhay coc
    prev = now;
    now += d;
    // mep xe vua bat lua: loe tan lua
    field.ignite.forEach((g, k) => {
      if (!ignited.has(k) && now >= g.at) {
        ignited.add(k);
        for (let m = 0; m < 9; m += 1) spawnEmber(ox + g.x, oy + g.y, 1.2);
      }
    });
    if (paperLeft) stepPaper();
    spawn(d);
    stepParticles(d);
  }

  function draw(ctx) {
    ctx.clearRect(0, 0, cw, ch);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    if (paperLeft) {
      ctx.save();
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(ox, oy, w, h, radius);
      else ctx.rect(ox, oy, w, h);
      ctx.clip();
      ctx.globalCompositeOperation = "source-over";
      ctx.drawImage(back, ox, oy, w, h);
      ctx.globalCompositeOperation = "destination-in";
      ctx.drawImage(mask.c, ox, oy, w, h);
      ctx.globalCompositeOperation = "source-atop";
      ctx.drawImage(over.c, ox, oy, w, h);
      ctx.restore();
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.drawImage(emis.c, ox, oy, w, h);
      // quang toa: ban sao thu nho (mo) cua lop phat sang, phong to ra quanh mep lua
      halo.x.clearRect(0, 0, halo.c.width, halo.c.height);
      halo.x.drawImage(emis.c, 0, 0, halo.c.width, halo.c.height);
      ctx.globalAlpha = 0.32;
      ctx.drawImage(halo.c, ox - w * 0.06, oy - h * 0.035, w * 1.12, h * 1.07);
      ctx.restore();
    }
    ctx.save();
    // anh lua toa len mat bai: dao dong cham 1–4 Hz ±15% + chut phut phut cua ngon lua
    if (light.i > 0.01) {
      const fl = 1 + 0.1 * Math.sin(now * 10.7) + 0.06 * Math.sin(now * 19.5 + 1.3) + 0.04 * Math.sin(now * Math.PI * 2 * PUFF_HZ);
      const R = W * 0.95;
      const grd = ctx.createRadialGradient(light.x, light.y - W * 0.1, 0, light.x, light.y - W * 0.1, R);
      grd.addColorStop(0, `rgba(255,138,48,${(0.11 * light.i * fl).toFixed(3)})`);
      grd.addColorStop(1, "rgba(255,110,30,0)");
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = grd;
      ctx.fillRect(light.x - R, light.y - W * 0.1 - R, R * 2, R * 2);
    }
    // khoi (sau lua)
    ctx.globalCompositeOperation = "source-over";
    for (const s of smoke) {
      const a = s.age / s.life;
      const r = s.r0 + W * 0.26 * Math.sqrt(a);
      ctx.globalAlpha = 0.09 * (1 - a) ** 1.4 * Math.min(1, a * 7);
      ctx.drawImage(smokeSprite, s.x - r, s.y - r, r * 2, r * 2);
    }
    // ngon lua: cong don anh sang (cho dam -> loi vang trang tu nhien)
    ctx.globalCompositeOperation = "lighter";
    const puffNow = now * Math.PI * 2 * PUFF_HZ;
    for (const f of flames) {
      const a = f.age / f.life;
      const T = f.T0 - 760 * a;
      const I = (1 - a) ** 1.5 * 0.6 * Math.min(1.3, Math.max(0.25, radiance(T, 1600)));
      const r = f.r0 * (1 - 0.5 * a) * (1 + 0.22 * Math.sin(puffNow - f.y * 0.09 + f.ph));
      // keo dai theo van toc (khi nong boc len nhanh -> luoi lua thon dai, nghieng theo gio xoay)
      const sp = Math.hypot(f.vx, f.vy);
      const sy = 1.7 + Math.min(2.6, (sp / W) * 1.6);
      ctx.globalAlpha = Math.min(1, I);
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(Math.atan2(f.vx, -f.vy) * 0.8);
      ctx.drawImage(spriteFor(T), -r, -r * sy * 0.35, r * 2, r * 2 * sy);
      ctx.restore();
      if (a < 0.14) {
        ctx.globalAlpha = 0.16 * (1 - a / 0.14);
        ctx.drawImage(blueSprite, f.x - r * 0.6, f.y - r * 0.2, r * 1.2, r * 1.0);
      }
    }
    // tan lua: vet keo ngan + quang nho, sang ∝ T^4
    ctx.lineCap = "round";
    for (const e of embers) {
      const [r, g, b] = kelvin(e.T);
      const I = Math.min(1, radiance(e.T, e.T0) * 1.1);
      ctx.globalAlpha = I;
      ctx.strokeStyle = `rgb(${r},${g},${b})`;
      ctx.lineWidth = e.size;
      ctx.beginPath();
      ctx.moveTo(e.px - e.vx * 0.012, e.py - e.vy * 0.012);
      ctx.lineTo(e.x, e.y);
      ctx.stroke();
      ctx.globalAlpha = I * 0.35;
      ctx.drawImage(spriteFor(e.T), e.x - e.size * 3, e.y - e.size * 3, e.size * 6, e.size * 6);
    }
    // tro: manh than lat trong khong khi; manh con nong vien do mo
    ctx.globalCompositeOperation = "source-over";
    for (const a of ash) {
      const k = a.age / a.life;
      ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      const c = Math.round(a.shade);
      ctx.fillStyle = `rgb(${c},${Math.round(c * 0.92)},${Math.round(c * 0.86)})`;
      const sx = Math.max(0.12, Math.abs(Math.cos(a.spin)));
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(a.ph + a.age * 1.3);
      ctx.scale(sx, 1);
      ctx.fillRect(-a.size / 2, -a.size * a.asp / 2, a.size, a.size * a.asp);
      if (a.hot > 0.05) {
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha *= a.hot;
        ctx.strokeStyle = "rgb(255,86,10)";
        ctx.lineWidth = 0.6;
        ctx.strokeRect(-a.size / 2, -a.size * a.asp / 2, a.size, a.size * a.asp);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  return {
    cw, ch, field,
    step, draw,
    get time() { return now; },
    get done() { return !paperLeft && !flames.length && !smoke.length && !embers.length && !ash.length; },
    get counts() { return { flames: flames.length, smoke: smoke.length, embers: embers.length, ash: ash.length }; },
    /** Kiem thu: trang thai ben trong (khong dung khi chay that). */
    inspect: () => ({ flames, smoke, embers, ash, mask: maskD.data, emission: emisD.data }),
  };
}
