// Dong goi tien ich trinh duyet "Ẩn danh" (web/extension/an-danh) thanh file .zip de tai ve tu /an-danh.
// Chay LUC BUILD (route force-static -> file tinh tren CDN, khong ton Vercel function). 0 phu thuoc: zip (deflate cua
// node:zlib) + ve icon PNG bang code. Ket qua tat dinh (thoi gian co dinh trong zip) -> cung ma nguon = cung file.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { deflateRawSync, deflateSync } from "node:zlib";

export const EXTENSION_DIR = "extension/an-danh";
export const EXTENSION_FILES = [
  "manifest.json", "hook.js", "bridge.js", "social.js", "tt-core.js", "tiktok.js", "background.js", "rules.json", "trackers.json", "popup.html", "popup.css", "popup.js", "HUONG-DAN.txt",
] as const;
export const ICON_SIZES = [16, 32, 48, 128] as const;
export const ZIP_NAME = "an-danh-trongdai.zip";

// --------------------------------------------------------------------------------------------- CRC32

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// --------------------------------------------------------------------------------------------- ZIP

export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

// 2026-11-28 00:00 (gio DOS) - co dinh de file zip tat dinh
const DOS_TIME = 0;
const DOS_DATE = ((2026 - 1980) << 9) | (11 << 5) | 28;

/** File .zip (deflate, UTF-8 ten file) tu danh sach file. */
export function zip(entries: ZipEntry[]): Uint8Array {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name, "utf8");
    const raw = Buffer.from(e.data);
    const packed = deflateRawSync(raw, { level: 9 });
    const useDeflate = packed.length < raw.length;
    const body = useDeflate ? packed : raw;
    const crc = crc32(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0x0800, 6); // UTF-8
    local.writeUInt16LE(useDeflate ? 8 : 0, 8);
    local.writeUInt16LE(DOS_TIME, 10);
    local.writeUInt16LE(DOS_DATE, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, name, body);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x0314, 4); // made by: UNIX, 2.0
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(useDeflate ? 8 : 0, 10);
    central.writeUInt16LE(DOS_TIME, 12);
    central.writeUInt16LE(DOS_DATE, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(0, 30); // extra + comment length
    central.writeUInt32LE(0, 34); // disk + internal attrs
    central.writeUInt32LE((0o100644 << 16) >>> 0, 38); // rw-r--r--
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += local.length + name.length + body.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locals, cd, end]));
}

// --------------------------------------------------------------------------------------------- icon PNG

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}

/** PNG RGBA tu ham mau theo toa do chuan hoa [-1, 1] (lay mau 4x4 / diem anh -> vien muot). */
export function png(size: number, color: (x: number, y: number) => [number, number, number, number]): Uint8Array {
  const rows = Buffer.alloc(size * (size * 4 + 1));
  const S = 4;
  for (let py = 0; py < size; py++) {
    rows[py * (size * 4 + 1)] = 0; // filter: none
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < S; sy++) {
        for (let sx = 0; sx < S; sx++) {
          const x = ((px + (sx + 0.5) / S) / size) * 2 - 1;
          const y = ((py + (sy + 0.5) / S) / size) * 2 - 1;
          const [cr, cg, cb, ca] = color(x, y);
          r += cr * ca; g += cg * ca; b += cb * ca; a += ca;
        }
      }
      const i = py * (size * 4 + 1) + 1 + px * 4;
      rows[i] = a ? Math.round(r / a) : 0;
      rows[i + 1] = a ? Math.round(g / a) : 0;
      rows[i + 2] = a ? Math.round(b / a) : 0;
      rows[i + 3] = Math.round((a / (S * S)) * 255);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return new Uint8Array(Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", deflateSync(rows, { level: 9 })), chunk("IEND", Buffer.alloc(0))]));
}

/** Icon "mat na" trang tren nen den bo goc (mau cua web: #000 / #FFF). */
export function maskIcon(x: number, y: number): [number, number, number, number] {
  // nen: hinh vuong bo goc ban kinh 0.42
  const k = 0.58;
  const qx = Math.max(Math.abs(x) - k, 0), qy = Math.max(Math.abs(y) - k, 0);
  if (Math.hypot(qx, qy) > 1 - k) return [0, 0, 0, 0];
  const bg: [number, number, number, number] = [12, 12, 12, 1];
  const yy = y - 0.04;
  const inEye = (cx: number) => Math.hypot(x - cx, (yy + 0.02) * 1.25) < 0.17;
  const inLobe = (cx: number) => Math.hypot(x - cx, yy * 1.15) < 0.36;
  const inBand = Math.abs(x) < 0.36 && Math.abs(yy) < 0.2;
  const mask = (inLobe(-0.36) || inLobe(0.36) || inBand) && !inEye(-0.34) && !inEye(0.34);
  return mask ? [255, 255, 255, 1] : bg;
}

// --------------------------------------------------------------------------------------------- dong goi

export interface ExtensionPack {
  zip: Uint8Array;
  version: string;
  name: string;
  permissions: string[];
  hosts: string[];
  files: string[];
}

/** Dong goi tien ich tu ma nguon (root = thu muc web/). homepage = trang huong dan tren web dang chay. */
export function buildExtension(root: string = process.cwd(), homepage?: string): ExtensionPack {
  const dir = join(root, EXTENSION_DIR);
  const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")) as {
    version: string; name: string; permissions?: string[]; host_permissions?: string[]; homepage_url?: string;
  };
  if (homepage) manifest.homepage_url = homepage;
  const entries: ZipEntry[] = EXTENSION_FILES.map((f) => ({
    name: f,
    data: f === "manifest.json" ? new TextEncoder().encode(`${JSON.stringify(manifest, null, 2)}\n`) : new Uint8Array(readFileSync(join(dir, f))),
  }));
  for (const s of ICON_SIZES) entries.push({ name: `icons/${s}.png`, data: png(s, maskIcon) });
  return {
    zip: zip(entries),
    version: manifest.version,
    name: manifest.name,
    permissions: manifest.permissions ?? [],
    hosts: manifest.host_permissions ?? [],
    files: entries.map((e) => e.name),
  };
}
