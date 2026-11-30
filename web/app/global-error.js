"use client";

// Loi o chinh layout goc (hiem): thay ca <html>. Next tai file nay cung moi trang -> giu toi thieu
// (khong import component / icon). Tu nap CSS chung -> van dung theme mac dinh Tro Tan; khong style inline (CSP).
import "./globals.css";

export default function GlobalError({ error, reset }) {
  return (
    <html lang="vi" data-theme="tro-tan">
      <body className="min-h-dvh font-sans text-stone-200 antialiased">
        <main id="noi-dung" role="alert" data-testid="global-error" className="grid min-h-dvh place-items-center p-6 text-center">
          <div className="max-w-xl">
            <p className="font-mono text-xs uppercase tracking-[0.4em] text-accent-300">Sự cố · 500</p>
            <h1 className="mt-4 font-display text-4xl leading-tight text-stone-100 sm:text-5xl">Sảnh tạm chìm trong bóng tối</h1>
            <p className="mt-5 leading-relaxed text-stone-300">Hệ thống gặp lỗi khi khởi động. Dữ liệu trên máy bạn không bị ảnh hưởng. Hãy thử lại sau giây lát.</p>
            <p className="mt-5 font-display text-xl italic text-stone-200">“Đêm dài đến mấy, bình minh vẫn tìm được đường về.”</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <button type="button" onClick={() => reset()} className="min-h-11 rounded-control bg-accent-400 px-5 font-semibold text-black">Thử lại</button>
              {/* Tai lai TOAN TRANG co chu dich: layout goc vua hong, khong dieu huong phia client */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href="/" className="inline-flex min-h-11 items-center rounded-control border border-white/15 px-5 font-semibold text-stone-200">Tải lại sảnh</a>
            </div>
            {error?.digest && <p className="mt-6 font-mono text-xs text-stone-500">Mã sự cố: {error.digest}</p>}
          </div>
        </main>
      </body>
    </html>
  );
}
