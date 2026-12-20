// Bo component Liquid Glass (spec v4 §1.8). Vat lieu: app/glass.css. Pointer: GlassProvider (layout).
import GlassSurface from "./GlassSurface";

export { default as GlassSurface, glassClass, GlassShellLayers, GLASS_PANEL } from "./GlassSurface";
export { default as GlassNav } from "./GlassNav";
export { default as GlassModal } from "./GlassModal";
export { default as GlassTooltip } from "./GlassTooltip";
export { default as GlassThumb } from "./GlassThumb";

/** Panel noi dung lon (khuc xa vien). */
export function GlassPanel({ as = "section", level = 2, radius = "lg", ...props }) {
  return <GlassSurface as={as} level={level} radius={radius} {...props} />;
}

/** The (luoi / danh sach ngan). interactive -> nhan lun + bo goc theo con tro. */
export function GlassCard({ as = "article", level = 1, radius = "md", ...props }) {
  return <GlassSurface as={as} level={level} radius={radius} {...props} />;
}

/** Ngan keo (ben canh / duoi): level 3, khong khuc xa (be mat lon). */
export function GlassSheet({ as = "aside", level = 3, radius = null, refract = false, ...props }) {
  return <GlassSurface as={as} level={level} radius={radius} refract={refract} {...props} />;
}

/** Nut kinh: >= 44px, nhan .985, focus 2 vong. */
export function GlassButton({ as = "button", type, radius = "pill", className = "", children, ...props }) {
  return (
    <GlassSurface
      as={as}
      type={as === "button" ? type || "button" : type}
      level={1}
      radius={radius}
      interactive
      className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-2 px-4 text-sm font-medium text-stone-100 disabled:cursor-not-allowed disabled:opacity-55 ${className}`}
      {...props}
    >
      {children}
    </GlassSurface>
  );
}
