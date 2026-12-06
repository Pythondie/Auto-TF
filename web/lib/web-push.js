// Web Push thuan node:crypto (khong them thu vien): ma hoa noi dung RFC 8291 (aes128gcm, RFC 8188)
// + xac thuc VAPID RFC 8292 (JWT ES256). Ham thuan / co the kiem thu bang vector RFC 8291 muc 5.
import crypto from "node:crypto";

const b64u = (buf) => Buffer.from(buf).toString("base64url");
const unb64u = (s) => Buffer.from(String(s || ""), "base64url");
const hmac = (key, data) => crypto.createHmac("sha256", key).update(data).digest();
// P-256: bac nhom n
const N = BigInt("0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551");

/** Kiem tra khoa cong khai P-256 dang khong nen (65 byte, 0x04||X||Y) va nam tren duong cong. */
export function validPublicKey(raw) {
  const buf = Buffer.isBuffer(raw) ? raw : unb64u(raw);
  if (buf.length !== 65 || buf[0] !== 4) return false;
  try {
    crypto.createPublicKey({ key: { kty: "EC", crv: "P-256", x: b64u(buf.subarray(1, 33)), y: b64u(buf.subarray(33)) }, format: "jwk" });
    return true;
  } catch {
    return false;
  }
}

/**
 * Ma hoa 1 thong diep cho 1 dang ky (RFC 8291). Tham so `asPrivate` + `salt` chi de kiem thu bang vector RFC;
 * binh thuong de trong -> sinh ngau nhien moi lan. Tra Buffer than request (header 86 byte + ban ma).
 */
export function encryptPayload(plaintext, { p256dh, auth }, { asPrivate, salt, rs = 4096 } = {}) {
  const uaPublic = unb64u(p256dh);
  const authSecret = unb64u(auth);
  if (!validPublicKey(uaPublic)) throw new Error("p256dh không hợp lệ");
  if (authSecret.length !== 16) throw new Error("auth không hợp lệ");
  const data = Buffer.from(plaintext);
  if (data.length > 3993) throw new Error("Nội dung push quá dài"); // 4096 - 86 header - 16 tag - 1 delimiter
  const ecdh = crypto.createECDH("prime256v1");
  if (asPrivate) ecdh.setPrivateKey(unb64u(asPrivate));
  else ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const secret = ecdh.computeSecret(uaPublic);
  const saltBuf = salt ? unb64u(salt) : crypto.randomBytes(16);

  const prkKey = hmac(authSecret, secret);
  const ikm = hmac(prkKey, Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic, Buffer.from([1])]));
  const prk = hmac(saltBuf, ikm);
  const cek = hmac(prk, Buffer.from("Content-Encoding: aes128gcm\0\x01")).subarray(0, 16);
  const nonce = hmac(prk, Buffer.from("Content-Encoding: nonce\0\x01")).subarray(0, 12);

  const cipher = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const body = Buffer.concat([cipher.update(Buffer.concat([data, Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const header = Buffer.alloc(21);
  saltBuf.copy(header, 0);
  header.writeUInt32BE(rs, 16);
  header[20] = asPublic.length;
  return Buffer.concat([header, asPublic, body]);
}

// ------------------------------------------------------------------ VAPID
/**
 * Cap khoa VAPID tu 32 byte bi mat bat ky (suy ra on dinh -> khong can them bien moi truong).
 * -> { publicKey (base64url 65 byte), privateKey (KeyObject) }.
 */
export function vapidFromSeed(seed) {
  const d = BigInt(`0x${Buffer.from(seed).toString("hex")}`) % (N - 1n) + 1n; // 1..n-1
  const priv = Buffer.from(d.toString(16).padStart(64, "0"), "hex");
  return vapidFromPrivate(b64u(priv));
}

/** Tu khoa rieng P-256 dang base64url (32 byte, nhu web-push generate-vapid-keys). */
export function vapidFromPrivate(privB64u) {
  const ecdh = crypto.createECDH("prime256v1");
  const d = unb64u(privB64u);
  ecdh.setPrivateKey(d);
  const pub = ecdh.getPublicKey();
  const privateKey = crypto.createPrivateKey({
    key: { kty: "EC", crv: "P-256", d: b64u(d), x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33)) },
    format: "jwk",
  });
  return { publicKey: b64u(pub), privateKey };
}

/** Header Authorization VAPID (RFC 8292) cho 1 endpoint. */
export function vapidAuthorization(endpoint, { publicKey, privateKey }, subject, now = Date.now()) {
  const aud = new URL(endpoint).origin;
  const head = b64u(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const claims = b64u(JSON.stringify({ aud, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject }));
  const sig = crypto.sign("sha256", Buffer.from(`${head}.${claims}`), { key: privateKey, dsaEncoding: "ieee-p1363" });
  return `vapid t=${head}.${claims}.${b64u(sig)}, k=${publicKey}`;
}

/** Chi chap nhan endpoint cua dich vu push that (tranh SSRF: may chu chi goi toi cac ten mien nay). */
const PUSH_HOSTS = [/\.googleapis\.com$/, /\.mozilla\.com$/, /\.mozaws\.net$/, /\.notify\.windows\.com$/, /\.push\.apple\.com$/];
export function validEndpoint(endpoint) {
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && !u.port && PUSH_HOSTS.some((re) => re.test(u.hostname)) && endpoint.length <= 1024;
  } catch {
    return false;
  }
}

/**
 * Gui 1 push. -> { ok, status, gone } (gone = dang ky het han / bi huy -> nen xoa).
 */
export async function sendPush(sub, payload, vapid, { subject, ttl = 12 * 3600, urgency = "normal", fetchImpl = fetch, timeoutMs = 8000 } = {}) {
  if (!validEndpoint(sub.endpoint)) return { ok: false, status: 0, gone: true };
  const body = encryptPayload(typeof payload === "string" ? payload : JSON.stringify(payload), sub.keys);
  const res = await fetchImpl(sub.endpoint, {
    method: "POST",
    headers: {
      Authorization: vapidAuthorization(sub.endpoint, vapid, subject),
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: String(ttl),
      Urgency: urgency,
    },
    body,
    signal: AbortSignal.timeout(timeoutMs),
  });
  return { ok: res.ok, status: res.status, gone: res.status === 404 || res.status === 410 };
}
