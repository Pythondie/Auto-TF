"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { APPS, findApp } from "../_apps/registry";
import { readStore, writeStore } from "../_lib/storage";
import { api } from "../_lib/api";
import { useLazy } from "../_lib/lazy";
import { DesktopContext } from "./DesktopContext";
import { onboardingLayer, paletteLayer, prefetchApp, warmUp, windowLayer } from "./layers";
import WindowSwitcher from "./WindowSwitcher";
import { isOnboarded } from "../_lib/onboarding";
import { isStoreMode, isTarotMode } from "../_lib/channel";
import { initDealsMeta } from "../_lib/deals";
import { useE2ECrash } from "../_lib/e2e";
import { enforceLimit, restoreWindows, windowLimit } from "@/lib/desktop-windows";
import { SquareX } from "lucide-react";
import { appFromLocation, landingApp, routeByPath, routeFor } from "@/lib/app-routes";
import { appMeta } from "@/lib/app-meta";
import { HOME_TITLE, SITE_DESCRIPTION, SITE_NAME } from "@/lib/seo";
import { pageSeoFor } from "@/lib/page-seo";

let seq = 0;

const HUYENHOC_TABS = ["tuvi", "phongthuy", "tarot", "kinhdich", "ngaytot", "hoptuoi", "giaimong", "quesang", "nhatky"];

/** Du lieu kem khi mo ung dung tu URL (bang lenh o trang con, manifest shortcuts): ?app=calculator&expr=... */
function appPayload(app, params, tabOverride) {
  const url = params.get("url"), expr = params.get("expr");
  if (tabOverride && !params.get("tab")) {
    params = new URLSearchParams(params);
    params.set("tab", tabOverride);
  }
  if (app === "calculator" && expr) return { expr };
  if (app === "cinema" && url) return { url };
  // /?app=huyenhoc&tab=tarot (lien ket chia se / manifest shortcut)
  if (app === "huyenhoc" && HUYENHOC_TABS.includes(params.get("tab"))) return { tab: params.get("tab"), seq: Date.now() };
  // /?app=tienich&tab=vang · /?app=notes&tab=todo · /?app=aiwrite&tab=dich
  if (["tienich", "notes", "aiwrite"].includes(app) && /^[a-z]{2,12}$/.test(params.get("tab") || "")) return { tab: params.get("tab"), seq: Date.now() };
  // /?app=system&section=theme (lien ket tu /settings/theme): cuon toi bo chuyen theme
  if (app === "system" && params.get("section") === "theme") return { section: "theme", seq: Date.now() };
  return undefined;
}

/**
 * WebOS "Minimalist Gothic Cyberpunk": man hinh Desktop (children: mua + dong ho + quote + icon)
 * + lop cua so <AppWindow /> + nut Cua so dang mo + Command Palette.
 * Lop cua so / nut Cua so chi render sau khi mount (khong anh huong HTML tu server -> CSP nonce).
 */
export default function Desktop({ children, dealsMeta = null }) {
  useE2ECrash("page"); // moc kiem thu app/error.js (chi ban E2E)
  const [mounted, setMounted] = useState(false);
  const [windows, setWindows] = useState([]); // [{ app, z, x, y, minimized, maximized, mini, payload }]
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [commandSets, setCommandSets] = useState({});
  const [authed, setAuthed] = useState(false);
  const [compact, setCompact] = useState(false);
  const [paletteWanted, setPaletteWanted] = useState(false);
  const constraintsRef = useRef(null);
  // Lop nang tai khi can: cua so (khi co cua so dau tien) · palette (lan dau mo Ctrl+K)
  const WindowLayer = useLazy(windowLayer, windows.length > 0);
  const CommandPalette = useLazy(paletteLayer, paletteWanted);
  const [onboarding, setOnboarding] = useState(false);
  // Khach moi vao Sanh "/": trang chu da tu gioi thieu (menu, cac chuong) -> hoan huong dan toi luc mo cua so dau
  // tien (huong dan noi ve cua so / Ctrl+K). Hien ngay se che CTA hero tren dien thoai + thanh LCP muon.
  const [onboardingLater, setOnboardingLater] = useState(false);
  const Onboarding = useLazy(onboardingLayer, onboarding);

  // Huong dan nhap mon: lan ghe dau (hoac /?onboarding=1 tu trang Gioi thieu). Bo qua khi mo thang ung dung
  // (?app=..., loi tat PWA): nguoi dung da co muc dich -> de lan sau.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const forced = params.get("onboarding") === "1";
    if (forced) {
      params.delete("onboarding");
      const qs = params.toString();
      window.history.replaceState(null, "", `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`);
    } else if (appFromLocation(window.location.pathname, params) || isOnboarded() || isStoreMode()) return undefined; // ban cua hang: huong dan noi toi tinh nang chi co tren web
    // Chua co trang thai trong localStorage -> trang chu "/": cho cua so dau tien; trang khac / ?onboarding=1: tai chunk
    // huong dan ngay + hien o khung hinh ke tiep sau hydrate
    if (!forced && window.location.pathname === "/") {
      setOnboardingLater(true);
      return undefined;
    }
    onboardingLayer.get().catch(() => {});
    const raf = window.requestAnimationFrame(() => setOnboarding(true));
    return () => window.cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    if (!onboardingLater || !windows.some((w) => !w.minimized)) return;
    setOnboardingLater(false);
    if (!isOnboarded()) setOnboarding(true);
  }, [onboardingLater, windows]);

  // Tai lai trang: CHI khoi phuc cua so dang dung lan truoc (khong luu payload) - khong bao gio quay lai man hinh
  // bung chuc cua so (P0-2). Khong co cua so dang dung -> man hinh chinh sach.
  // Den bang nut Back/Forward (vd. tu /?app=... ve /) -> KHONG khoi phuc: neu khong cua so cu mo lai va URL bi viet
  // thanh /<ung-dung>, trong nhu Back khong chay (bay Back giua 2 trang).
  // Vao thang trang (khong ?app=): khoi phuc THU GON (mo lai tu nut Cua so). "/" la trang chu; /gia-vang, /que-sang...
  // la trang SEO (Task 57) - cua so cu KHONG duoc che noi dung / CTA cua trang (dien thoai: cua so phu ca man hinh).
  useEffect(() => {
    const nav = window.performance?.getEntriesByType?.("navigation")?.[0];
    if (nav?.type === "back_forward") return;
    // App "Tarot Ơi" (danh sach cho phep: chi /tarot) dung chung localStorage voi Chrome -> KHONG khoi phuc cua so cua web
    if (isTarotMode()) return;
    const landing = !landingApp(window.location.pathname, new URLSearchParams(window.location.search));
    setWindows(restoreWindows(readStore("desktop.windows", []), (id) => Boolean(findApp(id)), { minimized: landing }));
  }, []);

  useEffect(() => {
    if (mounted) writeStore("desktop.windows", windows.map(({ payload: _payload, ...w }) => w));
  }, [mounted, windows]);

  // Kho du lieu local-first: doc localStorage ngay; dang nhap -> 1 lan GET /api/sync
  useEffect(() => {
    if (!mounted) return;
    // Tai rieng (khong nam trong bundle trang chu); ung dung nao can se import truc tiep
    let alive = true;
    const run = () => import("../_lib/vault").then((v) => { if (!alive) return; v.loadVault(); v.setVaultAuth(authed); }).catch(() => {});
    const idle = window.requestIdleCallback ? window.requestIdleCallback(run, { timeout: 3000 }) : setTimeout(run, 800);
    return () => {
      alive = false;
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle);
      clearTimeout(idle);
    };
  }, [mounted, authed]);

  // Quyen admin (cookie HttpOnly sau OTP Telegram) do server quyet dinh. Truoc day bang Automation nam tren
  // man hinh chinh va bao trang thai nay; nay no nam trong cua so rieng -> Desktop tu hoi 1 lan khi mo trang.
  useEffect(() => {
    let alive = true;
    api("/api/session")
      .then((s) => alive && setAuthed(s?.role === "admin" || Boolean(s?.authenticated)))
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  // Lam nong lop cua so + app chu luc khi trang da ranh -> lan mo app dau tien nhanh hon (xem layers.warmUp)
  useEffect(() => {
    let idle = 0, timer = 0;
    const run = () => { idle = window.requestIdleCallback ? window.requestIdleCallback(warmUp, { timeout: 4000 }) : setTimeout(warmUp, 0); };
    const schedule = () => { timer = setTimeout(run, 3000); };
    if (document.readyState === "complete") schedule();
    else window.addEventListener("load", schedule, { once: true });
    return () => {
      window.removeEventListener("load", schedule);
      clearTimeout(timer);
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle);
      clearTimeout(idle);
    };
  }, []);

  // Goc Deal: meta server vua render (hoac ban nho lan truoc) -> bang lenh / luoi icon biet co hien icon khong
  useEffect(() => initDealsMeta(dealsMeta), [dealsMeta]);

  useEffect(() => {
    setMounted(true);
    const mq = window.matchMedia("(max-width: 639px)");
    const update = () => {
      setCompact(mq.matches);
      // Thu nho man hinh (xoay may / chia doi cua so): cat bot cua so vuot gioi han, giu cua so tren cung
      setWindows((list) => {
        const keep = list.reduce((t, w) => (!t || w.z > t.z ? w : t), null)?.app;
        return enforceLimit(list, windowLimit(window.innerWidth), keep);
      });
    };
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const topZ = windows.reduce((m, w) => Math.max(m, w.z), 0);
  const top = windows.filter((w) => !w.minimized).sort((a, b) => b.z - a.z)[0] || null;

  const patch = useCallback((app, fn) => {
    setWindows((list) => list.map((w) => (w.app === app ? { ...w, ...fn(w) } : w)));
  }, []);

  const focusApp = useCallback((app) => {
    setWindows((list) => {
      const max = list.reduce((m, w) => Math.max(m, w.z), 0);
      const target = list.find((w) => w.app === app);
      if (!target || (target.z === max && !target.minimized)) return list;
      return list.map((w) => (w.app === app ? { ...w, z: max + 1, minimized: false } : w));
    });
  }, []);

  const openApp = useCallback((app, data) => {
    if (!findApp(app)) return;
    setWindows((list) => {
      const max = list.reduce((m, w) => Math.max(m, w.z), 0);
      const payload = data ? { seq: ++seq, ...data } : null;
      const tab = typeof payload?.tab === "string" ? payload.tab : undefined;
      if (list.some((w) => w.app === app)) {
        return list.map((w) => (w.app === app
          ? { ...w, z: max + 1, minimized: false, payload: payload || w.payload, ...(tab ? { tab } : {}) }
          : w));
      }
      // Vi tri xep tang, can giua theo chieu ngang khi man hinh rong
      const n = list.length;
      const vw = window.innerWidth;
      const x = Math.max(8, Math.min(vw - 420, Math.round(vw * 0.12) + n * 36));
      const y = Math.max(8, 56 + n * 30);
      // Man hinh nho: giu toi da N cua so, dong cua so lau khong dung nhat (du lieu ung dung van nam trong localStorage)
      return enforceLimit([...list, { app, z: max + 1, x, y, minimized: false, maximized: false, mini: false, payload, tab }], windowLimit(vw), app);
    });
  }, []);

  // Deep link (P0-3): /?app=<id>&tab= (loi tat manifest, lien ket cu) -> mo dung ung dung, dua len TREN CUNG ke ca khi
  // dang co cua so khac. URL sau do do hieu ung dong bo ben duoi viet lai ve dang chuan (replaceState).
  // Duong dan dep /gia-vang, /ngay-tot... (Task 57): KHONG tu mo cua so luc tai - trang SEO (H1, bang gia, CTA) hien
  // truoc; cua so mo khi bam "Mở dạng cửa sổ" (OpenAppLink) / tu Sanh / bang lenh.
  const base = useRef(null); // { path, title, desc } cua trang luc tai: dich den khi khong con cua so nao
  useEffect(() => {
    const url = new URL(window.location.href);
    const meta = document.querySelector('meta[name="description"]');
    // Trang chu: luon dung meta Sanh (mo tu /?app=... thi tieu de luc tai la cua ung dung, khong phai cua Sanh)
    // Trang tuyen (/gia-vang...): meta cua ung dung tuyen do (tieu de trang co the con dang stream luc nay)
    const own = routeByPath(url.pathname);
    const ownMeta = own ? appMeta({ app: own.app, tab: own.tab }) : null;
    // Trang co tieu de SEO rieng (lib/page-seo) -> dung DUNG chuoi cua HTML server (khong ghi de bang ten ung dung)
    const seo = pageSeoFor(url.pathname);
    base.current = url.pathname === "/"
      ? { path: "/", title: HOME_TITLE, desc: SITE_DESCRIPTION }
      : seo
        ? { path: url.pathname, ...seo }
        : ownMeta
        ? { path: url.pathname, title: `${ownMeta.name} · ${SITE_NAME}`, desc: ownMeta.desc }
        : { path: url.pathname, title: document.title, desc: meta?.getAttribute("content") || "" };
    const target = landingApp(url.pathname, url.searchParams);
    if (target && findApp(target.app)) openApp(target.app, appPayload(target.app, url.searchParams, target.tab));
  }, [openApp]);

  // Bam thong bao day (Que sang) khi trang dang mo: service worker gui URL -> mo dung ung dung / tab, khong tai lai trang
  useEffect(() => {
    const sw = navigator.serviceWorker;
    if (!sw) return undefined;
    const onMsg = (e) => {
      if (e.data?.type !== "open-url" || typeof e.data.url !== "string") return;
      try {
        const u = new URL(e.data.url, window.location.origin);
        const app = u.searchParams.get("app");
        if (u.origin === window.location.origin && app && findApp(app)) openApp(app, appPayload(app, u.searchParams));
      } catch { /* bo qua */ }
    };
    sw.addEventListener("message", onMsg);
    return () => sw.removeEventListener("message", onMsg);
  }, [openApp]);

  // Ung dung bao tab dang xem (HuyenHoc, TienIch, AiViet, GhiChu) -> URL / tieu de theo tab. Khong doi -> giu nguyen mang.
  const setAppTab = useCallback((app, tab) => {
    if (typeof tab !== "string") return;
    setWindows((list) => (list.some((w) => w.app === app && w.tab !== tab)
      ? list.map((w) => (w.app === app ? { ...w, tab } : w))
      : list));
  }, []);

  // Dong bo URL + tieu de + meta description voi cua so tren cung (P0-3):
  //  - mo / dua len ung dung khac -> pushState (nut Back quay lai ung dung truoc / man hinh chinh);
  //  - doi tab trong cung ung dung, dong / thu gon cua so, lan dong bo dau, sau Back -> replaceState (khong rac lich su).
  const topKey = top ? routeFor(top.app, top.tab ?? top.payload?.tab) : "";
  const visible = windows.filter((w) => !w.minimized).length;
  const prevTop = useRef({ app: null, visible: 0, first: true });
  // Metadata cua Next (stream sau hydrate, vd. "Mở Tỷ giá…" khi vao /?app=) co the ghi de tieu de vua dong bo
  // -> theo doi <head>, ghi lai tieu de / mo ta mong muon (bang nhau thi khong ghi -> khong lap vo han)
  const wantMeta = useRef(null);
  useEffect(() => {
    const obs = new MutationObserver(() => {
      const w = wantMeta.current;
      if (!w || isTarotMode()) return;
      if (document.title !== w.title) document.title = w.title;
      const d = document.querySelector('meta[name="description"]');
      if (d && d.getAttribute("content") !== w.desc) d.setAttribute("content", w.desc);
    });
    obs.observe(document.head, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["content"] });
    return () => obs.disconnect();
  }, []);
  const fromPop = useRef(false);
  useEffect(() => {
    const b = base.current;
    // App "Tarot Ơi": StoreGuard giu tieu de = ten app (thanh tieu de PWA) -> Desktop KHONG dong bo tieu de / URL, neu khong
    // 2 MutationObserver ghi de nhau vo han (treo trang); giu nguyen ?ch=tarot tren URL
    if (!mounted || !b || isTarotMode()) return;
    const prev = prevTop.current;
    prevTop.current = { app: top?.app || null, visible, first: false };
    const want = topKey || b.path;
    const loc = window.location;
    if (want !== loc.pathname + loc.search) {
      const push = !prev.first && !fromPop.current && Boolean(top) && top.app !== prev.app && visible >= prev.visible;
      // state null: Next.js (App Router) tu gan trang thai noi bo -> Back / Forward giu nguyen trang, khong tai lai
      window.history[push ? "pushState" : "replaceState"](null, "", `${want}${loc.hash}`);
    }
    fromPop.current = false;
    // Cua so tren cung co trang rieng (/gia-vang, /tarot...) -> tieu de / mo ta trung HTML server cua trang do
    // "/ai-viet?tab=dich" -> van la trang /ai-viet; deep link "/?app=..." (khong co trang rieng) -> bo qua
    const topPath = topKey ? topKey.split("?")[0] : "";
    const seo = topPath && topPath !== "/" ? pageSeoFor(topPath) : null;
    const m = top && !seo ? appMeta({ app: top.app, tab: top.tab ?? top.payload?.tab }) : null;
    wantMeta.current = seo || { title: m ? `${m.name} · ${SITE_NAME}` : b.title, desc: m ? m.desc : b.desc };
    document.title = wantMeta.current.title;
    document.querySelector('meta[name="description"]')?.setAttribute("content", wantMeta.current.desc);
    // top / visible doc qua topKey + visible (cung doi khi top doi)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, topKey, visible]);

  // Back / Forward: URL -> mo dung ung dung; ve duong dan khong gan ung dung -> thu gon het (khong mat trang thai).
  // Ve dung trang luc tai (vd. /gia-vang, khong ?app=) -> cung thu gon het: Back phai tra lai trang SEO luc vao.
  useEffect(() => {
    let t = 0;
    const onPop = () => {
      fromPop.current = true;
      clearTimeout(t);
      t = setTimeout(() => { fromPop.current = false; }, 300); // khong co thay doi nao -> khong de co lai cho lan sau
      const loc = window.location;
      const atBase = loc.pathname === base.current?.path && !landingApp(loc.pathname, loc.search);
      const target = atBase ? null : appFromLocation(loc.pathname, loc.search);
      if (target && findApp(target.app)) openApp(target.app, target.tab ? { tab: target.tab } : undefined);
      else setWindows((list) => (list.some((w) => !w.minimized) ? list.map((w) => ({ ...w, minimized: true })) : list));
    };
    window.addEventListener("popstate", onPop);
    return () => { clearTimeout(t); window.removeEventListener("popstate", onPop); };
  }, [openApp]);

  const closeApp = useCallback((app) => setWindows((list) => list.filter((w) => w.app !== app)), []);
  const closeAll = useCallback(() => setWindows([]), []);
  const minimizeApp = useCallback((app) => patch(app, () => ({ minimized: true })), [patch]);
  const toggleMaximize = useCallback((app) => patch(app, (w) => ({ maximized: !w.maximized, mini: false })), [patch]);
  const toggleMini = useCallback((app) => patch(app, (w) => ({ mini: !w.mini, maximized: false })), [patch]);

  /** Chon 1 cua so (nut Cua so dang mo): chua mo -> mo; thu gon / nam duoi -> dua len tren; dang tren cung -> thu gon. */
  const switchApp = useCallback((app) => {
    const w = windows.find((x) => x.app === app);
    if (!w) openApp(app);
    else if (w.minimized || w.z !== topZ) focusApp(app);
    else minimizeApp(app);
  }, [windows, topZ, openApp, focusApp, minimizeApp]);

  const registerCommands = useCallback((source, list) => {
    setCommandSets((s) => (s[source] === list ? s : { ...s, [source]: list }));
  }, []);

  // Lenh he thong cua Sanh trong Ctrl+K: dong tat ca cua so (chi khi dang co cua so)
  const hasWindows = windows.length > 0;
  useEffect(() => {
    registerCommands("desktop", hasWindows ? [{
      id: "desktop:close-all", group: "Cửa sổ", icon: SquareX, title: "Đóng tất cả cửa sổ", subtitle: "Về màn hình chính",
      keywords: "dong tat ca cua so close all windows don dep man hinh chinh", run: closeAll,
    }] : []);
  }, [hasWindows, registerCommands, closeAll]);

  const commands = useMemo(() => Object.values(commandSets).flat(), [commandSets]);
  const openPalette = useCallback(() => { setPaletteWanted(true); setPaletteOpen(true); }, []);
  const closePalette = useCallback(() => setPaletteOpen(false), []);

  // Phim tat toan cuc: Ctrl/⌘ + K. Nghe tren document (chay TRUOC window) + preventDefault -> GlobalPalette (layout, nghe
  // tren window) bo qua: trang con boc Desktop (/gia-vang, /tarot...) truoc day mo 2 bang lenh chong nhau (Task 57).
  // App Tarot: khong mo bang lenh cua Sanh (mo duoc moi cua so) -> de GlobalPalette xu ly nhu truoc khi /tarot boc Desktop.
  useEffect(() => {
    function onKey(e) {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === "k" || e.key === "K") && !isTarotMode()) {
        e.preventDefault();
        setPaletteWanted(true);
        setPaletteOpen((o) => !o);
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const ctx = useMemo(() => ({
    windows, authed, setAuthed, openApp, openPalette, registerCommands, prefetchApp, inDesktop: true,
  }), [windows, authed, openApp, openPalette, registerCommands]);

  return (
    <DesktopContext.Provider value={ctx}>
      {children}

      {mounted && (
        <>
          {/* Vung gioi han keo tha cua so (chua cho nut Cua so) */}
          <div ref={constraintsRef} aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 bottom-[var(--dock-safe)]" />
          {WindowLayer && (
            <WindowLayer
              windows={windows}
              topApp={top?.app}
              compact={compact}
              constraintsRef={constraintsRef}
              focusApp={focusApp}
              closeApp={closeApp}
              minimizeApp={minimizeApp}
              toggleMaximize={toggleMaximize}
              toggleMini={toggleMini}
              patch={patch}
              setAppTab={setAppTab}
            />
          )}
          <WindowSwitcher windows={windows} topId={top?.app} onApp={switchApp} onPalette={openPalette} onCloseAll={closeAll} />
          {CommandPalette && <CommandPalette open={paletteOpen} onClose={closePalette} commands={commands} openApp={openApp} />}
          {Onboarding && onboarding && <Onboarding onDone={() => setOnboarding(false)} />}
        </>
      )}
    </DesktopContext.Provider>
  );
}

export { APPS };
