// Toi uu toc do (task 30): quy tac tai truoc theo y dinh (IntentPrefetch).
import { test } from "node:test";
import assert from "node:assert/strict";
import { prefetchTarget } from "../app/_lib/prefetch-target.js";

const here = new URL("https://diejj.vercel.app/gioi-thieu?x=1#top");
const a = (href, attrs = {}) => ({
  href: new URL(href, here).href,
  hasAttribute: (k) => k in attrs,
  getAttribute: (k) => (k in attrs ? attrs[k] : null),
});

test("tai truoc: link noi bo -> path + query chuan hoa", () => {
  assert.equal(prefetchTarget(a("/gia-vang"), here), "/gia-vang");
  assert.equal(prefetchTarget(a("/ty-gia/usd?b=vcb#bang"), here), "/ty-gia/usd?b=vcb");
  assert.equal(prefetchTarget(a("/"), here), "/");
  assert.equal(prefetchTarget(a("/cinema", { target: "_self" }), here), "/cinema");
});

test("tai truoc: bo qua link khong nen tai", () => {
  assert.equal(prefetchTarget(null, here), null);
  assert.equal(prefetchTarget(a("https://example.com/x"), here), null, "ten mien khac");
  assert.equal(prefetchTarget(a("/api/session"), here), null, "API");
  assert.equal(prefetchTarget(a("/tai-ve/an-danh-trongdai.apk"), here), null, "tai file");
  assert.equal(prefetchTarget(a("/_next/static/x.js"), here), null);
  assert.equal(prefetchTarget(a("/arcade/play?core=nes"), here), null, "iframe game");
  assert.equal(prefetchTarget(a("/gioi-thieu?x=1#faq"), here), null, "cung trang, chi doi #hash");
  assert.equal(prefetchTarget(a("/?app=chatai"), here), null, "deep link mo ung dung trong Sanh");
  assert.equal(prefetchTarget(a("/gia-vang", { target: "_blank" }), here), null, "tab moi");
  assert.equal(prefetchTarget(a("/gia-vang", { download: "" }), here), null);
  assert.equal(prefetchTarget(a("/gia-vang", { "data-no-prefetch": "" }), here), null);
  assert.equal(prefetchTarget({ ...a("/x"), href: { baseVal: "/x" } }, here), null, "<a> trong SVG");
  assert.equal(prefetchTarget(a("mailto:a@b.c"), here), null);
});
