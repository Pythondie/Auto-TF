// Chu ky HMAC cho request API tu trinh duyet - dung chung client (app/_lib/api.js) + middleware.
// Khoa = token CSRF cua phien (khong phai bi mat toan cuc -> khong co khoa that nao nam trong bundle / NEXT_PUBLIC_).
// Muc dich: script goi thang API phai lay token + ky dung tung request; nonce + timestamp 5 phut chong phat lai.
export const SIG_HEADER = "x-atf-sig";
export const SIG_TS_HEADER = "x-atf-ts";
export const SIG_NONCE_HEADER = "x-atf-nonce";
export const SIG_WINDOW_MS = 5 * 60_000;

export function signatureBase(method: string, path: string, ts: number, nonce: string): string {
  return `${method.toUpperCase()}\n${path}\n${ts}\n${nonce}`;
}

export function toB64url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const keyCache = new Map<string, Promise<CryptoKey>>();

/** Header chu ky cho 1 request; {} neu trinh duyet khong co Web Crypto (ngu canh khong an toan) -> server chi ghi nhan. */
export async function signRequest(secret: string, method: string, path: string): Promise<Record<string, string>> {
  const subtle = globalThis.crypto?.subtle;
  if (!secret || !subtle) return {};
  let key = keyCache.get(secret);
  if (!key) {
    key = subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    keyCache.clear();
    keyCache.set(secret, key);
  }
  const ts = Date.now();
  const nonce = toB64url(globalThis.crypto.getRandomValues(new Uint8Array(16)));
  const sig = await subtle.sign("HMAC", await key, new TextEncoder().encode(signatureBase(method, path, ts, nonce)));
  return { [SIG_HEADER]: toB64url(new Uint8Array(sig)), [SIG_TS_HEADER]: String(ts), [SIG_NONCE_HEADER]: nonce };
}
