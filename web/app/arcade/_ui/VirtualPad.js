"use client";

// Tay cam ao cho di dong (Luxury Liquid Glass): D-pad + B / A + Select / Start, dat de len phan duoi man hinh game.
// Moi lan bam / tha -> onInput(index RetroPad, down) -> trang cha chuyen vao iframe (postMessage) -> simulateInput.
// Da cham (multi-touch): moi nut theo doi pointer rieng (setPointerCapture), D-pad doc huong theo vi tri ngon tay
// (truot ngon tay doi huong / cheo khong can nhac len).
import { useCallback, useEffect, useRef, useState } from "react";
import { ARCADE_BUTTONS } from "@/lib/arcade";

const DIRS = ["UP", "DOWN", "LEFT", "RIGHT"];
const NONE = Object.freeze({ UP: false, DOWN: false, LEFT: false, RIGHT: false });
const buzz = () => { try { navigator.vibrate?.(8); } catch { /* bo qua */ } };
const stopMenu = (e) => e.preventDefault();

/** Huong D-pad tu do lech so voi tam: vung chet o giua, 8 huong (moi huong 45 do). */
function dirsFrom(dx, dy, radius) {
  if (Math.hypot(dx, dy) < radius * 0.22) return NONE;
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI; // 0 = phai, 90 = xuong
  const sector = (Math.round(deg / 45) + 8) % 8; // 0 R, 1 DR, 2 D, 3 DL, 4 L, 5 UL, 6 U, 7 UR
  return {
    RIGHT: sector === 0 || sector === 1 || sector === 7,
    DOWN: sector === 1 || sector === 2 || sector === 3,
    LEFT: sector === 3 || sector === 4 || sector === 5,
    UP: sector === 5 || sector === 6 || sector === 7,
  };
}

function DPad({ onInput }) {
  const [on, setOn] = useState(NONE);
  const state = useRef(NONE);
  const pointer = useRef(null);

  const apply = useCallback((next) => {
    const prev = state.current;
    let changed = false;
    for (const d of DIRS) {
      if (next[d] !== prev[d]) {
        changed = true;
        onInput(ARCADE_BUTTONS[d], next[d]);
      }
    }
    if (!changed) return;
    if (DIRS.some((d) => next[d] && !prev[d])) buzz();
    state.current = next;
    setOn(next);
  }, [onInput]);

  const track = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    apply(dirsFrom(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2), r.width / 2));
  };
  const release = (e) => {
    if (pointer.current !== e.pointerId) return;
    pointer.current = null;
    apply(NONE);
  };

  useEffect(() => () => { for (const d of DIRS) if (state.current[d]) onInput(ARCADE_BUTTONS[d], false); }, [onInput]);

  const arm = (d, cls) => (
    <span aria-hidden="true" data-on={on[d]} className={`pad-glass pad-arm absolute ${cls}`}>
      <span className={`pad-arrow pad-arrow-${d.toLowerCase()}`} />
    </span>
  );

  return (
    <div
      role="group"
      aria-label="Phím điều hướng"
      data-testid="pad-dpad"
      className="pointer-events-auto relative size-[6.75rem] shrink-0 touch-none select-none sm:size-[7.75rem]"
      onPointerDown={(e) => {
        if (pointer.current !== null) return;
        pointer.current = e.pointerId;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        track(e);
      }}
      onPointerMove={(e) => { if (pointer.current === e.pointerId) track(e); }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={stopMenu}
    >
      {arm("UP", "left-1/3 top-0 h-[38%] w-1/3 rounded-t-xl")}
      {arm("DOWN", "bottom-0 left-1/3 h-[38%] w-1/3 rounded-b-xl")}
      {arm("LEFT", "left-0 top-1/3 h-1/3 w-[38%] rounded-l-xl")}
      {arm("RIGHT", "right-0 top-1/3 h-1/3 w-[38%] rounded-r-xl")}
      <span aria-hidden="true" className="pad-glass absolute left-1/3 top-1/3 size-1/3" />
    </div>
  );
}

function PadButton({ name, label, onInput, className = "", round = true }) {
  const [on, setOn] = useState(false);
  const pointer = useRef(null);
  const index = ARCADE_BUTTONS[name];

  const press = (e) => {
    if (pointer.current !== null) return;
    pointer.current = e.pointerId;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    buzz();
    setOn(true);
    onInput(index, true);
  };
  const release = (e) => {
    if (pointer.current !== e.pointerId) return;
    pointer.current = null;
    setOn(false);
    onInput(index, false);
  };
  useEffect(() => () => { if (pointer.current !== null) onInput(index, false); }, [index, onInput]);

  return (
    <button
      type="button"
      tabIndex={-1}
      aria-label={label}
      data-on={on}
      data-testid={`pad-${name.toLowerCase()}`}
      className={`pad-glass pointer-events-auto grid touch-none select-none place-items-center font-semibold text-accent-50/90 ${round ? "rounded-full" : "rounded-full px-3"} ${className}`}
      onPointerDown={press}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={stopMenu}
    >
      {label}
    </button>
  );
}

/**
 * Lop tay cam phu len cuoi khung game. `onInput(index, down)` nhan chi so nut RetroPad.
 * Cac vung trong suot khong chan cham (pointer-events-none) -> van cham duoc menu EmulatorJS phia tren.
 */
export default function VirtualPad({ onInput }) {
  return (
    // Man hep (>= 320px): D-pad 108px + A/B 116px, Select / Start xep doc o giua; tu sm tro len xep ngang, nut lon hon
    <div data-testid="arcade-pad" className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between gap-1.5 px-2.5 pb-3 sm:gap-3 sm:px-5 sm:pb-5">
      <DPad onInput={onInput} />
      <div className="flex min-w-0 flex-col items-center gap-1.5 pb-1 sm:flex-row sm:gap-2">
        <PadButton name="SELECT" label="SELECT" round={false} onInput={onInput} className="h-7 w-[4.25rem] text-[8px] tracking-[0.14em] sm:w-auto sm:text-[9px] sm:tracking-[0.18em]" />
        <PadButton name="START" label="START" round={false} onInput={onInput} className="h-7 w-[4.25rem] text-[8px] tracking-[0.14em] sm:w-auto sm:text-[9px] sm:tracking-[0.18em]" />
      </div>
      <div className="relative h-[6.75rem] w-[7.25rem] shrink-0 sm:h-[7.75rem] sm:w-[8.25rem]">
        <PadButton name="B" label="B" onInput={onInput} className="absolute bottom-1 left-0 size-[3.1rem] text-lg sm:size-[3.4rem]" />
        <PadButton name="A" label="A" onInput={onInput} className="absolute right-0 top-3 size-[3.1rem] text-lg sm:top-4 sm:size-[3.4rem]" />
      </div>
    </div>
  );
}
