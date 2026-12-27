// Kho do luong + waitlist phia server: Turso (khi co TURSO_DATABASE_URL / TURSO_AUTH_TOKEN), nguoc lai SQLite trong bo nho
// instance (chay thu cuc bo / CI - mat khi khoi dong lai, bao cao ghi ro "bo nho tam"). CHI chay phia server.
import "server-only";
import { snapshotDb } from "@/lib/data/snapshot-db";

let memory = null;

async function memoryExec() {
  if (memory) return memory;
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(":memory:");
  const run = ({ sql, args = [] }) => {
    const p = db.prepare(sql);
    if (/^\s*select/i.test(sql)) return { rows: p.all(...args), rowsAffected: 0 };
    return { rows: [], rowsAffected: Number(p.run(...args).changes) };
  };
  memory = {
    execute: async (stmt) => run(stmt),
    batch: async (stmts) => {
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
  };
  return memory;
}

/** { exec, durable } - durable=false: dang dung bo nho tam (chua cau hinh Turso). */
export async function metricsStore() {
  const exec = snapshotDb();
  if (exec) return { exec, durable: true };
  return { exec: await memoryExec(), durable: false };
}

/** Host chinh thuc cua site (de nhan dien truy cap noi bo khi phan loai nguon). */
export function selfHost(request) {
  try {
    return new URL(request.url).hostname;
  } catch {
    return "";
  }
}

/** Tin tom tat cho lenh admin /thongke tren Telegram (HTML). */
export async function statsReply(days = 7) {
  const { metricsReport, utilityTable } = await import("@/lib/metrics-db");
  const { exec, durable } = await metricsStore();
  const { waitlistStats } = await import("@/lib/waitlist-db");
  const [r, wl] = await Promise.all([metricsReport(exec, days), waitlistStats(exec)]);
  const n = (v) => Number(v || 0).toLocaleString("vi-VN");
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const lines = [
    `📊 <b>Thống kê ${r.days} ngày</b> (${r.from} → ${r.to})${durable ? "" : " · ⚠️ bộ nhớ tạm"}`,
    `Lượt vào: <b>${n(r.totals.visit)}</b> · Xem trang: ${n(r.totals.pv)} · Mở tiện ích: ${n(r.totals.use)} · Bấm CTA: ${n(r.totals.cta)}`,
    "",
    "<b>Tiện ích</b>",
    ...utilityTable(r).filter((u) => u.n > 0).map((u) => `• ${esc(u.label)}: ${n(u.n)}`),
    "",
    "<b>CTA</b>",
    ...((r.by.cta || []).map((c) => `• ${esc(c.dim)}: ${n(c.n)}`)),
    "",
    `<b>Waitlist</b> (tích lũy): ${n(wl.total)}`,
    ...wl.sources.filter((s) => s.n > 0).map((s) => `• ${esc(s.label)}: ${n(s.n)} (${s.plans.map((p) => `${esc(p.label)} ${n(p.n)}`).join(", ")})`),
    "",
    "<b>Nguồn</b>",
    ...((r.by.visit || []).slice(0, 8).map((s) => `• ${esc(s.dim)}: ${n(s.n)}`)),
  ];
  return { text: lines.join("\n").replace(/\n{3,}/g, "\n\n") };
}
