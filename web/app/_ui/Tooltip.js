"use client";

// Tooltip - hien khi hover (tre 300ms) hoac focus ban phim, an bang Esc (WCAG 1.4.13).
// role="tooltip" + aria-describedby noi vao phan tu con. Hien bang CSS (.ui-tip trong globals.css).
// Luu y: bi cat neu nam trong khung overflow-hidden -> chon `side` phu hop.
import { cloneElement, isValidElement, useId, useState } from "react";

export default function Tooltip({ label, side = "top", className = "", children }) {
  const id = useId();
  const [hidden, setHidden] = useState(false);
  if (!label) return children;
  const child = isValidElement(children)
    ? cloneElement(children, { "aria-describedby": [children.props["aria-describedby"], id].filter(Boolean).join(" ") })
    : children;
  return (
    <span
      className={`ui-tip-wrap relative inline-flex ${className}`}
      data-hide={hidden || undefined}
      onKeyDown={(e) => { if (e.key === "Escape" && !hidden) setHidden(true); }}
      onMouseLeave={() => setHidden(false)}
      onBlur={() => setHidden(false)}
    >
      {child}
      <span role="tooltip" id={id} data-side={side} className="ui-tip">{label}</span>
    </span>
  );
}
