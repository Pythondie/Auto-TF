"use client";

// Tai module theo yeu cau (code-splitting) bang state thuong - cung ly do voi lazyApp trong registry:
// Suspense cua next/dynamic doi khi khong render lai sau khi tai lai trang. Module tai xong duoc nho lai.
//   const layer = lazyModule(() => import("./X"));  layer.get() -> Promise (prefetch) · useLazy(layer, bat) -> Component | null
import { useEffect, useState } from "react";

export function lazyModule(load) {
  let mod = null;
  let pending = null;
  return {
    peek: () => mod,
    get() {
      if (mod) return Promise.resolve(mod);
      pending ??= load()
        .then((m) => (mod = m.default || m))
        .catch((err) => { pending = null; throw err; });
      return pending;
    },
  };
}

export function useLazy(lm, enabled = true) {
  const [Comp, setComp] = useState(() => lm.peek());
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (Comp || !enabled) return undefined;
    let alive = true;
    lm.get()
      .then((c) => alive && setComp(() => c))
      .catch(() => { if (alive) setTimeout(() => alive && setAttempt((n) => n + 1), 1500); }); // mang chap chon -> thu lai
    return () => { alive = false; };
  }, [Comp, enabled, lm, attempt]);
  return Comp;
}
