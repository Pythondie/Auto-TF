// Tang du lieu v5 (lib/data): parser tren mau THAT (docs/data/samples), fetcher (timeout / retry / UA),
// circuit breaker, single-flight, last-good, va nghiem thu Phase 1: 100 request dong thoi -> <= 2 request moi nguon.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { parsePnj, parseSjc, parseXau, vnDateTime, loadGold } = await import("../lib/data/adapters/gold.ts");
const { parseVcb, parseEr, mergeFx, vcbDateTime, loadFx } = await import("../lib/data/adapters/fx.ts");
const { parseTermTable, termMonths, rateValue, agribankFragmentUrl, loadInterest } = await import("../lib/data/adapters/interest.ts");
const { fetchText, sourceUrl, sourceCounter, resetSourceCounter } = await import("../lib/data/fetcher.ts");
const { withCircuit, circuitStatus, resetCircuits } = await import("../lib/data/circuit.ts");
const { singleFlight, inflightCount, resetSingleFlight } = await import("../lib/data/single-flight.ts");
const { readLastGood, saveLastGood, validSnapshot, resetLastGoodMemory } = await import("../lib/data/last-good.ts");
const { loadLive, resolveData } = await import("../lib/data/load.ts");
const { toLegacyMarket } = await import("../lib/data/legacy-market.ts");
const { hhmmDdMm, hhmmDate, staleText } = await import("../lib/data/format.ts");
const { TTL, CIRCUIT, FETCH } = await import("../lib/data/ttl.ts");
const { SourceError } = await import("../lib/data/types.ts");

const sample = (name) => readFileSync(new URL(`../../docs/data/samples/${name}`, import.meta.url), "utf8");
const AT = "2026-12-09T14:11:54.000Z";
const SEED_AT = Date.parse(JSON.parse(readFileSync(new URL("../data/last-good/gold.json", import.meta.url), "utf8")).fetchedAt);

/** fetch gia: tra mau that theo URL, dem so lan goi tung host. */
function mockFetch({ status = {}, fail = [], delay = 20 } = {}) {
  const calls = [];
  const bodies = [
    [/pnj\.io/, "gold-pnj.json"], [/gold-api/, "gold-xau.json"], [/sjc\.com\.vn/, "gold-sjc-403.html"], [/pXML/i, "fx-vcb.xml"],
    [/er-api/, "fx-er-api.json"], [/vietinbank/, "interest-vietinbank.html"], [/agribank.*wcm/, "interest-agribank.html"], [/agribank.*lai-suat-tien-gui/, "interest-agribank-page.html"],
  ];
  const impl = async (url, init) => {
    calls.push({ url, init });
    await new Promise((r) => setTimeout(r, delay));
    if (fail.some((re) => re.test(url))) throw new TypeError("fetch failed");
    const code = Object.entries(status).find(([re]) => new RegExp(re).test(url))?.[1] ?? (/sjc\.com\.vn/.test(url) ? 403 : 200);
    const file = bodies.find(([re]) => re.test(url))?.[1];
    if (!file) throw new TypeError(`fetch failed: ${url}`);
    return new Response(sample(file), { status: code });
  };
  impl.calls = calls;
  impl.hosts = () => calls.reduce((m, c) => ({ ...m, [new URL(c.url).host]: (m[new URL(c.url).host] || 0) + 1 }), {});
  return impl;
}

function quiet() {
  const logs = [];
  const orig = { warn: console.warn, info: console.info };
  console.warn = (...a) => logs.push(a.join(" "));
  console.info = (...a) => logs.push(a.join(" "));
  return { logs, restore: () => Object.assign(console, orig) };
}

function reset() {
  resetSingleFlight();
  resetCircuits();
  resetLastGoodMemory();
  resetSourceCounter();
  for (const k of Object.keys(process.env)) if (k.startsWith("DATA_")) delete process.env[k];
}

test("TTL dung bang spec 1.3 (fx >= 15 phut), circuit 3 loi / 10 phut, fetch 5 giay + UA ro rang", () => {
  assert.deepEqual([TTL.gold.cache, TTL.gold.revalidate, TTL.gold.lastGoodMaxAge], [600, 600, 48 * 3600]);
  assert.ok(TTL.fx.cache >= 900);
  assert.deepEqual([TTL.fx.revalidate, TTL.fx.lastGoodMaxAge], [900, 7 * 86400]);
  assert.deepEqual([TTL.interest.cache, TTL.interest.revalidate, TTL.interest.lastGoodMaxAge], [21600, 21600, 30 * 86400]);
  assert.equal(TTL.tuVi.cache, 86400);
  assert.deepEqual([CIRCUIT.failThreshold, CIRCUIT.openMs], [3, 600_000]);
  assert.equal(FETCH.timeoutMs, 5000);
  assert.equal(FETCH.userAgent, "diejj-bot/1.0 (+https://diejj.vercel.app)");
});

test("parser gold tren mau that: PNJ (nghin dong/chi -> dong/luong, gio VN), XAU; SJC dung shape cu", () => {
  const pnj = parsePnj(JSON.parse(sample("gold-pnj.json")), AT);
  assert.equal(pnj.length, 7);
  const sjcBar = pnj.find((g) => g.id === "pnj:SJC");
  assert.deepEqual([sjcBar.buy, sjcBar.sell, sjcBar.unit], [132_500_000, 136_500_000, "VND/lượng"]);
  assert.equal(sjcBar.updatedAt, "2026-12-09T07:58:45.000Z"); // "09/12/2026 14:58:45" gio Viet Nam
  assert.ok(pnj.every((g) => g.buy > 0 && g.sell >= g.buy));
  const xau = parseXau(JSON.parse(sample("gold-xau.json")), AT);
  assert.equal(xau.unit, "USD/oz");
  assert.ok(xau.sell > 1000);
  const sjc = parseSjc({ data: [{ TypeName: "Vàng SJC 1L", BranchName: "Hà Nội", BuyValue: 1, SellValue: 2 }, { TypeName: "Vàng SJC 1L", BranchName: "Hồ Chí Minh", BuyValue: 84_000_000, SellValue: 86_000_000 }] }, AT);
  assert.deepEqual(sjc.map((g) => [g.buy, g.sell]), [[84_000_000, 86_000_000]]);
  assert.throws(() => parsePnj({ data: [] }, AT), SourceError);
  assert.throws(() => parseXau({ price: 0 }, AT), SourceError);
  assert.equal(vnDateTime("bad", AT), AT);
});

test("parser fx: Vietcombank XML bang regex (- = null), open.er-api, ghep bo sung ma thieu", () => {
  const vcb = parseVcb(sample("fx-vcb.xml"), AT);
  assert.equal(vcb.length, 20);
  const usd = vcb.find((x) => x.code === "USD");
  assert.deepEqual([usd.buy, usd.transfer, usd.sell], [25730, 25760, 26140]);
  const dkk = vcb.find((x) => x.code === "DKK");
  assert.equal(dkk.buy, null); // "-" -> khong mua tien mat, KHONG thanh 0
  assert.ok(dkk.transfer > 0);
  assert.equal(vcbDateTime("12/9/2026 8:54:15 PM", AT), "2026-12-09T13:54:15.000Z");
  assert.equal(vcbDateTime("12/9/2026 12:05:00 AM", AT), "2026-12-08T17:05:00.000Z");
  const er = parseEr(JSON.parse(sample("fx-er-api.json")), AT);
  assert.ok(er.mid.USD > 20000);
  const all = mergeFx(vcb, er);
  assert.ok(all.find((x) => x.code === "USD").mid > 20000);
  assert.ok(all.some((x) => x.code === "TWD" && x.source === "open.er-api" && x.buy === null && x.mid > 0));
  assert.throws(() => parseVcb("<html>Just a moment</html>", AT), SourceError);
});

test("parser lai suat tren mau HTML that (VietinBank, Agribank): cot VND, ky han thang, bo duoi 1 thang", () => {
  const vtb = parseTermTable(sample("interest-vietinbank.html"), "vietinbank", "VietinBank", AT);
  const agr = parseTermTable(sample("interest-agribank.html"), "agribank", "Agribank", AT);
  const rate = (rows, m) => rows.find((r) => r.termMonths === m)?.rate;
  assert.deepEqual([rate(vtb, 0), rate(vtb, 1), rate(vtb, 6), rate(vtb, 12), rate(vtb, 24), rate(vtb, 36)], [0.1, 2.1, 3, 5.4, 5.5, 5.5]);
  assert.deepEqual([rate(agr, 1), rate(agr, 3), rate(agr, 6), rate(agr, 12), rate(agr, 24)], [2.6, 2.9, 3.5, 5.4, 5.5]);
  assert.ok([...vtb, ...agr].every((r) => r.rate > 0 && r.rate < 20 && r.currency === "VND"));
  assert.equal(new Set(vtb.map((r) => r.termMonths)).size, vtb.length);
  assert.deepEqual(["Không kỳ hạn", "6 Tháng", "Từ 1 tháng đến dưới 2 tháng", "Trên 12 tháng đến 13 tháng", "Trên 13 tháng đến dưới 18 tháng", "Trên 36 tháng", "Dưới 1 tháng", "Tiền gửi thanh toán"].map(termMonths), [0, 6, 1, 13, 14, 37, null, null]);
  assert.deepEqual(["2,6 %", "5.4%", "-", "0 %", "25%"].map(rateValue), [2.6, 5.4, null, null, null]);
  assert.match(agribankFragmentUrl(sample("interest-agribank-page.html")), /^https:\/\/www\.agribank\.com\.vn\/wcm\/connect\/.+lai-suat-cn/);
  assert.throws(() => parseTermTable("<table><tr><td>x</td></tr></table>", "x", "X", AT), SourceError);
});

test("fetcher: UA diejj-bot, khong Referer; 403 KHONG thu lai; 5xx / loi mang thu lai dung 1 lan; timeout", async () => {
  const seen = [];
  const f403 = async (url, init) => { seen.push(init); return new Response("challenge", { status: 403 }); };
  await assert.rejects(fetchText("https://sjc.com.vn/x", { fetchImpl: f403 }), (e) => e.kind === "http" && e.status === 403);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].headers["User-Agent"], "diejj-bot/1.0 (+https://diejj.vercel.app)");
  assert.ok(!Object.keys(seen[0].headers).some((h) => /referer/i.test(h)));

  let n = 0;
  const flaky = async () => (++n === 1 ? new Response("x", { status: 503 }) : new Response("ok"));
  assert.equal(await fetchText("https://a.example/", { fetchImpl: flaky }), "ok");
  assert.equal(n, 2);

  let m = 0;
  const dead = async () => { m++; throw new TypeError("fetch failed"); };
  await assert.rejects(fetchText("https://b.example/", { fetchImpl: dead }), (e) => e.kind === "network");
  assert.equal(m, 2);

  const hang = (url, init) => new Promise((_, rej) => init.signal.addEventListener("abort", () => rej(new Error("aborted"))));
  await assert.rejects(fetchText("https://c.example/", { fetchImpl: hang, timeoutMs: 30, retries: 0 }), (e) => e.kind === "timeout");
});

test("fetcher: timeout bao ca luc doc body (nguon gui header roi treo body -> khong treo request)", async () => {
  // Header 200 ve ngay, body KHONG bao gio ket thuc va bo qua signal (truong hop xau nhat)
  const stall = () => Promise.resolve(new Response(new ReadableStream({ start() {} }), { status: 200 }));
  const t0 = Date.now();
  await assert.rejects(fetchText("https://d.example/", { fetchImpl: stall, timeoutMs: 40, retries: 1 }), (e) => e.kind === "timeout");
  assert.ok(Date.now() - t0 < 1500, "phai dung trong ~2 x timeout + 300ms cho lan thu lai");
});

test("sourceUrl: ENV ghi de URL (kiem thu nguon chet), 'off' tat nguon", () => {
  reset();
  assert.equal(sourceUrl("DATA_X_URL", "https://a"), "https://a");
  process.env.DATA_X_URL = "https://invalid.example";
  assert.equal(sourceUrl("DATA_X_URL", "https://a"), "https://invalid.example");
  process.env.DATA_X_URL = "off";
  assert.equal(sourceUrl("DATA_X_URL", "https://a"), null);
  reset();
});

test("circuit: 3 loi lien tiep -> open (log 'open'), khong goi nguon; het 10 phut -> half-open 1 request -> closed/open", async () => {
  reset();
  const q = quiet();
  let t = 1_000_000;
  const now = () => t;
  let calls = 0;
  const bad = async () => { calls++; throw new SourceError("http", "HTTP 403", 403); };
  for (let i = 0; i < 3; i++) await assert.rejects(withCircuit("gold:sjc", bad, now));
  assert.equal(circuitStatus("gold:sjc"), "open");
  assert.ok(q.logs.some((l) => /circuit gold:sjc: open/.test(l)));
  await assert.rejects(withCircuit("gold:sjc", bad, now), (e) => e.kind === "circuit-open");
  assert.equal(calls, 3); // dang open: KHONG goi nguon
  t += CIRCUIT.openMs + 1;
  await assert.rejects(withCircuit("gold:sjc", bad, now)); // half-open thu 1 lan -> loi -> open lai
  assert.equal(calls, 4);
  assert.equal(circuitStatus("gold:sjc"), "open");
  t += CIRCUIT.openMs + 1;
  assert.equal(await withCircuit("gold:sjc", async () => "ok", now), "ok");
  assert.equal(circuitStatus("gold:sjc"), "closed");
  q.restore();
});

test("single-flight: 100 loi goi dong thoi -> 1 lan chay that, xong thi xoa key", async () => {
  let runs = 0;
  const job = () => singleFlight("k", async () => { runs++; await new Promise((r) => setTimeout(r, 20)); return runs; });
  const out = await Promise.all(Array.from({ length: 100 }, job));
  assert.equal(runs, 1);
  assert.ok(out.every((v) => v === 1));
  assert.equal(inflightCount(), 0);
  // grace: ket qua thanh cong duoc giu them -> request den tre van dung chung; loi thi xoa ngay
  let late = 0;
  await singleFlight("g", async () => ++late, 60);
  assert.equal(await singleFlight("g", async () => ++late, 60), 1);
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(await singleFlight("g", async () => ++late, 0), 2);
  let fails = 0;
  await assert.rejects(singleFlight("e", async () => { fails++; throw new Error("x"); }, 60));
  await assert.rejects(singleFlight("e", async () => { fails++; throw new Error("x"); }, 60));
  assert.equal(fails, 2);
});

test("NGHIEM THU 1.6: 100 request dong thoi -> gold <= 2 request nguon (PNJ + XAU), fx 2, interest 2", async () => {
  reset();
  const q = quiet();
  for (const [resource, expected] of [["gold", { "edge-api.pnj.io": 1, "api.gold-api.com": 1 }], ["fx", { "portal.vietcombank.com.vn": 1, "open.er-api.com": 1 }], ["interest", { "www.vietinbank.vn": 1, "www.agribank.com.vn": 1 }]]) {
    const f = mockFetch();
    const results = await Promise.all(Array.from({ length: 100 }, () => resolveData(resource, () => loadLive(resource, f))));
    assert.deepEqual(f.hosts(), expected, resource);
    assert.ok(Math.max(...Object.values(f.hosts())) <= 2);
    assert.ok(results.every((r) => r && !r.stale && r.data.length > 0));
  }
  assert.deepEqual(sourceCounter().rounds, { gold: 1, fx: 1, interest: 1 });
  q.restore();
});

test("PNJ loi -> du phong SJC (403 tu may chu nuoc ngoai) -> resource loi -> last-good; 3 lan -> circuit gold open, lan 4 khong goi nguon", async () => {
  reset();
  const q = quiet();
  const now = () => SEED_AT + 3600_000; // 1 gio sau ban seed (con han 48 gio)
  const f = mockFetch({ fail: [/pnj\.io/] });
  for (let i = 0; i < 3; i++) {
    const r = await resolveData("gold", () => loadLive("gold", f), now);
    assert.equal(r.source, "last-good");
    assert.equal(r.stale, true);
    assert.equal(r.fetchedAt, new Date(SEED_AT).toISOString());
    assert.ok(r.data.every((g) => g.buy > 0 && g.sell > 0));
  }
  assert.equal(circuitStatus("gold"), "open");
  assert.ok(q.logs.some((l) => /circuit gold: open/.test(l)));
  const before = f.calls.length;
  const r4 = await resolveData("gold", () => loadLive("gold", f), now);
  assert.equal(r4.source, "last-good");
  assert.equal(f.calls.length, before); // circuit open: khong goi nguon
  q.restore();
});

test("nguon chet (ENV URL sai) + last-good qua han -> null (UI: Nguon dang bao tri), KHONG bia so", async () => {
  reset();
  const q = quiet();
  process.env.DATA_GOLD_PNJ_URL = "https://invalid.example/pnj";
  process.env.DATA_GOLD_SJC_URL = "off";
  const f = mockFetch();
  const late = () => SEED_AT + (TTL.gold.lastGoodMaxAge + 60) * 1000;
  assert.equal(await resolveData("gold", () => loadLive("gold", f), late), null);
  assert.ok(f.calls.some((c) => c.url.startsWith("https://invalid.example")));
  reset();
  q.restore();
});

test("last-good: ban trong bo nho moi hon file seed duoc uu tien; snapshot co so 0 / NaN bi loai", async () => {
  reset();
  const now = SEED_AT + 3600_000;
  const seed = await readLastGood("fx", now);
  assert.ok(seed && seed.data.length >= 15);
  const newer = { data: [{ code: "USD", name: "Đô la Mỹ", buy: 1, transfer: 2, sell: 3, mid: null, source: "Vietcombank", updatedAt: AT }], fetchedAt: new Date(now - 1000).toISOString(), sources: ["Vietcombank"] };
  saveLastGood("fx", newer);
  assert.equal((await readLastGood("fx", now)).fetchedAt, newer.fetchedAt);
  assert.equal(validSnapshot("gold", { data: [{ id: "a", name: "A", buy: 0, sell: 1 }], fetchedAt: AT }), null);
  assert.equal(validSnapshot("gold", { data: [{ id: "a", name: "A", buy: NaN, sell: 1 }], fetchedAt: AT }), null);
  assert.equal(validSnapshot("fx", { data: [{ code: "USD", buy: null, transfer: null, sell: null, mid: null }], fetchedAt: AT }), null);
  assert.equal(validSnapshot("interest", { data: [], fetchedAt: AT }), null);
  reset();
});

test("adapter thanh cong mot phan: fx con open.er-api khi VCB chet; interest con 1 ngan hang; gold mat XAU van co gia trong nuoc", async () => {
  reset();
  const q = quiet();
  const fx = await loadFx(mockFetch({ fail: [/pXML/i] }));
  assert.deepEqual(fx.sources, ["open.er-api"]);
  assert.ok(fx.data.every((x) => x.mid > 0 && x.buy === null));
  const it = await loadInterest(mockFetch({ fail: [/vietinbank/] }));
  assert.deepEqual(it.sources, ["Agribank"]);
  const gold = await loadGold(mockFetch({ fail: [/gold-api/] }));
  assert.deepEqual(gold.sources, ["PNJ"]);
  await assert.rejects(loadGold(mockFetch({ fail: [/pnj\.io/] }))); // chi con gia the gioi -> KHONG coi la thanh cong
  q.restore();
  reset();
});

test("Agribank: manh HTML doi cho (404) -> doc lai duong dan tu trang khung", async () => {
  reset();
  const q = quiet();
  const base = mockFetch();
  let first = true;
  const f = async (url, init) => {
    if (first && /cmpntid=/.test(url)) {
      first = false;
      base.calls.push({ url, init });
      return new Response("not found", { status: 404 }); // lan dau: manh cu da doi cho
    }
    return base(url, init);
  };
  f.calls = base.calls;
  const it = await loadInterest(f);
  assert.ok(it.sources.includes("Agribank"));
  assert.ok(f.calls.some((c) => /lai-suat-tien-gui/.test(c.url)));
  q.restore();
  reset();
});

test("toLegacyMarket: shape cu cho Tien ich (gold, world quy doi, fx.vnd 18 ma), stale + staleAt, null khi khong co gi", () => {
  const gold = { data: [...parsePnj(JSON.parse(sample("gold-pnj.json")), AT), parseXau(JSON.parse(sample("gold-xau.json")), AT)], fetchedAt: AT, source: "cache", stale: false };
  const fx = { data: mergeFx(parseVcb(sample("fx-vcb.xml"), AT), parseEr(JSON.parse(sample("fx-er-api.json")), AT)), fetchedAt: "2026-12-09T10:00:00.000Z", source: "last-good", stale: true };
  const m = toLegacyMarket(gold, fx);
  assert.equal(m.gold.length, 7);
  assert.deepEqual(Object.keys(m.gold[0]).sort(), ["buy", "id", "name", "sell", "source"]);
  assert.ok(m.world.usdPerOz > 1000 && m.world.vndPerLuong > 1e7);
  assert.equal(Object.keys(m.fx.vnd).length, 18);
  assert.ok(Object.values(m.fx.vnd).every((v) => Number.isFinite(v) && v > 0));
  assert.equal(m.stale, true);
  assert.equal(m.staleAt, "2026-12-09T10:00:00.000Z");
  assert.equal(m.at, AT);
  assert.deepEqual(m.sources, ["PNJ", "gold-api.com", "open.er-api"], "so tren bang la ty gia trung binh open.er-api -> khong ghi Vietcombank");
  const vcbOnly = toLegacyMarket(null, { ...fx, data: parseVcb(sample("fx-vcb.xml"), AT) });
  assert.deepEqual(vcbOnly.sources, ["Vietcombank"], "open.er-api loi -> so la gia chuyen khoan VCB -> nguon Vietcombank");
  assert.equal(toLegacyMarket(null, null), null);
  assert.equal(toLegacyMarket(gold, null).fx, null);
});

test("dinh dang gio Viet Nam co dinh (khong lech hydrate): banner HH:mm dd/MM", () => {
  assert.equal(hhmmDdMm(AT), "21:11 09/12");
  assert.equal(hhmmDate(AT), "21:11 09/12/2026");
  assert.equal(staleText(AT), "Dữ liệu lúc 21:11 09/12 (nguồn đang cập nhật lại)");
  assert.equal(hhmmDdMm("x"), "");
});
