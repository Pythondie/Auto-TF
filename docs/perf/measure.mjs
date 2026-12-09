// Do hieu nang cuc bo: Lighthouse 12 (mobile, simulated throttling: Moto G Power, 4x CPU, Slow 4G) tren ban build production.
import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";
import lighthouse from "lighthouse";
import fs from "node:fs";
process.env.LD_LIBRARY_PATH = "/tmp/chr/libs/lib:/tmp/chr/libs:" + (process.env.LD_LIBRARY_PATH || "");
process.env.FONTCONFIG_PATH = "/tmp/chr/libs";
const [, , base, out, runsArg, ...routes] = process.argv;
const RUNS = Number(runsArg || 3);
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args.filter((a) => !a.startsWith("--single-process")), "--no-sandbox", "--remote-debugging-port=9333"], headless: "shell" });
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const result = { measuredAt: new Date().toISOString(), env: "local `next start` (production build, sandbox), Lighthouse 12.8.2 mobile preset, simulated throttling (4x CPU, Slow 4G), headless Chromium; INP is not measurable in lab -> TBT reported as the INP proxy", routes: {} };
for (const route of routes) {
  const runs = [];
  for (let i = 0; i < RUNS; i++) {
    const r = await lighthouse(`${base}${route}`, { port: 9333, output: "json", logLevel: "error", onlyCategories: ["performance", "accessibility", "best-practices", "seo"], extraHeaders: { "X-Forwarded-For": `10.77.${i}.${Math.floor(Math.random() * 250)}` } });
    const lhr = r.lhr;
    const reqs = lhr.audits["network-requests"].details?.items || [];
    const sum = (f) => Math.round(reqs.filter(f).reduce((n, x) => n + (x.transferSize || 0), 0) / 102.4) / 10;
    runs.push({
      perf: Math.round(lhr.categories.performance.score * 100),
      a11y: Math.round(lhr.categories.accessibility.score * 100),
      bp: Math.round(lhr.categories["best-practices"].score * 100),
      seo: Math.round(lhr.categories.seo.score * 100),
      lcpMs: Math.round(lhr.audits["largest-contentful-paint"].numericValue),
      fcpMs: Math.round(lhr.audits["first-contentful-paint"].numericValue),
      cls: Math.round(lhr.audits["cumulative-layout-shift"].numericValue * 1000) / 1000,
      tbtMs: Math.round(lhr.audits["total-blocking-time"].numericValue),
      ttfbMs: Math.round(lhr.audits["server-response-time"].numericValue),
      jsKB: sum((x) => x.resourceType === "Script"),
      cssKB: sum((x) => x.resourceType === "Stylesheet"),
      requests: reqs.length,
      images: reqs.filter((x) => x.resourceType === "Image").length,
      totalKB: sum(() => true),
    });
  }
  const keys = Object.keys(runs[0]);
  result.routes[route] = { runs: RUNS, median: Object.fromEntries(keys.map((k) => [k, median(runs.map((r) => r[k]))])), all: runs };
  console.log(route, JSON.stringify(result.routes[route].median));
}
fs.writeFileSync(out, JSON.stringify(result, null, 2));
await browser.close();
