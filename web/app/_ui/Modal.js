"use client";

// Modal - <dialog> goc + showModal(): top layer (thoat khoi transform cua cua so), nen inert, Esc.
// Bo sung: bay focus Tab/Shift+Tab trong hop thoai, dong khi bam nen, khoa cuon trang,
// tra focus ve phan tu mo. Chuyen dong (globals.css): gian ra tu DIEM NEO = nut da mo (--ui-origin), dong thu ve dung
// diem do; dien thoai (< 640px): sheet truot len tu duoi, co tay nam - keo xuong > 120px (hoac vuot nhanh) de dong.
// Giam chuyen dong -> ~0 (keo tay van chay: thao tac truc tiep).
//   <Modal open onClose title description icon footer size="sm|md|lg" initialFocus=".selector">
import { useCallback, useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

const SHEET_MQ = "(max-width: 639px)";
const CLOSE_MS = 320; // du phong neu animationend khong toi (>= thoi luong dong dai nhat: sheet 260ms)

/** Dat diem neo cho hieu ung mo / dong: tam nut mo, tinh trong toa do cua hop thoai (offset* khong tinh transform). */
function anchorTo(d, opener) {
  const a = opener && opener !== document.body && typeof opener.getBoundingClientRect === "function" ? opener.getBoundingClientRect() : null;
  if (!a || (!a.width && !a.height) || matchMedia(SHEET_MQ).matches) {
    d.style.removeProperty("--ui-origin");
    d.style.removeProperty("--ui-from-scale");
    d.style.removeProperty("--ui-to-scale");
    return;
  }
  const x = a.left + a.width / 2 - d.offsetLeft;
  const y = a.top + a.height / 2 - d.offsetTop;
  d.style.setProperty("--ui-origin", `${Math.round(x)}px ${Math.round(y)}px`);
  d.style.setProperty("--ui-from-scale", "0.6");
  d.style.setProperty("--ui-to-scale", "0.7");
}

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

export default function Modal({
  open, onClose, title, description, icon: Icon, footer, size = "md", initialFocus, dismissible = true, className = "", children,
}) {
  const ref = useRef(null);
  const opener = useRef(null);
  const drag = useRef(null);
  const titleId = useId();
  const descId = useId();

  // Mo / dong theo prop `open`
  useEffect(() => {
    const d = ref.current;
    if (!d) return undefined;
    if (open && !d.open) {
      opener.current = document.activeElement;
      delete d.dataset.closing;
      d.style.removeProperty("--ui-drag");
      d.showModal();
      anchorTo(d, opener.current);
      const target = (initialFocus && d.querySelector(initialFocus)) || d.querySelector("[data-autofocus]") || d.querySelector(".ui-dialog-body " + FOCUSABLE) || d.querySelector(FOCUSABLE);
      target?.focus({ preventScroll: true });
      document.documentElement.style.setProperty("overflow", "hidden");
    } else if (!open && d.open) {
      d.dataset.closing = "";
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        delete d.dataset.closing;
        d.close();
      };
      d.addEventListener("animationend", finish, { once: true });
      const t = setTimeout(finish, CLOSE_MS);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [open, initialFocus]);

  // Khi <dialog> dong han: mo khoa cuon + tra focus
  useEffect(() => {
    const d = ref.current;
    if (!d) return undefined;
    const onClosed = () => {
      document.documentElement.style.removeProperty("overflow");
      const el = opener.current;
      if (el && typeof el.focus === "function" && document.contains(el)) el.focus({ preventScroll: true });
    };
    d.addEventListener("close", onClosed);
    return () => {
      d.removeEventListener("close", onClosed);
      document.documentElement.style.removeProperty("overflow");
    };
  }, []);

  const requestClose = useCallback(() => { if (dismissible) onClose?.(); }, [dismissible, onClose]);

  // Keo tay nam sheet (dien thoai): theo ngon tay bang transform, tha -> dong hoac nay ve bang lo xo
  const onGripDown = (e) => {
    const d = ref.current;
    if (!d || !dismissible || !matchMedia(SHEET_MQ).matches) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { y0: e.clientY, t0: performance.now(), dy: 0 };
    d.style.transition = "none";
  };
  const onGripMove = (e) => {
    const s = drag.current;
    const d = ref.current;
    if (!s || !d) return;
    s.dy = Math.max(0, e.clientY - s.y0);
    d.style.transform = `translateY(${s.dy}px)`;
  };
  const onGripUp = () => {
    const s = drag.current;
    const d = ref.current;
    drag.current = null;
    if (!s || !d) return;
    const v = s.dy / Math.max(1, performance.now() - s.t0); // px/ms
    d.style.removeProperty("transition");
    if (s.dy > 120 || (s.dy > 24 && v > 0.6)) {
      d.style.setProperty("--ui-drag", `${s.dy}px`); // ui-sheet-out bat dau tu dung cho ngon tay tha
      d.style.removeProperty("transform");
      requestClose();
      return;
    }
    d.style.transition = "transform var(--dur-base) var(--ease-spring)";
    d.style.removeProperty("transform");
    const done = () => d.style.removeProperty("transition");
    d.addEventListener("transitionend", done, { once: true });
  };

  const onKeyDown = (e) => {
    if (e.key !== "Tab") return;
    const items = [...ref.current.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null || el === document.activeElement);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  return (
    // onKeyDown tren <dialog>: bay focus (Tab vong trong modal) - phan tu tuong tac that nam ben trong
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <dialog
      ref={ref}
      aria-modal="true"
      className={`ui-dialog lg lg-3 ${className}`}
      aria-labelledby={title ? titleId : undefined}
      aria-describedby={description ? descId : undefined}
      onCancel={(e) => { e.preventDefault(); requestClose(); }}
      onClick={(e) => { if (e.target === e.currentTarget) requestClose(); }}
      onKeyDown={onKeyDown}
      data-size={size}
    >
      {open || ref.current?.open ? (
        <div className="flex max-h-[inherit] flex-col">
          {dismissible && (
            <div
              aria-hidden="true"
              className="ui-sheet-grip"
              onPointerDown={onGripDown}
              onPointerMove={onGripMove}
              onPointerUp={onGripUp}
              onPointerCancel={onGripUp}
            />
          )}
          {(title || Icon) && (
            <div className="flex items-start gap-3 border-b border-[var(--hairline)] px-5 pb-3 pt-4">
              {Icon && (
                <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.04]">
                  <Icon className="size-4 text-accent-300" aria-hidden="true" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                {title && <h2 id={titleId} className="font-display text-xl leading-snug text-stone-100">{title}</h2>}
                {description && <p id={descId} className="mt-1 text-sm leading-normal text-stone-400">{description}</p>}
              </div>
              {dismissible && (
                <button
                  type="button"
                  onClick={requestClose}
                  aria-label="Đóng hộp thoại"
                  className="-mr-2 -mt-1 grid size-11 shrink-0 place-items-center rounded-xl text-stone-400 transition-colors duration-150 hover:bg-white/[0.06] hover:text-stone-100"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
          <div className="ui-dialog-body min-h-0 flex-1 overflow-y-auto px-5 py-4 text-sm leading-relaxed text-stone-300">{children}</div>
          {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--hairline)] px-5 py-3">{footer}</div>}
        </div>
      ) : null}
    </dialog>
  );
}
