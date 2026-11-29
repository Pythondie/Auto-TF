// Nen Dark Gothic: den sau + mang anh sang tram (do ruou vang, tim khoi, bac lanh) troi rat cham,
// tia sang "nha tho" mo nhat tu tren, vignette va nhieu hat. Server component thuan CSS.

const GLOWS = [
  // Do ruou vang toi — goc tren trai
  "left-[-14vw] top-[-20vh] size-[max(56vw,460px)] bg-[#5b0f1f]/55 motion-safe:animate-drift-a",
  // Tim khoi — phai giua
  "right-[-18vw] top-[22vh] size-[max(52vw,420px)] bg-[#2a1b3d]/80 motion-safe:animate-drift-b",
  // Bac lanh — anh trang mo phia tren giua
  "left-[28vw] top-[-34vh] size-[max(44vw,380px)] bg-[#cbd5e1]/[0.07] motion-safe:animate-drift-c",
  // Do ruou vang sau — day trang
  "left-[18vw] bottom-[-38vh] size-[max(50vw,420px)] bg-[#3f0a16]/60 motion-safe:animate-drift-b",
];

export default function GothicBackground() {
  return (
    <>
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#050406]">
        {GLOWS.map((cls) => (
          <div key={cls} className={`absolute rounded-full blur-[120px] will-change-transform ${cls}`} />
        ))}
        {/* Tia sang mo tu vom tran */}
        <div className="absolute inset-x-0 top-0 h-[80vh] bg-[conic-gradient(from_180deg_at_50%_-8%,transparent_0deg,rgba(226,232,240,0.035)_10deg,transparent_22deg,transparent_338deg,rgba(226,232,240,0.035)_350deg,transparent_360deg)] [mask-image:linear-gradient(to_bottom,black,transparent)]" />
        {/* Vignette sau o mep */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_110%_85%_at_50%_35%,transparent_30%,rgba(5,4,6,0.92)_100%)]" />
      </div>
      <div aria-hidden="true" className="noise pointer-events-none fixed inset-0 z-[100] opacity-[0.05]" />
    </>
  );
}
