"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { BadgeDollarSign, Calculator, Clapperboard, CornerDownLeft, Gamepad2, Globe, House, Info, Palette, Search, SlidersHorizontal, Smartphone, Sparkles } from "lucide-react";
import { APPS } from "../_apps/registry";
import { evaluate, formatDec } from "../_lib/calc";
import { fuzzyMatch } from "../_lib/fuzzy";
import { looksLikeUrl, normalizeUrl, parseMedia } from "../_lib/media";
import { readStore, writeStore } from "../_lib/storage";
import { useDealsHidden } from "../_lib/deals";
import { useTheme } from "../_theme/ThemeProvider";
import Highlight from "../_ui/Highlight";
import useLiquidRefraction from "../_components/useLiquidRefraction";
import { fadeVariants, overlayVariants, snappySpring } from "../_components/motion";

const DEBOUNCE_MS = 150;
const RECENT_KEY = "palette.recent";
const RECENT_MAX = 5;

// Trang con (route) - lenh dieu huong co mat tren moi trang
const PAGES = [
  { path: "/", icon: House, title: "Về sảnh chính", keywords: "trang chu home desktop man hinh chinh" },
  { path: "/cinema", icon: Clapperboard, title: "Thư viện phim TMDB", keywords: "phim movie tv series rap chieu" },
  { path: "/arcade", icon: Gamepad2, title: "Trạm Game", keywords: "game arcade nes snes gba rom choi" },
  { path: "/pricing", icon: BadgeDollarSign, title: "Bảng giá VIP", keywords: "gia vip nang cap goi pricing thanh toan" },
  { path: "/settings/theme", icon: SlidersHorizontal, title: "Tùy chỉnh giao diện VIP", keywords: "theme kinh glass mau settings cai dat" },
  { path: "/gioi-thieu", icon: Info, title: "Giới thiệu Tộc vinhuni", keywords: "gioi thieu about huong dan phim tat tro giup help loi sam" },
];

/**
 * Bang lenh nhanh (Ctrl/⌘ + K) - co mat tren moi trang:
 * tim workflow, chay / huy run, mo ung dung, doi giao dien, chuyen trang, mo URL, phat video, tinh nhanh bieu thuc.
 * Tim mo khong dau (fuzzy + sai 1 ky tu), to <mark> phan khop, debounce 150ms, nho lenh vua dung.
 * Lenh nguy hiem (chay / huy / tat) can Enter 2 lan.
 */
export default function CommandPalette({ open, onClose, commands = [], openApp }) {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [active, setActive] = useState(0);
  const [armed, setArmed] = useState(null);
  const [recent, setRecent] = useState([]);
  const inputRef = useRef(null);
  const dealsHidden = useDealsHidden();
  const listRef = useRef(null);
  const panelRef = useRef(null);
  useLiquidRefraction(panelRef, { blur: 22, saturate: 1.8, strength: 0.9, clear: false, enabled: open });
  const router = useRouter();
  const pathname = usePathname();
  const { theme, themes, setTheme, cycleTheme } = useTheme();

  useEffect(() => {
    if (!open) return undefined;
    setQuery("");
    setDebounced("");
    setActive(0);
    setArmed(null);
    setRecent(readStore(RECENT_KEY, []));
    const t = setTimeout(() => inputRef.current?.focus(), 30);
    return () => clearTimeout(t);
  }, [open]);

  // Debounce 150ms: go lien tuc khong tinh lai danh sach moi phim
  useEffect(() => {
    if (query === debounced) return undefined;
    const t = setTimeout(() => setDebounced(query), query ? DEBOUNCE_MS : 0);
    return () => clearTimeout(t);
  }, [query, debounced]);

  // Lenh co san tren moi trang: mo ung dung, doi giao dien, chuyen trang
  const builtins = useMemo(() => {
    const apps = APPS.filter((a) => !(a.id === "deals" && dealsHidden)).map((a) => ({
      id: `app:${a.id}`, group: "Ứng dụng", icon: a.icon, tone: a.tint, title: `Mở ${a.title}`, keywords: a.keywords,
      run: () => openApp(a.id),
    }));
    const themeCmds = [
      {
        id: "theme:next", group: "Giao diện", icon: Palette, title: "Đổi sang giao diện kế tiếp", subtitle: "Ctrl + Shift + T",
        keywords: "theme doi giao dien chu de mau", run: () => cycleTheme(1),
      },
      ...themes.map((t) => ({
        id: `theme:${t.id}`, group: "Giao diện", icon: Sparkles, title: `Giao diện: ${t.label}`,
        subtitle: t.id === theme ? "Đang dùng" : t.tagline, keywords: `theme chu de ${t.id.replace("-", " ")}`,
        disabled: t.id === theme, run: () => setTheme(t.id),
      })),
    ];
    const pages = PAGES.filter((pg) => pg.path !== pathname).map((pg) => ({
      id: `page:${pg.path}`, group: "Trang", icon: pg.icon, title: pg.title, subtitle: pg.path, keywords: pg.keywords,
      run: () => router.push(pg.path),
    }));
    return [...apps, ...themeCmds, ...pages];
  }, [openApp, themes, theme, setTheme, cycleTheme, pathname, router, dealsHidden]);

  const items = useMemo(() => {
    const raw = debounced.trim();
    const dynamic = [];
    const fallback = []; // "tim tren web" -> luon dung CUOI (khong che lenh khop)

    // Bieu thuc toan -> ket qua tuc thi
    if (raw && /[\d)]/.test(raw) && /^[\d\s+\-*/×÷^().,%!πa-z√]+$/i.test(raw) && /[+\-*/×÷^%!√(]|sqrt|sin|cos|tan|log|ln/i.test(raw)) {
      try {
        const v = formatDec(evaluate(raw));
        dynamic.push({
          id: "calc", group: "Tính nhanh", icon: Calculator, title: `= ${v}`, subtitle: `${raw} · Enter để mở Máy tính`,
          run: () => openApp("calculator", { expr: raw }),
        });
      } catch { /* khong phai bieu thuc hop le */ }
    }
    // Link video / URL
    if (raw && looksLikeUrl(raw)) {
      const media = parseMedia(raw);
      if (media) {
        dynamic.push({
          id: "cinema", group: "Liên kết", icon: Clapperboard, title: "Phát trong Rạp phim", subtitle: media.label,
          run: () => openApp("cinema", { url: raw }),
        });
        if (media.kind === "tiktok" || media.kind === "tiktok-short" || (media.kind === "youtube" && media.short)) {
          dynamic.push({
            id: "feed", group: "Liên kết", icon: Smartphone, title: "Thêm vào Short Feed", subtitle: media.label,
            run: () => openApp("feed", { urls: [raw] }),
          });
        }
      }
      dynamic.push({
        id: "browse", group: "Liên kết", icon: Globe, title: "Mở trong Trình duyệt", subtitle: normalizeUrl(raw),
        run: () => openApp("browser", { url: normalizeUrl(raw) }),
      });
    } else if (raw.length > 2) {
      fallback.push({
        id: "search", group: "Liên kết", icon: Search, title: `Tìm “${raw}” trên web`, subtitle: "Mở trong Trình duyệt (chế độ đọc)",
        run: () => openApp("browser", { search: raw }),
      });
    }

    const all = [...commands, ...builtins];
    if (!raw) {
      // Chua go gi: lenh vua dung len dau ("Gần đây"), sau do toan bo lenh theo nhom
      const byId = new Map(all.map((c) => [c.id, c]));
      const recents = recent.map((id) => byId.get(id)).filter((c) => c && !c.disabled).map((c) => ({ ...c, group: "Gần đây", _recent: true }));
      const used = new Set(recents.map((c) => c.id));
      return [...recents, ...all.filter((c) => !used.has(c.id)).slice(0, 40)];
    }

    const ranked = [];
    for (const c of all) {
      const m = fuzzyMatch(c, raw);
      if (m) ranked.push({ ...c, group: m.typo ? "Có phải bạn muốn" : c.group, _hl: m, _score: m.score + (recent.includes(c.id) ? 3 : 0) });
    }
    ranked.sort((a, b) => b._score - a._score);
    // Ket qua khop that truoc, goi y sai chinh ta sau
    const exact = ranked.filter((c) => !c._hl.typo).slice(0, 40);
    const typos = ranked.filter((c) => c._hl.typo).slice(0, 5);
    const list = [...dynamic, ...exact, ...typos, ...fallback];
    list.noMatch = !dynamic.length && !exact.length && !typos.length;
    return list;
  }, [debounced, commands, builtins, recent, openApp]);

  useEffect(() => { setActive(0); setArmed(null); }, [debounced]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function remember(id) {
    if (!id || id === "calc" || id === "search" || id === "browse" || id === "cinema" || id === "feed") return; // lenh tam thoi
    const next = [id, ...readStore(RECENT_KEY, []).filter((x) => x !== id)].slice(0, RECENT_MAX);
    writeStore(RECENT_KEY, next);
  }

  function choose(index) {
    const cmd = items[index];
    if (!cmd || cmd.disabled) return;
    if (cmd.confirm && armed !== cmd.id) {
      setArmed(cmd.id);
      setActive(index);
      return;
    }
    remember(cmd.id);
    onClose();
    cmd.run();
  }

  function move(next) {
    setActive(Math.max(0, Math.min(items.length - 1, next)));
    setArmed(null);
  }

  function onKeyDown(e) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      move(active + 1 > items.length - 1 ? 0 : active + 1); // vong ve dau
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      move(active - 1 < 0 ? items.length - 1 : active - 1);
    } else if (e.key === "Home" && e.ctrlKey) {
      e.preventDefault();
      move(0);
    } else if (e.key === "End" && e.ctrlKey) {
      e.preventDefault();
      move(items.length - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (query !== debounced) { setDebounced(query); return; } // ket qua chua cap nhat -> cap nhat ngay, Enter lan nua de chay
      choose(active);
    } else if (e.key === "Escape") {
      e.preventDefault();
      if (query) { setQuery(""); setDebounced(""); } else onClose();
    } else if (e.key === "Tab") {
      e.preventDefault(); // bay focus trong bang lenh: chon bang ↑↓, o nhap luon giu focus
    }
  }

  const pending = query !== debounced;
  const suggestions = builtins.filter((c) => c.group === "Ứng dụng").slice(0, 4);

  // Nhom theo group, giu thu tu
  let lastGroup = null;

  return (
    <MotionConfig reducedMotion="user">
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[80] flex items-start justify-center px-3 pt-[12vh]">
          <motion.div
            variants={overlayVariants}
            initial="hidden"
            animate="show"
            exit="exit"
            onClick={onClose}
            aria-hidden="true"
            className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
          />
          <motion.div
            ref={panelRef}
            role="dialog" data-touch-scope=""
            aria-modal="true"
            aria-label="Bảng lệnh nhanh"
            initial={{ opacity: 0, y: -14, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: { default: snappySpring, opacity: { duration: 0.16 } } }}
            exit={{ opacity: 0, y: -8, scale: 0.98, transition: { type: "tween", duration: 0.15, ease: [0.4, 0, 0.2, 1] } }}
            className={[
              // Spotlight kieu macOS Liquid Glass: kinh day, sang mep tren, vien khuc xa
              "relative w-full max-w-[640px] overflow-hidden rounded-window border border-[rgb(var(--lg-fill)/0.14)]",
              "bg-gradient-to-b from-ink-700/80 to-ink-900/90 backdrop-blur-2xl backdrop-saturate-[1.8]",
              "shadow-[var(--lg-inset),0_40px_100px_-20px_rgb(var(--shade)/0.95)]",
            ].join(" ")}
          >
            <div aria-hidden="true" className="glass-rim" />
            <div aria-hidden="true" className="glass-edge" />
            <div className="relative flex items-center gap-3 border-b border-white/[0.07] px-4 transition-colors focus-within:border-[var(--ring)]">
              <Search className={`size-4 shrink-0 transition-colors ${pending ? "text-accent-300" : "text-stone-500"}`} strokeWidth={1.75} aria-hidden="true" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder="Tìm workflow, lệnh, ứng dụng… hoặc dán URL / biểu thức"
                aria-label="Tìm lệnh, ứng dụng, giao diện hoặc dán URL / biểu thức"
                spellCheck={false}
                autoComplete="off"
                role="combobox"
                aria-expanded="true"
                aria-controls="palette-list"
                aria-activedescendant={items[active] ? `cmd-${active}` : undefined}
                aria-autocomplete="list"
                aria-describedby="palette-hint"
                className="h-14 w-full bg-transparent text-base text-stone-100 outline-none placeholder:text-stone-500"
              />
              <kbd className="hidden shrink-0 rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-xs text-stone-500 sm:block">ESC</kbd>
            </div>

            <ul ref={listRef} id="palette-list" role="listbox" className="relative max-h-[min(60vh,440px)] overflow-y-auto p-2">
              {items.noMatch && !pending && (
                <li className="px-3 py-8 text-center" role="presentation">
                  <p className="font-display text-lg text-stone-200">Không lời sấm nào khớp “{debounced.trim()}”</p>
                  <p className="mt-1 text-sm text-stone-400">Thử gõ không dấu, ngắn hơn – hoặc mở nhanh:</p>
                  <span className="mt-3 flex flex-wrap justify-center gap-2">
                    {suggestions.map((c) => (
                      <button key={c.id} type="button" onClick={() => { remember(c.id); onClose(); c.run(); }}
                        className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-stone-200 transition-colors hover:border-accent-400/40 hover:text-accent-100">
                        <c.icon className={`size-3.5 ${c.tone || ""}`} aria-hidden="true" /> {c.title.replace(/^Mở /, "")}
                      </button>
                    ))}
                  </span>
                </li>
              )}
              {items.map((cmd, i) => {
                const header = cmd.group !== lastGroup ? cmd.group : null;
                lastGroup = cmd.group;
                const Icon = cmd.icon;
                const isActive = i === active;
                const isArmed = armed === cmd.id;
                return (
                  <li key={`${cmd._recent ? "r:" : ""}${cmd.id}`} role="presentation">
                    {header && (
                      <p className="px-3 pb-1 pt-3 font-mono text-xs uppercase tracking-[0.25em] text-stone-500 first:pt-1">{header}</p>
                    )}
                    <button
                      type="button"
                      id={`cmd-${i}`}
                      role="option"
                      aria-selected={isActive}
                      aria-disabled={cmd.disabled || undefined}
                      data-index={i}
                      onMouseMove={() => i !== active && setActive(i)}
                      onClick={() => choose(i)}
                      className={[
                        "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors",
                        isActive ? "bg-white/[0.07] shadow-[inset_0_1px_0_color-mix(in_srgb,var(--color-white)_6%,transparent)]" : "",
                        cmd.disabled ? "opacity-40" : "",
                      ].join(" ")}
                    >
                      <span className={`grid size-8 shrink-0 place-items-center rounded-lg border border-white/[0.08] bg-white/[0.03] ${cmd.tone || "text-stone-300"}`}>
                        {Icon && <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={`block truncate text-sm ${isArmed ? "text-accent-300" : "text-stone-100"}`}><Highlight text={cmd.title} ranges={cmd._hl?.title} /></span>
                        <AnimatePresence mode="wait" initial={false}>
                          <motion.span
                            key={isArmed ? "armed" : "sub"}
                            variants={fadeVariants}
                            initial="hidden"
                            animate="show"
                            exit="exit"
                            className={`block truncate text-xs ${isArmed ? "text-accent-300/90" : "text-stone-500"}`}
                          >
                            {isArmed ? "Nhấn Enter / bấm lần nữa để xác nhận" : cmd.subtitle ? <Highlight text={cmd.subtitle} ranges={cmd._hl?.subtitle} /> : " "}
                          </motion.span>
                        </AnimatePresence>
                      </span>
                      {isActive && <CornerDownLeft className="size-3.5 shrink-0 text-stone-500" strokeWidth={2} aria-hidden="true" />}
                    </button>
                  </li>
                );
              })}
            </ul>

            <div className="relative flex items-center justify-between gap-3 border-t border-white/[0.06] px-4 py-2 font-mono text-xs text-stone-500">
              <span id="palette-hint">↑↓ chọn · Enter chạy · Esc xóa / đóng</span>
              <span>Ctrl / ⌘ + K</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
    </MotionConfig>
  );
}
