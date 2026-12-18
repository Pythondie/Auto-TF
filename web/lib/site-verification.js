// The xac minh quyen so huu cho Google Search Console / Bing Webmaster Tools (CHI server, doc env luc chay).
//  GOOGLE_SITE_VERIFICATION: chuoi "content" cua the <meta name="google-site-verification" ...> (Search Console ->
//    Them tai san -> Tien to URL -> Phuong thuc "The HTML"). Dan ca the meta cung duoc: tu lay phan content.
//  BING_SITE_VERIFICATION: tuong tu cho <meta name="msvalidate.01" ...> (Bing co the nhap thang tu Search Console).
// Trong / sai dinh dang -> khong in the nao. Chi nhan [A-Za-z0-9_-] -> khong chen duoc HTML.

const TOKEN_RE = /^[A-Za-z0-9_-]{8,128}$/;

/** "abc" | '<meta name="..." content="abc" />' -> "abc" (hoac "" neu sai). */
export function verificationToken(raw) {
  const s = String(raw ?? "").trim();
  const m = s.match(/content\s*=\s*["']([^"']*)["']/i);
  const token = (m ? m[1] : s).trim();
  return TOKEN_RE.test(token) ? token : "";
}

/** Gia tri cho metadata.verification cua Next (undefined neu chua dat gi). */
export function siteVerification(env = process.env) {
  const google = verificationToken(env.GOOGLE_SITE_VERIFICATION);
  const bing = verificationToken(env.BING_SITE_VERIFICATION);
  if (!google && !bing) return undefined;
  return { ...(google ? { google } : {}), ...(bing ? { other: { "msvalidate.01": bing } } : {}) };
}
