// Kiem tra chong doorway cho trang programmatic (spec v5 3.3 + 3.6). Ghi docs/seo/audit-report.md.
//
//   cd web && node --no-warnings --conditions=react-server --import ./tests/register.mjs scripts/seo-audit.ts \
//     [--base http://localhost:3000]   # HTML that cua may chu dang chay (phan <main>); bo trong = PageModel tu last-good
//     [--out ../docs/seo/audit-report.md] [--pace 1050]
//
// Truot (exit 1) khi: bat ky cap trang nao trung > 80% (5-gram Jaccard), hoac trang dang index co < 450 chu / < 6 so.
// Muc tieu < 60% chi canh bao (spec 3.3 dat nguong 60% cho noi dung, 80% la nguong chan).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { programmaticRefs, type ProgInputs } from "../lib/registry/programmatic";
import { MIN_NUMBERS, MIN_WORDS, numbersIn, pageMetrics, pageText, wordCount } from "../lib/seo/programmatic/common";
import { jaccard, maxSimilarity, shingles } from "../lib/seo/similarity";

const FAIL_AT = 0.8;
const TARGET = 0.6;

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}

const base = arg("base")?.replace(/\/$/, "");
const out = arg("out") ?? "../docs/seo/audit-report.md";

function seed(resource: string): ProgInputs["gold"] {
  const j = JSON.parse(readFileSync(new URL(`../data/last-good/${resource}.json`, import.meta.url), "utf8"));
  return { data: j.data, fetchedAt: j.fetchedAt, source: "last-good", stale: false };
}

const inputs = { gold: seed("gold"), fx: seed("fx"), fxbank: seed("fxbank"), interest: seed("interest") } as ProgInputs;
const now = Date.now();
const refs = programmaticRefs(inputs);

/** Middleware gioi han 60 trang / phut / IP -> di cham (mac dinh 1,05 s / trang) va ton trong Retry-After khi bi 429. */
const pace = Number(arg("pace") ?? 1050);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function politeGet(url: string): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    await sleep(pace);
    const res = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (seo-audit) Chrome/130" } });
    if (res.status !== 429 || attempt >= 3) return res;
    await sleep(Math.min(65, Number(res.headers.get("retry-after")) || 30) * 1000);
  }
}

/** Chu hien trong <main>: bo script/style/svg + the HTML, giai ma vai entity thuong gap. */
function mainText(html: string): string {
  const m = html.match(/<main[\s\S]*?<\/main>/i)?.[0] ?? html;
  return m
    .replace(/<(script|style|svg|noscript)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

interface Row {
  path: string;
  group: string;
  words: number;
  numbers: number;
  indexable: boolean;
  text: string;
}

const rows: Row[] = [];
const missing: string[] = [];
for (const r of refs) {
  if (base) {
    const res = await politeGet(base + r.path);
    if (res.status !== 200) {
      missing.push(`${r.path} → HTTP ${res.status}`);
      continue;
    }
    const html = await res.text();
    const text = mainText(html);
    const noindex = /<meta[^>]+name="robots"[^>]+noindex/i.test(html);
    rows.push({ path: r.path, group: r.group, words: wordCount(text), numbers: numbersIn(text).length, indexable: !noindex, text });
  } else {
    const m = r.build([], now);
    if (!m) {
      missing.push(`${r.path} → không dựng được trang`);
      continue;
    }
    const met = pageMetrics(m);
    rows.push({ path: r.path, group: r.group, words: met.words, numbers: met.numbers, indexable: met.indexable, text: pageText(m) });
  }
}

const sets = rows.map((r) => shingles(r.text));
const sim = maxSimilarity(sets);
const pairs: { a: number; b: number; s: number }[] = [];
for (let i = 0; i < sets.length; i++) for (let j = i + 1; j < sets.length; j++) pairs.push({ a: i, b: j, s: jaccard(sets[i], sets[j]) });
pairs.sort((x, y) => y.s - x.s);

const over = pairs.filter((p) => p.s > FAIL_AT);
const overTarget = pairs.filter((p) => p.s >= TARGET);
const thin = rows.filter((r) => r.indexable && (r.words < MIN_WORDS || r.numbers < MIN_NUMBERS));
const pct = (n: number) => `${(n * 100).toFixed(1)}%`;
const groups = [...new Set(rows.map((r) => r.group))];
const ok = over.length === 0 && thin.length === 0 && missing.length === 0;

const md: string[] = [
  "# SEO audit – trang programmatic",
  "",
  `- Thời điểm: ${new Date(now).toISOString()}`,
  `- Nguồn nội dung: ${base ? `HTML thật (phần \`<main>\`) từ ${base}` : "PageModel dựng từ last-good đã commit (data/last-good/*.json), chuỗi lịch sử rỗng"}`,
  `- Phương pháp: shingle 5 từ (chữ thường, bỏ dấu câu) + Jaccard, so mọi cặp (${pairs.length} cặp)`,
  `- Ngưỡng: chặn > ${pct(FAIL_AT)} · mục tiêu < ${pct(TARGET)} · trang index ≥ ${MIN_WORDS} chữ và ≥ ${MIN_NUMBERS} số`,
  "",
  `## Kết quả: ${ok ? "ĐẠT" : "TRƯỢT"}`,
  "",
  "| Chỉ số | Giá trị |",
  "|---|---|",
  `| Số trang | ${rows.length} (${groups.map((g) => `${g} ${rows.filter((r) => r.group === g).length}`).join(", ")}) |`,
  `| Trang index / noindex | ${rows.filter((r) => r.indexable).length} / ${rows.filter((r) => !r.indexable).length} |`,
  `| Trùng lớn nhất | ${pairs[0] ? `${pct(pairs[0].s)} (${rows[pairs[0].a].path} ↔ ${rows[pairs[0].b].path})` : "–"} |`,
  `| Cặp > ${pct(FAIL_AT)} | ${over.length} |`,
  `| Cặp ≥ ${pct(TARGET)} | ${overTarget.length} |`,
  `| Trang index dưới ngưỡng chữ/số | ${thin.length} |`,
  `| Chữ ít nhất | ${Math.min(...rows.map((r) => r.words))} |`,
  `| Số liệu ít nhất | ${Math.min(...rows.map((r) => r.numbers))} |`,
  "",
];
if (missing.length) md.push("## Trang lỗi", "", ...missing.map((m) => `- ${m}`), "");
md.push("## 10 cặp trùng nhiều nhất", "", "| Trùng | Trang A | Trang B |", "|---|---|---|");
for (const p of pairs.slice(0, 10)) md.push(`| ${pct(p.s)} | ${rows[p.a].path} | ${rows[p.b].path} |`);
md.push("", "## Từng trang", "", "| Trang | Chữ | Số | Index | Trùng lớn nhất | Với trang |", "|---|---|---|---|---|---|");
rows.forEach((r, i) => {
  md.push(`| ${r.path} | ${r.words} | ${r.numbers} | ${r.indexable ? "có" : "noindex"} | ${pct(sim[i].max)} | ${sim[i].with >= 0 ? rows[sim[i].with].path : "–"} |`);
});
md.push("");

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, md.join("\n"));
console.log(`seo-audit: ${ok ? "ĐẠT" : "TRƯỢT"} · ${rows.length} trang · trùng lớn nhất ${pairs[0] ? pct(pairs[0].s) : "–"} · >80%: ${over.length} · thin index: ${thin.length} · lỗi: ${missing.length} → ${out}`);
process.exit(ok ? 0 : 1);
