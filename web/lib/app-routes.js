// Duong dan dep cho ung dung tren Sanh (P0-3) - ham thuan, dung chung server (trang /gia-vang...) va client (Desktop
// dong bo URL / Back). Mo ung dung -> URL doi sang /gia-vang, /ngay-tot...; ung dung / tab chua co duong dan rieng
// -> /?app=<id>&tab=<tab> (dinh dang cu, van chia se duoc). Dong het cua so -> ve duong dan goc cua trang.

/** @typedef {{ path: string, app: string, tab?: string }} AppRoute */

/** Thu tu quan trong: muc co tab dung truoc muc chi co app (routeFor lay muc khop dau tien). */
export const APP_ROUTES = Object.freeze([
  { path: "/gia-vang", app: "tienich", tab: "vang" },
  { path: "/ty-gia", app: "tienich", tab: "tygia" },
  { path: "/ngay-tot", app: "huyenhoc", tab: "ngaytot" },
  { path: "/que-sang", app: "huyenhoc", tab: "quesang" },
  { path: "/tarot", app: "huyenhoc", tab: "tarot" },
  { path: "/ai-viet", app: "aiwrite" },
  { path: "/ghi-chu", app: "notes" },
  { path: "/rap-phim", app: "cinema" },
].map((r) => Object.freeze(r)));

const TAB_RE = /^[a-z]{2,12}$/;
const APP_RE = /^[a-z]{2,16}$/;

/** Duong dan dep cua 1 route theo path, hoac undefined. */
export const routeByPath = (path) => APP_ROUTES.find((r) => r.path === path);

/**
 * URL (pathname + search) cho cua so `app` dang o `tab`.
 * - Co route khop app + tab -> path (vd /gia-vang).
 * - Route chi co app (khong tab) -> path, kem ?tab= neu co tab (vd /ai-viet?tab=dich).
 * - Con lai -> /?app=<app>[&tab=<tab>].
 */
export function routeFor(app, tab) {
  if (typeof app !== "string" || !APP_RE.test(app)) return "/";
  const t = typeof tab === "string" && TAB_RE.test(tab) ? tab : undefined;
  const exact = t && APP_ROUTES.find((r) => r.app === app && r.tab === t);
  if (exact) return exact.path;
  const bare = APP_ROUTES.find((r) => r.app === app && !r.tab);
  if (bare) return t ? `${bare.path}?tab=${t}` : bare.path;
  return `/?app=${app}${t ? `&tab=${t}` : ""}`;
}

/**
 * Doc nguoc URL -> { app, tab? } hoac null. `search` la chuoi query (co / khong co "?") hoac URLSearchParams.
 * ?app= (dinh dang cu) uu tien hon duong dan: /gia-vang?app=calculator -> Máy tính.
 */
export function appFromLocation(pathname, search = "") {
  const q = search instanceof URLSearchParams ? search : new URLSearchParams(search);
  const qApp = q.get("app");
  const qTab = q.get("tab");
  const tab = qTab && TAB_RE.test(qTab) ? qTab : undefined;
  if (qApp && APP_RE.test(qApp)) return tab ? { app: qApp, tab } : { app: qApp };
  const r = routeByPath(pathname);
  if (!r) return null;
  const t = r.tab || tab;
  return t ? { app: r.app, tab: t } : { app: r.app };
}

/**
 * Ung dung can MO CUA SO ngay luc tai trang (Task 57): CHI khi URL co ?app= (loi tat manifest, lien ket cu, nut
 * "Mở tiện ích" khi khong co Desktop). Vao thang trang tuyen /gia-vang, /que-sang... (tu Google / lien ket ngoai)
 * -> null: noi dung SEO + CTA cua trang phai hien truoc, cua so chi mo khi nguoi dung bam "Mở dạng cửa sổ" / tu Sanh.
 */
export function landingApp(pathname, search = "") {
  const q = search instanceof URLSearchParams ? search : new URLSearchParams(search);
  return q.get("app") ? appFromLocation(pathname, q) : null;
}
