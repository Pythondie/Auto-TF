// Kiem thu Zero-Touch (bao tri + autopilot + danh muc workflow + RSS) - khong can Turso / mang / GitHub that.
//   node --test --import ./tests/register.mjs tests/   (npm test)
import { test } from "node:test";
import assert from "node:assert/strict";
import { sqlite, ensureAuthSchema, ensureSchema } from "./mocks/db.mjs";
import { telegram } from "./mocks/server.mjs";

const { purgeExpiredOtp, checkSharedStreams, formatReport, runMaintenance } = await import("../lib/maintenance.js");
const { addSchedule, readAutopilot, setRetry, tick, cancelSchedule } = await import("../lib/autopilot.js");
const { discoverAutomations, parseTriggers, slugOf } = await import("../lib/workflow-catalog.js");
const { parseFeed, parseSource } = await import("../lib/youtube-rss.js");
const { invalidate } = await import("../lib/github.js");

const now = Date.now();
const yaml = (s) => ({ encoding: "base64", content: Buffer.from(s).toString("base64") });
const WORKFLOWS = {
  workflows: [
    { name: "Lighthouse (production)", path: ".github/workflows/lighthouse.yml", state: "active" },
    { name: "Deploy to Vercel", path: ".github/workflows/deploy.yml", state: "active" },
    { name: "Nightly Backup", path: ".github/workflows/nightly_backup.yml", state: "active" },
    { name: "Only Push", path: ".github/workflows/only-push.yaml", state: "active" },
    { name: "pages-build-deployment", path: "dynamic/pages/pages-build-deployment", state: "active" },
  ],
};
function githubTable(extra = {}) {
  globalThis.__gh = {
    "GET /actions/workflows?per_page=100": [200, WORKFLOWS],
    "GET /contents/.github/workflows/lighthouse.yml?ref=main": [200, yaml("on:\n  schedule:\n    - cron: '7 15 * * *'\n  workflow_dispatch:\n")],
    "GET /contents/.github/workflows/deploy.yml?ref=main": [200, yaml("on:\n  push:\n    branches: [main]\n  workflow_dispatch:\n")],
    "GET /contents/.github/workflows/nightly_backup.yml?ref=main": [200, yaml("on:\n  schedule:\n    - cron: \"30 2 * * *\"\n  workflow_dispatch: {}\n")],
    "GET /contents/.github/workflows/only-push.yaml?ref=main": [200, yaml("on: [push, pull_request]\n# workflow_dispatch trong comment khong tinh\n")],
    "PATCH /actions/variables/ATF_TICK": [204, null],
    ...extra,
  };
  globalThis.__ghCalls = [];
  invalidate("wf-catalog");
}

// ---------------------------------------------------------------------------------------------- danh muc workflow
test("parseTriggers: cron / dispatch / push / pull_request, bo qua comment", () => {
  const t = parseTriggers("on:\n  schedule:\n    - cron: '0 0 * * *'\n  workflow_dispatch:\n# push:\n");
  assert.deepEqual(t.crons, ["0 0 * * *"]);
  assert.equal(t.dispatch, true);
  assert.equal(t.push, false);
  const p = parseTriggers("on: [push, pull_request]\n");
  assert.equal(p.push, true);
  assert.equal(p.pullRequest, true);
  assert.equal(p.dispatch, false);
  assert.equal(slugOf("nightly_backup.yml"), "nightly-backup");
});

test("discoverAutomations: tu kham pha MOI workflow trong repo, giu mo ta tieng Viet cho workflow quen thuoc", async () => {
  githubTable();
  const { automations, fallback } = await discoverAutomations();
  assert.equal(fallback, false);
  assert.deepEqual(automations.map((a) => a.id), ["deploy", "lighthouse", "nightly-backup", "only-push"]); // bo workflow "dynamic/"
  const lighthouse = automations.find((a) => a.id === "lighthouse");
  assert.equal(lighthouse.name, "Đo hiệu năng Lighthouse");
  assert.equal(lighthouse.discovered, false);
  const backup = automations.find((a) => a.id === "nightly-backup");
  assert.equal(backup.discovered, true);
  assert.equal(backup.trigger, "cron");
  assert.equal(backup.cron, "30 2 * * *");
  assert.equal(backup.dispatchable, true);
  const push = automations.find((a) => a.id === "only-push");
  assert.equal(push.dispatchable, false);
  assert.equal(push.trigger, "push");
});

test("discoverAutomations: GitHub loi -> danh sach du phong", async () => {
  githubTable({ "GET /actions/workflows?per_page=100": [500, { message: "boom" }] });
  const { automations, fallback } = await discoverAutomations();
  assert.equal(fallback, true);
  assert.ok(automations.length >= 4);
});

// ---------------------------------------------------------------------------------------------- 1. OTP
test("purgeExpiredOtp: chi xoa OTP het han", async () => {
  await ensureAuthSchema();
  sqlite.exec("DELETE FROM admin_otp");
  const ins = sqlite.prepare("INSERT INTO admin_otp (id, code_hash, created_at, expires_at) VALUES (?, 'h', ?, ?)");
  ins.run("old1", now - 3_600_000, now - 3_000_000);
  ins.run("old2", now - 600_000, now - 1);
  ins.run("live", now - 60_000, now + 240_000);
  const r = await purgeExpiredOtp(now);
  assert.equal(r.deleted, 2);
  assert.deepEqual(sqlite.prepare("SELECT id FROM admin_otp").all().map((x) => x.id), ["live"]);
});

// ---------------------------------------------------------------------------------------------- 2. suc khoe luong
test("checkSharedStreams: song / chet / tu chuyen nguon du phong / chan dia ly / YouTube bi xoa", async () => {
  await ensureSchema();
  sqlite.exec("DELETE FROM media_items");
  const ins = sqlite.prepare("INSERT INTO media_items (id, kind, title, url, meta, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, 1)");
  ins.run("ok", "channel", "VTV Sống", "https://a.example/live.m3u8", "{}");
  // chet lan 2 lien tiep + co nguon du phong song -> tu chuyen
  ins.run("sw", "channel", "Kênh Chuyển", "https://dead.example/x.m3u8", JSON.stringify({ sources: ["https://dead2.example/y.m3u8", "https://alive.example/z.m3u8"], health: { ok: false, fails: 1 } }));
  // chet lan dau -> chi gan co, KHONG chuyen (tranh bao dong gia)
  ins.run("d1", "movie", "Phim Chết", "https://dead.example/movie.mp4", JSON.stringify({ sources: ["https://alive.example/z.m3u8"] }));
  ins.run("geo", "channel", "Kênh Chặn", "https://geo.example/live.m3u8", "{}");
  ins.run("yt", "episode", "Tập YouTube", "https://www.youtube.com/watch?v=AAAAAAAAAAA", "{}");
  ins.run("short", "short", "Không kiểm", "https://www.youtube.com/shorts/BBBBBBBBBBB", "{}");
  globalThis.__urls = {
    "https://a.example/live.m3u8": 200,
    "https://dead.example/x.m3u8": 404,
    "https://dead2.example/y.m3u8": "timeout",
    "https://alive.example/z.m3u8": 200,
    "https://dead.example/movie.mp4": 410,
    "https://geo.example/live.m3u8": 403,
    "https://www.youtube.com/oembed?format=json&url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3DAAAAAAAAAAA": 404,
  };
  globalThis.__fetched = [];
  const r = await checkSharedStreams(now);
  assert.equal(r.total, 5); // khong tinh kind "short"
  assert.equal(r.checked, 5);
  assert.equal(r.alive, 3); // ok + sw (da chuyen) + geo (khong chac)
  assert.equal(r.dead, 2);
  assert.equal(r.uncertain, 1);
  assert.deepEqual(r.switched.map((x) => x.id), ["sw"]);

  const row = (id) => {
    const x = sqlite.prepare("SELECT url, meta, updated_at FROM media_items WHERE id = ?").get(id);
    return { ...x, meta: JSON.parse(x.meta) };
  };
  const sw = row("sw");
  assert.equal(sw.url, "https://alive.example/z.m3u8");
  assert.deepEqual(sw.meta.sources, ["https://dead.example/x.m3u8", "https://dead2.example/y.m3u8"]); // nguon cu thanh du phong
  assert.equal(sw.meta.health.switchedFrom, "https://dead.example/x.m3u8");
  assert.equal(sw.updated_at, now); // updated_at doi -> may khach dong bo lai
  const d1 = row("d1");
  assert.equal(d1.url, "https://dead.example/movie.mp4");
  assert.equal(d1.meta.health.ok, false);
  assert.equal(d1.meta.health.fails, 1);
  assert.equal(row("geo").meta.health.uncertain, true);
  assert.equal(row("yt").meta.health.ok, false);
  assert.ok(!globalThis.__fetched.includes("https://www.youtube.com/shorts/BBBBBBBBBBB"));
});

// ---------------------------------------------------------------------------------------------- 3. autopilot
test("autopilot: hen gio 1 lan + hang ngay -> den han thi kich hoat, lap lai sang ngay ke tiep", async () => {
  githubTable({
    "POST /actions/workflows/nightly_backup.yml/dispatches": [200, { workflow_run_id: 99, html_url: "https://x" }],
    "POST /actions/workflows/lighthouse.yml/dispatches": [204, null],
    "GET /actions/workflows/lighthouse.yml/runs?per_page=1": [200, { workflow_runs: [] }],
    "GET /actions/workflows/nightly_backup.yml/runs?per_page=1": [200, { workflow_runs: [] }],
  });
  await assert.rejects(addSchedule("nightly-backup", now - 3_600_000), /tương lai/);
  const once = await addSchedule("nightly-backup", now + 60_000, "once");
  const daily = await addSchedule("lighthouse", now + 120_000, "daily");
  assert.ok(globalThis.__ghCalls.includes("PATCH /actions/variables/ATF_TICK")); // bat nhip moi gio
  // gia lap: da den han
  sqlite.prepare("UPDATE automation_schedules SET run_at = ? WHERE id IN (?, ?)").run(now - 1000, once.id, daily.id);
  telegram.length = 0;
  const r = await tick({ notify: true });
  assert.equal(r.schedules.length, 2);
  assert.ok(r.schedules.every((s) => s.ok));
  assert.ok(globalThis.__ghCalls.includes("POST /actions/workflows/nightly_backup.yml/dispatches"));
  assert.ok(globalThis.__ghCalls.includes("POST /actions/workflows/lighthouse.yml/dispatches"));
  const { schedules } = await readAutopilot();
  assert.equal(schedules.find((s) => s.id === once.id).status, "done");
  const d = schedules.find((s) => s.id === daily.id);
  assert.equal(d.status, "pending");
  assert.ok(d.runAt > now && d.runAt <= now + 86_400_000);
  assert.match(telegram.at(-1), /Lịch hẹn: Nightly Backup đã kích hoạt/);
  await cancelSchedule(daily.id);
  assert.equal((await readAutopilot()).schedules.filter((s) => s.status === "pending").length, 0);
});

test("autopilot: lich hang ngay cua workflow DA BI XOA khoi repo -> tu huy (khong treo pending, khong giu nhip moi gio)", async () => {
  githubTable({ "GET /actions/workflows/nightly_backup.yml/runs?per_page=1": [200, { workflow_runs: [] }] });
  const daily = await addSchedule("nightly-backup", now + 60_000, "daily");
  // workflow bi xoa: danh muc that tu GitHub khong con nightly_backup.yml
  globalThis.__gh["GET /actions/workflows?per_page=100"] = [200, { workflows: WORKFLOWS.workflows.filter((w) => !w.path.includes("nightly_backup")) }];
  invalidate("wf-catalog");
  sqlite.prepare("UPDATE automation_schedules SET run_at = ? WHERE id = ?").run(now - 1000, daily.id);
  const r = await tick({ notify: false });
  assert.equal(r.schedules.length, 1);
  assert.equal(r.schedules[0].ok, false);
  assert.equal(r.schedules[0].next, null);
  assert.match(r.schedules[0].error, /đã bị xoá/);
  const s = (await readAutopilot()).schedules.find((x) => x.id === daily.id);
  assert.notEqual(s.status, "pending");
});

test("autopilot: GitHub loi (danh sach du phong) -> KHONG huy lich hang ngay cua workflow la", async () => {
  githubTable({ "GET /actions/workflows/nightly_backup.yml/runs?per_page=1": [200, { workflow_runs: [] }] });
  const daily = await addSchedule("nightly-backup", now + 60_000, "daily");
  globalThis.__gh["GET /actions/workflows?per_page=100"] = [500, { message: "boom" }];
  invalidate("wf-catalog");
  sqlite.prepare("UPDATE automation_schedules SET run_at = ? WHERE id = ?").run(now - 1000, daily.id);
  const r = await tick({ notify: false });
  assert.equal(r.schedules[0].ok, false);
  assert.ok(r.schedules[0].next > now, "giu lich, thu lai ngay mai");
  assert.equal((await readAutopilot()).schedules.find((x) => x.id === daily.id).status, "pending");
  await cancelSchedule(daily.id);
});

test("autopilot: tu chay lai job loi theo gioi han so lan", async () => {
  const failed = (attempt) => ({ workflow_runs: [{ id: 7, run_number: 12, run_attempt: attempt, status: "completed", conclusion: "failure", updated_at: new Date(now - 60_000).toISOString(), created_at: new Date(now - 120_000).toISOString() }] });
  githubTable({
    "GET /actions/workflows/nightly_backup.yml/runs?per_page=1": [200, failed(1)],
    "GET /actions/workflows/lighthouse.yml/runs?per_page=1": [200, failed(1)],
    "POST /actions/runs/7/rerun-failed-jobs": [201, {}],
  });
  await setRetry("nightly-backup", true, 1);
  await setRetry("lighthouse", false, 1);
  let r = await tick({ notify: false });
  assert.equal(r.retries.length, 1);
  assert.equal(r.retries[0].workflow, "nightly-backup");
  assert.equal(r.retries[0].ok, true);
  assert.equal(r.retries[0].attempt, 2);
  // da chay lai 1 lan (attempt 2) va gioi han 1 -> khong chay nua
  githubTable({ "GET /actions/workflows/nightly_backup.yml/runs?per_page=1": [200, failed(2)], "POST /actions/runs/7/rerun-failed-jobs": [201, {}] });
  r = await tick({ notify: false });
  assert.equal(r.retries.length, 0);
  assert.ok(!globalThis.__ghCalls.includes("POST /actions/runs/7/rerun-failed-jobs"));
});

// ---------------------------------------------------------------------------------------------- 4. bao cao
test("runMaintenance: gop OTP + luong + workflow 24h -> 1 tin Telegram", async () => {
  githubTable({
    "GET /actions/runs?per_page=100&created=*": [200, { workflow_runs: [
      { path: ".github/workflows/lighthouse.yml", status: "completed", conclusion: "success" },
      { path: ".github/workflows/lighthouse.yml", status: "completed", conclusion: "failure" },
      { path: ".github/workflows/deploy.yml", status: "completed", conclusion: "success" },
      { path: ".github/workflows/deploy.yml", status: "in_progress", conclusion: null },
    ] }],
  });
  telegram.length = 0;
  const report = await runMaintenance({ notify: true });
  assert.equal(report.workflows.success, 2);
  assert.equal(report.workflows.failure, 1);
  assert.equal(report.workflows.running, 1);
  assert.equal(telegram.length, 1);
  assert.match(telegram[0], /Workflow 24h: ✅ 2 thành công · ❌ 1 thất bại · ⏳ 1 đang chạy/);
  assert.match(telegram[0], /Đo hiệu năng Lighthouse: 1 lần lỗi/);
  assert.match(telegram[0], /Luồng mở: 🟢 \d+ sống/);
  assert.match(telegram[0], /mã OTP hết hạn/);
  assert.equal(report.telegram.sent, true);
});

test("formatReport: phan nao loi thi bao loi phan do", () => {
  const text = formatReport({ at: new Date(now).toISOString(), otp: { skipped: "Chưa cấu hình Turso" }, streams: { error: "x" }, workflows: { error: "GitHub HTTP 401" }, autopilot: { error: "y" } });
  assert.match(text, /lỗi đọc GitHub \(GitHub HTTP 401\)/);
  assert.match(text, /OTP: Chưa cấu hình Turso/);
});

// ---------------------------------------------------------------------------------------------- RSS YouTube
test("RSS YouTube: nhan dang nguon + phan tich feed", () => {
  assert.deepEqual(parseSource("UCaaaaaaaaaaaaaaaaaaaaaa"), { type: "channel", id: "UCaaaaaaaaaaaaaaaaaaaaaa" });
  assert.deepEqual(parseSource("https://www.youtube.com/playlist?list=PLabcdefghijkl"), { type: "playlist", id: "PLabcdefghijkl" });
  assert.deepEqual(parseSource("youtube.com/@VTV24"), { type: "handle", id: "@VTV24" });
  assert.equal(parseSource("https://evil.example/@x"), null);
  const feed = parseFeed(`<?xml version="1.0"?><feed><title>Kênh &amp; Bạn</title>
    <entry><yt:videoId>AAAAAAAAAAA</yt:videoId><title>Video &quot;1&quot;</title><link rel="alternate" href="https://www.youtube.com/shorts/AAAAAAAAAAA"/>
    <author><name>Tác giả</name></author><published>2026-11-27T10:00:00+00:00</published></entry>
    <entry><yt:videoId>BBBBBBBBBBB</yt:videoId><title>Dài</title><link rel="alternate" href="https://www.youtube.com/watch?v=BBBBBBBBBBB"/></entry></feed>`);
  assert.equal(feed.title, "Kênh & Bạn");
  assert.equal(feed.entries.length, 2);
  assert.deepEqual(feed.entries[0], { id: "AAAAAAAAAAA", title: 'Video "1"', published: "2026-11-27T10:00:00+00:00", author: "Tác giả", short: true });
  assert.equal(feed.entries[1].short, false);
});
