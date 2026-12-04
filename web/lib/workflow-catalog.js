// Danh muc workflow TU DONG: quet moi file trong .github/workflows qua GitHub API (khong hardcode danh sach).
// Chi server (dung GH_PAT). lib/automations.js van giu mo ta tieng Viet cho cac workflow quen thuoc
// (va la danh sach du phong khi GitHub loi) - workflow moi them vao repo tu xuat hien tren Sanh Automation.
import "server-only";
import { AUTOMATIONS } from "./automations";
import { GH_REF, GH_PAT, github } from "./server";
import { cached, githubError } from "./github";

const LIST_TTL_MS = 60_000; // danh sach workflow
const YAML_TTL_MS = 10 * 60_000; // noi dung file (trigger / cron) - ETag cua github() giu request re

/** "nightly_backup.yml" -> "nightly-backup" (id dung trong URL /api/workflows/[id]) */
export const slugOf = (file) => file.replace(/\.ya?ml$/i, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/**
 * Phan tich trigger tu YAML (doc bang regex - du cho cac khoa `on:` pho bien, khong can thu vien YAML).
 * Tra { crons: string[], dispatch, push, pullRequest, workflowRun }
 */
export function parseTriggers(yaml) {
  const text = String(yaml || "").replace(/^\s*#.*$/gm, "");
  const crons = [...text.matchAll(/cron:\s*["']([^"'\n]+)["']/g)].map((m) => m[1].trim());
  const has = (key) => new RegExp(`(^|[\\s\\[,{])${key}(\\s*:|\\s*[,\\]}]|\\s*$)`, "m").test(text);
  return {
    crons,
    dispatch: has("workflow_dispatch"),
    push: has("push"),
    pullRequest: has("pull_request"),
    workflowRun: has("workflow_run"),
  };
}

async function workflowYaml(path) {
  return cached(`wf-yaml:${path}`, YAML_TTL_MS, async () => {
    const res = await github(`/contents/${path}?ref=${encodeURIComponent(GH_REF)}`);
    if (!res.ok) return "";
    const data = await res.json();
    return data.encoding === "base64" ? Buffer.from(data.content || "", "base64").toString("utf8") : "";
  });
}

function describe(t) {
  const parts = [];
  if (t.crons.length) parts.push("chạy theo lịch");
  if (t.push) parts.push("khi push");
  if (t.pullRequest) parts.push("khi có PR");
  if (t.workflowRun) parts.push("sau workflow khác");
  if (t.dispatch) parts.push("chạy tay được");
  return parts.length ? `Workflow GitHub Actions – ${parts.join(", ")}.` : "Workflow GitHub Actions.";
}

/** Gop thong tin GitHub (ten, trang thai) + trigger doc tu YAML + mo ta tieng Viet co san (neu co). */
function toAutomation(w, triggers) {
  const file = w.path.split("/").pop();
  const known = AUTOMATIONS.find((a) => a.file === file);
  const trigger = triggers.crons.length ? "cron" : triggers.push || triggers.pullRequest ? "push" : "manual";
  return {
    id: known?.id || slugOf(file),
    name: known?.name || w.name || file,
    description: known?.description || describe(triggers),
    trigger: known?.trigger || trigger,
    cron: triggers.crons[0] || known?.cron,
    source: known?.source || w.path,
    file,
    dispatchable: triggers.dispatch,
    discovered: !known,
  };
}

/**
 * Moi workflow trong repo (sap xep: workflow quen thuoc theo thu tu cu, roi workflow moi theo ten).
 * GitHub loi / thieu GH_PAT -> tra danh sach co san (AUTOMATIONS) kem `fallback: true`.
 */
export async function discoverAutomations() {
  if (!GH_PAT) return { automations: AUTOMATIONS.map((a) => ({ ...a, dispatchable: true })), fallback: true, error: "Thiếu GH_PAT" };
  try {
    return await cached("wf-catalog", LIST_TTL_MS, async () => {
      const res = await github("/actions/workflows?per_page=100");
      if (!res.ok) throw new Error(await githubError(res));
      const { workflows = [] } = await res.json();
      // Bo workflow "dong" cua GitHub (pages-build-deployment, dependabot...): path dang "dynamic/..."
      const files = workflows.filter((w) => /^\.github\/workflows\/[^/]+\.ya?ml$/i.test(w.path || ""));
      const list = await Promise.all(files.map(async (w) => toAutomation(w, parseTriggers(await workflowYaml(w.path).catch(() => "")))));
      const order = new Map(AUTOMATIONS.map((a, i) => [a.file, i]));
      list.sort((a, b) => (order.get(a.file) ?? 1e3) - (order.get(b.file) ?? 1e3) || a.name.localeCompare(b.name, "vi"));
      // id trung (hiem: 2 file khac duoi .yml/.yaml) -> them hau to
      const seen = new Set();
      for (const a of list) {
        while (seen.has(a.id)) a.id = `${a.id}-x`;
        seen.add(a.id);
      }
      return { automations: list, fallback: false, error: null };
    });
  } catch (err) {
    return { automations: AUTOMATIONS.map((a) => ({ ...a, dispatchable: true })), fallback: true, error: err.message };
  }
}

/** Tim 1 workflow theo id trong danh muc dong (chi workflow THAT SU co trong repo moi duoc dieu khien). */
export async function findAutomationLive(id) {
  const { automations } = await discoverAutomations();
  return automations.find((a) => a.id === id) || null;
}
