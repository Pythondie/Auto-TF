// Bao tri hang ngay (goi tu /api/cron/maintenance). Chi server.
//   1. Xoa ban ghi admin_otp da het han (Turso nhe).
//   2. Kiem tra suc khoe cac luong mo dung chung (media_items: kenh / phim / tap phim), timeout 4 giay:
//      luong chet -> thu cac nguon du phong (meta.sources) -> co nguon song thi TU CHUYEN sang nguon do;
//      khong co -> gan co meta.health.ok = false (giao dien hien "ngoai tuyen"). updated_at doi -> moi may
//      tu dong bo lai danh sach moi qua /api/sync?scope=public (Edge Cache 30 giay).
//   3. Tu dong hoa (lich hen + tu chay lai) va thong ke workflow 24h.
//   4. InstaBox (neu co INSTABOX_API_KEY): so may dang chay + luot tao trong ngay UTC.
//   5. Gui bao cao tom tat ve Telegram cua admin (ADMIN_TELEGRAM_ID).
import "server-only";
import { db, dbConfigured, ensureAuthSchema, ensureSchema } from "./db";
import { safeFetch } from "./fetcher";
import { github, sendTelegram } from "./server";
import { tick } from "./autopilot";
import { discoverAutomations } from "./workflow-catalog";
import { instaboxDigest } from "./instabox";
import { purgeOldQuota } from "./tarot-quota";
import { sendMorning } from "./push";

export const CHECK_TIMEOUT_MS = 4000;
const MAX_CHECKS = 150;
const SWITCH_AFTER_FAILS = 2; // chi tu chuyen nguon khi luong chinh chet 2 lan kiem lien tiep (tranh bao dong gia) // gioi han moi lan (vua thoi gian ham serverless 60s)
const CONCURRENCY = 8;

// ---------------------------------------------------------------------------- 1. OTP
export async function purgeExpiredOtp(now = Date.now()) {
  if (!dbConfigured()) return { skipped: "Chưa cấu hình Turso" };
  await ensureAuthSchema();
  const r = await db().execute({ sql: "DELETE FROM admin_otp WHERE expires_at < ?", args: [now] });
  return { deleted: Number(r.rowsAffected || 0) };
}

// ---------------------------------------------------------------------------- 2. suc khoe luong
const YT_RE = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/i;

/**
 * Kiem tra 1 URL (khong tai noi dung, chi trang thai). Tra { ok, code, ms, note? }.
 * YouTube: oEmbed (404 = video bi xoa, 401/403 = rieng tu / chan nhung -> khong phat duoc tren trang).
 * Con lai: GET an toan (chong SSRF, theo redirect, bo body) - ma < 400 la song.
 */
export async function checkStream(url, timeoutMs = CHECK_TIMEOUT_MS) {
  const t0 = Date.now();
  try {
    const yt = String(url).match(YT_RE);
    const target = yt ? `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${yt[1]}`)}` : url;
    const meta = await safeFetch(target, { body: false, timeoutMs });
    // 401/403/451 voi luong khong phai YouTube: thuong la chan dia ly / chong hotlink tu IP may chu nuoc ngoai
    // (nguoi xem o VN van phat duoc) -> "khong chac", KHONG coi la chet.
    if (!yt && [401, 403, 451].includes(meta.status)) return { ok: true, uncertain: true, code: meta.status, ms: Date.now() - t0 };
    return { ok: meta.status < 400, code: meta.status, ms: Date.now() - t0 };
  } catch (err) {
    return { ok: false, code: err?.status || 0, ms: Date.now() - t0, note: String(err?.message || "lỗi").slice(0, 80) };
  }
}

async function pool(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const k = i++;
      out[k] = await fn(items[k], k);
    }
  }));
  return out;
}

const parseMeta = (s) => {
  try { return JSON.parse(s || "{}"); } catch { return {}; }
};

export async function checkSharedStreams(now = Date.now()) {
  if (!dbConfigured()) return { skipped: "Chưa cấu hình Turso" };
  await ensureSchema();
  const rows = (await db().execute({
    sql: "SELECT id, kind, title, url, meta FROM media_items WHERE kind IN ('channel', 'movie', 'episode') LIMIT 1000",
  })).rows.map((r) => ({ id: r.id, kind: r.kind, title: r.title, url: r.url, meta: parseMeta(r.meta) }));
  // Uu tien muc lau chua kiem tra nhat (moi ngay kiem 1 phan neu kho rat lon)
  rows.sort((a, b) => (a.meta.health?.at || 0) - (b.meta.health?.at || 0));
  const batch = rows.slice(0, MAX_CHECKS);

  const results = await pool(batch, CONCURRENCY, async (item) => {
    const primary = await checkStream(item.url);
    if (primary.ok) return { item, health: { ok: true, code: primary.code, ms: primary.ms, at: now, ...(primary.uncertain ? { uncertain: true } : {}) } };
    const fails = (item.meta.health?.ok === false ? Number(item.meta.health.fails) || 1 : 0) + 1;
    const dead = { item, health: { ok: false, code: primary.code, ms: primary.ms, at: now, fails, note: primary.note } };
    if (fails < SWITCH_AFTER_FAILS) return dead;
    // Luong chinh chet lien tiep -> thu nguon du phong theo thu tu
    const backups = (Array.isArray(item.meta.sources) ? item.meta.sources : []).filter((u) => u && u !== item.url);
    for (const alt of backups) {
      const r = await checkStream(alt);
      if (r.ok) {
        return {
          item,
          switchTo: alt,
          sources: [item.url, ...backups.filter((u) => u !== alt)].slice(0, 8),
          health: { ok: true, code: r.code, ms: r.ms, at: now, switchedFrom: item.url, switchedAt: now, ...(r.uncertain ? { uncertain: true } : {}) },
        };
      }
    }
    return dead;
  });

  const statements = results.map((r) => {
    const meta = { ...r.item.meta, health: r.health };
    if (r.switchTo) meta.sources = r.sources;
    return {
      sql: "UPDATE media_items SET url = ?, meta = ?, updated_at = ? WHERE id = ?",
      args: [r.switchTo || r.item.url, JSON.stringify(meta), now, r.item.id],
    };
  });
  for (let i = 0; i < statements.length; i += 50) await db().batch(statements.slice(i, i + 50), "write");

  const alive = results.filter((r) => r.health.ok).length;
  return {
    total: rows.length,
    checked: results.length,
    alive,
    dead: results.length - alive,
    uncertain: results.filter((r) => r.health.uncertain).length,
    switched: results.filter((r) => r.switchTo).map((r) => ({ id: r.item.id, title: r.item.title })),
    deadItems: results.filter((r) => !r.health.ok).slice(0, 10).map((r) => ({ id: r.item.id, title: r.item.title, code: r.health.code })),
  };
}

// ---------------------------------------------------------------------------- 3. thong ke workflow 24h
export async function workflowStats24h(now = Date.now()) {
  const since = new Date(now - 24 * 60 * 60_000).toISOString();
  // Repo public chay workflow day dac (Uptime 10 phut, tick 15 phut, snapshot moi gio...) -> >100 run / 24h:
  // doc nhieu trang (toi da 10 x 100) de thong ke khong bi cat.
  const runs = [];
  for (let page = 1; page <= 10; page += 1) {
    const res = await github(`/actions/runs?per_page=100${page > 1 ? `&page=${page}` : ""}&created=${encodeURIComponent(`>=${since}`)}`);
    if (!res.ok) {
      if (page === 1) return { error: `GitHub HTTP ${res.status}` };
      break;
    }
    const { workflow_runs: batch = [], total_count: total } = await res.json();
    runs.push(...batch);
    if (batch.length < 100 || (Number.isFinite(total) && runs.length >= total)) break;
  }
  const { automations } = await discoverAutomations();
  const nameOf = new Map(automations.map((a) => [`.github/workflows/${a.file}`, a.name]));
  const per = {};
  let success = 0, failure = 0, running = 0, other = 0;
  for (const r of runs) {
    const name = nameOf.get(String(r.path || "").split("@")[0]) || r.name || "?";
    const p = (per[name] ||= { success: 0, failure: 0 });
    if (r.status !== "completed") running += 1;
    else if (r.conclusion === "success") { success += 1; p.success += 1; }
    else if (["failure", "timed_out", "startup_failure"].includes(r.conclusion)) { failure += 1; p.failure += 1; }
    else other += 1;
  }
  return { success, failure, running, other, total: runs.length, per };
}

// ---------------------------------------------------------------------------- tong hop
const settle = async (fn) => {
  try {
    return await fn();
  } catch (err) {
    return { error: String(err?.message || err).slice(0, 200) };
  }
};

export function formatReport(r) {
  const s = r.streams, w = r.workflows, o = r.otp, a = r.autopilot;
  const lines = [`🕯️ Báo cáo bảo trì Website của Trọng Đại · ${new Date(r.at).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}`];
  if (w?.error) lines.push(`⚙️ Workflow 24h: lỗi đọc GitHub (${w.error})`);
  else if (w) {
    lines.push(`⚙️ Workflow 24h: ✅ ${w.success} thành công · ❌ ${w.failure} thất bại${w.running ? ` · ⏳ ${w.running} đang chạy` : ""}`);
    for (const [name, p] of Object.entries(w.per || {})) if (p.failure) lines.push(`   • ${name}: ${p.failure} lần lỗi`);
  }
  if (s?.skipped || s?.error) lines.push(`📺 Luồng mở: ${s.skipped || `lỗi – ${s.error}`}`);
  else if (s) {
    lines.push(`📺 Luồng mở: 🟢 ${s.alive} sống${s.uncertain ? ` (${s.uncertain} bị chặn từ máy chủ, chưa chắc)` : ""} · 🔴 ${s.dead} chết (đã kiểm ${s.checked}/${s.total})`);
    if (s.switched?.length) lines.push(`   ↪ Tự chuyển nguồn dự phòng: ${s.switched.map((x) => x.title).slice(0, 5).join(", ")}`);
    if (s.deadItems?.length) lines.push(`   ✖ Chết: ${s.deadItems.map((x) => x.title).slice(0, 5).join(", ")}`);
  }
  if (o?.skipped || o?.error) lines.push(`🔐 OTP: ${o.skipped || `lỗi – ${o.error}`}`);
  else if (o) lines.push(`🔐 Đã xóa ${o.deleted} mã OTP hết hạn`);
  if (a?.error) lines.push(`🤖 Autopilot: ${a.error}`);
  else if (a) lines.push(`🤖 Autopilot: ${a.schedules.length} lịch đến hạn · ${a.retries.length} lần tự chạy lại`);
  const mp = r.morningPush; // chi hien khi co nguoi dang ky "Que sang"
  if (mp?.error) lines.push(`🌅 Quẻ sáng: lỗi – ${mp.error}`);
  else if (mp?.total) lines.push(`🌅 Quẻ sáng: đã gửi ${mp.sent}/${mp.total}${mp.removed ? ` · xóa ${mp.removed} đăng ký hết hạn` : ""}`);
  const ib = r.instabox; // chi hien khi da cau hinh INSTABOX_API_KEY
  if (ib?.error) lines.push(`🧪 InstaBox: lỗi – ${ib.error}`);
  else if (ib && !ib.skipped) {
    lines.push(`🧪 InstaBox${ib.accounts > 1 ? ` (${ib.accounts} tài khoản)` : ""}: ${ib.machines} máy (${ib.running} đang chạy) · ${ib.snapshots} snapshot${ib.dayMax ? ` · lượt tạo hôm nay ${ib.dayUsed}/${ib.dayMax}` : ""}${ib.running ? " · nhớ dọn dẹp khi xong việc" : ""}`);
  }
  return lines.join("\n");
}

export async function runMaintenance({ notify = true } = {}) {
  const now = Date.now();
  const [otp, streams, autopilot, instabox, tarotQuota, morningPush] = await Promise.all([
    settle(() => purgeExpiredOtp(now)),
    settle(() => checkSharedStreams(now)),
    settle(() => tick({ notify: false })),
    settle(() => instaboxDigest(now)),
    settle(() => purgeOldQuota(now)),
    settle(() => sendMorning({ now })),
  ]);
  const workflows = await settle(() => workflowStats24h(now));
  const report = { at: new Date(now).toISOString(), otp, streams, autopilot, workflows, instabox, tarotQuota, morningPush };
  report.text = formatReport(report);
  if (notify) {
    report.telegram = await settle(async () => {
      await sendTelegram(report.text);
      return { sent: true };
    });
  }
  return report;
}
