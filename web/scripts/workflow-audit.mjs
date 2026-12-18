#!/usr/bin/env node
// Kiem tra workflow GitHub Actions (0 thu vien) - chong cac don tan cong chuoi cung ung / CI pho bien:
//  1. Moi action ben ngoai ghim theo MA COMMIT 40 ky tu (tag @v7 co the bi doi sang ma doc - vu tj-actions 2025)
//  2. Cam pull_request_target / workflow_run chay code PR voi quyen ghi + secret ("pwn request")
//  3. Cam chen ${{ }} tu du lieu nguoi ngoai kiem soat (tieu de / noi dung PR, issue, comment, ten nhanh...) vao script
//  4. Workflow phai khai `permissions:` (mac dinh token GITHUB co quyen rong)
//  5. Cam cai goi npm "@latest" / khong ghim phien ban trong job (npm i -g <goi> phai co @x.y.z)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const files = [
  ...fs.readdirSync(path.join(root, ".github/workflows")).filter((f) => /\.ya?ml$/.test(f)).map((f) => `.github/workflows/${f}`),
  ...(fs.existsSync(path.join(root, ".github/actions")) ? fs.readdirSync(path.join(root, ".github/actions")).map((d) => `.github/actions/${d}/action.yml`).filter((f) => fs.existsSync(path.join(root, f))) : []),
];
const UNTRUSTED = /github\.(event\.(pull_request|issue|comment|review|review_comment|discussion|head_commit|commits|pages|workflow_run)[\w.[\]*-]*\.(title|body|message|name|label|ref|email|head_branch|default_branch)\b|head_ref\b)/i;
const problems = [];
for (const f of files) {
  const text = fs.readFileSync(path.join(root, f), "utf8");
  const lines = text.split("\n");
  const isWorkflow = f.startsWith(".github/workflows/");
  if (isWorkflow && !/^permissions:/m.test(text)) problems.push(`${f}: thieu "permissions:" o dau workflow (dat contents: read)`);
  if (isWorkflow && /^\s*(pull_request_target|workflow_run)\s*:/m.test(text) && !/# workflow-audit: da-xet-duyet/.test(text)) {
    problems.push(`${f}: dung pull_request_target / workflow_run - can xet duyet (them "# workflow-audit: da-xet-duyet" khi chac chan khong chay code PR)`);
  }
  lines.forEach((raw, i) => {
    const at = `${f}:${i + 1}`;
    if (/^\s*#/.test(raw)) return; // dong chu thich
    const line = raw.replace(/\s#\s.*$/, ""); // bo chu thich cuoi dong (vd. "# v7.0.1")
    const uses = /^\s*(?:-\s*)?uses:\s*["']?([^\s"'#]+)/.exec(line);
    if (uses && !uses[1].startsWith("./") && !uses[1].startsWith("docker://") && !/@[0-9a-f]{40}$/.test(uses[1])) {
      problems.push(`${at}: "${uses[1]}" chua ghim ma commit 40 ky tu`);
    }
    if (/\$\{\{[^}]*\}\}/.test(line) && [...line.matchAll(/\$\{\{([^}]*)\}\}/g)].some((m) => UNTRUSTED.test(m[1]))) problems.push(`${at}: chen du lieu nguoi ngoai kiem soat bang \${{ }} - dua vao env roi dung "$BIEN"`);
    if (/npm\s+(i|install)\b[^#\n]*\s-g\b|npm\s+(i|install)\s+--global/.test(line)) {
      const pkgs = line.replace(/#.*/, "").split(/\s+/).filter((w) => /^[@a-z]/i.test(w) && !/^(npm|i|install|echo|lighthouse|&&|>|2>&1)$/.test(w) && !w.endsWith(":") && !w.startsWith("-"));
      for (const p of pkgs) if (!/@\d+\.\d+\.\d+$/.test(p) && !/^\//.test(p)) problems.push(`${at}: npm cai toan cuc "${p}" khong ghim phien ban chinh xac (x.y.z)`);
    }
    if (/\b[\w@/.-]+@latest\b/.test(line) && /npm|npx|pnpm|yarn/.test(line)) problems.push(`${at}: dung @latest - ghim phien ban chinh xac`);
  });
}
if (problems.length) {
  for (const p of problems) console.log(`::error title=Workflow audit::${p}`);
  process.exit(1);
}
console.log(`OK: ${files.length} workflow / action - ghim ma commit, co permissions, khong chen du lieu nguoi ngoai, khong @latest`);
