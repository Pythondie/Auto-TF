"use client";

// App cua hang (lib/store-channel.js): chan moi duong vao trang / ung dung bi an ma CSS chua che het
// (lien ket trong noi dung, nut router.push, lien ket tuyet doi cung origin) va dua ve trang chinh cua app neu lo vao.
//  - "store" (Diejj134): danh sach CAM -> ve "/"
//  - "tarot" (Tarot Oi): danh sach CHO PHEP -> ve "/tarot"
// Website thuong: khong lam gi (khong gan listener).
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useChannel } from "../_lib/channel";
import { toast } from "../_ui/toast";
import { STORE_VALUE, TAROT_HOME, TAROT_NAME, TAROT_VALUE, isStoreHiddenHref, isStoreHiddenPath, isTarotAllowedPath, isTarotBlockedHref } from "@/lib/store-channel";

const NOTE = "Tính năng này chỉ có trên website, không có trong ứng dụng.";

const RULES = {
  [STORE_VALUE]: { home: "/", blockedPath: isStoreHiddenPath, blockedHref: (href) => isStoreHiddenHref(href, window.location.origin) },
  [TAROT_VALUE]: { home: TAROT_HOME, blockedPath: (p) => !isTarotAllowedPath(p), blockedHref: (href) => isTarotBlockedHref(href, window.location.href) },
};

export default function StoreGuard() {
  const channel = useChannel();
  const pathname = usePathname();
  const router = useRouter();
  const rule = channel ? RULES[channel] : null;

  useEffect(() => {
    if (rule && rule.blockedPath(pathname)) router.replace(rule.home);
  }, [rule, pathname, router]);

  // App Tarot: thanh tieu de cua so (Microsoft Store / PWA) hien ten app thay cho tieu de SEO cua trang.
  // Next stream metadata (<title>) SAU khi hydrate / doi trang -> theo doi <head>, dat lai khi bi ghi de.
  useEffect(() => {
    if (channel !== TAROT_VALUE) return undefined;
    const fix = () => { if (document.title !== TAROT_NAME) document.title = TAROT_NAME; };
    fix();
    const mo = new MutationObserver(fix);
    mo.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => mo.disconnect();
  }, [channel]);

  useEffect(() => {
    if (!rule) return undefined;
    const onClick = (e) => {
      const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!a || !rule.blockedHref(a.getAttribute("href"))) return;
      e.preventDefault();
      e.stopPropagation();
      toast(NOTE);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [rule]);

  return null;
}
