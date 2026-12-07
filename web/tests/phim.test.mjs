// Module Phim: chuan hoa nguon (normalize), lam sach tham so, timeout / thu lai / loi co cau truc (upstream).
import test from "node:test";
import assert from "node:assert/strict";

const N = await import("../lib/phim/normalize.ts");
const P = await import("../lib/phim/params.ts");
const U = await import("../lib/phim/upstream.ts");
const { urlHash } = await import("../lib/phim/hash.ts");
const H = await import("../lib/phim/health.ts");

const BASE = "https://src.example";

test("parseListParams: page 1..500, q <= 100, cat/country dang slug", () => {
  const now = new Date("2026-11-28T00:00:00Z");
  assert.deepEqual(P.parseListParams(new URLSearchParams("page=3&cat=kinh-di&country=han-quoc&year=2019&q=  Ma<b>i  "), now),
    { page: 3, cat: "kinh-di", country: "han-quoc", year: 2019, q: "Ma b i" });
  for (const bad of ["0", "-2", "1.5", "abc", "", "99999"]) assert.equal(P.parseListParams({ page: bad }, now).page, 1, bad);
  assert.equal(P.parseListParams({ page: "9999" }, now).page, 500);
  for (const bad of ["Kinh Di", "../x", "a".repeat(41), "-x"]) assert.equal(P.parseListParams({ cat: bad }, now).cat, "", bad);
  assert.equal(P.parseListParams({ year: "3000" }, now).year, null);
  assert.equal(P.parseListParams({ q: "x".repeat(300) }, now).q.length, 100);
  assert.equal(P.parseListParams(null, now).page, 1);
});

test("toSearch: bo gia tri mac dinh, giu thu tu on dinh", () => {
  assert.equal(P.toSearch({ page: 1, q: "", cat: "" }), "");
  assert.equal(P.toSearch({ page: 2, q: "a b", cat: "hai-huoc", year: 1950 }), "?q=a+b&cat=hai-huoc&year=1950&page=2");
});

test("isSlug: chan path traversal / ky tu la", () => {
  assert.ok(P.isSlug("ten-phim_2024"));
  for (const s of ["", "../etc", "a/b", "a b", "x".repeat(101), ".hidden"]) assert.equal(P.isSlug(s), false, s);
});

test("sourceConfig: KHONG co mac dinh; trong / sai / http cong khai -> null (bao tri)", () => {
  for (const v of [undefined, "", "   ", "khong-phai-url", "ftp://x.com", "http://api.example.com", "https://u:p@api.example.com", "javascript:alert(1)"])
    assert.equal(N.sourceConfig({ PHIM_SOURCE_URL: v }), null, String(v));
  assert.deepEqual(N.sourceConfig({ PHIM_SOURCE_URL: "https://api.example.com/v1/?x=1#h" }), { base: "https://api.example.com/v1", embedHosts: [] });
  assert.deepEqual(N.sourceConfig({ PHIM_SOURCE_URL: "http://127.0.0.1:3998", PHIM_EMBED_HOSTS: " Player.Example.com, ,b.net " }), { base: "http://127.0.0.1:3998", embedHosts: ["player.example.com", "b.net"] });
});

test("listRequest / detailRequest / filtersRequest: path nguonc, uu tien q > cat > country > year", () => {
  const p = (x) => ({ page: 1, cat: "", country: "", year: null, q: "", ...x });
  assert.equal(N.listRequest(p({}), BASE), `${BASE}/films/phim-moi-cap-nhat?page=1`);
  assert.equal(N.listRequest(p({ page: 2, q: "a b", cat: "hai", year: 2020 }), BASE), `${BASE}/films/search?keyword=a+b&page=2`);
  assert.equal(N.listRequest(p({ cat: "hanh-dong", country: "han-quoc" }), BASE), `${BASE}/films/the-loai/hanh-dong?page=1`);
  assert.equal(N.listRequest(p({ country: "han-quoc", year: 2024 }), BASE), `${BASE}/films/quoc-gia/han-quoc?page=1`);
  assert.equal(N.listRequest(p({ year: 2024, page: 3 }), BASE), `${BASE}/films/nam-phat-hanh/2024?page=3`);
  assert.equal(N.detailRequest("ten-phim", BASE), `${BASE}/film/ten-phim`);
  assert.equal(N.filtersRequest(BASE), null);
});

test("normalizeList (nguonc): name/original_name/language/total_episodes, poster webp truoc png, paginate", () => {
  const raw = { status: "success", paginate: { current_page: 1, total_page: 7, total_items: 70, items_per_page: 10 }, items: [
    { slug: "phim-a", name: "Phim A", original_name: "A", poster_url_webp: "https://img.example/a.webp", poster_url: "https://img.example/a.png", quality: "FHD", language: "Vietsub", total_episodes: 16, year: 2021 },
    { slug: "phim-b", name: "Phim B", poster_url: "https://img.example/b.png", total_episodes: "1" },
    { slug: "phim-r", name: "Phim R", poster_url_webp: "/public/r.webp" },
    { slug: "../bad", name: "X" },
    { slug: "phim-c", name: "" },
    { slug: "phim-d", name: "Phim D", poster_url: "http://img.example/d.png" },
  ] };
  const r = N.normalizeList(raw, 1, BASE);
  assert.deepEqual(r.items.map((i) => i.slug), ["phim-a", "phim-b", "phim-r", "phim-d"]);
  assert.deepEqual(r.items[0], { slug: "phim-a", title: "Phim A", originalTitle: "A", poster: "https://img.example/a.webp", year: 2021, quality: "FHD", lang: "Vietsub", episodeCount: 16 });
  assert.equal(r.items[1].poster, "https://img.example/b.png");
  assert.equal(r.items[1].episodeCount, 1);
  assert.equal(r.items[2].poster, `${BASE}/public/r.webp`);
  assert.equal(r.items[3].poster, "");
  assert.deepEqual(r.pagination, { page: 1, totalPages: 7, totalItems: 70 });
  assert.deepEqual(N.normalizeList({ items: [], paginate: { total_items: 25, items_per_page: 10 } }, 2).pagination, { page: 2, totalPages: 3, totalItems: 25 });
  assert.deepEqual(N.normalizeList("rac", 4), { items: [], pagination: { page: 4, totalPages: 1, totalItems: 0 } });
});

test("normalizeFilters: chi giu value dang slug + label", () => {
  const f = N.normalizeFilters({ categories: [{ value: "hanh-dong", label: "Hành động" }, { value: "Bad Value", label: "x" }, { value: "a" }], countries: "rac" });
  assert.deepEqual(f.categories, [{ value: "hanh-dong", label: "Hành động" }]);
  assert.deepEqual(f.countries, []);
  assert.ok(f.years.length > 50);
});

const CATEGORY = {
  1: { group: { id: "a", name: "Định dạng" }, list: [{ id: "x", name: "Phim bộ" }] },
  2: { group: { id: "b", name: "Thể loại" }, list: [{ name: "Hành động" }, { name: "hành động" }, { name: "Hài" }] },
  3: { group: { id: "c", name: "Năm" }, list: [{ name: "2021" }] },
  4: { group: { id: "d", name: "Quốc gia" }, list: [{ name: "Hàn Quốc" }] },
};
const detailRaw = (extra = {}) => ({ status: "success", movie: { slug: "phim-a", name: "Phim A", time: "95 Phút", category: CATEGORY, ...extra } });

test("normalizeDetail (nguonc): episodes[].server_name / items[].name / items[].embed, bo m3u8, embed sai host / trung / http", () => {
  const d = N.normalizeDetail(detailRaw({
    original_name: "A", poster_url_webp: "https://img.example/a.webp", poster_url: "https://img.example/a.png", quality: "FHD",
    description: "<p>A &amp; B</p><script>x</script>", casts: "X, Y", director: "Z",
    episodes: [
      { server_name: "Vietsub #1", items: [
        { name: "1", slug: "tap-1", embed: "https://embed12.streamc.xyz/embed.php?hash=1", m3u8: "https://cdn.example/1.m3u8" },
        { name: "2", embed: "https://sub.embed12.streamc.xyz/embed.php?hash=2" },
        { name: "Trùng", embed: "https://embed12.streamc.xyz/embed.php?hash=1" },
        { name: "Http", embed: "http://embed12.streamc.xyz/embed.php?hash=3" },
        { name: "Chi m3u8", m3u8: "https://cdn.example/4.m3u8" },
      ] },
      { server_name: "Lạ", items: [{ name: "Full", embed: "https://evil.example/e" }] },
    ],
  }), "phim-a", ["embed12.streamc.xyz"]);
  assert.ok(d);
  assert.equal(d.servers.length, 1);
  assert.equal(d.servers[0].name, "Vietsub #1");
  assert.deepEqual(d.servers[0].episodes.map((e) => [e.name, e.embedUrl]), [["1", "https://embed12.streamc.xyz/embed.php?hash=1"], ["2", "https://sub.embed12.streamc.xyz/embed.php?hash=2"]]);
  assert.ok(!JSON.stringify(d).includes("m3u8"));
  assert.equal(d.servers[0].episodes[0].id, urlHash("https://embed12.streamc.xyz/embed.php?hash=1"));
  assert.deepEqual(d.episodes, d.servers[0].episodes);
  assert.deepEqual([d.title, d.originalTitle, d.poster, d.quality], ["Phim A", "A", "https://img.example/a.webp", "FHD"]);
  assert.equal(d.duration, "1 giờ 35 phút");
  assert.deepEqual([d.genres, d.cast, d.director, d.countries], [["Hành động", "Hài"], ["X", "Y"], "Z", ["Hàn Quốc"]]);
  assert.equal(d.description, "A & B\nx");
  assert.equal(d.year, 2021);
  assert.equal(N.normalizeDetail(detailRaw({ year: 2019 }), "phim-a").year, 2019);
});

test("normalizeDetail: sai slug / thieu name / khong co movie / rac -> null; khong tap hop le -> 0 server", () => {
  assert.equal(N.normalizeDetail(detailRaw(), "phim-b"), null);
  assert.equal(N.normalizeDetail(detailRaw({ name: "" }), "phim-a"), null);
  assert.equal(N.normalizeDetail({ status: "error", message: "not found" }, "phim-a"), null);
  assert.equal(N.normalizeDetail([], "phim-a"), null);
  const empty = N.normalizeDetail(detailRaw({ episodes: [{ server_name: "x", items: [{ embed: "javascript:alert(1)" }] }] }), "phim-a");
  assert.deepEqual([empty.servers, empty.episodes], [[], []]);
});

test("durationText", () => {
  assert.equal(N.durationText(85), "1 giờ 25 phút");
  assert.equal(N.durationText("45 phút"), "45 phút");
  assert.equal(N.durationText("01:30:00"), "1 giờ 30 phút");
  assert.equal(N.durationText("16 tập"), "16 tập");
  assert.equal(N.durationText(""), "");
});

const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

test("fetchJson: 5xx -> thu lai 1 lan roi thanh cong; 404 khong thu lai", async () => {
  let calls = 0;
  const flaky = async () => (++calls === 1 ? res(503, {}) : res(200, { a: 1 }));
  assert.deepEqual(await U.fetchJson("u", { fetchImpl: flaky }), { a: 1 });
  assert.equal(calls, 2);
  calls = 0;
  await assert.rejects(U.fetchJson("u", { fetchImpl: async () => (calls++, res(404, {})) }), (e) => e.code === "NOT_FOUND" && e.status === 404);
  assert.equal(calls, 1);
});

test("fetchJson: het gio 2 lan -> UPSTREAM_TIMEOUT (504); loi mang -> UPSTREAM_ERROR (502)", async () => {
  let calls = 0;
  const hang = (_u, init) => new Promise((_r, rej) => { calls++; init.signal.addEventListener("abort", () => rej(Object.assign(new Error("x"), { name: "AbortError" }))); });
  await assert.rejects(U.fetchJson("u", { fetchImpl: hang, timeoutMs: 20 }), (e) => e.code === "UPSTREAM_TIMEOUT" && e.status === 504);
  assert.equal(calls, 2);
  await assert.rejects(U.fetchJson("u", { fetchImpl: async () => { throw new TypeError("fetch failed"); } }), (e) => e.code === "UPSTREAM_ERROR" && e.status === 502);
  await assert.rejects(U.fetchJson("u", { fetchImpl: async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError("bad"); } }) }), (e) => e.code === "UPSTREAM_ERROR");
});

test("toPhimError: loi la -> UPSTREAM_ERROR, khong lo thong diep goc; MAINTENANCE -> 503", () => {
  assert.equal(U.toPhimError({ code: "MAINTENANCE" }).status, 503);
  const e = U.toPhimError(new Error("https://secret.example/token=abc"));
  assert.equal(e.code, "UPSTREAM_ERROR");
  assert.ok(!e.message.includes("secret"));
});

test("urlHash on dinh, khac nhau", () => {
  assert.equal(urlHash("a"), urlHash("a"));
  assert.notEqual(urlHash("a"), urlHash("b"));
  assert.match(urlHash("https://x/y"), /^[0-9a-z]+$/);
});

// ---------------------------------------------------------------------------- health-check
const fakeFetch = (byMethod, calls = []) => async (url, init) => {
  calls.push({ url, method: init.method, headers: init.headers });
  const r = byMethod[init.method];
  if (r instanceof Error) throw r;
  return new Response(null, { status: typeof r === "function" ? r(url) : r });
};

test("health classify: CHI 404/410 = dead; 403/429/5xx = unknown; 2xx/3xx = ok", () => {
  for (const s of [200, 204, 206, 301, 302]) assert.equal(H.classify(s), "ok", String(s));
  for (const s of [404, 410]) assert.equal(H.classify(s), "dead", String(s));
  for (const s of [400, 401, 403, 429, 500, 502, 503, 520]) assert.equal(H.classify(s), "unknown", String(s));
});

test("health probe: gui UA trinh duyet + Referer + Accept text/html; 405 -> GET Range; het gio / loi mang -> unknown", async () => {
  const calls = [];
  assert.equal(await H.probe("https://e.x/1", { referer: "https://diejj.vercel.app/", fetchImpl: fakeFetch({ HEAD: 200 }, calls) }), "ok");
  assert.equal(calls[0].method, "HEAD");
  assert.equal(calls[0].headers.Referer, "https://diejj.vercel.app/");
  assert.equal(calls[0].headers.Accept, "text/html");
  assert.match(calls[0].headers["User-Agent"], /^Mozilla\/5\.0 .*Chrome\//);
  const c2 = [];
  assert.equal(await H.probe("https://e.x/2", { referer: "r", fetchImpl: fakeFetch({ HEAD: 405, GET: 404 }, c2) }), "dead");
  assert.deepEqual(c2.map((c) => [c.method, c.headers.Range ?? ""]), [["HEAD", ""], ["GET", "bytes=0-1024"]]);
  assert.equal(await H.probe("https://e.x/3", { referer: "r", fetchImpl: fakeFetch({ HEAD: 403 }) }), "unknown");
  assert.equal(await H.probe("https://e.x/4", { referer: "r", fetchImpl: fakeFetch({ HEAD: new TypeError("net") }) }), "unknown");
  const hang = () => new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error("abort"), { name: "AbortError" })), 50));
  assert.equal(await H.probe("https://e.x/5", { referer: "r", timeoutMs: 10, fetchImpl: hang }), "unknown");
});

test("health checkHealth: toi da 2 song song, chi URL thuoc allowlist, trung lap bo, allowlist rong -> {}", async () => {
  let active = 0;
  let peak = 0;
  const probeFn = async (u) => {
    active += 1;
    peak = Math.max(peak, active);
    await new Promise((r) => setTimeout(r, 5));
    active -= 1;
    return u.endsWith("/dead") ? "dead" : "ok";
  };
  const urls = ["https://embed12.streamc.xyz/a", "https://embed12.streamc.xyz/b", "https://embed12.streamc.xyz/a", "https://embed12.streamc.xyz/dead", "https://evil.example/x", "http://embed12.streamc.xyz/c", 42];
  const r = await H.checkHealth(urls, { embedHosts: ["embed12.streamc.xyz"], referer: "r", probeFn });
  assert.equal(peak, 2);
  assert.deepEqual(r, { [urlHash("https://embed12.streamc.xyz/a")]: "ok", [urlHash("https://embed12.streamc.xyz/b")]: "ok", [urlHash("https://embed12.streamc.xyz/dead")]: "dead" });
  assert.deepEqual(await H.checkHealth(urls, { embedHosts: [], referer: "r", probeFn }), {});
});
