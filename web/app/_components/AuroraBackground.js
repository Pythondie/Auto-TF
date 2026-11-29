// Nen "The Canvas": den anh xanh vu tru + mesh gradient aurora + nhieu hat.
// Server component thuan CSS (khong JS) -> render ngay, khong anh huong CSP.

const ORBS = [
  // Tim Sapphire — goc tren trai
  "left-[-12vw] top-[-18vh] size-[max(58vw,440px)] max-w-[900px] max-h-[900px] bg-[#5b21b6]/50 motion-safe:animate-aurora-a",
  // Xanh Luc Bao — phai giua
  "right-[-16vw] top-[18vh] size-[max(50vw,380px)] max-w-[780px] max-h-[780px] bg-[#059669]/32 motion-safe:animate-aurora-b",
  // Hong Ruby — duoi trai
  "left-[2vw] bottom-[-26vh] size-[max(46vw,360px)] max-w-[720px] max-h-[720px] bg-[#be123c]/28 motion-safe:animate-aurora-c",
  // Xanh Sapphire sau — tren phai (chieu sau)
  "right-[8vw] top-[-22vh] size-[max(34vw,300px)] max-w-[560px] max-h-[560px] bg-[#1d4ed8]/38 motion-safe:animate-aurora-d",
];

export default function AuroraBackground() {
  return (
    <>
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#05050A]">
        {ORBS.map((cls) => (
          <div
            key={cls}
            className={`absolute rounded-full mix-blend-screen blur-[100px] will-change-transform ${cls}`}
          />
        ))}
        {/* Anh sang mo tu tren chieu xuong + vignette giu mep toi sau */}
        <div className="absolute inset-x-0 top-0 h-[60vh] bg-[radial-gradient(ellipse_70%_60%_at_50%_0%,rgba(255,255,255,0.06),transparent_70%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_120%_90%_at_50%_40%,transparent_35%,rgba(5,5,10,0.85)_100%)]" />
      </div>
      {/* Nhieu hat phu toan man hinh ~5% */}
      <div aria-hidden="true" className="noise pointer-events-none fixed inset-0 z-[100] opacity-[0.05]" />
    </>
  );
}
