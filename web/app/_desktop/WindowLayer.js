"use client";

// Lop cua so ung dung (tai rieng, xem layers.js): AnimatePresence + AppWindow cho moi ung dung dang mo.
import { AnimatePresence, MotionConfig } from "framer-motion";
import { findApp, setAppFallback } from "../_apps/registry";
import AppFallback from "./AppFallback";
import AppWindow from "./AppWindow";

setAppFallback(AppFallback); // ung dung chi render ben trong lop nay -> fallback luon san sang khi can

export default function WindowLayer({ windows, topApp, compact, constraintsRef, focusApp, closeApp, minimizeApp, toggleMaximize, toggleMini, patch }) {
  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {windows.map((w) => {
          const app = findApp(w.app);
          const App = app.component;
          const active = topApp === w.app;
          return (
            <AppWindow
              key={w.app}
              win={w}
              app={app}
              active={active}
              compact={compact}
              constraintsRef={constraintsRef}
              onFocus={() => focusApp(w.app)}
              onClose={() => closeApp(w.app)}
              onMinimize={() => minimizeApp(w.app)}
              onMaximize={() => toggleMaximize(w.app)}
              onMini={() => toggleMini(w.app)}
              onMove={(pos) => patch(w.app, () => pos)}
            >
              <App payload={w.payload} active={active} mini={w.mini && !compact} onMini={() => toggleMini(w.app)} />
            </AppWindow>
          );
        })}
      </AnimatePresence>
    </MotionConfig>
  );
}
