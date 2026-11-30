// Kinh toi cao cap: nen trong suot sam, backdrop-blur muot, vien mong sac net, bat sang mep tren.
// Component thuan (khong state, khong motion) -> dung duoc o ca server lan client.

export const GLASS_SURFACE = [
  "relative isolate overflow-hidden",
  "glass-fill backdrop-blur-2xl backdrop-saturate-[1.4]", // nen theo bien --glass-bg (VIP tu chinh duoc)
  "shadow-[0_24px_60px_-20px_rgb(var(--shade)/0.9),0_2px_0_-1px_color-mix(in_srgb,var(--color-white)_3%,transparent),inset_0_1px_0_color-mix(in_srgb,var(--color-white)_7%,transparent)]",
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
