"use client";

// Nen mua / tuyet / bui chi la trang tri -> tai rieng SAU khi trang tai xong (su kien load) + 2,5 giay + luc
// trinh duyet ranh: khong nam trong bundle trang chu, khong canh tranh hydrate / LCP / TBT.
// Tiet kiem du lieu (Save-Data) -> bo qua han.
import { useEffect, useState } from "react";
import { lazyModule, useLazy } from "../_lib/lazy";

const rain = lazyModule(() => import("./RainEffect"));

export default function LazyRain(props) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (navigator.connection?.saveData) return undefined;
    let timer = 0;
    let idle = 0;
    const go = () => setReady(true);
    const schedule = () => {
      timer = setTimeout(() => {
        idle = window.requestIdleCallback ? window.requestIdleCallback(go, { timeout: 3000 }) : setTimeout(go, 300);
      }, 2500);
    };
    if (document.readyState === "complete") schedule();
    else window.addEventListener("load", schedule, { once: true });
    return () => {
      window.removeEventListener("load", schedule);
      clearTimeout(timer);
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle);
      clearTimeout(idle);
    };
  }, []);
  const Rain = useLazy(rain, ready);
  return Rain ? <Rain {...props} /> : null;
}
