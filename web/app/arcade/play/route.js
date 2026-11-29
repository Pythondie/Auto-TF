// Tai lieu chay EmulatorJS ben trong iframe cua /arcade.
//
// Co lap bao mat:
//  - CSP `sandbox allow-scripts ...` (KHONG co allow-same-origin): tai lieu luon o origin rieng "null",
//    ke ca khi mo truc tiep tren tab -> script tu CDN EmulatorJS khong doc duoc cookie / localStorage /
//    goi API cua site (middleware chan request cheo trang), khong cham duoc trang cha.
//  - Chi nap script tu CDN EmulatorJS (ban ghim) + 1 script inline co nonce; 'unsafe-eval' / 'wasm-unsafe-eval'
//    cho loi gia lap - chi trong tai lieu sandbox nay, trang chinh van giu CSP nonce nghiem ngat.
//  - ROM do nguoi dung chon tren may, gui vao iframe bang postMessage (khong upload len server).
//  - Chi VIP / admin (doc tu Turso) moi nhan duoc trinh gia lap; con lai 403.
import crypto from "node:crypto";
import { ARCADE_CORES, ARCADE_MAX_BYTES, ARCADE_MSG, EMULATORJS_CDN } from "@/lib/arcade";
import { accessOf } from "@/lib/members";

export const dynamic = "force-dynamic";

// Cho phep thay CDN (vd. tu host ban sao) qua bien moi truong server; mac dinh CDN chinh thuc da ghim ban
function cdnBase() {
  const raw = String(process.env.EMULATORJS_CDN || "").trim();
  if (!raw) return EMULATORJS_CDN;
  try {
    const u = new URL(raw);
    const localDev = u.protocol === "http:" && /^(127\.0\.0\.1|localhost)$/.test(u.hostname) && process.env.VERCEL_ENV !== "production";
    if (u.protocol !== "https:" && !localDev) return EMULATORJS_CDN;
    return `${u.origin}${u.pathname.replace(/\/?$/, "/")}`;
  } catch {
    return EMULATORJS_CDN;
  }
}

function csp(nonce, origin) {
  return [
    "default-src 'none'",
    // 'unsafe-eval': loader EmulatorJS dung new Function() de chay ma loi gia lap giai nen tu goi .data.
    // Chap nhan duoc VI tai lieu nay bi co lap hoan toan (sandbox, origin "null", khong cookie / storage / API).
    `script-src 'nonce-${nonce}' ${origin} blob: 'unsafe-eval' 'wasm-unsafe-eval'`,
    // EmulatorJS gan style truc tiep len phan tu giao dien cua no (tai lieu da bi co lap trong sandbox)
    `style-src ${origin} 'unsafe-inline'`,
    `img-src ${origin} blob: data:`,
    `font-src ${origin} data:`,
    `connect-src ${origin} blob: data:`,
    "media-src blob:",
    "worker-src blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'self'",
    "sandbox allow-scripts allow-pointer-lock allow-downloads",
  ].join("; ");
}

const html = (nonce, cdn) => `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>Trạm Game · Tộc vinhuni</title>
<style nonce="${nonce}">
  html, body { margin: 0; height: 100%; background: #050406; color: #d6d3d1; font: 14px/1.5 system-ui, sans-serif; overflow: hidden; }
  #game { position: absolute; inset: 0; }
  #wait { position: absolute; inset: 0; display: grid; place-items: center; letter-spacing: .3em; text-transform: uppercase; font-size: 10px; color: #78716c; }
</style>
</head>
<body>
<div id="wait">Đang chờ ROM…</div>
<div id="game"></div>
<script nonce="${nonce}">
(() => {
  "use strict";
  const CDN = ${JSON.stringify(cdn)};
  const CORES = ${JSON.stringify(ARCADE_CORES)};
  const MAX = ${ARCADE_MAX_BYTES};
  const MSG = ${JSON.stringify(ARCADE_MSG)};
  const post = (type, extra) => parent.postMessage(Object.assign({ type }, extra || {}), "*");

  // Origin "null": truy cap localStorage / indexedDB nem SecurityError -> thay bang kho tam trong bo nho
  const mem = new Map();
  const storage = {
    getItem: (k) => (mem.has(String(k)) ? mem.get(String(k)) : null),
    setItem: (k, v) => { mem.set(String(k), String(v)); },
    removeItem: (k) => { mem.delete(String(k)); },
    clear: () => mem.clear(),
    key: (i) => Array.from(mem.keys())[i] ?? null,
    get length() { return mem.size; },
  };
  for (const [name, value] of [["localStorage", storage], ["sessionStorage", storage], ["indexedDB", undefined]]) {
    try { Object.defineProperty(window, name, { value, configurable: true }); } catch (e) { /* bo qua */ }
  }

  let started = false;
  addEventListener("message", (e) => {
    if (e.source !== parent || started) return;
    const d = e.data || {};
    if (d.type !== MSG.rom) return;
    if (!(d.buffer instanceof ArrayBuffer) || !d.buffer.byteLength || d.buffer.byteLength > MAX) return post(MSG.error, { message: "File ROM rỗng hoặc quá lớn." });
    if (!CORES.includes(d.core)) return post(MSG.error, { message: "Hệ máy không được hỗ trợ." });
    started = true;
    const name = String(d.name || "game").replace(/[^\\w .()\\[\\]-]/g, "").slice(0, 80) || "game";
    document.getElementById("wait").textContent = "Đang tải trình giả lập…";
    Object.assign(window, {
      EJS_player: "#game",
      EJS_core: d.core,
      EJS_gameName: name.replace(/\\.[^.]+$/, ""),
      EJS_gameUrl: URL.createObjectURL(new File([d.buffer], name)),
      EJS_pathtodata: CDN,
      EJS_language: "vi-VN",
      EJS_startOnLoaded: true,
      EJS_threads: false,
      EJS_disableDatabases: true,
      EJS_disableLocalStorage: true,
      EJS_color: "#d4a64a",
      EJS_backgroundColor: "#050406",
      EJS_onGameStart: () => { document.getElementById("wait").remove(); post(MSG.started); },
    });
    const s = document.createElement("script");
    s.src = CDN + "loader.js";
    s.onerror = () => post(MSG.error, { message: "Không tải được EmulatorJS từ CDN – kiểm tra kết nối mạng." });
    document.body.appendChild(s);
  });
  addEventListener("error", (e) => post(MSG.error, { message: String(e.message || "Lỗi trình giả lập").slice(0, 200) }));
  post(MSG.ready);
})();
</script>
</body>
</html>`;

const deny = (status, text) => new Response(text, {
  status,
  headers: {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'self'; sandbox",
  },
});

export async function GET(request) {
  let access;
  try {
    access = await accessOf(request);
  } catch (err) {
    console.error(`[arcade] ${err?.message || err}`);
    return deny(503, "Không kiểm tra được quyền (Turso lỗi) – thử lại sau.");
  }
  if (access.role !== "vip" && access.role !== "admin") return deny(403, "Trạm Game dành cho VIP – nâng cấp tại /pricing.");

  const cdn = cdnBase();
  const nonce = crypto.randomBytes(16).toString("base64");
  return new Response(html(nonce, cdn), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy": csp(nonce, new URL(cdn).origin),
      "Referrer-Policy": "no-referrer",
    },
  });
}
