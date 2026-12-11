// Kenh ho tro (chi server): bot Telegram (lien he chinh, /hotro) + email / trang ho tro tuy chon qua bien moi truong.
//   SUPPORT_EMAIL  dia chi email nhan ho tro (bo trong -> an)
//   SUPPORT_URL    trang ho tro ngoai, bat buoc https:// (bo trong -> an)
// Khong hard-code dia chi nao trong ma nguon.
import "server-only";
import { legalContact } from "./legal";

const EMAIL_RE = /^[^\s@<>"'()]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$/;

/** Email ho tro hop le hoac null. */
export function supportEmail(env = process.env) {
  const v = String(env.SUPPORT_EMAIL || "").trim();
  return EMAIL_RE.test(v) ? v : null;
}

/** URL ho tro https hop le hoac null (chan javascript:, http:, chuoi rac). */
export function supportUrl(env = process.env) {
  const v = String(env.SUPPORT_URL || "").trim();
  if (!v) return null;
  try {
    const u = new URL(v);
    return u.protocol === "https:" && !u.username && !u.password ? u.toString() : null;
  } catch {
    return null;
  }
}

/** { telegram: { telegram, url } | null, email, url } - moi kenh co the null. */
export function supportInfo(env = process.env) {
  return { telegram: legalContact(), email: supportEmail(env), url: supportUrl(env) };
}
