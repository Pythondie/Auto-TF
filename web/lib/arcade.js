// Tram Game Co Dien (/arcade): danh sach he may ho tro (dung chung client + server, khong secret).
// Nguoi choi tu chon file ROM tren may (game minh so huu / homebrew) - site KHONG luu tru hay phat tan ROM.

/** Ban EmulatorJS ghim co dinh (khong dung "latest" -> CDN doi ban khong lam vo trang). */
export const EMULATORJS_VERSION = "4.2.3";
export const EMULATORJS_CDN = `https://cdn.emulatorjs.org/${EMULATORJS_VERSION}/data/`;

export const ARCADE_SYSTEMS = Object.freeze([
  { core: "nes", label: "NES / Famicom", exts: ["nes", "fds", "unf", "unif"] },
  { core: "snes", label: "Super Nintendo", exts: ["sfc", "smc", "fig", "swc"] },
  { core: "gb", label: "Game Boy / Color", exts: ["gb", "gbc", "dmg"] },
  { core: "gba", label: "Game Boy Advance", exts: ["gba"] },
  { core: "nds", label: "Nintendo DS", exts: ["nds"] },
  { core: "n64", label: "Nintendo 64", exts: ["n64", "z64", "v64"] },
  { core: "segaMD", label: "Sega Mega Drive", exts: ["md", "gen", "smd", "bin"] },
  { core: "segaMS", label: "Sega Master System", exts: ["sms"] },
  { core: "segaGG", label: "Sega Game Gear", exts: ["gg"] },
  { core: "pce", label: "PC Engine", exts: ["pce"] },
  { core: "atari2600", label: "Atari 2600", exts: ["a26"] },
  { core: "ngp", label: "Neo Geo Pocket", exts: ["ngp", "ngc"] },
  { core: "ws", label: "WonderSwan", exts: ["ws", "wsc"] },
]);

export const ARCADE_CORES = ARCADE_SYSTEMS.map((s) => s.core);
export const ARCADE_ACCEPT = ARCADE_SYSTEMS.flatMap((s) => s.exts.map((e) => `.${e}`)).concat(".zip", ".7z").join(",");
export const ARCADE_MAX_BYTES = 64 * 1024 * 1024; // 64 MB (N64 / NDS lon nhat ~ 32-64 MB)

/** Doan he may tu ten file (null = can nguoi dung chon, vd. file .zip). */
export function guessCore(fileName) {
  const ext = String(fileName || "").toLowerCase().split(".").pop();
  return ARCADE_SYSTEMS.find((s) => s.exts.includes(ext))?.core || null;
}

// Tin nhan giua trang /arcade va iframe sandbox (origin "null")
export const ARCADE_MSG = Object.freeze({
  ready: "atf-arcade:ready",
  rom: "atf-arcade:rom",
  started: "atf-arcade:started",
  error: "atf-arcade:error",
});
