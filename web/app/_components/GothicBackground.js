// Nen Minimalist Gothic Cyberpunk: den tuyet doi (#000) + vai quang sang rat nhat troi cham
// (neon tim goc tren phai, vang gold day trai), vignette va nhieu hat. Server component thuan CSS.
// Mau quang sang lay tu bien CSS --glow-* (globals.css) -> theme VIP doi mau chi bang 1 class tren <html>.
// Mua roi (RainEffect, canvas) ve phia tren lop nay tren man hinh Desktop.

const GLOWS = [
  // Neon tim - goc tren phai
  "right-[-16vw] top-[-22vh] size-[max(52vw,420px)] bg-[var(--glow-a)] motion-safe:animate-drift-a",
  // Tim sau - trai giua
  "left-[-22vw] top-[30vh] size-[max(46vw,380px)] bg-[var(--glow-b)] motion-safe:animate-drift-b",
  // Vang gold - day trang
  "left-[22vw] bottom-[-42vh] size-[max(48vw,400px)] bg-[var(--glow-c)] motion-safe:animate-drift-c",
  // Tim toi - day phai
  "right-[6vw] bottom-[-30vh] size-[max(34vw,320px)] bg-[var(--glow-d)] motion-safe:animate-drift-b",
];

export default function GothicBackground() {
  return (
    <>
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-black">
        {GLOWS.map((cls) => (
          <div key={cls} className={`absolute rounded-full blur-[140px] will-change-transform ${cls}`} />
        ))}
        {/* Duong chan troi neon rat mo phia duoi (cyberpunk) */}
        <div className="absolute inset-x-0 bottom-0 h-[38vh] bg-[linear-gradient(to_top,rgba(176,38,255,0.06),transparent)]" />
        {/* Vignette den o mep */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_120%_90%_at_50%_40%,transparent_35%,rgba(0,0,0,0.95)_100%)]" />
      </div>
      <div aria-hidden="true" className="noise pointer-events-none fixed inset-0 z-[100] opacity-[0.035]" />
    </>
  );
}
