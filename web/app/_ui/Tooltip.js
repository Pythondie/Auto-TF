"use client";

// Tooltip - hien khi hover (tre 300ms) hoac focus ban phim, an bang Esc (WCAG 1.4.13).
// role="tooltip" + aria-describedby noi vao phan tu con. Hien bang CSS (.ui-tip trong globals.css).
// Luu y: bi cat neu nam trong khung overflow-hidden -> chon `side` phu hop.
import { cloneElement, isValidElement, useId, useState } from "react";

// className cua lop boc: neu da co lop display (flex / grid / block...) hoac position (absolute / fixed)
// thi KHONG them "inline-flex" / "relative" mac dinh -> tranh xung dot thu tu CSS cua Tailwind.
const HAS_DISPLAY = /(^|\s)(flex|grid|block|inline-block|inline-grid|contents)(\s|$)/;
const HAS_POSITION = /(^|\s)(absolute|fixed|sticky)(\s|$)/;

export default function Tooltip({ label, side = "top", className = "", children }) {
  const id = useId();
  const [hidden, setHidden] = useState(false);
  if (!label) return children;
  const child = isValidElement(children)
    ? cloneElement(children, { "aria-describedby": [children.props["aria-describedby"], id].filter(Boolean).join(" ") })
    : children;
  return (
    // Lop boc chi nghe Escape noi bot len tu phan tu con (nut / link) de an tooltip (WCAG 1.4.13)
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <span
      className={`ui-tip-wrap ${HAS_POSITION.test(className) ? "" : "relative"} ${HAS_DISPLAY.test(className) ? "" : "inline-flex"} ${className}`}
      data-hide={hidden || undefined}
      onKeyDown={(e) => { if (e.key === "Escape" && !hidden) setHidden(true); }}
      onMouseLeave={() => setHidden(false)}
      onBlur={() => setHidden(false)}
    >
      {child}
      <span role="tooltip" id={id} data-side={side} className="ui-tip lg lg-solid">{label}</span>
    </span>
  );
}
