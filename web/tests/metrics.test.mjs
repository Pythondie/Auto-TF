// Do luong 0 dong (lib/metrics): kiem su kien bang allowlist, phan loai nguon, gop bo dem theo ngay (SQLite that).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const M = { ...(await import("../lib/metrics.js")), ...(await import("../lib/metrics-db.js")) };

function sqliteExec() {
  const db = new DatabaseSync(":memory:");
  const run = ({ sql, args = [] }) => {
    const p = db.prepare(sql);
    if (/^\s*select/i.test(sql)) return { rows: p.all(...args), rowsAffected: 0 };
    return { rows: [], rowsAffected: Number(p.run(...args).changes) };
  };
  return {
    execute: async (stmt) => run(stmt),
    batch: async (stmts) => { db.exec("BEGIN"); try { const o = stmts.map(run); db.exec("COMMIT"); return o; } catch (e) { db.exec("ROLLBACK"); throw e; } },
    all: (sql) => db.prepare(sql).all(),
  };
}

test("utilityOf: URL dep / ?app= / trang rieng -> nhan tien ich", () => {
  assert.equal(M.utilityOf("/gia-vang"), "tienich:vang");
  assert.equal(M.utilityOf("/gia-vang/ngay/01-12-2026"), "tienich:vang");
  assert.equal(M.utilityOf("/ngay-tot"), "huyenhoc:ngaytot");
  assert.equal(M.utilityOf("/que-sang"), "huyenhoc:quesang");
  assert.equal(M.utilityOf("/tarot"), "huyenhoc:tarot");
  assert.equal(M.utilityOf("/ai-viet", "tab=dich"), "aiwrite");
  assert.equal(M.utilityOf("/cinema"), "cinema");
  assert.equal(M.utilityOf("/rap-phim"), "cinema");
  assert.equal(M.utilityOf("/", "app=huyenhoc&tab=tuvi"), "huyenhoc:tuvi");
  assert.equal(M.utilityOf("/", "app=calculator&tab=abc"), "calculator");
  assert.equal(M.utilityOf("/"), null);
  assert.equal(M.utilityOf("/quyen-gop"), null);
});

test("pvPath: chi doan dau, chu thuong, bo ky tu la", () => {
  assert.equal(M.pvPath("/"), "/");
  assert.equal(M.pvPath("/gia-vang/ngay/01-12-2026?x=1"), "/gia-vang");
  assert.equal(M.pvPath("/Cinema"), "/cinema");
  assert.equal(M.pvPath("/<script>"), null);
  assert.equal(M.pvPath(`/${"a".repeat(50)}`), null);
});

test("classifySource: utm > referrer; nhom mang xa hoi / tim kiem; noi bo", () => {
  assert.equal(M.classifySource({}), "truc-tiep");
  assert.equal(M.classifySource({ ref: "www.google.com.vn" }), "google");
  assert.equal(M.classifySource({ ref: "l.facebook.com" }), "facebook");
  assert.equal(M.classifySource({ ref: "m.facebook.com", utm: "Zalo_Group!" }), "utm:zalo_group".replace("_", ""));
  assert.equal(M.classifySource({ ref: "zalo.me" }), "zalo");
  assert.equal(M.classifySource({ ref: "diejj.vercel.app", self: "diejj.vercel.app" }), "noi-bo");
  assert.equal(M.classifySource({ ref: "tndie34-abc.vercel.app", self: "diejj.vercel.app" }), "noi-bo");
  assert.equal(M.classifySource({ ref: "chatgpt.com" }), "ai-chat");
  assert.equal(M.classifySource({ ref: "blog.example.vn" }), "blog.example.vn");
  assert.equal(M.classifySource({ ref: "bad host/../x" }), "khac");
});

test("sanitizeEvent: allowlist ten + nhan; CTA la / nhan sai dinh dang bi bo", () => {
  assert.deepEqual(M.sanitizeEvent({ n: "cta", d: "aiviet-premium" }), { name: "cta", dim: "aiviet-premium" });
  assert.equal(M.sanitizeEvent({ n: "cta", d: "hack" }), null);
  assert.equal(M.sanitizeEvent({ n: "wl", d: "aiviet-premium" }), null, "wl chi server ghi");
  assert.equal(M.sanitizeEvent({ n: "use", d: "Tienich:Vang" }), null);
  assert.deepEqual(M.sanitizeEvent({ n: "use", d: "tienich:vang" }), { name: "use", dim: "tienich:vang" });
  assert.deepEqual(M.sanitizeEvent({ n: "visit", ref: "google.com" }), { name: "visit", dim: "google" });
  assert.equal(M.sanitizeEvent(null), null);
  const many = Array.from({ length: 50 }, () => ({ n: "pv", d: "/" }));
  assert.equal(M.aggregate(many).get("pv\u0000/"), M.MAX_BATCH, "toi da 20 su kien / lo");
});

test("recordCounts + metricsReport: cong don theo ngay gio VN, tong + bang tien ich", async () => {
  const exec = sqliteExec();
  const day1 = Date.parse("2026-12-26T17:30:00Z"); // 17:30 UTC 26/12 = 00:30 27/12 gio VN
  await M.recordCounts(exec, M.aggregate([{ n: "visit", ref: "google.com" }, { n: "pv", d: "/gia-vang" }, { n: "use", d: "tienich:vang" }, { n: "use", d: "tienich:vang" }, { n: "cta", d: "aiviet-premium" }]), day1);
  await M.recordCounts(exec, M.aggregate([{ n: "visit" }, { n: "use", d: "huyenhoc:tarot" }, { n: "use", d: "calculator" }]), day1 + 3600_000);
  await M.recordCounts(exec, [["wl", "aiviet-premium", 1]], day1);
  assert.deepEqual(exec.all("SELECT DISTINCT day FROM metric_daily").map((r) => r.day), ["2026-12-27"]);
  const r = await M.metricsReport(exec, 7, day1 + 7200_000);
  assert.equal(r.to, "2026-12-27");
  assert.equal(r.from, "2026-12-21");
  assert.deepEqual(r.totals, { visit: 2, pv: 1, use: 4, cta: 1, wl: 1 });
  assert.deepEqual(r.by.visit.map((v) => v.dim).sort(), ["google", "truc-tiep"]);
  assert.deepEqual(r.daily, [{ day: "2026-12-27", visit: 2, pv: 1 }]);
  const t = M.utilityTable(r);
  assert.equal(t.find((u) => u.dim === "tienich:vang").n, 2);
  assert.equal(t.find((u) => u.dim === "huyenhoc:tarot").n, 1);
  assert.equal(t.find((u) => u.dim === "*").n, 1, "calculator vao muc Khac");
  const old = await M.metricsReport(exec, 1, day1 + 3 * 86400_000);
  assert.equal(old.totals.use, 0, "ngoai khoang ngay -> khong tinh");
});

test("API /api/ev chan CSRF + bao cao chi admin + khong luu IP / cookie", () => {
  const ev = readFileSync(new URL("../app/api/ev/route.js", import.meta.url), "utf8");
  assert.match(ev, /guardMutation\(request\)/);
  assert.doesNotMatch(ev, /x-forwarded-for|cookies\(/i);
  const adm = readFileSync(new URL("../app/api/admin/metrics/route.js", import.meta.url), "utf8");
  assert.match(adm, /requireAdmin\(request\)/);
  const page = readFileSync(new URL("../app/thong-ke/page.js", import.meta.url), "utf8");
  assert.match(page, /isAdmin\(/);
  assert.match(page, /index: false/);
  const track = readFileSync(new URL("../app/_lib/track.js", import.meta.url), "utf8");
  assert.match(track, /globalPrivacyControl/);
  assert.match(track, /doNotTrack/);
});
