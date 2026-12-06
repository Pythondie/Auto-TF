"use client";

// Vat ly cham cho moi nut / lien ket / the bam duoc tren toan site (uy quyen 1 listener o document, 1 vong rAF chung).
//
//  - Lun theo LUC AN: do lun (px) = 1,5 + 2,5 * pressure (PointerEvent.pressure / Touch.force; chuot nhan = 0,5).
//    Quy ra scale = 1 - lun / canh ngan -> nut nho lun ro, tam lon gan nhu khong (nhu dem dan hoi that: cung 1 do lom
//    tuyet doi). Phan tu > 360 px bo qua.
//  - Lo xo bac 2 tich phan theo dt that (khong tween CSS): an = giam chan 0,7 (lun gon), tha = giam chan 0,4 (nay
//    vuot nhe roi lang). Cham nhanh van thay lun: luc ngon tay dap vao truyen 1 xung van toc ban dau.
//  - Rung phan hoi (navigator.vibrate, may Android) theo luc an khi cham bang ngon tay.
//  - Ngon tay truot > 8 px (dang cuon) -> nha nut ngay nhu he dieu hanh that. Ban phim: Space / Enter cung lun.
//  - Ghi thuoc tinh CSS rieng `scale` (khong dung transform) -> khong de len transform cua framer-motion / Tailwind.
//  - prefers-reduced-motion: khong lun, chi rung.

const SELECTOR = 'button, a[href], [role="button"], [role="tab"], [role="menuitem"], [role="option"], [role="switch"], summary, [data-press]';
const OMEGA = 2 * Math.PI * 7.5; // tan so rieng (rad/s)
const MAX_DIM = 360;
const SLOP = 8;

const live = new Map(); // el -> { x, v, target, dim, savedTransition }
let raf = 0;
let last = 0;

function step(now) {
  const dt = Math.min(1 / 30, (now - last) / 1000 || 1 / 120);
  last = now;
  for (const [el, s] of live) {
    const zeta = s.target > 0 ? 0.7 : 0.4;
    // 2 buoc con / khung cho on dinh o 30-144 Hz
    for (let k = 0; k < 2; k += 1) {
      const h = dt / 2;
      const a = OMEGA * OMEGA * (s.target - s.x) - 2 * zeta * OMEGA * s.v;
      s.v += a * h;
      s.x += s.v * h;
    }
    const sc = 1 - s.x / s.dim;
    el.style.scale = sc.toFixed(4);
    if (s.target === 0 && Math.abs(s.x) < 0.01 && Math.abs(s.v) < 0.5) {
      el.style.removeProperty("scale");
      el.style.transition = s.savedTransition;
      live.delete(el);
    }
  }
  raf = live.size ? requestAnimationFrame(step) : 0;
}

function kick() {
  if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); }
}

function targetOf(node) {
  const el = node?.closest?.(SELECTOR);
  if (!el || el.closest("[data-no-press]")) return null;
  if (el.disabled || el.getAttribute("aria-disabled") === "true") return null;
  return el;
}

function press(el, pressure) {
  const r = el.getBoundingClientRect();
  const dim = Math.min(r.width, r.height);
  if (!dim || Math.max(r.width, r.height) > MAX_DIM) return;
  let s = live.get(el);
  if (!s) {
    s = { x: 0, v: 0, target: 0, dim, savedTransition: el.style.transition };
    // lop transition CSS (Tailwind `transition` co ca `scale`) se lam tre lo xo -> tat tam trong luc dong
    el.style.transition = "none";
    live.set(el, s);
  }
  const depth = 1.5 + 2.5 * Math.max(0, Math.min(1, pressure));
  s.dim = Math.max(dim, depth * 7); // lun toi da ~14%
  s.target = depth;
  s.v += depth * OMEGA * 0.6; // xung luc ngon tay dap vao
  kick();
}

function release(el) {
  const s = el && live.get(el);
  if (s) { s.target = 0; kick(); }
}

const buzz = (ms) => { try { navigator.vibrate?.(ms); } catch { /* bo qua */ } };

/** Cai dat 1 lan cho ca trang. Tra ve ham go bo. */
export function installPressPhysics() {
  if (typeof window === "undefined") return () => {};
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  let cur = null;
  let start = null;
  const down = (e) => {
    if (e.button > 0) return;
    const el = targetOf(e.target);
    if (!el) return;
    cur = el;
    start = [e.clientX, e.clientY];
    // pressure: but cam ung / man hinh co luc; chuot nhan bao 0,5; mot so may cam ung bao 0 hoac 1 co dinh
    const p = e.pointerType === "mouse" ? 0.5 : e.pressure > 0 && e.pressure < 1 ? e.pressure : 0.55;
    if (e.pointerType === "touch") buzz(Math.round(5 + 7 * p));
    if (!reduce?.matches) press(el, p);
  };
  const move = (e) => {
    if (!cur || !start) return;
    if (Math.hypot(e.clientX - start[0], e.clientY - start[1]) > SLOP) { release(cur); cur = null; }
    else if (e.pointerType !== "mouse" && e.pressure > 0 && e.pressure < 1 && live.get(cur)) live.get(cur).target = 1.5 + 2.5 * e.pressure; // an manh / nhe dan
  };
  const up = () => { release(cur); cur = null; start = null; };
  const keyDown = (e) => {
    if (e.repeat || (e.key !== " " && e.key !== "Enter")) return;
    const el = targetOf(document.activeElement);
    if (el && el === e.target && !reduce?.matches) { cur = el; press(el, 0.5); }
  };
  const keyUp = (e) => { if (e.key === " " || e.key === "Enter") up(); };
  const opts = { passive: true, capture: true };
  document.addEventListener("pointerdown", down, opts);
  document.addEventListener("pointermove", move, opts);
  document.addEventListener("pointerup", up, opts);
  document.addEventListener("pointercancel", up, opts);
  document.addEventListener("keydown", keyDown, true);
  document.addEventListener("keyup", keyUp, true);
  window.addEventListener("blur", up);
  return () => {
    document.removeEventListener("pointerdown", down, opts);
    document.removeEventListener("pointermove", move, opts);
    document.removeEventListener("pointerup", up, opts);
    document.removeEventListener("pointercancel", up, opts);
    document.removeEventListener("keydown", keyDown, true);
    document.removeEventListener("keyup", keyUp, true);
    window.removeEventListener("blur", up);
  };
}
