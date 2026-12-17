// App Android "Ẩn danh" (thu muc android/ o goc repo). Phien ban + ten file: lib/apk.json (Gradle doc cung file nay).
// APK chi co tren web khi deploy.yml build + ky bang khoa that (secret APK_SIGNING_SEED) va dat file vao public/tai-ve/;
// buoc do truyen APK_SHA256 / APK_CERT_SHA256 / APK_BYTES vao bien moi truong runtime. Khong co bien = chua phat hanh
// -> trang hien "dang chuan bi", KHONG hien nut tai tro toi file khong ton tai.
import apk from "./apk.json";

export const APK_VERSION = apk.versionName;
export const APK_URL = `/tai-ve/${apk.file}`;
export const APK_FILE = apk.file;

const HEX64 = /^[0-9a-f]{64}$/;

/** @param {Record<string, string | undefined>} env */
export function apkRelease(env = process.env) {
  const sha = String(env.APK_SHA256 || "").trim().toLowerCase();
  if (!HEX64.test(sha)) return null;
  const cert = String(env.APK_CERT_SHA256 || "").trim().toLowerCase();
  const bytes = Number(env.APK_BYTES);
  return {
    version: APK_VERSION,
    url: APK_URL,
    file: APK_FILE,
    sha256: sha,
    cert: HEX64.test(cert) ? cert : "",
    bytes: Number.isFinite(bytes) && bytes > 0 ? Math.round(bytes) : 0,
  };
}

/** Dung luong de doc: 61440 -> "60 KB", 1572864 -> "1,5 MB" */
export function formatBytes(bytes) {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}

/** SHA-256 dang AA:BB:… (giong cach Android / apksigner hien) */
export function colonHex(hex) {
  return String(hex || "").toUpperCase().match(/.{2}/g)?.join(":") || "";
}
