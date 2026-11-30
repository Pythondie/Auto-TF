"use client";

// Nen mua / tuyet / bui chi la trang tri -> tai rieng khi trinh duyet ranh (khong nam trong bundle trang chu,
// khong canh tranh hydrate / LCP).
import { useEffect, useState } from "react";
import { lazyModule, useLazy } from "../_lib/lazy";

const rain = lazyModule(() => import("./RainEffect"));

export default function LazyRain(props) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const go = () => setReady(true);
    const id = window.requestIdleCallback ? window.requestIdleCallback(go, { timeout: 2500 }) : setTimeout(go, 600);
    return () => {
      if (window.cancelIdleCallback) window.cancelIdleCallback(id);
      clearTimeout(id);
    };
  }, []);
  const Rain = useLazy(rain, ready);
  return Rain ? <Rain {...props} /> : null;
}
