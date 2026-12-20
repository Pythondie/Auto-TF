// "Ban cua hang" (Microsoft Store / Google Play): cung website nhung AN cac phan cua hang khong cho phep.
//
// Vi sao an: app dang len cua hang phai theo chinh sach cua hang, website thi khong bi rang buoc nhu vay.
//  - social / xu-huong / an-danh / tai-ve: xem / tai noi dung TikTok, Instagram... (vi pham dieu khoan ben thu ba)
//  - cinema (IPTV / phim), arcade (game - o VN can giay phep G1-G4), phone (Cloud Android)
//  - chatai / aiwrite + nut "Luan giai bang AI" + cau trich AI o sanh (DailyQuote): Google Play bat buoc nut bao cao noi dung AI trong app -> them sau
//  - vault (kho du lieu Cloud cua thanh vien), automation (quan tri)
//  - quyen-gop, canh-bao (thanh toan ngoai Google Play), tai-khoan (dang ky tai khoan -> bat buoc chuc nang xoa tai khoan)
//  - hop "Uu dai tai chinh" (vay / the tin dung -> chinh sach dich vu tai chinh) -> [data-store-hide]
//
// Cach nhan biet: app mo dung start_url "/?ch=store" (TWA Android + manifest Microsoft Store) hoac referrer
// "android-app://<goi>". Danh dau trong sessionStorage (chi tab / cua so app do; KHONG dung cookie vi TWA dung chung
// cookie voi Chrome -> se an luon tren trinh duyet thuong). Script nho trong <head> gan <html data-ch="store"> TRUOC khi ve
// -> CSS an lien ket / bieu tuong ngay tu khung hinh dau, trang bi an thi chuyen ve "/" truoc khi hien.
//
// Kenh "tarot" (app "Tarot Oi" - vn.diejj134.tarot, start_url "/tarot?ch=tarot"): nguoc lai voi "store" la DANH SACH
// CHO PHEP - chi trang /tarot + chinh sach / dieu khoan; moi trang khac chuyen ve /tarot, moi lien ket noi bo khac bi an.
// Trong kenh nay AI luan giai Tarot DUOC bat (co nut "Bao cao noi dung AI" theo chinh sach Google Play).

export const STORE_PARAM = "ch";
export const STORE_VALUE = "store";
export const STORE_START_URL = `/?${STORE_PARAM}=${STORE_VALUE}`;
export const STORE_SESSION_KEY = "tocvinhuni:channel";
// Goi Android (TWA) - giu nguyen mai mai sau khi len Google Play
export const STORE_PACKAGE = "vn.diejj134.app";

// App "Tarot Oi": goi Android + dia chi khoi dong (KHONG DOI sau khi len cua hang)
export const TAROT_VALUE = "tarot";
export const TAROT_HOME = "/tarot";
export const TAROT_START_URL = `${TAROT_HOME}?${STORE_PARAM}=${TAROT_VALUE}`;
export const TAROT_PACKAGE = "vn.diejj134.tarot";
export const TAROT_NAME = "Tarot Ơi"; // ten app (thanh tieu de cua so PWA / Microsoft Store)
// Trang duoc mo trong app Tarot (tien to duong dan)
export const TAROT_ALLOWED_PATHS = Object.freeze([TAROT_HOME, "/chinh-sach-bao-mat", "/dieu-khoan"]);

/** Moi kenh app: goi Android (nhan biet qua referrer android-app://) + trang chinh. */
export const CHANNELS = Object.freeze({
  [STORE_VALUE]: Object.freeze({ package: STORE_PACKAGE, home: "/" }),
  [TAROT_VALUE]: Object.freeze({ package: TAROT_PACKAGE, home: TAROT_HOME }),
});

// Ung dung (id trong _apps/registry) khong co trong ban cua hang
export const STORE_HIDDEN_APPS = Object.freeze(["social", "cinema", "phone", "chatai", "aiwrite", "automation", "vault"]);

// Trang (tien to duong dan) khong co trong ban cua hang
export const STORE_HIDDEN_PATHS = Object.freeze([
  "/an-danh",
  "/mang-xa-hoi",
  "/xu-huong",
  "/arcade",
  "/cinema",
  "/tai-ve",
  "/quyen-gop",
  "/canh-bao",
  "/pricing",
  "/tai-khoan",
  "/ai-viet",
]);

export function isStoreHiddenApp(id) {
  return STORE_HIDDEN_APPS.includes(String(id || ""));
}

/** "/arcade", "/arcade/play" -> true; "/arcadex" -> false. */
export function isStoreHiddenPath(pathname) {
  const p = String(pathname || "");
  return STORE_HIDDEN_PATHS.some((h) => p === h || p.startsWith(`${h}/`));
}

/** Lien ket (tuong doi hoac cung origin) dan toi trang / ung dung bi an. */
export function isStoreHiddenHref(href, origin = "http://localhost") {
  let u;
  try {
    u = new URL(String(href || ""), origin);
  } catch {
    return false;
  }
  if (u.origin !== new URL(origin).origin) return false;
  if (isStoreHiddenPath(u.pathname)) return true;
  return u.pathname === "/" && isStoreHiddenApp(u.searchParams.get("app"));
}

/** "/tarot", "/tarot/x", "/dieu-khoan" -> true; "/", "/tarotx", "/gia-vang" -> false. */
export function isTarotAllowedPath(pathname) {
  const p = String(pathname || "");
  return TAROT_ALLOWED_PATHS.some((h) => p === h || p.startsWith(`${h}/`));
}

/** Lien ket cung origin dan ra ngoai app Tarot. base = dia chi trang hien tai (de "#neo" / "?q" tinh dung trang). */
export function isTarotBlockedHref(href, base = "http://localhost/tarot") {
  let u;
  try {
    u = new URL(String(href || ""), base);
  } catch {
    return false;
  }
  if (u.origin !== new URL(base).origin) return false;
  return !isTarotAllowedPath(u.pathname);
}

/** Script chay som trong <head> (co nonce CSP). Khong phu thuoc gi, loi thi im lang. */
const REFERRERS = Object.fromEntries(Object.entries(CHANNELS).map(([v, c]) => [`android-app://${c.package}`, v]));
export const STORE_CHANNEL_SCRIPT = `(function(){try{var d=document.documentElement,s=window.sessionStorage,l=location,
q=new URLSearchParams(l.search),k=${JSON.stringify(STORE_SESSION_KEY)},C=${JSON.stringify(Object.keys(CHANNELS))},
R=${JSON.stringify(REFERRERS)},v=q.get(${JSON.stringify(STORE_PARAM)}),r=document.referrer||"";
if(C.indexOf(v)>=0)s.setItem(k,v);else for(var f in R)if(r===f||r.indexOf(f+"/")===0)s.setItem(k,R[f]);
var c=s.getItem(k);if(C.indexOf(c)<0)return;d.setAttribute("data-ch",c);var p=l.pathname,i;
if(c===${JSON.stringify(TAROT_VALUE)}){var w=${JSON.stringify(TAROT_ALLOWED_PATHS)};
for(i=0;i<w.length;i++)if(p===w[i]||p.indexOf(w[i]+"/")===0)return;l.replace(${JSON.stringify(TAROT_HOME)});return}
var h=${JSON.stringify(STORE_HIDDEN_PATHS)},a=q.get("app"),x=${JSON.stringify(STORE_HIDDEN_APPS)};
for(i=0;i<h.length;i++)if(p===h[i]||p.indexOf(h[i]+"/")===0){l.replace("/");return}
if(p==="/"&&a&&x.indexOf(a)>=0)l.replace("/")}catch(e){}})()`;

const sel = (list) => list.join(",");

// App Tarot: an moi lien ket noi bo (href bat dau "/") KHONG thuoc trang cho phep + [data-ch-hide~="tarot"];
// [data-ch-only="tarot"] chi hien trong app Tarot.
const TAROT_OK = TAROT_ALLOWED_PATHS.map((p) => `[href="${p}"],[href^="${p}/"],[href^="${p}?"],[href^="${p}#"]`).join(",");
const TAROT_CSS = `html[data-ch="${TAROT_VALUE}"] :is([data-ch-hide~="${TAROT_VALUE}"],a[href^="/"]:not(${TAROT_OK})){display:none!important}`
  + `html:not([data-ch="${TAROT_VALUE}"]) [data-ch-only="${TAROT_VALUE}"]{display:none!important}`;

/** CSS an ngay tu khung hinh dau (truoc hydrate): lien ket toi trang / ung dung bi an, bieu tuong sanh, [data-store-hide].
 *  Nguoc lai [data-store-only] chi hien trong ban cua hang (vd. ten "Diejj134" + mo ta o sanh). */
export const STORE_HIDE_CSS = `html[data-ch="store"] :is(${sel([
  "[data-store-hide]",
  ...STORE_HIDDEN_PATHS.map((p) => `a[href="${p}"],a[href^="${p}/"],a[href^="${p}?"],a[href^="${p}#"]`),
  ...STORE_HIDDEN_APPS.map((id) => `a[href*="app=${id}&"],a[href$="app=${id}"],[data-testid="desktop-icon-${id}"]`),
  '[data-testid="desktop-icon-arcade"]',
])}){display:none!important}html:not([data-ch="store"]) [data-store-only]{display:none!important}${TAROT_CSS}`;
