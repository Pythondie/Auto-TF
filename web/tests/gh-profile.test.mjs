// The README GitHub profile (lib/gh-profile): so lieu that, the SVG dung luat GitHub (khong script / file ngoai, co
// reduced-motion), README dung <picture> sang / toi, route chi nhan ten the hop le.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const R = await import("../lib/gh-profile/render.ts");
const D = await import("../lib/gh-profile/data.ts");
const cfg = JSON.parse(readFileSync(new URL("../lib/gh-profile/config.json", import.meta.url), "utf8"));
const assets = JSON.parse(readFileSync(new URL("../lib/gh-profile/assets.generated.json", import.meta.url), "utf8"));

const NOW = Date.parse("2026-12-21T03:00:00Z");
const day = (i) => new Date(Date.parse("2025-12-21") + i * 864e5).toISOString().slice(0, 10);
const counts = Array.from({ length: 366 }, (_, i) => (i >= 300 && i < 310 ? 3 : i >= 359 && i < 365 ? 5 : i % 17 === 0 ? 1 : 0));
const gql = {
  data: {
    user: {
      followers: { totalCount: 2 }, pullRequests: { totalCount: 165 }, issues: { totalCount: 3 },
      repositories: { totalCount: 2, nodes: [
        { stargazerCount: 4, languages: { edges: [{ size: 800, node: { name: "JavaScript" } }, { size: 150, node: { name: "TypeScript" } }] } },
        { stargazerCount: 1, languages: { edges: [{ size: 30, node: { name: "CSS" } }, { size: 10, node: { name: "Shell" } }, { size: 6, node: { name: "Java" } }, { size: 4, node: { name: "HTML" } }] } },
      ] },
      contributionsCollection: { totalCommitContributions: 589, restrictedContributionsCount: 0, contributionCalendar: { weeks: [{ contributionDays: counts.map((c, i) => ({ date: day(i), contributionCount: c })) }] } },
    },
  },
};

test("data: parse GraphQL -> so that (sao cong, ngon ngu gop), user khong ton tai -> null", () => {
  const d = D.parseGraphql(gql, NOW);
  assert.equal(d.sample, false);
  assert.deepEqual([d.commits, d.prs, d.issues, d.stars, d.repos], [589, 165, 3, 5, 2]);
  assert.equal(d.languages[0].name, "JavaScript");
  assert.equal(d.days.length, 366);
  assert.equal(D.parseGraphql({ data: { user: null } }), null);
  assert.equal(D.parseGraphql({}), null);
});

test("data: chuoi ngay, muc mau, ti le ngon ngu = dung 100 o", () => {
  const d = D.parseGraphql(gql, NOW);
  const st = D.streaks(d.days);
  assert.equal(st.longest.len, 10);
  assert.equal(st.longest.start, day(300));
  assert.equal(st.longestDates.length, 10);
  assert.equal(st.current.len, 6, "hom nay = 0 -> tinh tu hom qua");
  assert.equal(st.current.end, day(364));
  const lv = D.levels(d.days);
  assert.ok(lv.every((x, i) => (counts[i] === 0) === (x === 0)) && Math.max(...lv) === 4);
  const lc = D.langCells(d.languages);
  assert.equal(lc.reduce((s, l) => s + l.cells, 0), 100);
  assert.equal(lc.length, 5);
  assert.equal(lc.at(-1).name, "Other");
  assert.deepEqual(D.langCells([]), []);
  assert.equal(D.sampleData(NOW).sample, true);
});

test("data: fetchGh - khong token / login sai / HTTP loi / mang loi -> null, khong nem", async () => {
  let calls = 0;
  const ok = async (url, init) => { calls++; assert.equal(url, "https://api.github.com/graphql"); assert.match(init.headers.Authorization, /^Bearer t$/); return new Response(JSON.stringify(gql)); };
  assert.equal(await D.fetchGh("Pythondie", "", ok), null);
  assert.equal(await D.fetchGh("bad/login", "t", ok), null);
  assert.equal(calls, 0);
  assert.equal((await D.fetchGh("Pythondie", "t", ok, NOW)).prs, 165);
  assert.equal(await D.fetchGh("Pythondie", "t", async () => new Response("x", { status: 502 })), null);
  assert.equal(await D.fetchGh("Pythondie", "t", async () => { throw new Error("net"); }), null);
});

test("render: moi the x 2 che do hop le, khong script / tai nguyen ngoai, co reduced-motion + alt", () => {
  const data = D.parseGraphql(gql, NOW);
  const names = R.cardNames(cfg);
  assert.equal(names.length, 7 + cfg.projects.length + cfg.links.length + 1);
  for (const n of names) for (const t of ["light", "dark"]) {
    const svg = R.renderCard(n, t, cfg, assets, data);
    assert.ok(svg.startsWith("<svg xmlns=\"http://www.w3.org/2000/svg\""), n);
    assert.ok(svg.endsWith("</svg>"));
    assert.ok(!/<script|javascript:|onload=|onerror=|href="http|url\(http/i.test(svg), `${n}: khong script / file ngoai`);
    assert.ok(!/undefined|NaN/.test(svg), `${n}: khong co gia tri hong`);
    assert.match(svg, /<title>[^<]+<\/title>/);
    assert.match(svg, /prefers-reduced-motion:reduce/);
    assert.match(svg, /@font-face\{font-family:JBM;font-weight:400;src:url\(data:font\/woff2;base64,/);
    assert.ok(svg.includes(t === "dark" ? "#140A0B" : "#FBF3EC"));
    assert.equal((svg.match(/<svg/g) || []).length, 1);
    assert.ok(svg.length < 400_000, `${n}: ${svg.length} byte`);
  }
  assert.equal(R.renderCard("nope", "dark", cfg, assets, data), null);
});

test("render: so that tren the, so mau co nhan Sample data, ten hien bang o vuong", () => {
  const data = D.parseGraphql(gql, NOW);
  const stats = R.renderCard("stats", "dark", cfg, assets, data);
  assert.ok(stats.includes(">589<") && stats.includes(">165<") && !stats.includes("Sample data"));
  assert.ok(R.renderCard("stats", "dark", cfg, assets, D.sampleData(NOW)).includes("Sample data"));
  assert.ok(R.renderCard("streak", "light", cfg, assets, data).includes("Longest streak"));
  assert.equal(R.towerBlocks(0), 0);
  assert.equal(R.towerBlocks(1), 1);
  assert.ok(R.towerBlocks(589) > R.towerBlocks(3) && R.towerBlocks(1e9) === 12);
  const bm = R.nameBitmap(cfg.name);
  assert.equal(bm.cols, cfg.name.length * 6 - 1);
  assert.ok(bm.on.size > 60);
  assert.equal(R.shortHash("x"), "11f6ad8");
  assert.equal(R.esc(`<a href="x">&`), "&lt;a href=&quot;x&quot;&gt;&amp;");
  // anh mat: 40x40 o, gia tri 0..7
  assert.match(assets.avatar.cells, /^[0-7]{1600}$/);
});

test("route: chi nhan <the>-<light|dark>.svg hop le", () => {
  assert.deepEqual(R.parseCardFile("header-dark.svg", cfg), ["header", "dark"]);
  assert.deepEqual(R.parseCardFile("project-2-light.svg", cfg), ["project-2", "light"]);
  for (const bad of ["header.svg", "header-dark.png", "../x-dark.svg", "project-9-dark.svg", "link-5-light.svg", "header-dark.svg?x", "HEADER-dark.svg"]) {
    assert.equal(R.parseCardFile(bad, cfg), null, bad);
  }
});

test("README: <picture> sang / toi cho moi the, the du an + lien ket boc link, be rong 100/49/23%", () => {
  const md = R.readme(cfg, "https://diejj.vercel.app");
  const names = R.cardNames(cfg);
  assert.equal((md.match(/<picture>/g) || []).length, names.length);
  for (const n of names) {
    assert.ok(md.includes(`srcset="https://diejj.vercel.app/gh-card/${n}-dark.svg"`), n);
    assert.ok(md.includes(`src="https://diejj.vercel.app/gh-card/${n}-light.svg"`), n);
  }
  assert.ok(md.includes('media="(prefers-color-scheme: dark)"'));
  const hrefs = [...md.matchAll(/<a href="([^"]+)">/g)].map((m) => m[1]);
  assert.deepEqual(hrefs, [...cfg.projects.map((p) => p.url), ...cfg.links.map((l) => l.url)]);
  assert.ok(hrefs.every((h) => new URL(h).protocol === "https:"));
  assert.equal((md.match(/width="49%"/g) || []).length, 2 + cfg.projects.length);
  assert.equal((md.match(/width="23%"/g) || []).length, cfg.links.length);
  assert.ok(!/alt=""/.test(md));
});

test("middleware bo qua /gh-card; next.config cho camo tai cheo goc", () => {
  const mw = readFileSync(new URL("../middleware.ts", import.meta.url), "utf8");
  assert.match(mw, /\|gh-card\)\.\*\)"\]/);
  const nc = readFileSync(new URL("../next.config.js", import.meta.url), "utf8");
  assert.match(nc, /source: "\/gh-card\/:path\*", headers: \[\{ key: "Cross-Origin-Resource-Policy", value: "cross-origin" \}\]/);
  const route = readFileSync(new URL("../app/gh-card/[card]/route.ts", import.meta.url), "utf8");
  assert.match(route, /image\/svg\+xml/);
  assert.match(route, /default-src 'none'/);
});
