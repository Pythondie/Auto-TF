// "Ban cua hang" (Microsoft Store / Google Play): cung website nhung AN cac phan cua hang khong cho phep.
//
// Vi sao an: app dang len cua hang phai theo chinh sach cua hang, website thi khong bi rang buoc nhu vay.
//  - social / xu-huong / an-danh / tai-ve: xem / tai noi dung TikTok, Instagram... (vi pham dieu khoan ben thu ba)
//  - cinema (IPTV / phim), arcade (game - o VN can giay phep G1-G4), phone (Cloud Android)
//  - chatai / aiwrite + nut "Luan giai bang AI" + cau trich AI o sanh (DailyQuote): Google Play bat buoc nut bao cao noi dung AI trong app -> them sau
//  - vault (kho du lieu Cloud cua thanh vien), automation (quan tri)
//  - quyen-gop (thanh toan ngoai Google Play), tai-khoan (dang ky tai khoan -> bat buoc chuc nang xoa tai khoan)
//  - hop "Uu dai tai chinh" (vay / the tin dung -> chinh sach dich vu tai chinh) -> [data-store-hide]
//
// Cach nhan biet: app mo dung start_url "/?ch=store" (TWA Android + manifest Microsoft Store) hoac referrer
// "android-app://<goi>". Danh dau trong sessionStorage (chi tab / cua so app do; KHONG dung cookie vi TWA dung chung
// cookie voi Chrome -> se an luon tren trinh duyet thuong). Script nho trong <head> gan <html data-ch="store"> TRUOC khi ve
// -> CSS an lien ket / bieu tuong ngay tu khung hinh dau, trang bi an thi chuyen ve "/" truoc khi hien.

export const STORE_PARAM = "ch";
export const STORE_VALUE = "store";
export const STORE_START_URL = `/?${STORE_PARAM}=${STORE_VALUE}`;
export const STORE_SESSION_KEY = "tocvinhuni:channel";
// Goi Android (TWA) - giu nguyen mai mai sau khi len Google Play
export const STORE_PACKAGE = "vn.diejj134.app";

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

/** Script chay som trong <head> (co nonce CSP). Khong phu thuoc gi, loi thi im lang. */
export const STORE_CHANNEL_SCRIPT = `(function(){try{var d=document.documentElement,s=window.sessionStorage,l=location,
q=new URLSearchParams(l.search),k=${JSON.stringify(STORE_SESSION_KEY)};
if(q.get(${JSON.stringify(STORE_PARAM)})===${JSON.stringify(STORE_VALUE)}||document.referrer.indexOf(${JSON.stringify(`android-app://${STORE_PACKAGE}`)})===0)s.setItem(k,${JSON.stringify(STORE_VALUE)});
if(s.getItem(k)!==${JSON.stringify(STORE_VALUE)})return;d.setAttribute("data-ch",${JSON.stringify(STORE_VALUE)});
var h=${JSON.stringify(STORE_HIDDEN_PATHS)},p=l.pathname,a=q.get("app"),x=${JSON.stringify(STORE_HIDDEN_APPS)};
for(var i=0;i<h.length;i++)if(p===h[i]||p.indexOf(h[i]+"/")===0){l.replace("/");return}
if(p==="/"&&a&&x.indexOf(a)>=0)l.replace("/")}catch(e){}})()`;

const sel = (list) => list.join(",");

/** CSS an ngay tu khung hinh dau (truoc hydrate): lien ket toi trang / ung dung bi an, bieu tuong sanh, [data-store-hide].
 *  Nguoc lai [data-store-only] chi hien trong ban cua hang (vd. ten "Diejj134" + mo ta o sanh). */
export const STORE_HIDE_CSS = `html[data-ch="store"] :is(${sel([
  "[data-store-hide]",
  ...STORE_HIDDEN_PATHS.map((p) => `a[href="${p}"],a[href^="${p}/"],a[href^="${p}?"],a[href^="${p}#"]`),
  ...STORE_HIDDEN_APPS.map((id) => `a[href*="app=${id}&"],a[href$="app=${id}"],[data-testid="desktop-icon-${id}"]`),
  '[data-testid="desktop-icon-arcade"]',
])}){display:none!important}html:not([data-ch="store"]) [data-store-only]{display:none!important}`;
