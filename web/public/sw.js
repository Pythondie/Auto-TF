/* Service worker Toc vinhuni (PWA): cai dat nhu ung dung + mo duoc khi mat mang.
 *
 * Nguyen tac (giu Vercel Free nhe va an toan):
 *  - CHI xu ly GET cung origin. KHONG BAO GIO chan /api/*, request RSC, Range (video), ten mien khac.
 *  - Trang (navigate): network-first -> mat mang: ban da luu cua trang do -> sanh "/" -> trang ngoai tuyen.
 *  - Vo ung dung (shell): "/" + "/gioi-thieu" luu san khi cai dat; file JS/CSS cua trang dang mo duoc "lam nong"
 *    (trang gui danh sach qua postMessage) -> lan dau cai da mo duoc offline, khong can tai lai.
 *  - /_next/static/* (ten file hash, bat bien): cache-first, gioi han so muc.
 *  - /fonts/* + /space/* (texture hinh nen vu tru): cache-first (cache rieng, it file, doi ten khi doi noi dung).
 *  - Icon / manifest / anh OG: stale-while-revalidate.
 */
const VERSION = "v3";
const STATIC_CACHE = `atf-static-${VERSION}`;
const FONT_CACHE = `atf-fonts-${VERSION}`;
const PAGE_CACHE = `atf-pages-${VERSION}`;
const ASSET_CACHE = `atf-assets-${VERSION}`;
const MAX_STATIC = 220;
const MAX_PAGES = 30;
const SHELL_PAGES = ["/", "/gioi-thieu"];
const PRECACHE_ASSETS = ["/icons/icon-192.png", "/icons/icon-512.png", "/icon.svg", "/manifest.webmanifest"];
// Font theme mac dinh (Tro Tan): Inter + Cormorant Garamond (latin + tieng Viet) + JetBrains Mono
const PRECACHE_FONTS = [
  "/fonts/inter-latin-wght-normal.woff2",
  "/fonts/inter-vietnamese-wght-normal.woff2",
  "/fonts/cormorant-garamond-latin-wght-normal.woff2",
  "/fonts/cormorant-garamond-vietnamese-wght-normal.woff2",
  "/fonts/cormorant-garamond-latin-wght-italic.woff2",
  "/fonts/cormorant-garamond-vietnamese-wght-italic.woff2",
  "/fonts/jetbrains-mono-latin-wght-normal.woff2",
];

const settle = (promises) => Promise.allSettled(promises);
async function putAll(cacheName, urls) {
  const cache = await caches.open(cacheName);
  await settle(urls.map(async (u) => {
    const res = await fetch(u, { credentials: "same-origin" });
    if (res.ok && res.type === "basic") await cache.put(u, res);
  }));
}

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(settle([
    putAll(ASSET_CACHE, PRECACHE_ASSETS),
    putAll(FONT_CACHE, PRECACHE_FONTS),
    putAll(PAGE_CACHE, SHELL_PAGES),
  ]));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keep = new Set([STATIC_CACHE, FONT_CACHE, PAGE_CACHE, ASSET_CACHE]);
    await Promise.all((await caches.keys()).filter((k) => k.startsWith("atf-") && !keep.has(k)).map((k) => caches.delete(k)));
    if (self.registration.navigationPreload) await self.registration.navigationPreload.enable().catch(() => {});
    await self.clients.claim();
  })());
});

const sameOrigin = (u) => {
  try { return new URL(u, self.location.origin).origin === self.location.origin; } catch { return false; }
};

self.addEventListener("message", (event) => {
  const msg = event.data || {};
  if (msg.type === "clear-cache") {
    event.waitUntil((async () => {
      await Promise.all((await caches.keys()).filter((k) => k.startsWith("atf-")).map((k) => caches.delete(k)));
      event.source?.postMessage({ type: "cache-cleared" });
    })());
  } else if (msg.type === "logout") {
    // Dang xuat: xoa trang HTML da luu offline (co the chua thong tin tai khoan) - giu JS/CSS/font de tai nhanh
    event.waitUntil((async () => {
      await Promise.all((await caches.keys()).filter((k) => k.startsWith("atf-pages-")).map((k) => caches.delete(k)));
      await putAll(PAGE_CACHE, SHELL_PAGES);
    })());
  } else if (msg.type === "warm" && Array.isArray(msg.urls)) {
    // Trang vua mo gui danh sach file tinh no da tai (truoc khi SW kiem soat) -> luu de dung offline
    const urls = msg.urls.filter((u) => typeof u === "string" && sameOrigin(u)).slice(0, 120);
    const paths = urls.map((u) => new URL(u, self.location.origin));
    event.waitUntil(settle([
      putAll(STATIC_CACHE, paths.filter((p) => p.pathname.startsWith("/_next/static/")).map((p) => p.pathname + p.search)),
      putAll(FONT_CACHE, paths.filter((p) => p.pathname.startsWith("/fonts/")).map((p) => p.pathname)),
    ]).then(async () => trim(await caches.open(STATIC_CACHE), MAX_STATIC)));
  }
});

async function trim(cache, max) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i += 1) await cache.delete(keys[i]);
}

// Trang ngoai tuyen (khong co trang nao da luu) - tu chua, khong tai them gi
const OFFLINE_HTML = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#0b0a09"><title>Ngoại tuyến · Tộc vinhuni</title>
<style>
*{box-sizing:border-box;margin:0}html,body{height:100%}
body{display:grid;place-items:center;padding:24px;background:radial-gradient(60% 50% at 20% 0%,rgba(212,166,74,.18),transparent 70%),radial-gradient(50% 50% at 100% 100%,rgba(200,40,60,.18),transparent 70%),#0b0a09;color:#e7e5e4;font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:30rem;text-align:center;padding:40px 28px;border:1px solid rgba(212,166,74,.3);border-radius:24px;background:rgba(255,255,255,.03)}
p.k{font:12px/1 ui-monospace,monospace;letter-spacing:.4em;text-transform:uppercase;color:#d4a64a}
h1{margin-top:16px;font:600 2rem/1.2 Georgia,"Times New Roman",serif;color:#f5f0e6}
blockquote{margin:20px 0 4px;font:italic 1.15rem/1.5 Georgia,serif;color:#e7e5e4}
small{display:block;font-size:12px;letter-spacing:.25em;text-transform:uppercase;color:#a8a29e}
p.t{margin-top:20px;color:#a8a29e;font-size:14px}
button{margin-top:24px;min-height:44px;padding:0 22px;border:0;border-radius:12px;background:#d4a64a;color:#000;font-weight:600;font-size:15px;cursor:pointer}
button:focus-visible,a:focus-visible{outline:2px solid #f5d38a;outline-offset:3px}
a{display:inline-flex;align-items:center;min-height:44px;margin-left:8px;padding:0 18px;border:1px solid rgba(212,166,74,.45);border-radius:12px;color:#f5d38a;text-decoration:none;font-weight:600;font-size:15px}
</style></head><body><main>
<p class="k">Mất kết nối</p><h1>Ngọn nến tạm tắt</h1>
<blockquote>“Bóng đêm chỉ dài khi ta ngừng thắp lửa.”</blockquote><small>Hầu Tước Tro Tàn</small>
<p class="t">Bạn đang ngoại tuyến và trang này chưa được lưu. Những trang đã mở trước đó vẫn dùng được.</p>
<p><button type="button" onclick="location.reload()">Thử lại</button> <a href="/">Về sảnh</a></p>
</main></body></html>`;

async function pageNetworkFirst(event) {
  const url = new URL(event.request.url);
  const key = url.origin + url.pathname;
  const cache = await caches.open(PAGE_CACHE);
  try {
    const res = (await event.preloadResponse) || (await fetch(event.request));
    if (res.ok && res.type === "basic" && !res.redirected && (res.headers.get("content-type") || "").includes("text/html")) {
      event.waitUntil(cache.put(key, res.clone()).then(() => trim(cache, MAX_PAGES)));
    }
    return res;
  } catch {
    // Trang chua luu: KHONG tra HTML cua "/" duoi URL khac (lech hydrate) -> trang ngoai tuyen co nut ve sanh
    return (await cache.match(key)) ||
      new Response(OFFLINE_HTML, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
  }
}

async function cacheFirst(event, cacheName, max) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(event.request, { ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(event.request);
  if (res.ok && res.type === "basic") {
    event.waitUntil(cache.put(event.request, res.clone()).then(() => (max ? trim(cache, max) : undefined)));
  }
  return res;
}

async function staleWhileRevalidate(event, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(event.request, { ignoreSearch: true });
  const network = fetch(event.request).then((res) => {
    if (res.ok && res.type === "basic") cache.put(event.request, res.clone());
    return res;
  });
  if (hit) {
    event.waitUntil(network.catch(() => {}));
    return hit;
  }
  return network;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // video / stream / CDN: khong dong vao
  if (url.pathname.startsWith("/api/") || url.searchParams.has("_rsc") || req.headers.get("RSC")) return;
  if (req.headers.has("range")) return;
  if (url.pathname.startsWith("/arcade/play")) return; // iframe game: luon tu mang

  if (req.mode === "navigate") {
    event.respondWith(pageNetworkFirst(event));
  } else if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(event, STATIC_CACHE, MAX_STATIC));
  } else if (url.pathname.startsWith("/fonts/") || url.pathname.startsWith("/space/")) {
    event.respondWith(cacheFirst(event, FONT_CACHE, 0));
  } else if (url.pathname.startsWith("/icons/") || url.pathname === "/icon.svg" || url.pathname === "/apple-icon.png" || url.pathname === "/manifest.webmanifest") {
    event.respondWith(staleWhileRevalidate(event, ASSET_CACHE));
  }
});
