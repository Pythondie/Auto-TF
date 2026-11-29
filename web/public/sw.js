/* Service worker Toc vinhuni (PWA): cai dat nhu ung dung + mo duoc khi mat mang.
 *
 * Nguyen tac (giu Vercel Free nhe va an toan):
 *  - CHI xu ly GET cung origin: trang (navigate), /_next/static/* (file hash bat bien), /icons/*.
 *  - KHONG BAO GIO chan /api/*, request RSC, video / stream / anh tu ten mien khac -> di thang mang nhu cu.
 *  - Trang: network-first (luon ban moi nhat khi co mang), mat mang -> ban da luu gan nhat.
 *  - File tinh hash: cache-first, gioi han so muc (xoa muc cu nhat).
 */
const VERSION = "v1";
const STATIC_CACHE = `atf-static-${VERSION}`;
const PAGE_CACHE = `atf-pages-${VERSION}`;
const MAX_STATIC = 220;
const PRECACHE = ["/icons/icon-192.png", "/icons/icon-512.png"];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(STATIC_CACHE).then((c) => c.addAll(PRECACHE)).catch(() => {}));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keep = new Set([STATIC_CACHE, PAGE_CACHE]);
    await Promise.all((await caches.keys()).filter((k) => k.startsWith("atf-") && !keep.has(k)).map((k) => caches.delete(k)));
    if (self.registration.navigationPreload) await self.registration.navigationPreload.enable().catch(() => {});
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "clear-cache") {
    event.waitUntil((async () => {
      await Promise.all((await caches.keys()).filter((k) => k.startsWith("atf-")).map((k) => caches.delete(k)));
      event.source?.postMessage({ type: "cache-cleared" });
    })());
  }
});

async function trim(cache, max) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i += 1) await cache.delete(keys[i]);
}

const OFFLINE_HTML = `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Tộc vinhuni · Ngoại tuyến</title><body bgcolor="#050406" text="#e7e5e4"><center><br><br><h2>Bạn đang ngoại tuyến</h2>
<p>Mở lại khi có mạng – lần sau trang sẽ được lưu để dùng offline.</p></center></body></html>`;

async function pageNetworkFirst(event) {
  const url = new URL(event.request.url);
  const key = new Request(url.origin + url.pathname);
  const cache = await caches.open(PAGE_CACHE);
  try {
    const res = (await event.preloadResponse) || (await fetch(event.request));
    if (res.ok && res.type === "basic" && !res.redirected && (res.headers.get("content-type") || "").includes("text/html")) {
      event.waitUntil(cache.put(key, res.clone()));
    }
    return res;
  } catch {
    return (await cache.match(key)) || (await cache.match(new Request(`${url.origin}/`))) ||
      new Response(OFFLINE_HTML, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
  }
}

async function staticCacheFirst(event) {
  const cache = await caches.open(STATIC_CACHE);
  const hit = await cache.match(event.request);
  if (hit) return hit;
  const res = await fetch(event.request);
  if (res.ok && res.type === "basic") {
    event.waitUntil(cache.put(event.request, res.clone()).then(() => trim(cache, MAX_STATIC)));
  }
  return res;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // video / stream / CDN: khong dong vao
  if (url.pathname.startsWith("/api/") || url.searchParams.has("_rsc") || req.headers.get("RSC")) return;
  if (req.headers.has("range")) return;

  if (req.mode === "navigate") {
    event.respondWith(pageNetworkFirst(event));
  } else if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(staticCacheFirst(event));
  }
});
