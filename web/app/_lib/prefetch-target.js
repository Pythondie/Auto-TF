// Quy tac chon link duoc tai truoc theo y dinh (IntentPrefetch) - ham thuan, co kiem thu (tests/perf.test.mjs).
const SKIP_PATH = /^\/(?:api|tai-ve|_next)(?:\/|$)|^\/arcade\/play/;

/** Link noi bo dang tro toi (href chuan hoa) hoac null neu khong nen tai truoc. */
export function prefetchTarget(anchor, here) {
  // <a> trong SVG: href la SVGAnimatedString, khong phai chuoi -> bo qua
  if (!anchor || typeof anchor.href !== "string" || anchor.hasAttribute("download") || anchor.hasAttribute("data-no-prefetch")) return null;
  const target = anchor.getAttribute("target");
  if (target && target !== "_self") return null;
  let url;
  try {
    url = new URL(anchor.href, here.href);
  } catch {
    return null;
  }
  if (url.origin !== here.origin || (url.protocol !== "https:" && url.protocol !== "http:")) return null;
  if (SKIP_PATH.test(url.pathname)) return null;
  if (url.pathname === here.pathname && url.search === here.search) return null; // cung trang / chi doi #hash
  if (url.pathname === "/" && url.searchParams.has("app")) return null; // mo ung dung ngay trong Sanh
  return url.pathname + url.search;
}
