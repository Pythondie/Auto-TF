// Chot cua chu du an: nhung cau chu nay da bi go va KHONG duoc quay lai giao dien (xem CODING_STANDARDS.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOTS = ["app", "lib"].map((d) => new URL(`../${d}/`, import.meta.url).pathname);
const BANNED = [
  [/mang tính giải trí/i, "Tarot / Kinh Dịch: bỏ câu \"chỉ mang tính giải trí\""],
  [/Muối trend/i, "Không thêm dòng chú thích / nguồn kiểu \"Muối trend: cập nhật … · nguồn …\""],
];

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* files(p);
    else if (/\.(m?js|jsx|ts|tsx)$/.test(name)) yield p;
  }
}

test("giao dien khong chua cau chu da bi go", () => {
  const hits = [];
  for (const root of ROOTS) {
    for (const f of files(root)) {
      const src = readFileSync(f, "utf8");
      for (const [re, why] of BANNED) if (re.test(src)) hits.push(`${f.split("/web/")[1]}: ${why}`);
    }
  }
  assert.deepEqual(hits, []);
});
