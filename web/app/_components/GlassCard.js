"use client";

import { useRef } from "react";
import { motion, useMotionValueEvent, useReducedMotion, useSpring } from "framer-motion";
import { ArrowUpRight, Clock } from "lucide-react";
import { cardVariants, iconVariants, nudgeVariants, pointerSpring } from "./motion";

// Do tre xuat hien lan luot (static class de Tailwind sinh CSS)
const RISE_DELAY = ["[animation-delay:120ms]", "[animation-delay:220ms]", "[animation-delay:320ms]", "[animation-delay:420ms]"];
const FLOAT_DELAY = ["[animation-delay:0s]", "[animation-delay:-1.5s]", "[animation-delay:-3s]", "[animation-delay:-4.5s]"];

/**
 * The "Liquid Glass" nhieu lop:
 *   1. Ban kinh: bg-white/[0.03] + backdrop-blur-[40px] + saturate, vien white/[0.08]
 *   2. Do day: bong ngoai + highlight trong (tren) + vien toi trong (duoi)
 *   3. Gradient mau ben trong troi theo chuot (parallax), qua spring -> chuyen dong nhu chat long
 *   4. Diem phan chieu (specular) chay theo chuot + vien khuc xa xoay goc theo chuot
 *   5. Nghieng 3D nhe theo chuot; Framer Motion phong the (scale 1.02) khi hover
 *
 * Vi tri chuot -> 2 spring -> CSS variable (--px, --py) ghi qua CSSOM (an toan voi CSP nonce).
 */
export default function GlassCard({ automation, accent, icon: Icon, index = 0, children }) {
  const tiltRef = useRef(null);
  const reduce = useReducedMotion();
  const px = useSpring(0, pointerSpring);
  const py = useSpring(0, pointerSpring);

  useMotionValueEvent(px, "change", (v) => tiltRef.current?.style.setProperty("--px", v.toFixed(4)));
  useMotionValueEvent(py, "change", (v) => tiltRef.current?.style.setProperty("--py", v.toFixed(4)));

  function onPointerMove(e) {
    if (reduce || e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    px.set((e.clientX - r.left) / r.width - 0.5);
    py.set((e.clientY - r.top) / r.height - 0.5);
  }

  function onPointerLeave() {
    px.set(0);
    py.set(0);
  }

  return (
    <li ref={tiltRef} className={`liquid-tilt list-none ${accent.vars}`}>
      <motion.article
        variants={cardVariants}
        whileHover="hover"
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        className={[
          "group relative isolate flex h-full min-h-[264px] flex-col overflow-hidden rounded-[28px]",
          // Ban kinh
          "border border-white/[0.08] bg-white/[0.03] backdrop-blur-[40px] backdrop-saturate-[1.8]",
          // Do day kinh: bong ngoai + highlight trong tren + vien toi trong duoi
          "shadow-[0_20px_40px_-10px_rgba(0,0,0,0.7),inset_0_1px_1px_rgba(255,255,255,0.15),inset_0_-1px_1px_rgba(0,0,0,0.5)]",
          // Hover: vien sang len + quang mau accent
          "transition-[border-color,box-shadow] duration-500 ease-liquid hover:border-white/20",
          "hover:shadow-[0_32px_64px_-14px_rgba(0,0,0,0.85),0_0_48px_-10px_rgb(var(--accent)/0.5),inset_0_1px_1px_rgba(255,255,255,0.25),inset_0_-1px_1px_rgba(0,0,0,0.5)]",
          // Xuat hien
          "motion-safe:animate-rise",
          RISE_DELAY[index % RISE_DELAY.length],
        ].join(" ")}
      >
        {/* ---- Cac lop kinh ---- */}
        <div aria-hidden="true" className="liquid-parallax opacity-70 transition-opacity duration-700 group-hover:opacity-100" />
        <div aria-hidden="true" className="liquid-sheen" />
        <div aria-hidden="true" className="liquid-specular opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
        <div aria-hidden="true" className="liquid-rim opacity-70 transition-opacity duration-500 group-hover:opacity-100" />
        <div aria-hidden="true" className="liquid-edge" />

        {/* ---- Noi dung ---- */}
        <div className="relative z-10 flex flex-1 flex-col p-6 sm:p-7">
          <div className="flex items-start justify-between gap-4">
            {/* Icon: gio nuoc mau long trong bong kinh, lo lung (float) */}
            <div className={`motion-safe:animate-float ${FLOAT_DELAY[index % FLOAT_DELAY.length]}`}>
              <motion.div
                variants={iconVariants}
                className={[
                  "relative grid size-14 place-items-center rounded-[18px] bg-gradient-to-br",
                  accent.icon,
                  "shadow-[0_10px_28px_-6px_rgb(var(--accent)/0.75),inset_0_1px_1px_rgba(255,255,255,0.55),inset_0_-2px_6px_rgba(0,0,0,0.25)]",
                ].join(" ")}
              >
                <span aria-hidden="true" className="absolute inset-x-1.5 top-1 h-1/2 rounded-[14px] bg-gradient-to-b from-white/45 to-white/0" />
                <Icon className="relative size-6 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]" strokeWidth={1.75} aria-hidden="true" />
              </motion.div>
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] font-medium text-white/60 backdrop-blur-md shadow-[inset_0_1px_1px_rgba(255,255,255,0.08)]">
              <Clock className="size-3" strokeWidth={2} aria-hidden="true" />
              {automation.schedule}
            </span>
          </div>

          <h3 className="mt-6 flex items-center gap-1.5 text-xl font-medium tracking-[-0.02em] text-white/95">
            {automation.name}
            <motion.span variants={nudgeVariants} className="text-white/35 transition-colors duration-300 group-hover:text-white/90">
              <ArrowUpRight className="size-4" strokeWidth={1.75} aria-hidden="true" />
            </motion.span>
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-white/50">{automation.description}</p>

          <code className="mt-4 w-fit rounded-lg border border-white/[0.06] bg-black/20 px-2 py-1 font-mono text-[11px] text-white/45">
            {automation.source}
          </code>

          <div className="mt-auto pt-5">{children}</div>
        </div>
      </motion.article>
    </li>
  );
}
