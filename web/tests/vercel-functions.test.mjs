// Vercel Hobby: toi da 12 Serverless Function / deployment. Next gom cac route CUNG cau hinh (maxDuration, runtime...)
// vao 1 function -> moi gia tri maxDuration MOI = them 1 function. PR #117 tung bi Vercel tu choi deploy vi them
// 150 / 300 (exceeded_serverless_functions_per_deployment). Test nay chan tai dien: chi dung cac gia tri da co.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ALLOWED = new Set([5, 10, 15, 20, 30, 40, 60]); // + nhom mac dinh (khong dat maxDuration) = 300 s cua du an

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* files(p);
    else if (/\.(js|jsx|ts|tsx)$/.test(name)) yield p;
  }
}

test("chi dung cac gia tri maxDuration da co (khong tao them Vercel function)", () => {
  const seen = new Map();
  for (const f of files(new URL("../app", import.meta.url).pathname)) {
    const m = readFileSync(f, "utf8").match(/export const maxDuration\s*=\s*(\d+)/);
    if (m) seen.set(f, Number(m[1]));
  }
  assert.ok(seen.size > 10, "phai tim thay cac route co maxDuration");
  const bad = [...seen].filter(([, v]) => !ALLOWED.has(v)).map(([f, v]) => `${f.split("/app/")[1]}=${v}`);
  assert.deepEqual(bad, [], "gia tri maxDuration moi -> them 1 Vercel function (Hobby toi da 12). Dung gia tri co san hoac bo trong (mac dinh 300 s).");
});
