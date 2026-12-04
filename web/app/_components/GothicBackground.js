// Nen dong theo theme: mau nen --bg + vai quang sang rat nhat troi cham (--glow-a..d), duong chan troi
// (--horizon), vignette va nhieu hat (--noise-opacity; Co Tu: texture giay). Server component thuan CSS.
// Hinh nen vu tru (SpaceWallpaper, WebGL) phu len lop nay o cac theme toi khi nguoi dung bat.
// Mua / tuyet / bui (RainEffect, canvas) ve phia tren lop nay tren man hinh Desktop.
//
// Hieu nang: quang sang ve bang radial-gradient (closest-side) thay cho filter: blur(120px) tren khoi tron
// -> trinh duyet khong phai raster lai 4 lop blur khong lo (ton GPU / pin tren dien thoai), hinh gan nhu y het.
// Nhieu hat nam DUOI noi dung (kinh Liquid Glass trong, sac net); rieng Co Tu giu lop giay phu tren cung.

const GLOWS = [
  "right-[-16vw] top-[-22vh] size-[max(52vw,420px)] bg-[radial-gradient(closest-side,var(--glow-a)_30%,transparent)] motion-safe:animate-drift-a",
  "left-[-22vw] top-[30vh] size-[max(46vw,380px)] bg-[radial-gradient(closest-side,var(--glow-b)_30%,transparent)] motion-safe:animate-drift-b",
  "left-[22vw] bottom-[-42vh] size-[max(48vw,400px)] bg-[radial-gradient(closest-side,var(--glow-c)_30%,transparent)] motion-safe:animate-drift-c",
  "right-[6vw] bottom-[-30vh] size-[max(34vw,320px)] bg-[radial-gradient(closest-side,var(--glow-d)_30%,transparent)] motion-safe:animate-drift-b",
];

export default function GothicBackground() {
  return (
    <>
      <div aria-hidden="true" className="theme-bg app-bg pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[var(--bg)]">
        {GLOWS.map((cls) => (
          <div key={cls} className={`absolute scale-150 will-change-transform ${cls}`} />
        ))}
        <div className="absolute inset-x-0 bottom-0 h-[38vh] bg-[linear-gradient(to_top,var(--horizon),transparent)]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_120%_90%_at_50%_40%,transparent_35%,rgb(var(--shade)/0.85)_100%)] [[data-theme=co-tu]_&]:opacity-25" />
        <div className="noise absolute inset-0 [[data-theme=co-tu]_&]:hidden" />
      </div>
      <div aria-hidden="true" className="noise pointer-events-none fixed inset-0 z-[100] hidden [[data-theme=co-tu]_&]:block" />
    </>
  );
}
