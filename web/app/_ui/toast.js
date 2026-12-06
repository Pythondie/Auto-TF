// Kho toast toan cuc (khong can Provider): goi toast(...) tu bat ky dau (ca ngoai React).
//   toast("Da luu") · toast.success / .error / .warn / .info(title, { description, action: { label, onClick }, duration })
// <Toaster /> (layout) dang ky qua useSyncExternalStore.
let items = [];
let seq = 0;
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export const getSnapshot = () => items;
const SERVER_ITEMS = Object.freeze([]); // tham chieu co dinh: useSyncExternalStore doi chieu bang ===
export const getServerSnapshot = () => SERVER_ITEMS;

export function dismiss(id) {
  items = items.map((t) => (t.id === id ? { ...t, leaving: true } : t));
  emit();
  setTimeout(() => { items = items.filter((t) => t.id !== id); emit(); }, 200);
}

function push(tone, title, opts = {}) {
  const id = ++seq;
  const duration = opts.duration ?? (tone === "error" ? 7000 : 4500);
  items = [...items.slice(-3), { id, tone, title, description: opts.description, action: opts.action, duration }];
  emit();
  return id;
}

export function toast(title, opts) { return push(opts?.tone || "info", title, opts); }
toast.info = (title, opts) => push("info", title, opts);
toast.success = (title, opts) => push("success", title, opts);
toast.warn = (title, opts) => push("warn", title, opts);
toast.error = (title, opts) => push("error", title, opts);
toast.dismiss = dismiss;
