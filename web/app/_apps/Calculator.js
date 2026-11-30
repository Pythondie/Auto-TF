"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Calculator as CalcIcon, Copy, Delete, History, Trash2 } from "lucide-react";
import { BASES, CalcError, evaluate, formatIn, toInput } from "../_lib/calc";
import { useStoredState } from "../_lib/storage";
import { clearTable, putItem, removeItem, useTable } from "../_lib/vault";
import { fadeVariants } from "../_components/motion";
import { EmptyState } from "../_ui/States";
import Tooltip from "../_ui/Tooltip";

const MODES = Object.keys(BASES);
const OPS = { "÷": "÷", "×": "×", "−": "-", "+": "+" };

// Ban phim theo che do. { k: nhan, v: chen, kind, span }
const DEC_KEYS = [
  [{ k: "angle", kind: "fn" }, { k: "π", kind: "fn" }, { k: "e", kind: "fn" }, { k: "xʸ", v: "^", kind: "fn" }, { k: "⌫", kind: "del" }],
  [{ k: "sin", v: "sin(", kind: "fn" }, { k: "cos", v: "cos(", kind: "fn" }, { k: "tan", v: "tan(", kind: "fn" }, { k: "ln", v: "ln(", kind: "fn" }, { k: "log", v: "log(", kind: "fn" }],
  [{ k: "AC", kind: "clear" }, { k: "(", kind: "fn" }, { k: ")", kind: "fn" }, { k: "%", kind: "fn" }, { k: "÷", kind: "op" }],
  [{ k: "√", v: "√(", kind: "fn" }, { k: "7" }, { k: "8" }, { k: "9" }, { k: "×", kind: "op" }],
  [{ k: "n!", v: "!", kind: "fn" }, { k: "4" }, { k: "5" }, { k: "6" }, { k: "−", kind: "op" }],
  [{ k: "ans", kind: "fn" }, { k: "1" }, { k: "2" }, { k: "3" }, { k: "+", kind: "op" }],
  [{ k: "mod", v: " mod ", kind: "fn" }, { k: "0" }, { k: "." }, { k: "=", kind: "eq", span: 2 }],
];
const INT_KEYS = [
  [{ k: "AND", v: " AND ", kind: "fn" }, { k: "OR", v: " OR ", kind: "fn" }, { k: "XOR", v: " XOR ", kind: "fn" }, { k: "NOT", v: "NOT ", kind: "fn" }, { k: "⌫", kind: "del" }],
  [{ k: "<<", v: " << ", kind: "fn" }, { k: ">>", v: " >> ", kind: "fn" }, { k: "mod", v: " mod ", kind: "fn" }, { k: "(", kind: "fn" }, { k: ")", kind: "fn" }],
  [{ k: "AC", kind: "clear" }, { k: "A", hex: true }, { k: "B", hex: true }, { k: "C", hex: true }, { k: "÷", kind: "op" }],
  [{ k: "D", hex: true }, { k: "7", dec: true }, { k: "8", dec: true }, { k: "9", dec: true }, { k: "×", kind: "op" }],
  [{ k: "E", hex: true }, { k: "4", dec: true }, { k: "5", dec: true }, { k: "6", dec: true }, { k: "−", kind: "op" }],
  [{ k: "F", hex: true }, { k: "1" }, { k: "2", dec: true }, { k: "3", dec: true }, { k: "+", kind: "op" }],
  [{ k: "ans", kind: "fn" }, { k: "0" }, { k: "=", kind: "eq", span: 3 }],
];

function Key({ k, kind, span, disabled, onPress, label }) {
  const tone = {
    op: "text-accent-300 bg-accent-400/[0.08] border-accent-400/20 hover:bg-accent-400/[0.16]",
    eq: "text-rose-50 border-t border-rose-100/25 bg-gradient-to-b from-blood-600 via-blood-700 to-blood-900 shadow-[0_0_18px_-6px_color-mix(in_srgb,var(--color-blood-600)_80%,transparent),inset_0_1px_0_color-mix(in_srgb,var(--color-white)_20%,transparent)]",
    clear: "text-red-300 bg-blood-500/[0.08] border-blood-500/25 hover:bg-blood-500/[0.16]",
    del: "text-stone-300 bg-white/[0.04] border-white/[0.08] hover:bg-white/[0.08]",
    fn: "text-stone-300 bg-white/[0.035] border-white/[0.06] hover:bg-white/[0.08]",
  }[kind] || "text-stone-100 bg-white/[0.06] border-white/[0.08] hover:bg-white/[0.11]";
  return (
    <motion.button
      type="button"
      whileTap={disabled ? undefined : { scale: 0.92 }}
      transition={{ type: "tween", duration: 0.15, ease: [0.4, 0, 0.2, 1] }}
      onClick={onPress}
      disabled={disabled}
      aria-label={label}
      className={[
        "grid h-full min-h-10 select-none place-items-center rounded-xl border font-mono text-base",
        "transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-25",
        span === 2 ? "col-span-2" : span === 3 ? "col-span-3" : "",
        tone,
      ].join(" ")}
    >
      {kind === "del" ? <Delete className="size-4" strokeWidth={1.75} aria-hidden="true" /> : k}
    </motion.button>
  );
}

export default function Calculator({ payload }) {
  const [mode, setMode] = useStoredState("calc.mode", "DEC");
  const [angle, setAngle] = useStoredState("calc.angle", "deg");
  // Lich su phep tinh: kho tool_history (Turso + cache localStorage), ghi khi bam "="
  const historyRows = useTable("tool_history");
  const history = useMemo(() => historyRows
    .filter((r) => r.tool === "calc")
    .slice(0, 50)
    .map((r) => ({ id: r.id, expr: r.input, out: r.output, mode: r.meta?.mode || "DEC", at: r.created_at })), [historyRows]);
  const [expr, setExpr] = useState("");
  const [ans, setAns] = useState(undefined);
  const [error, setError] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [copied, setCopied] = useState("");
  const inputRef = useRef(null);

  // Mo tu Command Palette voi bieu thuc san
  useEffect(() => {
    if (payload?.expr) {
      setMode("DEC");
      setExpr(payload.expr);
    }
  }, [payload?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  const preview = useMemo(() => {
    if (!expr.trim()) return null;
    try {
      return evaluate(expr, { mode, angle, ans });
    } catch {
      return null;
    }
  }, [expr, mode, angle, ans]);

  function focusInput(pos) {
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      if (pos !== undefined) el.setSelectionRange(pos, pos);
    });
  }

  function insert(text) {
    setError("");
    const el = inputRef.current;
    const start = el?.selectionStart ?? expr.length;
    const end = el?.selectionEnd ?? expr.length;
    setExpr(expr.slice(0, start) + text + expr.slice(end));
    focusInput(start + text.length);
  }

  function backspace() {
    const el = inputRef.current;
    const start = el?.selectionStart ?? expr.length;
    const end = el?.selectionEnd ?? expr.length;
    if (start !== end) {
      setExpr(expr.slice(0, start) + expr.slice(end));
      focusInput(start);
    } else if (start > 0) {
      setExpr(expr.slice(0, start - 1) + expr.slice(start));
      focusInput(start - 1);
    }
  }

  function equals() {
    if (!expr.trim()) return;
    try {
      const v = evaluate(expr, { mode, angle, ans });
      const out = formatIn(v, mode);
      const input = expr.trim().slice(0, 500);
      for (const old of history) if (old.expr === input && old.mode === mode) removeItem("tool_history", old.id);
      putItem("tool_history", { tool: "calc", input, output: String(out).slice(0, 2000), meta: { mode, angle } });
      setAns(v);
      setExpr(toInput(v, mode) ?? out);
      setError("");
      focusInput(String(toInput(v, mode) ?? out).length);
    } catch (err) {
      setError(err instanceof CalcError ? err.message : "Biểu thức không hợp lệ");
    }
  }

  function switchMode(next) {
    if (next === mode) return;
    setError("");
    if (expr.trim()) {
      try {
        let v = evaluate(expr, { mode, angle, ans });
        if (next !== "DEC" && typeof v === "number" && !Number.isInteger(v)) {
          v = Math.trunc(v);
          setError("Đã bỏ phần thập phân khi đổi sang hệ nguyên");
        }
        setExpr(toInput(v, next) ?? "");
      } catch {
        setExpr("");
      }
    }
    if (ans !== undefined && next !== "DEC" && typeof ans === "number") setAns(BigInt(Math.trunc(ans)));
    if (ans !== undefined && next === "DEC" && typeof ans === "bigint") setAns(Number(ans));
    setMode(next);
    focusInput();
  }

  function press(key) {
    if (key.k === "angle") return setAngle(angle === "deg" ? "rad" : "deg");
    if (key.kind === "clear") { setExpr(""); setError(""); return focusInput(0); }
    if (key.kind === "del") return backspace();
    if (key.kind === "eq") return equals();
    if (key.kind === "op") return insert(mode === "DEC" ? OPS[key.k] : ` ${OPS[key.k]} `);
    return insert(key.v ?? key.k);
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text.replace(/\s/g, ""));
      setCopied(text);
      setTimeout(() => setCopied(""), 1200);
    } catch { /* bi chan */ }
  }

  const keys = mode === "DEC" ? DEC_KEYS : INT_KEYS;
  const conversions = preview !== null && preview !== undefined
    ? MODES.map((m) => [m, formatIn(preview, m)]).filter(([, v]) => v !== null)
    : [];

  return (
    <div className="flex h-full flex-col gap-3 p-3">
      {/* He co so */}
      <div className="flex items-center gap-2">
        <div role="radiogroup" aria-label="Hệ cơ số" className="inline-flex flex-1 rounded-full border border-white/[0.07] bg-black/30 p-0.5">
          {MODES.map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => switchMode(m)}
              className={[
                "flex-1 rounded-full px-2 py-1 font-mono text-xs transition-colors",
                mode === m ? "bg-white/[0.1] text-stone-100 shadow-[inset_0_1px_0_color-mix(in_srgb,var(--color-white)_15%,transparent)]" : "text-stone-500 hover:text-stone-200",
              ].join(" ")}
            >
              {m}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setShowHistory((s) => !s)}
          aria-pressed={showHistory}
          aria-label="Lịch sử tính"
          className={`grid size-8 place-items-center rounded-full border transition-colors ${showHistory ? "border-accent-400/40 text-accent-300" : "border-white/[0.08] text-stone-400 hover:text-stone-100"}`}
        >
          <History className="size-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      {/* Man hinh */}
      <div className="rounded-2xl border border-white/[0.07] bg-black/40 p-3 shadow-[inset_0_2px_10px_rgb(var(--shade)/0.6)]">
        <div className="flex items-center justify-between font-mono text-xs uppercase tracking-widest text-stone-500">
          <span>{mode}{mode === "DEC" ? ` · ${angle}` : " · số nguyên"}</span>
          {ans !== undefined && <span>ans = {formatIn(ans, mode) ?? String(ans)}</span>}
        </div>
        <label className="sr-only" htmlFor="calc-input">Biểu thức</label>
        <input
          id="calc-input"
          ref={inputRef}
          value={expr}
          onChange={(e) => { setExpr(e.target.value); setError(""); }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === "=") { e.preventDefault(); equals(); }
            if (e.key === "Escape") { e.preventDefault(); setExpr(""); setError(""); }
          }}
          inputMode="decimal"
          autoComplete="off"
          spellCheck={false}
          placeholder="0"
          className="mt-1 w-full bg-transparent text-right font-mono text-2xl text-stone-100 outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] placeholder:text-stone-500"
        />
        <div className="mt-1 flex min-h-5 items-center justify-end gap-2 text-right font-mono text-sm">
          {error ? (
            <span className="text-red-400">{error}</span>
          ) : preview !== null && expr.trim() && toInput(preview, mode) !== expr.trim() ? (
            <span className="text-stone-400">= {formatIn(preview, mode) ?? String(preview)}</span>
          ) : null}
        </div>
      </div>

      {/* Doi he co so */}
      {conversions.length > 1 && (
        <div className="grid gap-1 rounded-xl border border-white/[0.05] bg-white/[0.02] p-2 font-mono text-xs">
          {conversions.map(([m, v]) => (
            <Tooltip key={m} label="Bấm để sao chép" className="grid">
              <button
                type="button"
                onClick={() => copy(v)}
                className="flex items-center gap-2 rounded-md px-1.5 py-0.5 text-left transition-colors hover:bg-white/[0.05]"
              >
                <span className={`w-8 shrink-0 ${m === mode ? "text-accent-300" : "text-stone-500"}`}>{m}</span>
                <span className="min-w-0 flex-1 truncate text-stone-300">{v}</span>
                {copied === v ? <span className="text-emerald-400">đã chép</span> : <Copy className="size-3 shrink-0 text-stone-500" aria-hidden="true" />}
              </button>
            </Tooltip>
          ))}
        </div>
      )}

      {/* Ban phim / lich su */}
      <div className="relative min-h-0 flex-1">
        <AnimatePresence mode="wait" initial={false}>
          {showHistory ? (
            <motion.div key="history" variants={fadeVariants} initial="hidden" animate="show" exit="exit" className="flex h-full flex-col">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs text-stone-500">{history.length} phép tính gần nhất</p>
                {history.length > 0 && (
                  <button type="button" onClick={() => clearTable("tool_history", (r) => r.tool === "calc")} className="inline-flex items-center gap-1 text-xs text-stone-500 hover:text-red-400">
                    <Trash2 className="size-3" aria-hidden="true" /> Xóa
                  </button>
                )}
              </div>
              <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
                {history.length === 0 && <li><EmptyState compact icon={CalcIcon} title="Sổ phép tính còn trắng" description="Gõ một biểu thức rồi nhấn Enter – kết quả sẽ được ghi lại ở đây." /></li>}
                {history.map((h) => (
                  <li key={h.id}>
                    <button
                      type="button"
                      onClick={() => { if (h.mode !== mode) setMode(h.mode); setExpr(h.expr); setShowHistory(false); focusInput(h.expr.length); }}
                      className="w-full rounded-lg border border-transparent px-2 py-1.5 text-right font-mono transition-colors hover:border-white/[0.06] hover:bg-white/[0.03]"
                    >
                      <span className="block truncate text-xs text-stone-500">
                        <span className="float-left text-xs text-stone-500">{h.mode}</span>{h.expr}
                      </span>
                      <span className="block truncate text-sm text-stone-200">= {h.out}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </motion.div>
          ) : (
            <motion.div
              key={`keys-${mode}`}
              variants={fadeVariants}
              initial="hidden"
              animate="show"
              exit="exit"
              className="grid h-full grid-cols-5 grid-rows-7 gap-1.5"
            >
              {keys.flat().map((key) => (
                <Key
                  key={key.k}
                  {...key}
                  k={key.k === "angle" ? angle.toUpperCase() : key.k}
                  label={key.k === "angle" ? `Đơn vị góc: ${angle}` : key.kind === "del" ? "Xóa lùi" : undefined}
                  disabled={(key.hex && mode !== "HEX") || (key.dec && mode === "BIN")}
                  onPress={() => press(key)}
                />
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
