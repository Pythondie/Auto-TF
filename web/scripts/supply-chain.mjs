#!/usr/bin/env node
// Kiem tra chuoi cung ung (0 thu vien, chay TRUOC npm ci trong CI):
//  1. Moi goi trong lockfile tai tu https://registry.npmjs.org (khong git / http / tarball la / may chu la -> chong "lockfile injection")
//  2. Moi goi co integrity sha512 (npm ci doi chieu ma bam -> tarball bi trao doi = loi)
//  3. Khong goi nao co script cai dat (ngoai danh sach da xet duyet) - .npmrc da ignore-scripts, goi moi them script = dang ngo
//  4. package.json khong khai phu thuoc dang git: / http: / file: / link:
// Dung: node scripts/supply-chain.mjs [thu-muc-co-package-lock ...] (mac dinh: web + .github/tools/vercel)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const REGISTRY = "https://registry.npmjs.org/";
// Goi CO script cai dat da xet duyet (chi trong cong cu CI): esbuild (kiem nhi phan - da co goi @esbuild/<nen tang>), fsevents (chi macOS)
const INSTALL_SCRIPT_OK = { ".github/tools/vercel": new Set(["esbuild", "fsevents"]) };
const BAD_SPEC = /^(git(\+\w+)?:|https?:|file:|link:|github:|gitlab:|bitbucket:|[\w.-]+\/[\w.-]+(#.*)?$)/i;

const dirs = process.argv.slice(2).length ? process.argv.slice(2) : ["web", ".github/tools/vercel"];
const problems = [];
let checked = 0;
for (const dir of dirs) {
  const abs = path.resolve(root, dir);
  const pkg = JSON.parse(fs.readFileSync(path.join(abs, "package.json"), "utf8"));
  for (const field of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies", "overrides"]) {
    for (const [name, spec] of Object.entries(pkg[field] || {})) {
      if (typeof spec === "string" && BAD_SPEC.test(spec)) problems.push(`${dir}/package.json: ${field}.${name} = "${spec}" (chi dung phien ban tu npm registry)`);
    }
  }
  const lock = JSON.parse(fs.readFileSync(path.join(abs, "package-lock.json"), "utf8"));
  if ((lock.lockfileVersion || 0) < 2) problems.push(`${dir}/package-lock.json: lockfileVersion < 2`);
  const allowed = INSTALL_SCRIPT_OK[dir] || new Set();
  for (const [key, info] of Object.entries(lock.packages || {})) {
    if (!key || info.link || info.inBundle) continue; // goi goc / workspace / dong goi san trong tarball cha (da co integrity cua cha)
    const name = info.name || key.slice(key.lastIndexOf("node_modules/") + 13); // alias "npm:goc@x" -> ten goi goc
    checked += 1;
    if (typeof info.resolved !== "string" || !info.resolved.startsWith(REGISTRY)) problems.push(`${dir}: ${name} tai tu "${info.resolved}" (phai la ${REGISTRY})`);
    else if (!info.resolved.startsWith(`${REGISTRY}${name}/-/`)) problems.push(`${dir}: ${name} tro toi tarball cua goi khac: ${info.resolved}`);
    if (typeof info.integrity !== "string" || !info.integrity.startsWith("sha512-")) problems.push(`${dir}: ${name} thieu integrity sha512`);
    if (info.hasInstallScript && !allowed.has(name)) problems.push(`${dir}: ${name} co script cai dat (preinstall / install / postinstall) - xet duyet truoc khi them`);
  }
}
if (problems.length) {
  for (const p of problems) console.log(`::error title=Supply chain::${p}`);
  process.exit(1);
}
console.log(`OK: ${checked} goi trong ${dirs.length} lockfile - deu tu npm registry, co sha512, khong script cai dat la`);
