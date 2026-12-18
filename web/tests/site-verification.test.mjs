// Kiem thu the xac minh Google Search Console / Bing (lib/site-verification): nhan chuoi content hoac ca the meta,
// sai dinh dang / co ky tu HTML -> bo qua (khong chen duoc ma vao <head>).
import { test } from "node:test";
import assert from "node:assert/strict";

const { siteVerification, verificationToken } = await import("../lib/site-verification.js");

test("verificationToken: chuoi tran, ca the meta, khoang trang; ky tu la -> rong", () => {
  assert.equal(verificationToken("AbC123_xyz-987654"), "AbC123_xyz-987654");
  assert.equal(verificationToken('  <meta name="google-site-verification" content="AbC123_xyz-987654" />  '), "AbC123_xyz-987654");
  assert.equal(verificationToken("<meta name='msvalidate.01' content='0123456789ABCDEF0123456789ABCDEF' />"), "0123456789ABCDEF0123456789ABCDEF");
  for (const bad of ["", null, undefined, "short", 'x"><script>alert(1)</script>', "abc def ghi jkl", "a".repeat(200)]) {
    assert.equal(verificationToken(bad), "", String(bad));
  }
});

test("siteVerification: chua dat -> undefined; dat Google / Bing -> dung dang metadata.verification cua Next", () => {
  assert.equal(siteVerification({}), undefined);
  assert.deepEqual(siteVerification({ GOOGLE_SITE_VERIFICATION: "AbC123_xyz-987654" }), { google: "AbC123_xyz-987654" });
  assert.deepEqual(siteVerification({ BING_SITE_VERIFICATION: "0123456789ABCDEF" }), { other: { "msvalidate.01": "0123456789ABCDEF" } });
  assert.deepEqual(siteVerification({ GOOGLE_SITE_VERIFICATION: "<b>x</b>", BING_SITE_VERIFICATION: "0123456789ABCDEF" }), { other: { "msvalidate.01": "0123456789ABCDEF" } });
});
