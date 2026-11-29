// Tram Game Co Dien (/arcade): danh sach he may ho tro (dung chung client + server, khong secret).
// Nguoi choi tu chon file ROM tren may (game minh so huu / homebrew) - site KHONG luu tru hay phat tan ROM.

/** Ban EmulatorJS ghim co dinh (khong dung "latest" -> CDN doi ban khong lam vo trang). */
export const EMULATORJS_VERSION = "4.2.3";
export const EMULATORJS_CDN = `https://cdn.emulatorjs.org/${EMULATORJS_VERSION}/data/`;

/**
 * core      : ma he may dung trong giao dien / tin nhan
 * ejsCore   : loi libretro truyen vao EJS_core (ghi ro, khong de EmulatorJS tu doan)
 * bios      : EJS_biosUrl - "" = khong can BIOS (cac loi duoi deu chay khong BIOS)
 * exts      : duoi file nhan truc tiep (.zip / .7z nhan them, EmulatorJS tu giai nen)
 * pad       : he may chi can D-pad + A / B / Start / Select -> dung tay cam ao Glassmorphism cua site tren di dong
 *             (he may nhieu nut hon giu tay cam ao mac dinh cua EmulatorJS)
 */
export const ARCADE_SYSTEMS = Object.freeze([
  { core: "nes", pad: true, ejsCore: "fceumm", bios: "", label: "NES / Famicom", exts: ["nes", "unf", "unif"] },
  { core: "snes", ejsCore: "snes9x", bios: "", label: "Super Nintendo", exts: ["sfc", "smc", "fig", "swc"] },
  { core: "gb", pad: true, ejsCore: "gambatte", bios: "", label: "Game Boy / Color", exts: ["gb", "gbc", "dmg"] },
  { core: "gba", ejsCore: "mgba", bios: "", label: "Game Boy Advance", exts: ["gba"] },
  { core: "nds", ejsCore: "melonds", bios: "", label: "Nintendo DS", exts: ["nds"] },
  { core: "n64", ejsCore: "mupen64plus_next", bios: "", label: "Nintendo 64", exts: ["n64", "z64", "v64"] },
  { core: "segaMD", ejsCore: "genesis_plus_gx", bios: "", label: "Sega Mega Drive", exts: ["md", "gen", "smd", "bin"] },
  { core: "segaMS", pad: true, ejsCore: "smsplus", bios: "", label: "Sega Master System", exts: ["sms"] },
  { core: "segaGG", pad: true, ejsCore: "genesis_plus_gx", bios: "", label: "Sega Game Gear", exts: ["gg"] },
  { core: "pce", pad: true, ejsCore: "mednafen_pce", bios: "", label: "PC Engine", exts: ["pce"] },
  { core: "atari2600", ejsCore: "stella2014", bios: "", label: "Atari 2600", exts: ["a26"] },
  { core: "ngp", pad: true, ejsCore: "mednafen_ngp", bios: "", label: "Neo Geo Pocket", exts: ["ngp", "ngc"] },
  { core: "ws", ejsCore: "mednafen_wswan", bios: "", label: "WonderSwan", exts: ["ws", "wsc"] },
]);

export const ARCADE_CORES = ARCADE_SYSTEMS.map((s) => s.core);
export const ARCADE_ACCEPT = ARCADE_SYSTEMS.flatMap((s) => s.exts.map((e) => `.${e}`)).concat(".zip", ".7z").join(",");
export const ARCADE_MAX_BYTES = 64 * 1024 * 1024; // 64 MB (N64 / NDS lon nhat ~ 32-64 MB)
/** So byte dau file can doc de kiem tra header ROM (logo NDS nam o 0xC0, GB o 0x104). */
export const ROM_HEADER_BYTES = 0x200;

export const systemOf = (core) => ARCADE_SYSTEMS.find((s) => s.core === core) || null;

const extOf = (name) => String(name || "").toLowerCase().split(".").pop();

/** Doan he may tu ten file (null = can nguoi dung chon, vd. file .zip). */
export function guessCore(fileName) {
  const ext = extOf(fileName);
  return ARCADE_SYSTEMS.find((s) => s.exts.includes(ext))?.core || null;
}

/**
 * Kich thuoc toi thieu theo header iNES / NES 2.0 (16 + trainer + PRG x 16 KB + CHR x 8 KB).
 * Tra null khi khong tinh duoc (NES 2.0 dang so mu) -> bo qua kiem tra kich thuoc.
 */
function inesExpectedSize(h) {
  const nes2 = (h[7] & 0x0c) === 0x08;
  const prgHi = nes2 ? h[9] & 0x0f : 0;
  const chrHi = nes2 ? h[9] >> 4 : 0;
  if (prgHi === 0x0f || chrHi === 0x0f) return null;
  const prg = (prgHi << 8) | h[4];
  const chr = (chrHi << 8) | h[5];
  if (!prg) return 0; // khong co PRG ROM -> hong
  return 16 + (h[6] & 0x04 ? 512 : 0) + prg * 16384 + chr * 8192;
}

const startsWith = (bytes, sig, at = 0) => bytes.length >= at + sig.length && sig.every((b, i) => bytes[at + i] === b);
const ascii = (s) => [...s].map((c) => c.charCodeAt(0));
const LOGO_GB = [0xce, 0xed, 0x66, 0x66, 0xcc, 0x0d]; // dau logo Nintendo trong header Game Boy (0x104)
const LOGO_GBA = [0x24, 0xff, 0xae, 0x51, 0x69, 0x9a]; // dau logo Nintendo trong header GBA (0x04) / NDS (0xC0)

/** Kiem tra ROM NES: UNIF theo chu ky "UNIF"; iNES / NES 2.0 theo "NES\x1A" + kich thuoc khai bao trong header. */
function nesError(bytes, ext, size, bad) {
  if (ext === "unf" || ext === "unif") return startsWith(bytes, ascii("UNIF")) ? null : bad;
  if (bytes.length < 16 || !startsWith(bytes, [0x4e, 0x45, 0x53, 0x1a])) return bad;
  // File tai thieu / bi cat (header khai bao nhieu du lieu hon thuc te) -> loi gia lap chay ra man hinh den
  const need = inesExpectedSize(bytes);
  if (need === 0 || (need && size < need)) return "File ROM .nes bị hỏng hoặc tải thiếu dữ liệu – vui lòng chọn lại file .nes.";
  return null;
}

/** File nen: EmulatorJS tu giai nen (khong kiem tra duoc header ben trong o day). */
export function isArchive(bytes) {
  return startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]) || startsWith(bytes, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c]);
}

/** Thong bao loi ROM ro rang theo he may (vd. "vui long chon file .nes"). */
export function invalidRomMessage(core) {
  const sys = systemOf(core);
  return `File ROM không hợp lệ, vui lòng chọn file ${sys ? `.${sys.exts[0]}` : "ROM"}.`;
}

/**
 * Kiem tra nhanh ROM truoc khi chay (`bytes` = vai tram byte dau, `size` = kich thuoc that).
 * Tra null neu hop le, hoac chuoi loi hien len giao dien (thay vi man hinh den).
 */
export function validateRom(core, bytes, name, size = bytes.length) {
  if (!systemOf(core)) return "Hệ máy không được hỗ trợ.";
  if (!size) return "File ROM rỗng.";
  if (size > ARCADE_MAX_BYTES) return `File quá lớn – tối đa ${ARCADE_MAX_BYTES / 1048576} MB.`;
  if (isArchive(bytes)) return null;
  const ext = extOf(name);
  const bad = invalidRomMessage(core);
  // File text / HTML (tai nham trang web, file loi) khong bao gio la ROM
  const head = String.fromCharCode(...bytes.slice(0, 64)).trimStart();
  if (/^(<!doctype|<html|<\?xml|\{\s*")/i.test(head)) return bad;
  switch (core) {
    case "nes":
      return nesError(bytes, ext, size, bad);
    case "gb":
      return size >= 0x150 && startsWith(bytes, LOGO_GB, 0x104) ? null : bad;
    case "gba":
      return size >= 0xc0 && startsWith(bytes, LOGO_GBA, 0x04) ? null : bad;
    case "nds":
      return size >= 0x200 && startsWith(bytes, LOGO_GBA, 0xc0) ? null : bad;
    default:
      return size >= 512 ? null : bad;
  }
}

/** Chi so nut RetroPad cua EmulatorJS (gameManager.simulateInput(player, index, value)). */
export const ARCADE_BUTTONS = Object.freeze({ B: 0, Y: 1, SELECT: 2, START: 3, UP: 4, DOWN: 5, LEFT: 6, RIGHT: 7, A: 8, X: 9 });

// Tin nhan giua trang /arcade va iframe sandbox (origin "null")
export const ARCADE_MSG = Object.freeze({
  ready: "atf-arcade:ready", //        iframe -> trang: san sang nhan ROM
  rom: "atf-arcade:rom", //            trang -> iframe: { buffer, core, name }
  started: "atf-arcade:started", //    iframe -> trang: game dang chay
  error: "atf-arcade:error", //        iframe -> trang: { message }
  input: "atf-arcade:input", //        trang -> iframe: tay cam ao { button, down }
  key: "atf-arcade:key", //            trang -> iframe: phim bam khi focus o trang cha { keyCode, down }
  pad: "atf-arcade:pad", //            trang -> iframe: { pad } an / hien tay cam ao mac dinh cua EmulatorJS
  focus: "atf-arcade:focus", //        iframe -> trang: { focused } (iframe co nhan phim truc tiep khong)
});
