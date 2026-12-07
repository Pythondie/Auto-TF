// Module Phim: chuan hoa nguon (normalize), lam sach tham so, timeout / thu lai / loi co cau truc (upstream).
import test from "node:test";
import assert from "node:assert/strict";

const N = await import("../lib/phim/normalize.ts");
const P = await import("../lib/phim/params.ts");
const U = await import("../lib/phim/upstream.ts");
const { urlHash } = await import("../lib/phim/hash.ts");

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

test("listRequest / detailRequest / filtersRequest: dung template", () => {
  assert.equal(N.listRequest({ page: 2, cat: "hai-huoc", country: "", year: 2020, q: "a b" }, BASE), `${BASE}/list?page=2&q=a+b&cat=hai-huoc&year=2020`);
  assert.equal(N.listRequest({ page: 1, cat: "", country: "", year: null, q: "" }, BASE), `${BASE}/list?page=1`);
  assert.equal(N.detailRequest("ten-phim", BASE), `${BASE}/detail/ten-phim`);
  assert.equal(N.filtersRequest(BASE), `${BASE}/filters`);
});

test("normalizeList: map shape chuan, bo muc thieu slug/title, anh khong https bi bo", () => {
  const raw = { items: [
    { slug: "phim-a", title: "Phim A", poster: "https://img.example/a.jpg", year: 2021, quality: "FHD", lang: "Vietsub", episodeCount: 16, originalTitle: "A" },
    { slug: "../bad", title: "X" },
    { slug: "phim-b", title: "" },
    { slug: "phim-c", title: "Phim C", poster: "http://img.example/c.jpg" },
  ], pagination: { page: 1, totalPages: 7, totalItems: 160 } };
  const r = N.normalizeList(raw, 1);
  assert.equal(r.items.length, 2);
  assert.deepEqual(r.items[0], { slug: "phim-a", title: "Phim A", originalTitle: "A", poster: "https://img.example/a.jpg", year: 2021, quality: "FHD", lang: "Vietsub", episodeCount: 16 });
  assert.equal(r.items[1].poster, "");
  assert.deepEqual(r.pagination, { page: 1, totalPages: 7, totalItems: 160 });
  assert.deepEqual(N.normalizeList({ items: [], pagination: { totalItems: 50 } }, 2).pagination, { page: 2, totalPages: 3, totalItems: 50 });
  assert.deepEqual(N.normalizeList("rac", 4), { items: [], pagination: { page: 4, totalPages: 1, totalItems: 0 } });
});

test("normalizeFilters: chi giu value dang slug + label", () => {
  const f = N.normalizeFilters({ categories: [{ value: "hanh-dong", label: "Hành động" }, { value: "Bad Value", label: "x" }, { value: "a" }], countries: "rac" });
  assert.deepEqual(f.categories, [{ value: "hanh-dong", label: "Hành động" }]);
  assert.deepEqual(f.countries, []);
  assert.ok(f.years.length > 50);
});

const detailRaw = (extra = {}) => ({ slug: "phim-a", title: "Phim A", year: "2021", duration: 95, ...extra });

test("normalizeDetail: servers + tap, bo embed khong https / sai host / trung, mo ta HTML -> chu", () => {
  const d = N.normalizeDetail(detailRaw({
    description: "<p>A &amp; B</p><script>x</script>", genres: ["Hành động", "hành động", "Hài"], cast: "X, Y", director: ["Z"], countries: [{ name: "Hàn Quốc" }],
    servers: [
      { name: "VIP 1", episodes: [{ name: "Tập 1", embedUrl: "https://player.example.com/e/1" }, { name: "Tập 2", embedUrl: "https://cdn.player.example.com/e/2" }, { name: "Trùng", embedUrl: "https://player.example.com/e/1" }, { name: "Http", embedUrl: "http://player.example.com/e/3" }] },
      { name: "Lạ", episodes: [{ name: "Full", embedUrl: "https://evil.example/e" }] },
    ],
  }), "phim-a", ["player.example.com"]);
  assert.ok(d);
  assert.equal(d.servers.length, 1);
  assert.deepEqual(d.servers[0].episodes.map((e) => e.name), ["Tập 1", "Tập 2"]);
  assert.equal(d.servers[0].episodes[0].id, urlHash("https://player.example.com/e/1"));
  assert.deepEqual(d.episodes, d.servers[0].episodes);
  assert.equal(d.duration, "1 giờ 35 phút");
  assert.deepEqual([d.genres, d.cast, d.director, d.countries], [["Hành động", "Hài"], ["X", "Y"], "Z", ["Hàn Quốc"]]);
  assert.equal(d.description, "A & B\nx");
  assert.equal(d.year, 2021);
});

test("normalizeDetail: 'episodes' o goc = 1 server; khong host allowlist = moi https", () => {
  const d = N.normalizeDetail(detailRaw({ episodes: [{ embedUrl: "https://any.example/e" }] }), "phim-a");
  assert.deepEqual(d.servers.map((s) => [s.name, s.episodes.map((e) => e.name)]), [["Server 1", ["Tập 1"]]]);
});

test("normalizeDetail: sai slug / thieu title / rac -> null; khong tap hop le -> 0 server", () => {
  assert.equal(N.normalizeDetail(detailRaw(), "phim-b"), null);
  assert.equal(N.normalizeDetail(detailRaw({ title: "" }), "phim-a"), null);
  assert.equal(N.normalizeDetail([], "phim-a"), null);
  const empty = N.normalizeDetail(detailRaw({ servers: [{ name: "x", episodes: [{ embedUrl: "javascript:alert(1)" }] }] }), "phim-a");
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
