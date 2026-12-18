"use client";

// Tai truoc trang theo Y DINH (kieu instant.page, 0 thu vien): chuot dung tren link >= 65 ms, cham / bam xuong
// (pointerdown: truoc "click" ~80-300 ms) hoac Tab toi link -> goi router.prefetch(..., { kind: "full" }) cho trang
// do. Khi nguoi dung that su bam, du lieu RSC da (hoac dang) ve -> chuyen trang gan nhu tuc thi.
//
// Vi sao khong de <Link prefetch> mac dinh: trang deu render dong (CSP nonce) -> prefetch moi link trong man hinh
// = hang chuc lan goi function + an luot rate limit trang (60 / phut / IP). O day chi tai link NGUOI DUNG SAP BAM:
//   - toi da MAX_PER_MIN lan / phut / tab, moi trang toi da 1 lan / REUSE_MS (Next giu ban tai truoc 5 phut)
//   - bo qua: link ngoai, tai file (/tai-ve, download), /api, iframe game, target khac _self, cung trang,
//     deep link mo ung dung trong Sanh (/?app=...), che do tiet kiem du lieu / mang 2G, data-no-prefetch
//   - 1 listener uy quyen tren document (capture, passive) cho MOI link (Link cua Next lan <a> thuong).
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { prefetchTarget } from "../_lib/prefetch-target";

const HOVER_MS = 65;
const MAX_PER_MIN = 10;
const REUSE_MS = 4 * 60_000;

export default function IntentPrefetch() {
  const router = useRouter();

  useEffect(() => {
    const conn = navigator.connection;
    if (conn?.saveData || /(^|-)2g$/.test(conn?.effectiveType || "")) return undefined;
    const done = new Map(); // href -> thoi diem tai truoc
    const stamps = [];
    let timer = 0;
    let hovered = null;

    const go = (href) => {
      const now = Date.now();
      if (now - (done.get(href) || 0) < REUSE_MS) return;
      while (stamps.length && now - stamps[0] > 60_000) stamps.shift();
      if (stamps.length >= MAX_PER_MIN) return;
      stamps.push(now);
      done.set(href, now);
      if (done.size > 100) done.delete(done.keys().next().value);
      try {
        router.prefetch(href, { kind: "full" });
      } catch {
        /* router chua san sang: bo qua, bam van chuyen trang binh thuong */
      }
    };
    const anchorOf = (e) => (e.target instanceof Element ? e.target.closest("a[href]") : null);
    const hrefOf = (a) => prefetchTarget(a, window.location);

    const onOver = (e) => {
      if (e.pointerType !== "mouse") return;
      const a = anchorOf(e);
      if (!a || a === hovered) return;
      hovered = a;
      clearTimeout(timer);
      const href = hrefOf(a);
      if (href) timer = window.setTimeout(() => go(href), HOVER_MS);
    };
    const onOut = (e) => {
      if (!hovered || (e.relatedTarget instanceof Node && hovered.contains(e.relatedTarget))) return;
      hovered = null;
      clearTimeout(timer);
    };
    const onDown = (e) => {
      if (e.button > 0) return; // chi nut trai / cham
      const href = hrefOf(anchorOf(e));
      if (href) go(href);
    };
    const onFocus = (e) => {
      const href = hrefOf(anchorOf(e));
      if (href) {
        clearTimeout(timer);
        timer = window.setTimeout(() => go(href), HOVER_MS);
      }
    };

    const opts = { capture: true, passive: true };
    document.addEventListener("pointerover", onOver, opts);
    document.addEventListener("pointerout", onOut, opts);
    document.addEventListener("pointerdown", onDown, opts);
    document.addEventListener("focusin", onFocus, opts);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("pointerover", onOver, opts);
      document.removeEventListener("pointerout", onOut, opts);
      document.removeEventListener("pointerdown", onDown, opts);
      document.removeEventListener("focusin", onFocus, opts);
    };
  }, [router]);

  return null;
}
