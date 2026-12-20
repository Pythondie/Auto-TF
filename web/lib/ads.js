// Quang cao Google AdSense (Task 47 phan 2) - TAT mac dinh. Bat bang ENV (Vercel):
//   ADSENSE_CLIENT = "ca-pub-1234567890123456"  -> nap adsbygoogle.js (Auto ads) tren trang cong cu / du lieu + /ads.txt
//   ADSENSE_SLOT   = "1234567890" (tuy chon)     -> them 1 o quang cao co dinh trong trang du lieu (programmatic / theo ngay)
// KHONG hien trong ban cua hang (html[data-ch]) - Google Play / Microsoft Store khong cho AdSense trong app WebView.
// Gia tri sai dinh dang -> coi nhu chua bat (khong bao gio chen chuoi tuy y vao script).

const CLIENT_RE = /^ca-pub-\d{10,20}$/;
const SLOT_RE = /^\d{6,20}$/;

export function adsenseClient(env = process.env) {
  const v = String(env.ADSENSE_CLIENT || "").trim();
  return CLIENT_RE.test(v) ? v : null;
}

export function adsenseSlot(env = process.env) {
  const v = String(env.ADSENSE_SLOT || "").trim();
  return adsenseClient(env) && SLOT_RE.test(v) ? v : null;
}

export const adsEnabled = (env = process.env) => adsenseClient(env) !== null;

/** Noi dung /ads.txt (IAB): "google.com, pub-XXXX, DIRECT, f08c47fec0942fa0" - TAG ID co dinh cua Google. */
export function adsTxt(env = process.env) {
  const c = adsenseClient(env);
  return c ? `google.com, ${c.replace(/^ca-/, "")}, DIRECT, f08c47fec0942fa0\n` : null;
}

/** Script nap AdSense (chay voi nonce CSP; 'strict-dynamic' cho phep script no tao ra). Bo qua o kenh app cua hang. */
export function adsLoaderScript(client) {
  if (!CLIENT_RE.test(String(client || ""))) return "";
  const src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}`;
  return `(function(){var h=document.documentElement;if(h.getAttribute("data-ch")||document.getElementById("atf-ads"))return;var s=document.createElement("script");s.id="atf-ads";s.async=true;s.crossOrigin="anonymous";s.src=${JSON.stringify(src)};document.head.appendChild(s);})();`;
}
