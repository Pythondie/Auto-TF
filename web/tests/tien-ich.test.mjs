// Gia vang / ty gia (lib/market parser), doi don vi (lib/units), tach viec tu ghi chu (lib/todo-text).
import test from "node:test";
import assert from "node:assert/strict";

const { parseSjc, parsePnj, parseXau, parseFx, fetchMarket, OZ_PER_LUONG, SOURCES } = await import("../lib/market.js");
const { UNIT_GROUPS, convert, formatNumber } = await import("../lib/units.js");
const { linesToTasks } = await import("../lib/todo-text.js");

const SJC = { success: true, data: [
  { TypeName: "Vàng SJC 1L, 10L, 1KG", BranchName: "Miền Bắc", BuyValue: 134000000, SellValue: 138020000 },
  { TypeName: "Vàng SJC 1L, 10L, 1KG", BranchName: "Hồ Chí Minh", BuyValue: 134000000, SellValue: 138000000 },
  { TypeName: "Nhẫn SJC 99,99", BranchName: "Hồ Chí Minh", Buy: "131,500", Sell: "134,500" },
  { TypeName: "Lỗi", BranchName: "Hồ Chí Minh", BuyValue: 0, SellValue: 0 },
] };
const PNJ = { data: [
  { masp: "N24K", tensp: "Nhẫn", giamua: "13150", giaban: "13450" },
  { masp: "RAW_24K", tensp: "x", giamua: "13000", giaban: "" },
  { masp: "18K", tensp: "750", giamua: "9700", giaban: "10100" },
] };
const FX = { result: "success", time_last_update_unix: 1764288000, rates: { USD: 1, VND: 26074, EUR: 0.86, JPY: 156 } };

test("parser gia vang: uu tien chi nhanh HCM, doi nghin / chi -> VND / luong, bo dong rong", () => {
  const sjc = parseSjc(SJC);
  assert.equal(sjc.length, 2);
  assert.equal(sjc[0].sell, 138_000_000);
  assert.deepEqual([sjc[1].buy, sjc[1].sell], [131_500_000, 134_500_000]);
  const pnj = parsePnj(PNJ);
  assert.deepEqual(pnj.map((g) => [g.id, g.buy, g.sell]), [["pnj:N24K", 131_500_000, 134_500_000], ["pnj:18K", 97_000_000, 101_000_000]]);
  assert.deepEqual(parseSjc({}), []);
  assert.equal(parseXau({ price: "x" }), null);
  assert.equal(parseXau({ price: 4100.5 }).usdPerOz, 4100.5);
});

test("ty gia: VND tren 1 don vi ngoai te; loi -> null", () => {
  const fx = parseFx(FX);
  assert.equal(fx.vnd.USD, 26074);
  assert.equal(Math.round(fx.vnd.EUR), Math.round(26074 / 0.86));
  assert.equal(Math.round(fx.vnd.JPY), 167);
  assert.equal(parseFx({ result: "error" }), null);
});

test("fetchMarket: gom nguon, nguon loi khong lam hong bang; quy doi vang the gioi ra VND / luong", async () => {
  const by = { [SOURCES.sjc]: SJC, [SOURCES.pnj]: PNJ, [SOURCES.xau]: { price: 4000 }, [SOURCES.fx]: FX };
  const fetchImpl = async (url) => (url === SOURCES.pnj ? new Response("x", { status: 500 }) : Response.json(by[url]));
  const m = await fetchMarket({ fetchImpl, now: 0 });
  assert.equal(m.gold.length, 2);
  assert.match(m.errors.pnj, /HTTP 500/);
  assert.equal(m.world.vndPerLuong, Math.round(4000 * OZ_PER_LUONG * 26074));
  assert.equal(m.at, "1970-01-01T00:00:00.000Z");
  const dead = await fetchMarket({ fetchImpl: async () => { throw new Error("offline"); } });
  assert.deepEqual([dead.gold, dead.world, dead.fx], [[], null, null]);
  assert.equal(Object.keys(dead.errors).length, 4);
});

test("doi don vi: chieu xuoi nguoc khop; vang, sao, nhiet do; don vi la -> NaN", () => {
  assert.equal(convert("mass", 1, "luong", "chi"), 10);
  assert.ok(Math.abs(convert("mass", 1, "luong", "ozt") - 1.2056) < 1e-4);
  assert.equal(convert("area", 1, "maubb", "saobb"), 10);
  assert.equal(convert("temp", 100, "c", "f"), 212);
  assert.ok(Math.abs(convert("temp", 0, "k", "c") + 273.15) < 1e-9);
  assert.equal(convert("data", 1, "GiB", "MiB"), 1024);
  assert.ok(Number.isNaN(convert("mass", 1, "kg", "xx")));
  assert.ok(Number.isNaN(convert("mass", "abc", "kg", "g")));
  for (const [id, g] of Object.entries(UNIT_GROUPS)) {
    if (id === "temp") continue;
    const ids = g.units.map((u) => u[0]);
    assert.equal(new Set(ids).size, ids.length, id);
    for (const u of g.units) assert.ok(Math.abs(convert(id, convert(id, 7, ids[0], u[0]), u[0], ids[0]) - 7) < 1e-9, `${id} ${u[0]}`);
  }
  assert.equal(formatNumber(1234.5), "1.234,5");
  assert.equal(formatNumber(NaN), "–");
  assert.match(formatNumber(1e-9), /e/);
});

test("linesToTasks: chi lay dong danh dau, cat 120 ky tu, toi da 30", () => {
  assert.deepEqual(linesToTasks("Kế hoạch\n- Mua sữa\n* gọi mẹ\n• tập gym\n[ ] nộp báo cáo\n[] dọn nhà\n1. học tiếng Anh\n2) đi ngủ sớm\n-không cách\n"), ["Mua sữa", "gọi mẹ", "tập gym", "nộp báo cáo", "dọn nhà", "học tiếng Anh", "đi ngủ sớm"]);
  assert.equal(linesToTasks(`- ${"a".repeat(300)}`)[0].length, 120);
  assert.equal(linesToTasks(Array.from({ length: 40 }, (_, i) => `- v${i}`).join("\n")).length, 30);
  assert.deepEqual(linesToTasks(null), []);
});
