"use client";

// Modal - <dialog> goc + showModal(): top layer (thoat khoi transform cua cua so), nen inert, Esc.
// Bo sung: bay focus Tab/Shift+Tab trong hop thoai, dong khi bam nen, khoa cuon trang,
// tra focus ve phan tu mo, hieu ung scale+fade 220ms (dong 160ms; giam chuyen dong -> ~0).
//   <Modal open onClose title description icon footer size="sm|md|lg" initialFocus=".selector">
import { useCallback, useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

export default function Modal({
  open, onClose, title, description, icon: Icon, footer, size = "md", initialFocus, dismissible = true, className = "", children,
}) {
  const ref = useRef(null);
  const opener = useRef(null);
  const titleId = useId();
  const descId = useId();

  // Mo / dong theo prop `open`
  useEffect(() => {
    const d = ref.current;
    if (!d) return undefined;
    if (open && !d.open) {
      opener.current = document.activeElement;
      delete d.dataset.closing;
      d.showModal();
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
      const t = setTimeout(finish, 260); // du phong neu animation khong chay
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
