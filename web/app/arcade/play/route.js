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
import { ARCADE_BUTTONS, ARCADE_MAX_BYTES, ARCADE_MSG, ARCADE_SYSTEMS, EMULATORJS_CDN } from "@/lib/arcade";
import { accessOf } from "@/lib/members";

export const dynamic = "force-dynamic";

/** CDN chinh thuc cua EmulatorJS - luon duoc phep trong CSP (loader tu kiem tra version.json / lay loi du phong o day). */
const OFFICIAL_CDN = "https://cdn.emulatorjs.org";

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
  const src = origin === OFFICIAL_CDN ? OFFICIAL_CDN : `${origin} ${OFFICIAL_CDN}`;
  return [
    "default-src 'none'",
    // 'unsafe-eval': loader EmulatorJS dung new Function() de chay ma loi gia lap giai nen tu goi .data.
    // Chap nhan duoc VI tai lieu nay bi co lap hoan toan (sandbox, origin "null", khong cookie / storage / API).
    `script-src 'nonce-${nonce}' ${src} blob: 'unsafe-eval' 'wasm-unsafe-eval'`,
    // EmulatorJS gan style truc tiep len phan tu giao dien cua no (tai lieu da bi co lap trong sandbox)
    `style-src ${src} 'unsafe-inline'`,
    `img-src ${src} blob: data:`,
    `font-src ${src} data:`,
    `connect-src ${src} blob: data:`,
    "media-src blob:",
    // Giai nen .data / .zip / .7z chay trong Web Worker tao tu blob:
    "worker-src blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'self'",
    "sandbox allow-scripts allow-pointer-lock allow-downloads",
  ].join("; ");
}

// Cau hinh tung he may cho iframe: loi libretro + BIOS (khong lo gi ngoai thong tin cong khai).
// EmulatorJS suy ra he may (bo phim mac dinh) tu ten loi -> loi dung chung nhieu he may (genesis_plus_gx:
// Master System / Mega Drive / Game Gear) truyen ten he may, EmulatorJS tu chon dung loi dau tien do.
const SHARED_CORES = new Set(["genesis_plus_gx", "picodrive"]);
const SYSTEMS = Object.fromEntries(ARCADE_SYSTEMS.map((s) => [s.core, { ejsCore: SHARED_CORES.has(s.ejsCore) ? s.core : s.ejsCore, bios: s.bios }]));

const html = (nonce, cdn) => `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>Trạm Game · Website của Trọng Đại</title>
<style nonce="${nonce}">
  html, body { margin: 0; height: 100%; background: #000000; color: #e5e5e5; font: 14px/1.5 system-ui, sans-serif; overflow: hidden; }
  #game { position: absolute; inset: 0; }
  #wait { position: absolute; inset: 0; display: grid; place-items: center; letter-spacing: .3em; text-transform: uppercase; font-size: 10px; color: #78716c; }
  /* Tay cam ao rieng cua trang (Glassmorphism) thay tay cam mac dinh cua EmulatorJS */
  body.custom-pad .ejs_virtualGamepad_parent { display: none !important; }
  /* Lop phu "bam de choi": hien khi khung game chua nhan duoc ban phim */
  #tap { position: absolute; inset: 0; z-index: 9999; display: grid; place-items: center; padding: 16px; border: 0; cursor: pointer;
    background: radial-gradient(ellipse at center, rgba(20, 20, 20, .35), rgba(0, 0, 0, .72)); -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); }
  #tap[hidden] { display: none; }
  #tap span { display: inline-flex; align-items: center; gap: 10px; padding: 12px 22px; border-radius: 999px; color: #ffffff; font-size: 14px; letter-spacing: .02em;
    border: 1px solid rgba(255, 255, 255, .2); background: linear-gradient(180deg, rgba(255, 255, 255, .16), rgba(255, 255, 255, .04));
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, .35), 0 18px 40px -16px rgba(0, 0, 0, .9), 0 0 32px -10px rgba(255, 255, 255, .5);
    -webkit-backdrop-filter: blur(18px) saturate(1.6); backdrop-filter: blur(18px) saturate(1.6); }
  #tap i { width: 9px; height: 9px; border-radius: 50%; background: #ffffff; box-shadow: 0 0 12px #ffffff; animation: pulse 1.4s ease-in-out infinite; }
  @keyframes pulse { 50% { opacity: .35; transform: scale(.8); } }
</style>
</head>
<body>
<div id="wait">Đang chờ ROM…</div>
<div id="game"></div>
<button id="tap" type="button" hidden data-testid="arcade-tap"><span><i></i>Click vào đây để bắt đầu chơi</span></button>
<script nonce="${nonce}">
(() => {
  "use strict";
  const CDN = ${JSON.stringify(cdn)};
  const SYSTEMS = ${JSON.stringify(SYSTEMS)};
  const BUTTONS = ${JSON.stringify(Object.values(ARCADE_BUTTONS))};
  const MAX = ${ARCADE_MAX_BYTES};
  const MSG = ${JSON.stringify(ARCADE_MSG)};
  const LOAD_TIMEOUT = 120000; // tai loi gia lap tren mang yeu
  const post = (type, extra) => parent.postMessage(Object.assign({ type }, extra || {}), "*");
  const $ = (id) => document.getElementById(id);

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

  let received = false; // da nhan ROM
  let running = false; //  game dang chay (khung hinh tang)
  let failed = false;
  let timers = [];
  const emu = () => window.EJS_emulator;
  const clearTimers = () => { timers.forEach(clearTimeout); timers.forEach(clearInterval); timers = []; };

  function fail(message, detail) {
    if (failed) return;
    failed = true;
    running = false;
    clearTimers();
    $("tap").hidden = true;
    const w = $("wait");
    if (w) w.textContent = "";
    post(MSG.error, { message, detail: detail ? String(detail).slice(0, 160) : "" });
  }

  // Doi thong bao loi (da dich sang vi-VN boi EmulatorJS) thanh loi de hieu
  function explain(raw) {
    const e = emu();
    const t = (k) => { try { return e.localization(k); } catch (_) { return k; } };
    const msg = String(raw || "");
    if (msg === t("Failed to start game")) return "Không khởi động được game – file ROM bị hỏng hoặc không đúng hệ máy.";
    if (msg === t("Network Error") || /download|tải/i.test(msg)) return "Không tải được lõi giả lập – kiểm tra kết nối mạng rồi thử lại.";
    if (/graphics|đồ họa|webgl/i.test(msg)) return "Trình duyệt / card đồ họa không hỗ trợ WebGL để chạy giả lập.";
    return "Trình giả lập gặp lỗi khi khởi động.";
  }

  // ---- Focus & ban phim -------------------------------------------------------------------
  // Trong iframe sandbox, Chrome chan focus() khi chua co thao tac nguoi dung
  // (focus-without-user-activation) -> phan tu nghe phim cua EmulatorJS khong nhan duoc focus.
  // Khac phuc: nghe phim o cap document roi chuyen cho EmulatorJS; hien lop phu khi khung chua co focus.
  function focusGame() {
    try { emu().elements.parent.focus({ preventScroll: true }); } catch (_) { /* bo qua */ }
  }
  function syncTap() {
    if (!running) return;
    const focused = document.hasFocus();
    // Dang dung tay cam ao cua trang (cham o trang cha) -> khong can focus ban phim, khong che man hinh
    $("tap").hidden = focused || document.body.classList.contains("custom-pad");
    post(MSG.focus, { focused });
  }
  function interacted() {
    if (!running) return;
    $("tap").hidden = true;
  }
  const feed = (type, keyCode, repeat) => {
    const e = emu();
    if (!running || !e || typeof e.keyChange !== "function") return false;
    let prevented = false;
    e.keyChange({ type, keyCode, repeat: Boolean(repeat), key: "", preventDefault() { prevented = true; } });
    return prevented;
  };
  for (const type of ["keydown", "keyup"]) {
    document.addEventListener(type, (ev) => {
      if (!running) return;
      interacted();
      const e = emu();
      // Phim trong khung EmulatorJS (menu, o nhap...) da duoc chinh no xu ly
      if (e && e.elements && e.elements.parent && e.elements.parent.contains(ev.target)) return;
      if (feed(type, ev.keyCode, ev.repeat)) ev.preventDefault();
    }, true);
  }
  addEventListener("focus", () => { focusGame(); syncTap(); });
  addEventListener("blur", syncTap);
  document.addEventListener("pointerdown", interacted, true);
  $("tap").addEventListener("click", () => {
    $("tap").hidden = true;
    focusGame();
    try { const ctx = emu().Module.AL.currentCtx; ctx && ctx.audioCtx && ctx.audioCtx.resume && ctx.audioCtx.resume(); } catch (_) { /* bo qua */ }
    post(MSG.focus, { focused: true });
  });

  // ---- Theo doi khoi dong: bat loi thay vi de man hinh den ----------------------------------
  function hook() {
    const e = emu();
    if (!e || e.__atfHooked) return;
    e.__atfHooked = true;
    const original = e.startGameError.bind(e);
    e.startGameError = (message) => {
      try { original(message); } finally { fail(explain(message), message); }
    };
  }
  function onStart() {
    const w = $("wait");
    if (w) w.remove();
    clearTimers();
    running = true;
    focusGame();
    const e = emu();
    // Loi khong nap duoc ROM (header hong, mapper la...) khong nem loi - RetroArch chi dung vong lap
    // -> man hinh den. Kiem tra so khung hinh co tang sau khi bat dau.
    let f0 = -1;
    try { f0 = e.gameManager.getFrameNum(); } catch (_) { /* bo qua */ }
    timers.push(setTimeout(() => {
      let f1 = -1;
      try { f1 = e.gameManager.getFrameNum(); } catch (_) { /* bo qua */ }
      if (f1 <= f0 && !e.paused) return fail("File ROM không hợp lệ hoặc bị hỏng – trình giả lập không chạy được game này.", "frame " + f0 + "→" + f1);
      focusGame();
      post(MSG.started);
      syncTap();
    }, 2500));
  }

  function validHeader(core, bytes, name) {
    const head = String.fromCharCode.apply(null, Array.from(bytes.subarray(0, 64))).trimStart();
    if (/^(<!doctype|<html|<\\?xml)/i.test(head)) return false;
    if (core === "nes" && !/\\.(unf|unif)$/i.test(name)) {
      const zip = bytes[0] === 0x50 && bytes[1] === 0x4b || bytes[0] === 0x37 && bytes[1] === 0x7a;
      return zip || (bytes[0] === 0x4e && bytes[1] === 0x45 && bytes[2] === 0x53 && bytes[3] === 0x1a);
    }
    return true;
  }

  // ---- Nhan lenh tu trang cha ---------------------------------------------------------------
  addEventListener("message", (ev) => {
    if (ev.source !== parent) return;
    const d = ev.data || {};
    if (d.type === MSG.input) {
      const e = emu();
      const idx = Number(d.button);
      if (!running || !e || !BUTTONS.includes(idx)) return;
      interacted();
      try { e.gameManager.simulateInput(0, idx, d.down ? 1 : 0); } catch (_) { /* bo qua */ }
      return;
    }
    if (d.type === MSG.pad) {
      document.body.classList.toggle("custom-pad", d.pad === true);
      return;
    }
    if (d.type === MSG.key) {
      if ((d.down === true || d.down === false) && Number.isInteger(d.keyCode)) {
        interacted();
        feed(d.down ? "keydown" : "keyup", d.keyCode, false);
      }
      return;
    }
    if (d.type !== MSG.rom || received) return;
    const sys = SYSTEMS[d.core];
    if (!(d.buffer instanceof ArrayBuffer) || !d.buffer.byteLength || d.buffer.byteLength > MAX) return post(MSG.error, { message: "File ROM rỗng hoặc quá lớn." });
    if (!sys) return post(MSG.error, { message: "Hệ máy không được hỗ trợ." });
    const name = String(d.name || "game").replace(/[^\\w .()\\[\\]-]/g, "").slice(0, 80) || "game";
    if (!validHeader(d.core, new Uint8Array(d.buffer), name)) return post(MSG.error, { message: "File ROM không hợp lệ, vui lòng chọn file .nes." });
    received = true;
    if (d.pad) document.body.classList.add("custom-pad");
    $("wait").textContent = "Đang tải trình giả lập…";
    Object.assign(window, {
      EJS_player: "#game",
      EJS_core: sys.ejsCore, //        vd. NES -> "fceumm" (ghi ro loi, khong de EmulatorJS tu doan)
      EJS_biosUrl: sys.bios, //        "" = khong can BIOS
      EJS_gameName: name, //           giu duoi file (.nes) khi ghi vao he thong file cua loi gia lap
      EJS_gameUrl: URL.createObjectURL(new Blob([d.buffer], { type: "application/octet-stream" })),
      EJS_pathtodata: CDN,
      EJS_language: "vi-VN",
      EJS_startOnLoaded: true,
      EJS_threads: false,
      EJS_disableDatabases: true,
      EJS_disableLocalStorage: true,
      EJS_color: "#ffffff",
      EJS_backgroundColor: "#000000",
      EJS_ready: hook,
      EJS_onGameStart: onStart,
    });
    // Moc loi som nhat co the (truoc ca EJS_ready) + bao loi neu qua lau khong chay
    timers.push(setInterval(() => {
      hook();
      const e = emu();
      if (e && e.failedToStart) fail(explain(e.textElem && e.textElem.innerText), "failedToStart");
    }, 250));
    timers.push(setTimeout(() => fail("Quá thời gian tải trình giả lập – kiểm tra mạng rồi thử lại."), LOAD_TIMEOUT));
    const s = document.createElement("script");
    s.src = CDN + "loader.js";
    s.onerror = () => fail("Không tải được EmulatorJS từ CDN – kiểm tra kết nối mạng.");
    document.body.appendChild(s);
  });
  // Loi script truoc khi EmulatorJS kip khoi tao (vd. loader hong); sau do da co startGameError + watchdog
  addEventListener("error", (e) => { if (received && !emu()) fail("Trình giả lập gặp lỗi khi khởi động.", e.message); });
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
