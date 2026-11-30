"use client";

// Moc kiem thu (CHI ban build co NEXT_PUBLIC_E2E=1; ban production bi loai bo hoan toan - dead code):
//   ?__crash=app:calculator -> ung dung Máy tính nem loi khi render (thu AppErrorBoundary)
//   ?__crash=page           -> trang nem loi phia client (thu app/error.js)
import { useEffect, useState } from "react";

export function useE2ECrash(scope) {
  const [boom, setBoom] = useState(false);
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_E2E !== "1") return;
    if (new URLSearchParams(window.location.search).get("__crash") === scope && !sessionStorage.getItem(`e2e-crashed:${scope}`)) {
      sessionStorage.setItem(`e2e-crashed:${scope}`, "1"); // chi nem 1 lan -> "Thử lại" phai thanh cong
      setBoom(true);
    }
  }, [scope]);
  if (process.env.NEXT_PUBLIC_E2E === "1" && boom) throw new Error(`E2E crash: ${scope}`);
}
