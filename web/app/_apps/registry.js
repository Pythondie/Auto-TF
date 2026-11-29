"use client";

import dynamic from "next/dynamic";
import { Calculator, Clapperboard, Database, Globe, Smartphone } from "lucide-react";

const Loading = () => (
  <div className="grid h-full place-items-center text-xs text-stone-500">Đang mở…</div>
);

// Moi ung dung tai rieng (code-splitting) - chi tai khi mo lan dau
export const APPS = [
  {
    id: "calculator",
    title: "Máy tính",
    icon: Calculator,
    tint: "text-[#e2bd6b]",
    size: "w-[380px] h-[640px]",
    keywords: "may tinh calculator hex bin dec he co so",
    component: dynamic(() => import("./Calculator"), { ssr: false, loading: Loading }),
  },
  {
    id: "browser",
    title: "Trình duyệt",
    icon: Globe,
    tint: "text-slate-300",
    size: "w-[1000px] h-[680px]",
    keywords: "trinh duyet browser web url tab proxy doc",
    component: dynamic(() => import("./MiniBrowser"), { ssr: false, loading: Loading }),
  },
  {
    id: "cinema",
    title: "Rạp phim",
    icon: Clapperboard,
    tint: "text-rose-300",
    size: "w-[1040px] h-[660px]",
    mini: true,
    keywords: "rap phim cinema video youtube mp4 m3u8 hls iptv kenh tv truyen hinh",
    component: dynamic(() => import("./Cinema"), { ssr: false, loading: Loading }),
  },
  {
    id: "feed",
    title: "Short Feed",
    icon: Smartphone,
    tint: "text-violet-300",
    size: "w-[440px] h-[780px]",
    keywords: "short feed tiktok shorts video ngan luot",
    component: dynamic(() => import("./ShortFeed"), { ssr: false, loading: Loading }),
  },
  {
    id: "vault",
    title: "Kho dữ liệu",
    icon: Database,
    tint: "text-emerald-300",
    size: "w-[560px] h-[520px]",
    keywords: "kho du lieu dong bo turso sao luu backup export import json",
    component: dynamic(() => import("./Vault"), { ssr: false, loading: Loading }),
  },
];

export const findApp = (id) => APPS.find((a) => a.id === id) || null;
