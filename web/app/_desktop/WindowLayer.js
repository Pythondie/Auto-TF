"use client";

// Lop cua so ung dung (tai rieng, xem layers.js): AnimatePresence + AppWindow cho moi ung dung dang mo.
import { useCallback } from "react";
import { AnimatePresence, MotionConfig } from "framer-motion";
import { findApp, setAppFallback } from "../_apps/registry";
import AppFallback from "./AppFallback";
import AppWindow from "./AppWindow";
import AppErrorBoundary from "./AppErrorBoundary";
import { useE2ECrash } from "../_lib/e2e";

// Moc kiem thu ?__crash=app:<id> (chi ban E2E)
function CrashProbe({ scope }) {
  useE2ECrash(scope);
  return null;
}

// Boc ung dung: callback bao tab on dinh theo tung ung dung (khong tao ham moi moi lan ve -> effect bao tab trong
// ung dung khong chay lai vo ich)
function AppHost({ App, appId, setAppTab, ...props }) {
  const onTab = useCallback((t) => setAppTab?.(appId, t), [appId, setAppTab]);
  return <App {...props} onTab={onTab} />;
}

setAppFallback(AppFallback); // ung dung chi render ben trong lop nay -> fallback luon san sang khi can

export default function WindowLayer({ windows, topApp, compact, constraintsRef, focusApp, closeApp, minimizeApp, toggleMaximize, toggleMini, patch, setAppTab }) {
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
              <AppErrorBoundary appId={w.app} title={app.title} onClose={() => closeApp(w.app)}>
                {process.env.NEXT_PUBLIC_E2E === "1" && <CrashProbe scope={`app:${w.app}`} />}
                <AppHost App={App} appId={w.app} setAppTab={setAppTab} payload={w.payload} active={active} mini={w.mini && !compact} onMini={() => toggleMini(w.app)} />
              </AppErrorBoundary>
            </AppWindow>
          );
        })}
      </AnimatePresence>
    </MotionConfig>
  );
}
