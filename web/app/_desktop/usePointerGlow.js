"use client";

import { useCallback, useRef } from "react";
import useReducedMotion from "../_lib/useReducedMotion";

/**
 * Ghi vi tri con tro (--px / --py trong khoang -0.5..0.5) len phan tu qua CSSOM (an toan CSP).
 * Cac lop .glass-specular / .glass-rim-glow ben trong ke thua bien nay de ve vet sang chay theo chuot.
 */
export default function usePointerGlow() {
  const ref = useRef(null);
  const frame = useRef(0);
  const reduce = useReducedMotion();

  const onPointerMove = useCallback((e) => {
    if (reduce || e.pointerType !== "mouse" || !ref.current) return;
    const el = ref.current;
    const { clientX, clientY } = e;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--px", ((clientX - r.left) / r.width - 0.5).toFixed(4));
      el.style.setProperty("--py", ((clientY - r.top) / r.height - 0.5).toFixed(4));
    });
  }, [reduce]);

  return { ref, onPointerMove };
}
