"use client";

// Ctrl/⌘ + K tren moi trang con (/cinema, /arcade, /tai-khoan, /settings/theme ...). Sanh chinh (/) da co
// bang lenh rieng trong Desktop (them lenh workflow) -> o day bo qua. Giao dien bang lenh chi tai khi bam lan dau.
import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { lazyModule, useLazy } from "../_lib/lazy";

const paletteModule = lazyModule(() => import("../_desktop/CommandPalette"));

/** Mo ung dung tu trang con: ve sanh voi ?app= (+ du lieu kem: q / url / expr). */
export function appHref(id, payload = {}) {
  const qs = new URLSearchParams({ app: id });
  if (payload.search) qs.set("q", payload.search);
  if (payload.url) qs.set("url", payload.url);
  if (payload.urls?.[0]) qs.set("url", payload.urls[0]);
  if (payload.expr) qs.set("expr", payload.expr);
  if (payload.tab) qs.set("tab", payload.tab);
  return `/?${qs}`;
}

export default function GlobalPalette() {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [wanted, setWanted] = useState(false);
  const onDesktop = pathname === "/";
  const Palette = useLazy(paletteModule, wanted && !onDesktop);

  useEffect(() => {
    if (onDesktop) return undefined;
    function onKey(e) {
      if (e.defaultPrevented) return; // trang boc <Desktop> da mo bang lenh cua no (Desktop nghe tren document, chay truoc)
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === "k" || e.key === "K")) {
        e.preventDefault();
        setWanted(true);
        setOpen((o) => !o);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDesktop]);

  useEffect(() => { setOpen(false); }, [pathname]);

  const close = useCallback(() => setOpen(false), []);
  const openApp = useCallback((id, payload) => router.push(appHref(id, payload)), [router]);

  if (onDesktop || !Palette) return null;
  return <Palette open={open} onClose={close} openApp={openApp} />;
}
