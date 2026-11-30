// Nen dong theo theme: mau nen --bg + vai quang sang rat nhat troi cham (--glow-a..d), duong chan troi
// (--horizon), vignette va nhieu hat (--noise-opacity; Co Tu: texture giay). Server component thuan CSS.
// Mua / tuyet / bui (RainEffect, canvas) ve phia tren lop nay tren man hinh Desktop.

const GLOWS = [
  "right-[-16vw] top-[-22vh] size-[max(52vw,420px)] bg-[var(--glow-a)] motion-safe:animate-drift-a",
  "left-[-22vw] top-[30vh] size-[max(46vw,380px)] bg-[var(--glow-b)] motion-safe:animate-drift-b",
  "left-[22vw] bottom-[-42vh] size-[max(48vw,400px)] bg-[var(--glow-c)] motion-safe:animate-drift-c",
  "right-[6vw] bottom-[-30vh] size-[max(34vw,320px)] bg-[var(--glow-d)] motion-safe:animate-drift-b",
];

export default function GothicBackground() {
  return (
    <>
      <div aria-hidden="true" className="theme-bg pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[var(--bg)]">
        {GLOWS.map((cls) => (
          <div key={cls} className={`absolute rounded-full blur-[120px] will-change-transform ${cls}`} />
        ))}
        <div className="absolute inset-x-0 bottom-0 h-[38vh] bg-[linear-gradient(to_top,var(--horizon),transparent)]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_120%_90%_at_50%_40%,transparent_35%,rgb(var(--shade)/0.85)_100%)] [[data-theme=co-tu]_&]:opacity-25" />
      </div>
      <div aria-hidden="true" className="noise pointer-events-none fixed inset-0 z-[100]" />
    </>
  );
}
