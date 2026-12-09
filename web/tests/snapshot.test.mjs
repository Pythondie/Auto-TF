// Kho lich su v5 Phase 2 (lib/data/snapshot.ts, backfill.ts, adapters/history.ts, last-good DB):
// SQLite that trong bo nho (node:sqlite) qua executor giong @libsql/client -> kiem upsert / idempotent / chuoi ngay that.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const S = await import("../lib/data/snapshot.ts");
const { parsePnjHistory, parseVcbHistory, pnjHistoryPrice, HISTORY_SOURCES } = await import("../lib/data/adapters/history.ts");
const { runBackfill } = await import("../lib/data/backfill.ts");
const { readLastGood, setLastGoodDb, resetLastGoodMemory, validSnapshot } = await import("../lib/data/last-good.ts");
const { HISTORY, DB_LAST_GOOD } = await import("../lib/data/ttl.ts");

const seed = (r) => JSON.parse(readFileSync(new URL(`../data/last-good/${r}.json`, import.meta.url), "utf8"));
const hist = (name) => JSON.parse(readFileSync(new URL(`../../docs/data/samples/history/${name}.body`, import.meta.url), "utf8"));

/** Executor kieu @libsql/client tren SQLite moi (moi test 1 DB rieng). batch = 1 giao dich. */
function sqliteExec() {
  const db = new DatabaseSync(":memory:");
  const run = ({ sql, args = [] }) => {
    const p = db.prepare(sql);
    if (/^\s*select/i.test(sql)) return { rows: p.all(...args), rowsAffected: 0 };
    return { rows: [], rowsAffected: Number(p.run(...args).changes) };
  };
  const exec = {
    calls: 0,
    execute: async (stmt) => (exec.calls++, run(stmt)),
    batch: async (stmts) => {
      exec.calls++;
      db.exec("BEGIN");
      try {
        const out = stmts.map(run);
        db.exec("COMMIT");
        return out;
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    },
    count: () => Number(db.prepare("SELECT COUNT(*) AS n FROM data_snapshot").get().n),
    db,
  };
  return exec;
}

test("vnDay: ngay theo gio Viet Nam (UTC+7), addDays", () => {
  assert.equal(S.vnDay("2026-12-08T16:59:59Z"), "2026-12-08");
  assert.equal(S.vnDay("2026-12-08T17:00:00Z"), "2026-12-09");
  assert.equal(S.vnDay(Date.parse("2026-12-31T20:00:00Z")), "2027-01-01");
  assert.equal(S.addDays("2026-03-01", -1), "2026-02-28");
  assert.equal(S.addDays("2026-12-31", 1), "2027-01-01");
});

test("itemKey: duy nhat, on dinh, dung trong URL (gold 8 / fx 23 / interest 36 / fxbank 54 tren last-good that)", () => {
  const want = { gold: 8, fx: 23, interest: 36, fxbank: 54 };
  for (const r of S.RESOURCES) {
    const keys = seed(r).data.map((it) => S.itemKey(r, it));
    assert.equal(new Set(keys).size, keys.length, r);
    assert.equal(keys.length, want[r], r);
    for (const k of keys) assert.match(k, /^[A-Za-z0-9-]{1,48}$/);
  }
  assert.deepEqual(seed("gold").data.map((it) => S.itemKey("gold", it)), ["pnj-sjc", "pnj-n24k", "pnj-24k", "pnj-22k", "pnj-75", "pnj-58-5", "pnj-41", "world-xau"]);
  assert.equal(S.itemKey("interest", { bank: "agribank", termMonths: 0 }), "agribank-kkh");
  assert.equal(S.itemKey("interest", { bank: "vietinbank", termMonths: 12 }), "vietinbank-12m");
  assert.equal(S.itemKey("fxbank", { bank: "bidv", code: "USD" }), "bidv-USD");
});

test("itemValue: gia ban / ty gia chuyen khoan (fallback mid) / lai suat - khong co so -> null, khong fill 0", () => {
  assert.deepEqual(S.itemValue("gold", { sell: 136_500_000, unit: "VND/lượng" }), { value: 136_500_000, unit: "VND/lượng" });
  assert.deepEqual(S.itemValue("fx", { transfer: 25_850, mid: null, sell: 26_000 }), { value: 25_850, unit: "VND" });
  assert.deepEqual(S.itemValue("fx", { transfer: null, mid: 812.4, sell: null }), { value: 812.4, unit: "VND" });
  assert.equal(S.itemValue("fx", { transfer: 0, mid: null, sell: null }).value, null);
  assert.deepEqual(S.itemValue("interest", { rate: 4.7 }), { value: 4.7, unit: "%/năm" });
});

test("upsert: 3 lan chup cung ngay -> so dong khong doi, giu ban cuoi; ngay moi -> dong moi", async () => {
  const exec = sqliteExec();
  const snap = seed("gold");
  const n = snap.data.length;
  await S.writeSnapshot(exec, "gold", snap, "update");
  assert.equal(exec.count(), n);
  await S.writeSnapshot(exec, "gold", snap, "update"); // chay lai y het
  assert.equal(exec.count(), n);
  const later = { ...snap, fetchedAt: new Date(Date.parse(snap.fetchedAt) + 60_000).toISOString(), data: snap.data.map((it) => ({ ...it, sell: it.sell + 1000 })) };
  await S.writeSnapshot(exec, "gold", later, "update"); // ban moi hon trong ngay
  assert.equal(exec.count(), n, "khong tang sau lan 2");
  const row = exec.db.prepare("SELECT value_num, captured_at FROM data_snapshot WHERE item_key = 'pnj-sjc'").get();
  assert.equal(row.value_num, snap.data[0].sell + 1000);
  assert.equal(row.captured_at, later.fetchedAt);
  const nextDay = { ...snap, fetchedAt: new Date(Date.parse(snap.fetchedAt) + 86400_000).toISOString() };
  await S.writeSnapshot(exec, "gold", nextDay, "update");
  assert.equal(exec.count(), 2 * n);
});

test("upsert ignore (backfill): khong de len ngay da chup that", async () => {
  const exec = sqliteExec();
  const snap = seed("fx");
  await S.writeSnapshot(exec, "fx", snap, "update");
  const fake = { ...snap, data: snap.data.map((it) => ({ ...it, transfer: 1, mid: 1, buy: 1, sell: 1 })) };
  assert.equal(await S.writeSnapshot(exec, "fx", fake, "ignore"), 0);
  const usd = exec.db.prepare("SELECT value_num FROM data_snapshot WHERE item_key = 'USD'").get();
  assert.equal(usd.value_num, snap.data.find((x) => x.code === "USD").transfer);
});

test("readLatestSnapshot: ban moi nhat, dung thu tu, qua validSnapshot, co nguon", async () => {
  const exec = sqliteExec();
  assert.equal(await S.readLatestSnapshot(exec, "gold"), null);
  const snap = seed("gold");
  const older = { ...snap, fetchedAt: new Date(Date.parse(snap.fetchedAt) - 86400_000).toISOString() };
  await S.writeSnapshot(exec, "gold", older, "update");
  await S.writeSnapshot(exec, "gold", snap, "update");
  const got = await S.readLatestSnapshot(exec, "gold");
  assert.equal(got.fetchedAt, new Date(snap.fetchedAt).toISOString());
  assert.deepEqual(got.data, snap.data);
  assert.deepEqual(got.sources, ["PNJ", "gold-api.com"]);
  assert.ok(validSnapshot("gold", got));
  for (const r of ["fx", "interest"]) {
    await S.writeSnapshot(exec, r, seed(r), "update");
    const s = await S.readLatestSnapshot(exec, r);
    assert.deepEqual(s.data, seed(r).data);
    assert.deepEqual(s.sources, seed(r).sources);
  }
});

test("readSeries: CHI ngay co du lieu that (khong noi suy / fill 0), tang dan, cat theo range", async () => {
  const exec = sqliteExec();
  const now = Date.parse("2026-12-09T05:00:00Z");
  const item = seed("gold").data[0];
  for (const daysAgo of [0, 1, 5, 29, 30, 200]) {
    const at = new Date(now - daysAgo * 86400_000).toISOString();
    await S.writeSnapshot(exec, "gold", { data: [{ ...item, sell: 100_000_000 + daysAgo }], fetchedAt: at, sources: [] }, "update");
  }
  const s30 = await S.readSeries(exec, "gold", "pnj-sjc", 30, now);
  assert.deepEqual(s30.map((p) => p.date), ["2026-11-10", "2026-12-04", "2026-12-08", "2026-12-09"]);
  assert.ok(s30.every((p) => p.value > 0 && p.unit === "VND/lượng"));
  const s7 = await S.readSeries(exec, "gold", "pnj-sjc", 7, now);
  assert.equal(s7.length, 3);
  const s365 = await S.readSeries(exec, "gold", "pnj-sjc", HISTORY.maxDays, now);
  assert.equal(s365.length, 6);
  assert.deepEqual(S.sliceSeries(s365, 30, now), s30);
  assert.deepEqual(await S.readSeries(exec, "gold", "khong-co", 30, now), []);
  assert.deepEqual(Object.keys(HISTORY.ranges), ["7d", "30d", "90d", "365d"]);
});

test("adapter lich su: VCB / PNJ tren mau that (2024-12 -> 2026-12) ra dung ngay, dung khoa", () => {
  const vcb = parseVcbHistory(hist("vcb-exchangerates-1"));
  assert.equal(S.vnDay(vcb.fetchedAt), "2026-12-08");
  assert.equal(vcb.data.length, 20);
  assert.equal(vcb.data.find((x) => x.code === "USD").transfer, 25850);
  const old = parseVcbHistory(hist("vcb-exchangerates-730"));
  assert.equal(S.vnDay(old.fetchedAt), "2024-12-09");
  assert.equal(old.data.find((x) => x.code === "USD").transfer, 25157);
  const pnj = parsePnjHistory(hist("pnj-history-edge-1"));
  assert.deepEqual(pnj.data.map((it) => S.itemKey("gold", it)), ["pnj-sjc", "pnj-n24k", "pnj-24k", "pnj-22k", "pnj-75", "pnj-58-5", "pnj-41"]);
  assert.equal(S.vnDay(pnj.fetchedAt), "2026-12-08");
  assert.equal(pnj.data[0].sell, 136_500_000);
  assert.equal(parsePnjHistory(hist("pnj-history-edge-730")).data[0].sell, 85_200_000);
  for (const a of [30, 180, 365]) {
    assert.equal(parsePnjHistory(hist(`pnj-history-edge-${a}`)).data.length, 7, `pnj ${a}`);
    assert.equal(parseVcbHistory(hist(`vcb-exchangerates-${a}`)).data.length, 20, `vcb ${a}`);
  }
  // live va lich su cung y nghia: unit + ten giong adapter hien hanh
  const live = Object.fromEntries(seed("gold").data.map((it) => [it.id, it]));
  for (const it of pnj.data) assert.equal(it.name, live[it.id].name);
  assert.equal(pnjHistoryPrice("136.500"), 136_500_000);
  assert.equal(pnjHistoryPrice(""), null);
  assert.equal(pnjHistoryPrice("abc"), null);
  assert.equal(parseVcbHistory({ Data: [] }), null);
  assert.equal(parsePnjHistory({ locations: [] }), null);
  assert.equal(parsePnjHistory("<html>"), null);
});

test("backfill: chi ngay nguon tra that, sai ngay -> bo; chay lai khong goi nguon, khong them dong", async () => {
  const exec = sqliteExec();
  const now = Date.parse("2026-12-09T10:00:00Z");
  const bodies = {
    [HISTORY_SOURCES.vcb.url("2026-12-08")]: hist("vcb-exchangerates-1"),
    [HISTORY_SOURCES.pnj.url("2026-12-08")]: hist("pnj-history-edge-1"),
    [HISTORY_SOURCES.vcb.url("2026-11-09")]: hist("vcb-exchangerates-30"),
    [HISTORY_SOURCES.pnj.url("2026-11-09")]: hist("pnj-history-edge-30"),
    // nguon tra ban cua ngay KHAC (vd ngay nghi) -> khong duoc gan sang 2026-12-07
    [HISTORY_SOURCES.vcb.url("2026-12-07")]: hist("vcb-exchangerates-1"),
  };
  const calls = [];
  const getJson = async (url) => {
    calls.push(url);
    if (url.includes("2026-12-06")) throw new Error("HTTP 503");
    return bodies[url] ?? { Data: [], locations: [] };
  };
  const reports = await runBackfill({ exec, resources: ["gold", "fx"], days: 31, getJson, now, delayMs: 0 });
  const [gold, fx] = reports;
  assert.equal(gold.requested, 31);
  assert.equal(gold.ok, 2);
  assert.equal(fx.ok, 2);
  assert.ok(fx.missing.includes("2026-12-07"));
  assert.ok(fx.missing.includes("2026-12-06"));
  assert.equal(gold.from, "2026-11-08");
  assert.equal(gold.to, "2026-12-08");
  assert.equal(gold.firstDay, "2026-11-09");
  assert.equal(exec.count(), 2 * 7 + 2 * 20);
  assert.equal(exec.db.prepare("SELECT COUNT(*) AS n FROM data_snapshot WHERE captured_day = '2026-12-07'").get().n, 0);
  const series = await S.readSeries(exec, "fx", "USD", 31, now);
  assert.deepEqual(series.map((p) => [p.date, p.value]), [["2026-11-09", 25320], ["2026-12-08", 25850]]);
  // chay lai: 2 ngay da du -> khong goi nguon; cac ngay thieu goi lai; 0 dong moi
  calls.length = 0;
  const again = await runBackfill({ exec, resources: ["gold", "fx"], days: 31, getJson, now, delayMs: 0 });
  assert.equal(again[0].skipped, 2);
  assert.equal(again[0].requested, 29);
  assert.equal(again[0].written + again[1].written, 0);
  assert.ok(!calls.includes(HISTORY_SOURCES.vcb.url("2026-12-08")));
  // dry-run: khong DB
  const dry = await runBackfill({ exec: null, resources: ["fx"], days: 2, getJson, now, delayMs: 0 });
  assert.equal(dry[0].ok, 1);
  assert.equal(dry[0].written, 0);
});

test("last-good uu tien ban DB moi hon file; DB loi / cham -> van tra file, khong treo", async () => {
  const now = Date.parse(seed("gold").fetchedAt) + 3600_000;
  const fresher = { ...seed("gold"), fetchedAt: new Date(now - 60_000).toISOString() };
  try {
    resetLastGoodMemory();
    setLastGoodDb(async (r) => (r === "gold" ? fresher : null));
    assert.equal((await readLastGood("gold", now)).fetchedAt, fresher.fetchedAt);

    resetLastGoodMemory();
    setLastGoodDb(async () => { throw new Error("db down"); });
    assert.equal((await readLastGood("gold", now)).fetchedAt, seed("gold").fetchedAt);

    resetLastGoodMemory();
    let calls = 0;
    setLastGoodDb(() => { calls++; return new Promise(() => undefined); }); // treo mai mai
    const t = Date.now();
    assert.equal((await readLastGood("gold", now)).fetchedAt, seed("gold").fetchedAt);
    assert.ok(Date.now() - t < DB_LAST_GOOD.quickMs + 400, "co file -> chi cho quickMs");
    await readLastGood("gold", now + 1000); // dang co lan doc treo -> khong mo them
    assert.equal(calls, 1);

    // khong co ban nao trong han -> cho DB toi da timeoutMs roi tra null (khong treo)
    resetLastGoodMemory();
    setLastGoodDb(() => new Promise(() => undefined));
    const late = now + 30 * 86400_000;
    const t2 = Date.now();
    assert.equal(await readLastGood("gold", late), null);
    assert.ok(Date.now() - t2 < DB_LAST_GOOD.timeoutMs + 500);
  } finally {
    setLastGoodDb(null);
    resetLastGoodMemory();
  }
});

test("schema: CREATE IF NOT EXISTS chay lai an toan, co 2 chi muc cua spec", async () => {
  const exec = sqliteExec();
  await S.ensureSnapshotSchema(exec);
  for (const sql of S.SNAPSHOT_SCHEMA) exec.db.exec(sql);
  const idx = exec.db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'index' AND tbl_name = 'data_snapshot'").all();
  const names = idx.map((i) => i.name);
  assert.ok(names.includes("data_snapshot_day_uidx"));
  assert.ok(names.includes("data_snapshot_lookup_idx"));
  assert.match(idx.find((i) => i.name === "data_snapshot_day_uidx").sql, /UNIQUE INDEX .*\(resource, item_key, captured_day\)/);
});
