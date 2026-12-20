"use client";

// GlassThumb - "vien kinh" chi bao muc dang chon, TRUOT lien tuc giua cac muc cua segmented control / tablist
// (thay cho tat-bat nen tung nut). Dat lam con DAU TIEN cua khung co class "lg-seg":
//   <div role="radiogroup" className="lg-seg ..."><GlassThumb />{options}</div>
// Muc dang chon = con truc tiep co aria-checked="true" / aria-selected="true".
//
// FLIP chi bang transform: dat ngay kich thuoc + vi tri moi, ap transform NGUOC ve hop cu (translate + scale), roi
// chuyen ve transform dich bang --ease-spring -> vien keo gian nhe khi doi do rong (cam giac chat long), khong animate
// width / left (khong reflow moi khung). ResizeObserver: do lai khi khung doi kich thuoc (khong hieu ung).
// prefers-reduced-motion / tang T3: CSS bo transition -> nhay thang toi muc moi.
import { useEffect, useRef } from "react";

const ACTIVE = ':scope > [aria-checked="true"], :scope > [aria-selected="true"]';

export default function GlassThumb() {
  const ref = useRef(null);
  useEffect(() => {
    const thumb = ref.current;
    const box = thumb?.parentElement;
    if (!thumb || !box) return undefined;
    let prev = null; // { x, y, w, h } lan dat truoc
    let frame = 0;

    const place = (animate) => {
      const el = box.querySelector(ACTIVE);
      if (!el || !el.offsetWidth) { delete thumb.dataset.ready; prev = null; return; }
      const next = { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
      if (prev && prev.x === next.x && prev.y === next.y && prev.w === next.w && prev.h === next.h) return;
      thumb.style.setProperty("--lg-seg-r", getComputedStyle(el).borderTopLeftRadius);
      thumb.style.width = `${next.w}px`;
      thumb.style.height = `${next.h}px`;
      const to = `translate(${next.x}px, ${next.y}px)`;
      if (animate && prev) {
        // Dau FLIP: hop cu (khong transition) -> khung sau: hop moi (co transition lo xo)
        delete thumb.dataset.moving;
        thumb.style.transform = `translate(${prev.x}px, ${prev.y}px) scale(${prev.w / next.w}, ${prev.h / next.h})`;
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          frame = requestAnimationFrame(() => {
            thumb.dataset.moving = "";
            thumb.style.transform = to;
          });
        });
      } else {
        delete thumb.dataset.moving;
        thumb.style.transform = to;
      }
      thumb.dataset.ready = "";
      prev = next;
    };

    place(false);
    box.dataset.thumb = "";
    const mo = new MutationObserver(() => place(true));
    mo.observe(box, { subtree: true, attributes: true, attributeFilter: ["aria-checked", "aria-selected"], childList: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => place(false)) : null;
    ro?.observe(box);
    const onEnd = (e) => { if (e.target === thumb && e.propertyName === "transform") delete thumb.dataset.moving; };
    thumb.addEventListener("transitionend", onEnd);
    return () => {
      mo.disconnect();
      ro?.disconnect();
      cancelAnimationFrame(frame);
      thumb.removeEventListener("transitionend", onEnd);
      delete box.dataset.thumb;
    };
  }, []);
  return <span ref={ref} aria-hidden="true" className="lg-seg-thumb" />;
}
