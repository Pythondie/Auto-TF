// Ty gia theo ngan hang (Phase 3): parser tren mau THAT (docs/data/samples/phase3, data-probe target=phase3),
// loadFxBank thanh cong mot phan (1 ngan hang chet van co 2 ngan hang con lai, khong bia so), 3 ngan hang chet -> nem.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const F = await import("../lib/data/adapters/fxbank.ts");
const { resetCircuits } = await import("../lib/data/circuit.ts");
const S = await import("../lib/data/snapshot.ts");
const { validSnapshot } = await import("../lib/data/last-good.ts");

const sample = (name) => readFileSync(new URL(`../../docs/data/samples/phase3/${name}`, import.meta.url), "utf8");
const AT = "2026-12-09T16:59:50.000Z";

test("so kieu Anh / kieu Viet: dau phan nghin, dau thap phan, ky hieu # &, '-' -> null", () => {
  assert.equal(F.enNumber("25,793"), 25793);
  assert.equal(F.enNumber("157.24"), 157.24);
  assert.equal(F.enNumber("5,841.47"), 5841.47);
  assert.equal(F.enNumber("-"), null);
  assert.equal(F.enNumber("0"), null);
  assert.equal(F.viNumber("#  25.605"), 25605);
  assert.equal(F.viNumber("155,60"), 155.6);
  assert.equal(F.viNumber("81.121,00"), 81121);
  assert.equal(F.viNumber("-"), null);
});

test("BIDV: 22 ma, bo dong menh gia USD(1-2-5), gio cap nhat theo gio VN", () => {
  const rows = F.parseBidv(JSON.parse(sample("fx-bidv-post.body")), AT);
  assert.equal(rows.length, 22);
  assert.ok(rows.every((r) => /^[A-Z]{3}$/.test(r.code) && r.bank === "bidv"));
  const usd = rows.find((r) => r.code === "USD");
  assert.deepEqual([usd.buyCash, usd.buyTransfer, usd.sell], [25793, 25793, 26173]);
  assert.equal(usd.updatedAt, "2026-12-09T04:07:00.000Z"); // 11:07 gio VN
  const cny = rows.find((r) => r.code === "CNY");
  assert.equal(cny.buyCash, null); // "-" -> null, KHONG fill 0
  assert.throws(() => F.parseBidv({ status: 1 }, AT), /BIDV/);
});

test("Techcombank: USD lay dong (50,100), ban ra chuyen khoan, gio VN gan nham 'Z' duoc tru 7 gio", () => {
  const rows = F.parseTechcombank(JSON.parse(sample("fx-tcb.body")), AT);
  assert.equal(rows.length, 13);
  const usd = rows.filter((r) => r.code === "USD");
  assert.equal(usd.length, 1);
  assert.deepEqual([usd[0].buyCash, usd[0].buyTransfer, usd[0].sell], [25756, 25770, 26150]);
  assert.equal(usd[0].updatedAt, "2026-12-09T11:00:23.928Z");
  assert.equal(F.tcbTime("2026-12-10T23:00:00.000Z", AT), AT); // sau gio lay -> gio lay
});

test("VietinBank: bang HTML render san, 19 ma, bo dong phu '& 24.865'", () => {
  const rows = F.parseVietinbank(sample("fx-vietinbank.body"), AT);
  assert.equal(rows.length, 19);
  const usd = rows.find((r) => r.code === "USD");
  assert.deepEqual([usd.buyCash, usd.buyTransfer, usd.sell], [25605, 25605, 26145]);
  const jpy = rows.find((r) => r.code === "JPY");
  assert.deepEqual([jpy.buyCash, jpy.buyTransfer, jpy.sell], [155.6, 156.1, 167.1]);
  assert.throws(() => F.parseVietinbank("<html>bảo trì</html>", AT), /VietinBank/);
});

test("vnDmy: tham so POST BIDV theo ngay gio Viet Nam", () => {
  assert.equal(F.vnDmy(Date.parse("2026-12-08T17:00:00Z")), "09/12/2026");
  assert.equal(F.vnDmy(Date.parse("2026-12-08T16:59:00Z")), "08/12/2026");
});

function mock({ fail = [] } = {}) {
  const calls = [];
  const impl = async (url, init) => {
    calls.push({ url, method: init?.method, body: init?.body });
    if (fail.some((re) => re.test(url))) throw new TypeError("fetch failed");
    if (/bidv/.test(url)) return new Response(sample("fx-bidv-post.body"));
    if (/techcombank/.test(url)) return new Response(sample("fx-tcb.body"));
    if (/vietinbank/.test(url)) return new Response(sample("fx-vietinbank.body"));
    throw new TypeError(`fetch failed: ${url}`);
  };
  impl.calls = calls;
  return impl;
}

test("loadFxBank: 3 request (BIDV la POST JSON), du 3 ngan hang; 1 ngan hang chet van tra 2 ngan hang con lai", async () => {
  resetCircuits();
  const ok = mock();
  const snap = await F.loadFxBank(ok);
  assert.equal(ok.calls.length, 3);
  const bidv = ok.calls.find((c) => /bidv/.test(c.url));
  assert.equal(bidv.method, "POST");
  assert.match(bidv.body, /^\{"data":"\d{2}\/\d{2}\/\d{4}"\}$/);
  assert.deepEqual(snap.sources, ["BIDV", "Techcombank", "VietinBank"]);
  assert.equal(snap.data.length, 54);
  assert.ok(validSnapshot("fxbank", snap));

  resetCircuits();
  const warn = console.warn;
  console.warn = () => {};
  try {
    const part = await F.loadFxBank(mock({ fail: [/techcombank/] }));
    assert.deepEqual(part.sources, ["BIDV", "VietinBank"]);
    assert.ok(part.data.every((r) => r.bank !== "techcombank"));
    resetCircuits();
    await assert.rejects(F.loadFxBank(mock({ fail: [/./] })), /không ngân hàng nào/);
  } finally {
    console.warn = warn;
    resetCircuits();
  }
});

test("snapshot fxbank: khoa bank-CODE, gia tri = mua chuyen khoan -> tien mat -> ban ra, khong fill 0", () => {
  assert.deepEqual(S.itemValue("fxbank", { buyCash: 25600, buyTransfer: 25650, sell: 26100 }), { value: 25650, unit: "VND" });
  assert.deepEqual(S.itemValue("fxbank", { buyCash: 680, buyTransfer: null, sell: 798 }), { value: 680, unit: "VND" });
  assert.deepEqual(S.itemValue("fxbank", { buyCash: null, buyTransfer: null, sell: null }), { value: null, unit: "VND" });
  assert.ok(S.RESOURCES.includes("fxbank"));
});
