"use client";

// Ranh gioi loi cap route (trang "500"): loi khi render / chay phia client trong mot trang.
// Layout (theme, bang lenh) van song -> thu lai tai cho (reset) hoac ve sanh.
// Next tai file nay CUNG trang (ke ca khi khong loi) -> chi giu vo toi thieu; giao dien day du
// (_ui/RouteErrorView) tai lazy khi loi xay ra. Chua tai xong / mat mang: van co tieu de + nut Thu lai.
import { useEffect } from "react";
import { lazyModule, useLazy } from "./_lib/lazy";

const view = lazyModule(() => import("./_ui/RouteErrorView"));

export default function RouteError({ error, reset }) {
  const View = useLazy(view);
  useEffect(() => {
    console.error("[route-error]", error?.digest || "", error?.message || error);
  }, [error]);
  if (View) return <View error={error} reset={reset} />;
  return (
    <main id="noi-dung" tabIndex={-1} role="alert" data-testid="route-error" className="outline-none grid min-h-dvh place-items-center p-6 text-center">
      <div>
        <h1 className="font-display text-4xl text-stone-100">Ngọn nến vừa tắt giữa chừng</h1>
        <button type="button" onClick={() => reset()} data-testid="route-error-retry" className="mt-6 min-h-11 rounded-control bg-accent-400 px-5 font-semibold text-black">Thử lại</button>
      </div>
    </main>
  );
}
