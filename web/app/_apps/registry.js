"use client";

import { useEffect, useState } from "react";
import { appAllowed } from "../_lib/channel";
import { Activity, AtSign, Bot, Calculator, Clapperboard, Coins, Database, Gem, MoonStar, NotebookPen, PenLine, TabletSmartphone, Timer, Workflow } from "lucide-react";

// Man hinh cho / loi khi mo ung dung: do lop cua so (WindowLayer - chunk tai sau) dang ky qua setAppFallback,
// de skeleton + ErrorState khong nam trong bundle trang dau (registry co mat ngay tu dau vi icon desktop).
let Loading = () => null;
export function setAppFallback(Component) {
  Loading = Component;
}

/**
 * Tai ung dung theo yeu cau (code-splitting) bang state thuong thay cho next/dynamic (React.lazy + Suspense):
 * sau khi tai lai trang, Suspense cua next/dynamic doi khi khong render lai khi chunk da tai xong
 * (cua so ket o "Đang mở…" toi khi co tuong tac khac). setState sau khi import xong luon render lai.
 * Module da tai duoc nho lai -> mo lan sau hien ngay, khong nhay "Đang mở…".
 */
function lazyApp(load) {
  let mod = null;
  let pending = null;
  const fetchModule = () => {
    pending ??= load().then((m) => (mod = m.default || m)).finally(() => { pending = null; });
    return pending;
  };
  function LazyApp(props) {
    const [Comp, setComp] = useState(() => mod);
    const [error, setError] = useState(null);
    useEffect(() => {
      if (Comp || error) return undefined; // loi -> cho nguoi dung bam "thu lai" (khong lap vo han)
      let alive = true;
      fetchModule().then((c) => alive && setComp(() => c)).catch((err) => alive && setError(err));
      return () => { alive = false; };
    }, [Comp, error]);
    if (Comp) return <Comp {...props} />;
    return <Loading error={error} onRetry={() => setError(null)} />;
  }
  LazyApp.preload = fetchModule;
  return LazyApp;
}

// Moi ung dung tai rieng (code-splitting) - chi tai khi mo lan dau (registry chi dung phia client)
export const APPS = [
  {
    id: "huyenhoc",
    title: "Tử vi · Tarot · Kinh Dịch",
    icon: MoonStar,
    tint: "text-violet-300",
    size: "w-[920px] h-[700px]",
    keywords: "tu vi phong thuy tarot boi bai lich am am lich can chi menh ngu hanh con giap cung hoang dao huong nha mau hop van trinh hom nay gio hoang dao kinh dich gieo que xin que 64 que bat quai chu dich celtic cross ngay tot xau lich van su xem ngay cuoi hoi khai truong dong tho xuat hanh cat toc tuoi xung hop tuoi doi lua vo chong nguoi yeu giai mong giac mo nam mo nhat ky que sang",
    component: lazyApp(() => import("./HuyenHoc")),
  },
  {
    id: "aiwrite",
    title: "AI Viết",
    icon: PenLine,
    tint: "text-violet-200",
    size: "w-[960px] h-[660px]",
    keywords: "ai viet caption facebook tiktok instagram tom tat dich thuat translate viet lai sua chinh ta van ban",
    component: lazyApp(() => import("./AiViet")),
  },
  {
    id: "chatai",
    title: "Chat AI",
    icon: Bot,
    tint: "text-violet-300",
    size: "w-[760px] h-[680px]",
    keywords: "chat ai chatbot tro ly hoi dap deepseek glm minimax step apex tokns tro chuyen hoi ai mien phi",
    component: lazyApp(() => import("./ChatAI")),
  },
  {
    // Monid mien phi: may chu chua cau hinh MONID_API_KEY -> ung dung tu bao "chua duoc bat" (khong goi gi them)
    id: "social",
    title: "TikTok · Instagram",
    icon: AtSign,
    tint: "text-pink-300",
    size: "w-[880px] h-[700px]",
    keywords: "tiktok instagram ig mang xa hoi tai khoan ho so profile follower nguoi theo doi video reels bai dang binh luan comment luot xem luot tim tuong tac loi thoai transcript tim kiem hashtag kenh",
    component: lazyApp(() => import("./MangXaHoi")),
  },
  {
    id: "notes",
    title: "Ghi chú & Việc cần làm",
    icon: NotebookPen,
    tint: "text-stone-200",
    size: "w-[860px] h-[640px]",
    keywords: "ghi chu note todo viec can lam danh sach checklist nhac viec han pomodoro tap trung",
    component: lazyApp(() => import("./GhiChu")),
  },
  {
    id: "tienich",
    title: "Giá vàng · Tỷ giá · Đổi đơn vị",
    icon: Coins,
    tint: "text-amber-200",
    size: "w-[820px] h-[660px]",
    keywords: "gia vang sjc pnj nhan tron vang the gioi ty gia ngoai te usd do la doi tien doi don vi chieu dai khoi luong luong chi dien tich sao mau nhiet do",
    component: lazyApp(() => import("./TienIch")),
  },
  {
    id: "pomodoro",
    title: "Pomodoro",
    icon: Timer,
    tint: "text-orange-300",
    size: "w-[880px] h-[660px]",
    mini: true,
    keywords: "pomodoro hoc tap trung focus study timer dong ho bam gio nghi giai lao muc tieu viec can lam todo",
    component: lazyApp(() => import("./Pomodoro")),
  },
  {
    id: "calculator",
    title: "Máy tính",
    icon: Calculator,
    tint: "text-accent-300",
    size: "w-[380px] h-[640px]",
    keywords: "may tinh calculator hex bin dec he co so",
    component: lazyApp(() => import("./Calculator")),
  },
  {
    id: "cinema",
    title: "Rạp phim",
    icon: Clapperboard,
    tint: "text-rose-300",
    size: "w-[1040px] h-[660px]",
    mini: true,
    keywords: "rap phim cinema video youtube mp4 m3u8 hls iptv kenh tv truyen hinh",
    component: lazyApp(() => import("./Cinema")),
  },
  {
    id: "phone",
    title: "Điện thoại ảo",
    icon: TabletSmartphone,
    tint: "text-emerald-300",
    size: "w-[980px] h-[760px]",
    keywords: "dien thoai ao phone android simulator gia lap cloud instabox ghi chu danh ba dong ho vip",
    component: lazyApp(() => import("./Phone")),
  },
  {
    // Goc Deal / Shopee Affiliate: an khoi Dock / man hinh chinh / bang lenh khi admin tat, chua co deal
    // hoac thanh vien da duyet + che do "an" (optional -> loc bang useDealsHidden). Mo bang ?app=deals van hien thong bao ro rang.
    id: "deals",
    title: "Góc Deal",
    icon: Gem,
    tint: "text-amber-300",
    size: "w-[920px] h-[680px]",
    optional: true,
    keywords: "goc deal goi y shopee affiliate san pham khuyen mai giam gia mua sam",
    component: lazyApp(() => import("./Deals")),
  },
  {
    id: "vault",
    title: "Kho dữ liệu",
    icon: Database,
    tint: "text-emerald-300",
    size: "w-[560px] h-[520px]",
    keywords: "kho du lieu dong bo turso sao luu backup export import json",
    component: lazyApp(() => import("./Vault")),
  },
  {
    id: "system",
    title: "Hệ thống",
    icon: Activity,
    tint: "text-sky-300",
    size: "w-[640px] h-[620px]",
    keywords: "he thong system trang thai status suc khoe health turso github telegram cai dat install pwa offline bo nho",
    component: lazyApp(() => import("./System")),
  },
  {
    id: "automation",
    title: "Automation Control",
    icon: Workflow,
    tint: "text-violet-400",
    size: "w-[1040px] h-[720px]",
    keywords: "automation control github actions workflow deploy ci lighthouse bao tri chay ngay lich",
    component: lazyApp(() => import("./AutomationControl")),
  },
];

// Ban cua hang: ung dung bi an coi nhu khong ton tai (deep link /?app=, cua so da luu, bang lenh deu bo qua)
export const findApp = (id) => (appAllowed(id) && APPS.find((a) => a.id === id)) || null;
