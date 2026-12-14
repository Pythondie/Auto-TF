"use client";

// /xu-huong lan dau (cache trong): server tra trang ngay, luot Monid chay nen (~10-60 s). Component nay tu lam moi
// du lieu server (router.refresh - giu vi tri cuon, khong tai lai trang) theo gian cach tang dan, toi da 6 lan;
// tam dung khi tab an. Khi het muc "dang lay", trang server khong render component nay nua -> tu dung.
import { useEffect } from "react";
import { useRouter } from "next/navigation";

const DELAYS = [8000, 10000, 12000, 15000, 20000, 25000];

export default function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    let i = 0;
    let timer;
    const tick = () => {
      if (i >= DELAYS.length) return;
      timer = setTimeout(() => {
        i += 1;
        if (document.visibilityState === "visible") router.refresh();
        tick();
      }, DELAYS[i]);
    };
    tick();
    return () => clearTimeout(timer);
  }, [router]);
  return (
    <p role="status" className="mt-4 text-sm text-stone-400">
      Đang lấy dữ liệu mới nhất – trang sẽ tự cập nhật, bạn không cần tải lại.
    </p>
  );
}
