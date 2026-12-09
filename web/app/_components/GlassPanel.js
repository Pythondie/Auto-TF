// Liquid Glass: nen trong (sac theme), backdrop-blur + bao hoa mau cao (saturate 180% nhu macOS), vien khuc xa
// sang 2 goc, vet specular mep tren, bong trong mem (--lg-inset) + bong do noi.
// Component thuan (khong state, khong motion) -> dung duoc o ca server lan client.

export const GLASS_SURFACE = [
  "relative isolate overflow-hidden",
  "glass-fill backdrop-blur-2xl backdrop-saturate-[1.8]", // nen theo bien --glass-bg (tu chinh o /settings/theme)
  "shadow-[var(--lg-inset),var(--lg-drop)]",
].join(" ");

/** Cac lop trang tri: vien kinh + bat sang mep tren. Dat ngay trong phan tu co GLASS_SURFACE. */
export function GlassLayers({ rim = true }) {
  return (
    <>
      {rim && <div aria-hidden="true" className="glass-rim" />}
      <div aria-hidden="true" className="glass-edge" />
    </>
  );
}

export default function GlassPanel({ as: Tag = "div", className = "", children, ...props }) {
  return (
    <Tag className={`${GLASS_SURFACE} ${className}`} {...props}>
      <GlassLayers />
      <div className="relative z-10">{children}</div>
    </Tag>
  );
}
