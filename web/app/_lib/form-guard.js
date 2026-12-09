"use client";
// Chong bot cho form cong khai: o "honeypot" an (nguoi that khong thay / khong dien) + thoi gian tu luc hien form.
// Server (lib/api-guard.ts formGuard) tu choi neu hp co gia tri hoac t < 2 giay.
import { useCallback, useEffect, useRef } from "react";

const HIDDEN = "absolute -left-[9999px] top-auto size-px overflow-hidden opacity-0";

export function useFormGuard() {
  const shownAt = useRef(0);
  const hpRef = useRef(null);
  useEffect(() => { shownAt.current = performance.now(); }, []);
  /** Ghep vao body JSON gui len. */
  const guard = useCallback(() => ({ hp: hpRef.current?.value || "", t: Math.round(performance.now() - (shownAt.current || performance.now())) }), []);
  const honeypot = (
    <span aria-hidden="true" className={HIDDEN}>
      <label>
        Website
        <input ref={hpRef} type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
      </label>
    </span>
  );
  return { guard, honeypot };
}
