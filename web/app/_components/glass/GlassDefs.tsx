// Bo loc SVG dung chung (khai bao 1 lan o layout): khuc xa vien kinh (1.4 Cach A).
// Ap len lop .lg-refract (chi tang T0, man >= 1024px) - KHONG ap len noi dung (chu se meo).
export default function GlassDefs() {
  return (
    <svg aria-hidden="true" focusable="false" width="0" height="0" className="lg-defs">
      <filter id="glass-refract" x="-20%" y="-20%" width="140%" height="140%" colorInterpolationFilters="sRGB">
        {/* 1 octave o tan so thap da muot -> khong can feGaussianBlur (bo loc chay lai MOI khung khi nen phia sau doi) */}
        <feTurbulence type="fractalNoise" baseFrequency="0.008 0.012" numOctaves={1} seed={7} result="noise" />
        <feDisplacementMap in="SourceGraphic" in2="noise" scale={9} xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  );
}
