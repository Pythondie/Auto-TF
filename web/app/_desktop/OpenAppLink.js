"use client";

// Nut "Mở tiện ích" tren trang huong dan / cong cu (P0-3): trang do boc Desktop -> bam la mo cua so ngay tai cho
// (khong tai lai, URL doi theo ung dung). Khong co Desktop / khong JS / Ctrl-click -> lien ket thuong /?app=...
import Link from "next/link";
import { useDesktop } from "./DesktopContext";

export default function OpenAppLink({ app, tab, href, children, ...rest }) {
  const { inDesktop, openApp } = useDesktop();
  const click = (e) => {
    if (!inDesktop || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    openApp(app, tab ? { tab } : undefined);
  };
  return <Link href={href} prefetch={false} onClick={click} {...rest}>{children}</Link>;
}
