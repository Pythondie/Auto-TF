// Web Push thuan node:crypto (lib/web-push): vector RFC 8291 muc 5, VAPID ES256, chong SSRF endpoint.
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const { encryptPayload, sendPush, validEndpoint, validPublicKey, vapidAuthorization, vapidFromPrivate, vapidFromSeed } = await import("../lib/web-push.js");

const SUB = {
  p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
  auth: "BTBZMqHH6r4Tts7J_aSIgg",
};

test("RFC 8291 muc 5: ma hoa dung tung byte voi khoa / salt cua vector", () => {
  const body = encryptPayload("When I grow up, I want to be a watermelon", SUB, {
    asPrivate: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
    salt: "DGv6ra1nlYgDCS1FRnbzlw",
  });
  assert.equal(
    body.toString("base64url"),
    "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
  );
});

test("ma hoa ngau nhien moi lan; giai ma lai duoc bang khoa trinh duyet", () => {
  const ua = crypto.createECDH("prime256v1");
  ua.generateKeys();
  const auth = crypto.randomBytes(16);
  const sub = { p256dh: ua.getPublicKey().toString("base64url"), auth: auth.toString("base64url") };
  const a = encryptPayload("xin chào", sub);
  const b = encryptPayload("xin chào", sub);
  assert.notDeepEqual(a, b);
  // giai ma theo RFC 8291 (phia trinh duyet)
  const salt = a.subarray(0, 16);
  const asPub = a.subarray(21, 86);
  const hmac = (k, d) => crypto.createHmac("sha256", k).update(d).digest();
  const secret = ua.computeSecret(asPub);
  const ikm = hmac(hmac(auth, secret), Buffer.concat([Buffer.from("WebPush: info\0"), ua.getPublicKey(), asPub, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.from("Content-Encoding: aes128gcm\0\x01")).subarray(0, 16);
  const nonce = hmac(prk, Buffer.from("Content-Encoding: nonce\0\x01")).subarray(0, 12);
  const ct = a.subarray(86);
  const d = crypto.createDecipheriv("aes-128-gcm", cek, nonce);
  d.setAuthTag(ct.subarray(-16));
  const plain = Buffer.concat([d.update(ct.subarray(0, -16)), d.final()]);
  assert.equal(plain.subarray(0, -1).toString(), "xin chào");
  assert.equal(plain.at(-1), 2);
  assert.throws(() => encryptPayload("x".repeat(4000), sub), /quá dài/);
  assert.throws(() => encryptPayload("x", { ...sub, p256dh: Buffer.alloc(65, 4).toString("base64url") }), /p256dh/);
});

test("VAPID: suy ra on dinh tu seed, JWT ES256 kiem duoc bang khoa cong khai", () => {
  const seed = crypto.createHash("sha256").update("seed").digest();
  const v1 = vapidFromSeed(seed);
  assert.equal(v1.publicKey, vapidFromSeed(seed).publicKey);
  assert.ok(validPublicKey(v1.publicKey));
  const auth = vapidAuthorization("https://fcm.googleapis.com/fcm/send/abc", v1, "https://diejj.vercel.app", Date.parse("2026-11-28T00:00:00Z"));
  const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(auth);
  assert.ok(m);
  const claims = JSON.parse(Buffer.from(m[2], "base64url"));
  assert.equal(claims.aud, "https://fcm.googleapis.com");
  assert.equal(claims.sub, "https://diejj.vercel.app");
  assert.ok(claims.exp - Date.parse("2026-11-28T00:00:00Z") / 1000 <= 24 * 3600);
  const pub = Buffer.from(m[4], "base64url");
  const key = crypto.createPublicKey({ key: { kty: "EC", crv: "P-256", x: pub.subarray(1, 33).toString("base64url"), y: pub.subarray(33).toString("base64url") }, format: "jwk" });
  assert.ok(crypto.verify("sha256", Buffer.from(`${m[1]}.${m[2]}`), { key, dsaEncoding: "ieee-p1363" }, Buffer.from(m[3], "base64url")));
  const priv = crypto.createECDH("prime256v1");
  priv.generateKeys();
  assert.equal(vapidFromPrivate(priv.getPrivateKey().toString("base64url")).publicKey, priv.getPublicKey().toString("base64url"));
});

test("endpoint: chi dich vu push that qua https (chong SSRF)", () => {
  for (const ok of ["https://fcm.googleapis.com/fcm/send/x", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://web.push.apple.com/abc", "https://wns2-par02p.notify.windows.com/w/?token=x"]) assert.ok(validEndpoint(ok), ok);
  for (const bad of ["http://fcm.googleapis.com/x", "https://evil.com/fcm.googleapis.com", "https://fcm.googleapis.com:8443/x", "https://localhost/x", "https://googleapis.com.evil.io/x", "not a url"]) assert.ok(!validEndpoint(bad), bad);
});

test("sendPush: header dung chuan, 410 -> gone", async () => {
  const ua = crypto.createECDH("prime256v1");
  ua.generateKeys();
  const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { p256dh: ua.getPublicKey().toString("base64url"), auth: crypto.randomBytes(16).toString("base64url") } };
  const calls = [];
  const fetchImpl = async (url, init) => { calls.push({ url, init }); return new Response(null, { status: calls.length === 1 ? 201 : 410 }); };
  const v = vapidFromSeed(crypto.randomBytes(32));
  const r1 = await sendPush(sub, { title: "t" }, v, { subject: "mailto:a@b.c", fetchImpl });
  assert.deepEqual(r1, { ok: true, status: 201, gone: false });
  const h = calls[0].init.headers;
  assert.equal(h["Content-Encoding"], "aes128gcm");
  assert.match(h.Authorization, /^vapid t=/);
  assert.ok(Number(h.TTL) > 0);
  const r2 = await sendPush(sub, "x", v, { subject: "mailto:a@b.c", fetchImpl });
  assert.equal(r2.gone, true);
  const r3 = await sendPush({ ...sub, endpoint: "https://evil.com/x" }, "x", v, { subject: "mailto:a@b.c", fetchImpl });
  assert.equal(r3.ok, false);
  assert.equal(calls.length, 2);
});
