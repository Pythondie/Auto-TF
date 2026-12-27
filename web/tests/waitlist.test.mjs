// Waitlist do nhu cau (lib/waitlist + lib/waitlist-db): kiem dau vao, ghi / doi goi / go, thong ke tach email kiem thu.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const W = await import("../lib/waitlist.js");
const D = await import("../lib/waitlist-db.js");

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
  };
}

test("parseWaitlist: nguon + email + goi hop le; sai -> loi tieng Viet", () => {
  assert.deepEqual(W.parseWaitlist({ source: "aiviet-premium", email: "  A@Gmail.com ", plan: "thang" }), { ok: true, email: "a@gmail.com", source: "aiviet-premium", plan: "thang" });
  assert.equal(W.parseWaitlist({ source: "x", email: "a@gmail.com", plan: "le" }).ok, false);
  assert.equal(W.parseWaitlist({ source: "aiviet-premium", email: "abc", plan: "le" }).error, "Email chưa đúng định dạng.");
  assert.equal(W.parseWaitlist({ source: "gold-alert", email: "a@gmail.com", plan: "thang" }).ok, false, "goi khong thuoc nguon");
  assert.equal(W.parseWaitlist({ source: "gold-alert", email: "a@gmail.com", plan: "bien-dong" }).ok, true);
  assert.equal(W.maskEmail("nguyenvana@gmail.com"), "ng…a@gmail.com");
  for (const id of W.WAITLIST_IDS) assert.ok(W.WAITLIST_SOURCES[id].plans.length >= 2);
});

test("joinWaitlist / leaveWaitlist / waitlistStats: khoa email+nguon, doi goi, email kiem thu tach rieng", async () => {
  const exec = sqliteExec();
  assert.deepEqual(await D.joinWaitlist(exec, { email: "a@gmail.com", source: "aiviet-premium", plan: "le" }), { created: true });
  assert.deepEqual(await D.joinWaitlist(exec, { email: "a@gmail.com", source: "aiviet-premium", plan: "thang" }), { created: false });
  await D.joinWaitlist(exec, { email: "a@gmail.com", source: "tarot-report", plan: "le" });
  await D.joinWaitlist(exec, { email: "b@gmail.com", source: "aiviet-premium", plan: "thang" });
  await D.joinWaitlist(exec, { email: `smoke@${W.TEST_EMAIL_DOMAIN}`, source: "aiviet-premium", plan: "thang" });
  let st = await D.waitlistStats(exec);
  assert.equal(st.total, 3);
  assert.equal(st.test, 1);
  const ai = st.sources.find((s) => s.source === "aiviet-premium");
  assert.equal(ai.n, 2);
  assert.deepEqual(ai.plans.map((p) => [p.plan, p.n]), [["le", 0], ["thang", 2]], "gui lai = doi goi, khong nhan doi");
  assert.equal(JSON.stringify(st).includes("@"), false, "thong ke khong lo email");
  assert.equal(await D.leaveWaitlist(exec, "a@gmail.com", "tarot-report"), 1);
  assert.equal(await D.leaveWaitlist(exec, "b@gmail.com"), 1);
  st = await D.waitlistStats(exec);
  assert.equal(st.total, 1);
});

test("API /api/waitlist: CSRF, bay bot, rate limit nang, khong lo email da dang ky", () => {
  const src = readFileSync(new URL("../app/api/waitlist/route.js", import.meta.url), "utf8");
  assert.match(src, /guardMutation\(request\)/);
  assert.match(src, /body\.hp/);
  assert.match(src, /maskEmail/);
  const mw = readFileSync(new URL("../middleware.ts", import.meta.url), "utf8");
  assert.match(mw, /"\/api\/waitlist"/);
  const ui = readFileSync(new URL("../app/_components/WaitlistCta.js", import.meta.url), "utf8");
  assert.match(ui, /Không gửi quảng cáo/);
  assert.match(ui, /track\("cta", source\)/);
});
