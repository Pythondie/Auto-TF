// Repo PUBLIC (12/2026): moi file + lich su + log Actions ai cung doc duoc.
//  - secret-scan.sh: khoa gia chi duoc bo qua khi chu "fake / test..." nam TREN DONG (truoc day xet ca duong dan -> ca thu muc
//    tests/ va file test.py bi bo qua - dung cach token bot Telegram cu lot vao lich su);
//  - --range: quet tung commit cua PR (secret "them roi xoa" trong PR van con trong lich su sau khi merge);
//  - workflow bao mat: CodeQL, Scorecard, dependency review, quet lich su PR, CI chay moi PR (de dat lam check bat buoc).
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../../", import.meta.url).pathname;
const read = (f) => readFileSync(join(ROOT, f), "utf8");
// Token gia dung dinh dang Telegram, ghep luc chay -> chinh file test nay khong chua chuoi giong token
const TG = () => "70" + "12345678:AA" + "Qx7".repeat(11);

function repo() {
  const dir = mkdtempSync(join(tmpdir(), "td-sec-"));
  const git = (...a) => execFileSync("git", a, { cwd: dir, encoding: "utf8", env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" } }).trim();
  git("init", "-q", "-b", "main");
  mkdirSync(join(dir, "s"));
  copyFileSync(join(ROOT, "web/scripts/secret-scan.sh"), join(dir, "s/scan.sh"));
  const put = (f, text) => {
    mkdirSync(join(dir, f, ".."), { recursive: true });
    writeFileSync(join(dir, f), text);
    git("add", "-A");
    git("commit", "-qm", "c " + f);
    return git("rev-parse", "HEAD");
  };
  const scan = (...args) => spawnSync("bash", ["s/scan.sh", ...args], { cwd: dir, encoding: "utf8" });
  return { git, put, scan };
}

test("secret-scan: token that trong thu muc tests/ hay file test.py VAN bi bat; dong co chu 'fake' duoc bo qua", () => {
  const r = repo();
  r.put("README.md", "ok\n");
  assert.equal(r.scan().status, 0);
  r.put("web/tests/a.test.mjs", `const t = "${TG()}";\n`);
  const a = r.scan();
  assert.equal(a.status, 1, "truoc day duong dan co chu 'test' -> bi bo qua");
  assert.match(a.stdout, /web\/tests\/a\.test\.mjs:1/);
  assert.ok(!a.stdout.includes(TG()), "khong in gia tri secret ra log (log Actions public)");
  r.put("web/tests/a.test.mjs", `const t = "${TG()}"; // fake\n`);
  assert.equal(r.scan().status, 0, "khoa gia ghi ro tren dong");
});

test("secret-scan --range: bat secret them roi xoa trong cung PR; chi in commit + file; range sai -> tu choi", () => {
  const r = repo();
  const base = r.put("a.txt", "1\n");
  r.put("test.py", `TOKEN = "${TG()}"\n`);
  const head = r.put("test.py", "TOKEN = os.getenv('TOKEN')\n");
  assert.equal(r.scan().status, 0, "file hien tai sach");
  const res = r.scan("--range", `${base}..${head}`);
  assert.equal(res.status, 1, "nhung lich su PR van chua token");
  assert.match(res.stdout, /test\.py/);
  assert.ok(!res.stdout.includes(TG()));
  assert.equal(r.scan("--range", `${head}..${head}`).status, 0);
  const bad = r.scan("--range", "HEAD~1..HEAD;id");
  assert.equal(bad.status, 2, "chi nhan 2 ma commit hex");
});

test("workflow bao mat cho repo public: CodeQL, Scorecard, dependency review, quet lich su PR, CI moi PR", () => {
  const codeql = read(".github/workflows/codeql.yml");
  for (const lang of ["javascript-typescript", "actions", "java-kotlin", "python"]) assert.match(codeql, new RegExp(lang));
  assert.match(codeql, /queries: security-(extended|and-quality)/); // security-and-quality bao gom security-extended
  assert.match(codeql, /security-events: write/);
  const sc = read(".github/workflows/scorecard.yml");
  assert.match(sc, /ossf\/scorecard-action@[0-9a-f]{40}/);
  assert.match(sc, /publish_results: true/);
  assert.match(sc, /^permissions: read-all/m);
  const sec = read(".github/workflows/security.yml");
  assert.match(sec, /actions\/dependency-review-action@[0-9a-f]{40}/);
  assert.match(sec, /secret-scan\.sh --range/);
  assert.match(sec, /fetch-depth: 0/);
  const ci = read(".github/workflows/ci.yml");
  const pr = /pull_request:\n([\s\S]*?)\n {2}\w/.exec(ci);
  assert.ok(pr && !/paths:/.test(pr[1]), "CI chay moi PR -> 'verify' dat lam check bat buoc duoc");
  const rs = JSON.parse(read("docs/security/ruleset-main.json"));
  assert.equal(rs.target, "branch");
  assert.deepEqual(rs.conditions.ref_name.include, ["~DEFAULT_BRANCH"]);
  const types = rs.rules.map((x) => x.type);
  for (const t of ["deletion", "non_fast_forward", "required_status_checks"]) assert.ok(types.includes(t), t);
  const checks = rs.rules.find((x) => x.type === "required_status_checks").parameters.required_status_checks.map((c) => c.context);
  assert.deepEqual(checks.sort(), ["scan", "verify"], "chi check chay o MOI PR (check loc theo duong dan se ket PR mai)");
  assert.ok(rs.bypass_actors.every((b) => b.actor_type === "Integration" && b.actor_id === 15368), "chi bot GitHub Actions (data-probe ghi thang main)");
});

test("repo-hardening.yml: chi chay tay, khong checkout / khong chay code PR, token chu repo qua env + che log", () => {
  const w = read(".github/workflows/repo-hardening.yml");
  const on = /^on:\n([\s\S]*?)\n\S/m.exec(w)[1];
  assert.match(on, /workflow_dispatch/);
  assert.doesNotMatch(on, /pull_request|push|schedule|workflow_run|issue/, "chi nguoi co quyen ghi bam chay");
  assert.doesNotMatch(w, /actions\/checkout|uses:/, "khong checkout, khong action ngoai");
  assert.match(w, /GH_PAT: \$\{\{ secrets\.GH_PAT \}\}/);
  assert.match(w, /::add-mask::\$tok/);
  assert.doesNotMatch(w, /echo[^\n]*\$tok\b(?!")/, "khong in token");
  for (const p of ["/vulnerability-alerts", "/private-vulnerability-reporting", "/actions/permissions/workflow", "/actions/permissions/fork-pr-contributor-approval", "/rulesets", "secret_scanning_push_protection"]) {
    assert.ok(w.includes(p), p);
  }
  assert.match(w, /permissions\.admin/, "kiem tra quyen truoc khi doi");
});

// Task 46 (repo public -> phut Actions mien phi): bat het cong suat nhung KHONG noi long bao mat
test("Actions toi da: lich day hon, kiem them, van giu quyen toi thieu + check bat buoc 'verify'", async (t) => {
  // js-yaml co san qua eslint (devDependency) - thieu thi bo qua thay vi them thu vien moi
  const yaml = await import("js-yaml").then((m) => m.default).catch(() => null);
  if (!yaml) return t.skip("khong co js-yaml");
  const wf = (f) => yaml.load(read(`.github/workflows/${f}`));
  const crons = (w) => (w.on.schedule || []).map((s) => s.cron);
  // tick 15 phut, khong con cong ATF_TICK; snapshot moi gio; CodeQL / Scorecard hang ngay
  const auto = wf("automation.yml");
  assert.ok(crons(auto).includes("5,20,35,50 * * * *"));
  assert.ok(!/vars\.ATF_TICK/.test(read(".github/workflows/automation.yml")));
  assert.deepEqual(crons(wf("snapshot.yml")), ["17 * * * *"]);
  assert.match(read(".github/workflows/snapshot.yml"), /% 3 \)\) -ne 0/, "lam nong Monid van 3 gio / lan");
  for (const f of ["codeql.yml", "scorecard.yml", "security.yml", "ci.yml", "extension-e2e.yml", "lighthouse.yml"]) {
    assert.ok(crons(wf(f)).some((c) => / \* \* \*$/.test(c)), `${f} chay hang ngay`);
  }
  assert.match(read(".github/workflows/codeql.yml"), /queries: security-and-quality/);
  // CI: 'verify' giu nguyen ten (check bat buoc), them compat Node 24/26; extension e2e moi PR; Lighthouse A/B moi PR web
  const ci = wf("ci.yml");
  assert.ok(ci.jobs.verify && ci.jobs.compat);
  assert.equal(ci.on.push.paths, undefined, "push main khong loc duong dan");
  assert.equal(wf("extension-e2e.yml").on.pull_request, null, "moi PR");
  const lh = wf("lighthouse.yml");
  assert.ok(lh.on.pull_request.paths.includes("web/**"));
  assert.match(lh.jobs.lighthouse.env.A_REF, /pull_request\.base\.sha/);
  // Security: actionlint (SHA-256 ghim) + zizmor (pip --require-hashes) + npm audit
  const sec = wf("security.yml");
  for (const j of ["scan", "dependency-review", "actionlint", "zizmor", "npm-audit"]) assert.ok(sec.jobs[j], j);
  assert.match(read(".github/workflows/security.yml"), /sha256sum -c -/);
  assert.match(read(".github/workflows/security.yml"), /--require-hashes/);
  // Uptime: 10 phut, quyen ghi issue CHI o cap job
  const up = wf("uptime.yml");
  assert.deepEqual(crons(up), ["*/10 * * * *"]);
  assert.deepEqual(up.permissions, { contents: "read" });
  assert.equal(up.jobs.probe.permissions.issues, "write");
  // Deploy: deployments:write chuyen xuong job deploy
  const dep = wf("deploy.yml");
  assert.deepEqual(dep.permissions, { contents: "read" });
  assert.equal(dep.jobs.deploy.permissions.deployments, "write");
  // Dependabot: hang tuan, npm /web + gradle, KHONG nhay phien ban lon
  const db = yaml.load(read(".github/dependabot.yml"));
  for (const dir of ["/web", "/android"]) {
    const u = db.updates.find((x) => x.directory === dir);
    assert.equal(u.schedule.interval, "weekly", dir);
    assert.ok(u.ignore.some((i) => i["update-types"]?.includes("version-update:semver-major")), `${dir} bo qua major`);
    assert.ok(u.cooldown["default-days"] >= 7);
  }
  assert.equal(db.updates.find((x) => x["package-ecosystem"] === "github-actions").schedule.interval, "weekly");
});
