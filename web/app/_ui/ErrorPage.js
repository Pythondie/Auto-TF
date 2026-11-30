// Khung trang loi dung chung (404 / 500 / loi toan cuc) - thuan trinh bay, khong hook -> dung o server lan client.
// Tinh than "Loi sam": ma loi chu lon mo ao, tieu de serif, cau sam cua Hau Tuoc Tro Tan, nut hanh dong ro rang.
export default function ErrorPage({ code, kicker, title, message, quote, quoteBy = "Hầu Tước Tro Tàn", detail, children, testId = "error-page" }) {
  return (
    <main id="noi-dung" tabIndex={-1} data-testid={testId} data-touch-scope=""
      className="outline-none relative mx-auto flex min-h-dvh w-full max-w-3xl flex-col items-center justify-center px-5 py-16 text-center">
      {/* Ma loi trang tri: ve bang ::before (content: attr) -> khong phai van ban, trinh doc man hinh bo qua */}
      <span aria-hidden="true" data-code={code}
        className="pointer-events-none select-none font-display text-[7rem] leading-none tracking-[-0.04em] text-accent-300/15 [text-shadow:0_0_60px_var(--glow-color)] before:content-[attr(data-code)] sm:text-[10rem]" />
      <p className="mt-7 font-mono text-xs uppercase tracking-[0.4em] text-accent-300 sm:mt-10">{kicker}</p>
      <h1 className="mt-4 font-display text-4xl leading-tight text-stone-100 sm:text-5xl">{title}</h1>
      <div aria-hidden="true" className="mt-5 flex w-full max-w-xs items-center gap-3 text-stone-500/70">
        <span className="ornament" /><span className="text-xs">◆</span><span className="ornament reverse" />
      </div>
      {message && <p className="mt-5 max-w-xl text-base leading-relaxed text-stone-300">{message}</p>}
      {quote && (
        <figure className="mt-6">
          <blockquote className="font-display text-xl italic leading-snug text-stone-200">“{quote}”</blockquote>
          <figcaption className="mt-2 font-mono text-xs uppercase tracking-[0.3em] text-stone-400">{quoteBy}</figcaption>
        </figure>
      )}
      {children && <div className="mt-8 flex flex-wrap items-center justify-center gap-3">{children}</div>}
      {detail && <p className="mt-6 font-mono text-xs text-stone-500">{detail}</p>}
    </main>
  );
}
