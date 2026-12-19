"use client";

// Cong cu rut bai tren trang /tarot: chi render tren trinh duyet (ssr: false) -
//  - CSP cham (style-src nonce) chan thuoc tinh style="" trong HTML tu server ma san khau Tarot dung nhieu (vi tri, hieu ung);
//    render phia trinh duyet thi React gan style qua CSSOM -> khong vi pham.
//  - "La bai hom nay" doc localStorage -> khong nhay noi dung luc hydrate. Noi dung SEO (78 la) van render tu server.
import dynamic from "next/dynamic";

const Tarot = dynamic(() => import("../_apps/TarotReader"), {
  ssr: false,
  loading: () => <div aria-busy="true" aria-label="Đang tải bộ bài" className="ui-skel h-[560px] w-full rounded-2xl" />,
});

export default function TarotTool() {
  return <Tarot />;
}
