"use client";

// Ban cua hang (lib/store-channel.js): chan moi duong vao trang / ung dung bi an ma CSS chua che het
// (lien ket trong noi dung, nut router.push, lien ket tuyet doi cung origin) va dua ve sanh neu lo vao.
// Ngoai ban cua hang: khong lam gi (khong gan listener).
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useStoreMode } from "../_lib/channel";
import { toast } from "../_ui/toast";
import { isStoreHiddenHref, isStoreHiddenPath } from "@/lib/store-channel";

const NOTE = "Tính năng này chỉ có trên website, không có trong ứng dụng.";

export default function StoreGuard() {
  const store = useStoreMode();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (store && isStoreHiddenPath(pathname)) router.replace("/");
  }, [store, pathname, router]);

  useEffect(() => {
    if (!store) return undefined;
    const onClick = (e) => {
      const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!a || !isStoreHiddenHref(a.getAttribute("href"), window.location.origin)) return;
      e.preventDefault();
      e.stopPropagation();
      toast(NOTE);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [store]);

  return null;
}
