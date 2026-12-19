// Bao cao noi dung AI (lib/ai-report): kiem tra ly do, lam sach chuoi, noi dung tin Telegram duoc escape.
import { test } from "node:test";
import assert from "node:assert/strict";

const { REPORT_REASONS, parseReport, reportMessage } = await import("../lib/ai-report.js");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

test("parseReport: ly do bat buoc, phai kem noi dung", () => {
  assert.equal(parseReport(null), null);
  assert.equal(parseReport({ reason: "xyz", excerpt: "a" }), null);
  assert.equal(parseReport({ reason: "toString", excerpt: "a" }), null);
  assert.equal(parseReport({ reason: "offensive" }), null);
  const r = parseReport({ reason: "offensive", excerpt: "  nội   dung\u200b\nAI  ", note: "x".repeat(500), source: "hack", channel: "tarot" });
  assert.deepEqual(Object.keys(REPORT_REASONS), ["wrong", "offensive", "harmful", "other"]);
  assert.equal(r.reason, "offensive");
  assert.equal(r.excerpt, "nội dung AI");
  assert.equal(r.note.length, 300);
  assert.equal(r.source, "tarot");
  assert.equal(r.channel, "tarot");
  assert.equal(parseReport({ reason: "other", excerpt: "a", channel: "evil" }).channel, "web");
  assert.equal(parseReport({ reason: "other", excerpt: "y".repeat(2000) }).excerpt.length, 600);
});

test("reportMessage: escape HTML, co ly do tieng Viet", () => {
  const msg = reportMessage(parseReport({ reason: "harmful", excerpt: "<b>x</b> & y", note: "<script>" }), esc);
  assert.ok(msg.includes("Nguy hiểm / có hại"));
  assert.ok(msg.includes("&lt;b&gt;x&lt;/b&gt; &amp; y"));
  assert.ok(msg.includes("&lt;script&gt;"));
  assert.ok(!msg.includes("<script>"));
});
