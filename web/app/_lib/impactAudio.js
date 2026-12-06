"use client";

// Am va dap tong hop theo vat ly (modal synthesis), khong tai file am thanh nao.
// Dong xu dong thau co lo vuong = tam kim loai mong: khi bi go, rung o vai mode rieng (tan so cao, khong hoa am),
// moi mode tat dan theo ham mu. Xu dang nam tren go -> go hut nang luong nhanh (tat ~30-60 ms); 2 xu dap vao nhau
// giua khong trung -> ngan dai hon (~150-250 ms). Mat go: tieng "coc" ngan = nhieu loc thong dai thap.
// Bien do theo van toc va cham (px/s) -> dap manh keu to, lan nhe chi lach cach.

let ctx = null;
let noise = null;

/** Goi trong thao tac nguoi dung (click) de trinh duyet cho phat am. */
export function unlockAudio() {
  if (typeof window === "undefined") return null;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC({ latencyHint: "interactive" });
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  } catch {
    return null;
  }
}

function noiseBuffer(c) {
  if (noise) return noise;
  const n = Math.floor(c.sampleRate * 0.05);
  noise = c.createBuffer(1, n, c.sampleRate);
  const d = noise.getChannelData(0);
  let s = 7;
  for (let i = 0; i < n; i += 1) { s = (s * 16807) % 2147483647; d[i] = (s / 2147483647) * 2 - 1; }
  return noise;
}

// Ty le tan so cac mode uon cua dia mong bien tu do (xap xi, co lo giua lam lech nhe)
const MODES = [1, 1.72, 2.41, 3.18];

function ring(c, out, at, f0, amp, decay) {
  MODES.forEach((r, k) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "sine";
    o.frequency.value = f0 * r;
    const a = amp / (1 + k * 0.9);
    const d = decay / (1 + k * 0.55); // mode cao tat nhanh hon
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(a, at + 0.0015);
    g.gain.exponentialRampToValueAtTime(0.0001, at + d * 6.9);
    o.connect(g).connect(out);
    o.start(at);
    o.stop(at + d * 7 + 0.02);
  });
}

function knock(c, out, at, amp) {
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c);
  const bp = c.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 520;
  bp.Q.value = 1.4;
  const g = c.createGain();
  g.gain.setValueAtTime(amp, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.035);
  src.connect(bp).connect(g).connect(out);
  src.start(at);
  src.stop(at + 0.05);
}

/**
 * Len lich phat cac va cham cua 1 lan tung (events tu lib/coin-physics: { t, coin, other, speed }).
 * delay: giay tinh tu bay gio. Tra ve ham huy (dung khi bi ngat giua chung).
 */
export function playImpacts(events, { delay = 0, volume = 0.5 } = {}) {
  const c = ctx;
  if (!c || c.state !== "running" || !events?.length) return () => {};
  const out = c.createGain();
  out.gain.value = volume;
  // nen nhe de nhieu xu dap cung luc khong vo tieng
  const comp = c.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.ratio.value = 4;
  out.connect(comp).connect(c.destination);
  const t0 = c.currentTime + 0.01 + delay;
  for (const e of events) {
    const at = t0 + e.t;
    const amp = Math.min(1, (e.speed / 1400) ** 1.15) * 0.35;
    if (amp < 0.01) continue;
    const f0 = 4300 + e.coin * 260 + (e.speed % 97); // moi xu 1 giong rieng
    if (e.other >= 0) {
      // xu - xu: ca 2 cung ngan, it bi giam chan
      ring(c, out, at, f0, amp, 0.032);
      ring(c, out, at + 0.0007, 4300 + e.other * 260 + 41, amp * 0.8, 0.028);
    } else {
      // xu - mam go (hoac thanh mam): kim loai tat nhanh + tieng go
      ring(c, out, at, f0, amp * 0.7, 0.008);
      knock(c, out, at, amp * (e.other === -2 ? 0.9 : 0.6));
    }
  }
  return () => { try { out.gain.cancelScheduledValues(c.currentTime); out.gain.setValueAtTime(0, c.currentTime); out.disconnect(); } catch { /* bo qua */ } };
}
