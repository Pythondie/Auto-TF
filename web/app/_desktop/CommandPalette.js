"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Calculator, Clapperboard, CornerDownLeft, Globe, Search, Smartphone } from "lucide-react";
import { APPS } from "../_apps/registry";
import { evaluate, formatDec } from "../_lib/calc";
import { looksLikeUrl, normalizeUrl, parseMedia } from "../_lib/media";
import { fadeVariants, overlayVariants, snappySpring } from "../_components/motion";

const fold = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();

function score(cmd, q) {
  if (!q) return 1;
  const title = fold(cmd.title);
  const hay = `${title} ${fold(cmd.subtitle || "")} ${fold(cmd.keywords || "")} ${fold(cmd.group)}`;
  const words = q.split(/\s+/).filter(Boolean);
  if (!words.every((w) => hay.includes(w))) return 0;
  return title.startsWith(q) ? 3 : title.includes(q) ? 2 : 1;
}

/**
 * Bang lenh nhanh (Ctrl/⌘ + K): tim workflow, chay / huy run, mo ung dung, mo URL,
 * phat video, tinh nhanh bieu thuc. Lenh nguy hiem (chay / huy / tat) can Enter 2 lan.
 */
export default function CommandPalette({ open, onClose, commands, openApp }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [armed, setArmed] = useState(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActive(0);
    setArmed(null);
    const t = setTimeout(() => inputRef.current?.focus(), 30);
    return () => clearTimeout(t);
  }, [open]);

  const items = useMemo(() => {
    const raw = query.trim();
    const q = fold(raw);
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

    const appCmds = APPS.map((a) => ({
      id: `app:${a.id}`, group: "Ứng dụng", icon: a.icon, title: `Mở ${a.title}`, keywords: a.keywords,
      run: () => openApp(a.id),
    }));

    const ranked = [...commands, ...appCmds]
      .map((c) => ({ c, s: score(c, q) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .map((x) => x.c);
    return [...dynamic, ...ranked.slice(0, 40), ...fallback];
  }, [query, commands, openApp]);

  useEffect(() => { setActive(0); setArmed(null); }, [query]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function choose(index) {
    const cmd = items[index];
    if (!cmd || cmd.disabled) return;
    if (cmd.confirm && armed !== cmd.id) {
      setArmed(cmd.id);
      setActive(index);
      return;
    }
    onClose();
    cmd.run();
  }

  function onKeyDown(e) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(items.length - 1, i + 1));
      setArmed(null);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
      setArmed(null);
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(active);
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  }

  // Nhom theo group, giu thu tu
  let lastGroup = null;

  return (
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
            role="dialog"
            aria-modal="true"
            aria-label="Bảng lệnh nhanh"
            initial={{ opacity: 0, y: -12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: snappySpring }}
            exit={{ opacity: 0, y: -8, scale: 0.98, transition: { duration: 0.15 } }}
            className={[
              "relative w-full max-w-[640px] overflow-hidden rounded-[22px] border border-white/[0.12]",
              "bg-gradient-to-b from-ink-700/90 to-ink-900/95 backdrop-blur-2xl backdrop-saturate-150",
              "shadow-[0_40px_100px_-20px_rgb(var(--shade)/0.95),inset_0_1px_0_color-mix(in_srgb,var(--color-white)_10%,transparent)]",
            ].join(" ")}
          >
            <div aria-hidden="true" className="glass-edge" />
            <div className="relative flex items-center gap-3 border-b border-white/[0.07] px-4">
              <Search className="size-4 shrink-0 text-stone-500" strokeWidth={1.75} aria-hidden="true" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder="Tìm workflow, lệnh, ứng dụng… hoặc dán URL / biểu thức"
                spellCheck={false}
                autoComplete="off"
                role="combobox"
                aria-expanded="true"
                aria-controls="palette-list"
                aria-activedescendant={items[active] ? `cmd-${active}` : undefined}
                className="h-14 w-full bg-transparent text-[15px] text-stone-100 outline-none placeholder:text-stone-500"
              />
              <kbd className="hidden shrink-0 rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-stone-500 sm:block">ESC</kbd>
            </div>

            <ul ref={listRef} id="palette-list" role="listbox" className="relative max-h-[min(60vh,440px)] overflow-y-auto p-2">
              {items.length === 0 && (
                <li className="px-3 py-10 text-center text-sm text-stone-500">Không tìm thấy lệnh phù hợp</li>
              )}
              {items.map((cmd, i) => {
                const header = cmd.group !== lastGroup ? cmd.group : null;
                lastGroup = cmd.group;
                const Icon = cmd.icon;
                const isActive = i === active;
                const isArmed = armed === cmd.id;
                return (
                  <li key={cmd.id} role="presentation">
                    {header && (
                      <p className="px-3 pb-1 pt-3 font-mono text-[10px] uppercase tracking-[0.25em] text-stone-500 first:pt-1">{header}</p>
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
                        <span className={`block truncate text-sm ${isArmed ? "text-accent-300" : "text-stone-100"}`}>{cmd.title}</span>
                        <AnimatePresence mode="wait" initial={false}>
                          <motion.span
                            key={isArmed ? "armed" : "sub"}
                            variants={fadeVariants}
                            initial="hidden"
                            animate="show"
                            exit="exit"
                            className={`block truncate text-xs ${isArmed ? "text-accent-300/90" : "text-stone-500"}`}
                          >
                            {isArmed ? "Nhấn Enter / bấm lần nữa để xác nhận" : cmd.subtitle || " "}
                          </motion.span>
                        </AnimatePresence>
                      </span>
                      {isActive && <CornerDownLeft className="size-3.5 shrink-0 text-stone-500" strokeWidth={2} aria-hidden="true" />}
                    </button>
                  </li>
                );
              })}
            </ul>

            <div className="relative flex items-center justify-between gap-3 border-t border-white/[0.06] px-4 py-2 font-mono text-[10px] text-stone-500">
              <span>↑↓ chọn · Enter chạy · Esc đóng</span>
              <span>Ctrl / ⌘ + K</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
