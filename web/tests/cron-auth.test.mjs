// Xac thuc /api/cron/*: Bearer CRON_SECRET, hoac sha256("atf-cron:" + GH_PAT) khi chua dat CRON_SECRET.
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const { cronSecret, requireCron } = await import("../lib/cron.js");
const req = (auth) => new Request("https://x/api/cron/maintenance", { method: "POST", headers: auth ? { authorization: auth } : {} });

test("CRON_SECRET: dung token -> null, sai / thieu -> 401", () => {
  process.env.CRON_SECRET = "  s3cret \n";
  assert.equal(cronSecret(), "s3cret");
  assert.equal(requireCron(req("Bearer s3cret")), null);
  assert.equal(requireCron(req("Bearer wrong")).status, 401);
  assert.equal(requireCron(req()).status, 401);
  assert.equal(requireCron(req("s3cret")), null); // khong co tien to "Bearer" van chap nhan
});

test("Khong co CRON_SECRET -> suy ra tu GH_PAT (giong cong thuc trong automation.yml)", () => {
  delete process.env.CRON_SECRET;
  process.env.GH_PAT = "ghp_example";
  const expected = crypto.createHash("sha256").update("atf-cron:ghp_example").digest("hex");
  assert.equal(cronSecret(), expected);
  assert.equal(requireCron(req(`Bearer ${expected}`)), null);
  assert.equal(requireCron(req("Bearer ghp_example")).status, 401); // GH_PAT tho KHONG dung lam token cron
});

test("Chua cau hinh gi -> 503", () => {
  delete process.env.CRON_SECRET;
  delete process.env.GH_PAT;
  assert.equal(requireCron(req("Bearer x")).status, 503);
});
