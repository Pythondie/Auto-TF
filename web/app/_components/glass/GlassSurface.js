// GlassSurface - nen tang cua moi be mat kinh (spec v4 §1.8). Thuan CSS (server component duoc): vat lieu + lop trang
// tri nam trong app/glass.css; vi tri con tro / bo goc do GlassProvider (1 listener toan site) ghi vao.
//   level     1 (blur 16 - the nho, chip) · 2 (blur 24 + khuc xa vien - panel, dock) · 3 (blur 28 - modal, sheet)
//   tone      "default" | "dark" (toi hon, tren anh sang) | "solid" (mat dac - menu / tooltip / toast doc chu dai)
//             | "tint" (sac nhan theme rat nhe)
//   radius    "md" (20px) | "lg" (28px) | "pill" | null (tu dat bang className)
//   refract   khuc xa vien SVG (mac dinh: bat o level 2). Chi ve o tang T0 + man >= 1024px + Chromium.
//   interactive  nhan "lun" .985 + bo goc "cang" theo con tro (<= 6px)
//   as        the ngu nghia (section / article / nav / aside / button / a / li ...)

const LEVEL = { 1: "", 2: "lg-2", 3: "lg-3" };
const TONE = { default: "", dark: "lg-dark", solid: "lg-solid", tint: "lg-tint" };
const RADIUS = {
  md: "rounded-[var(--glass-radius)]",
  lg: "rounded-[var(--glass-radius-lg)]",
  pill: "rounded-[var(--glass-radius-pill)]",
};

/** Chuoi class vat lieu - dung khi khong boc duoc bang component (vd. <dialog>, the cua thu vien). */
export function glassClass({ level = 1, tone = "default", radius = "md", refract = false, interactive = false } = {}) {
  return [
    refract ? "lg-shell" : "lg",
    LEVEL[level] || "",
    TONE[tone] || "",
    radius ? RADIUS[radius] || "" : "",
    interactive ? "lg-i" : "",
  ].filter(Boolean).join(" ");
}

/** 2 lop rieng cua vo kinh co khuc xa: vat lieu (.lg-fill) + vien khuc xa (.lg-refract). */
export function GlassShellLayers() {
  return (
    <>
      <span aria-hidden="true" className="lg-fill" />
      <span aria-hidden="true" className="lg-refract" />
    </>
  );
}

export default function GlassSurface({
  as: Tag = "div", level = 1, tone = "default", radius = "md", refract, interactive = false, className = "", children, ...props
}) {
  const withRefract = refract ?? level === 2;
  return (
    <Tag
      data-glass=""
      data-glass-interactive={interactive ? "" : undefined}
      className={`${glassClass({ level, tone, radius, refract: withRefract, interactive })} ${className}`}
      {...props}
    >
      {withRefract && <GlassShellLayers />}
      {children}
    </Tag>
  );
}

/** Class vo panel level 2 co khuc xa - dung kem <GlassShellLayers /> lam con dau tien (the motion / the tuy bien). */
export const GLASS_PANEL = "lg-shell lg-2 overflow-hidden";
