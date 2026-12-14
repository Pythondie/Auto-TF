// Monid free tools (lib/monid/core.ts): khoa 0 dong (allowlist + maxCost 0 + bo ket qua co phi), han muc rieng
// (ngay / gio / tinh nang, hoan luot khi rong), hoi lai khi 202, chuan hoa ket qua (link an toan, khong doan so lieu).
import test from "node:test";
import assert from "node:assert/strict";

const core = await import("../lib/monid/core.ts");
const { runFree, MonidError, memoryStore, reserve, usage, quotaKeys, MONID_LIMITS, COOLDOWN_KEY, isFreeEndpoint, cleanKey,
  socialItems, socialItem, siteUrl, youtubeId, tiktokUrl, comments, transcript, count, isoDate, cleanText } = core;

const KEY = "monid_live_test_0123456789abcdef";
const json = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

function fakeFetch(responses) {
  const calls = [];
  const fn = async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method ?? "GET", body: init.body ? JSON.parse(init.body) : null, headers: init.headers });
    const r = responses.shift();
    if (!r) throw new Error("no more responses");
    return typeof r === "function" ? r() : r;
  };
  fn.calls = calls;
  return fn;
}

const deps = (fetch, extra = {}) => ({ key: KEY, store: memoryStore(), fetch, sleep: async () => {}, now: () => Date.UTC(2026, 10, 28, 9), ...extra });
const code = async (p) => { try { await p; return "ok"; } catch (e) { assert.ok(e instanceof MonidError, `loi khong phai MonidError: ${e}`); return e.code; } };

test("khong key -> disabled, khong goi mang", async () => {
  const f = fakeFetch([]);
  assert.equal(await code(runFree("/free/youtube/search", { query: "x" }, "trend", { ...deps(f), key: "" })), "disabled");
  assert.equal(f.calls.length, 0);
});

test("endpoint ngoai allowlist (ke ca endpoint co phi) -> not_allowed, khong goi mang", async () => {
  const f = fakeFetch([]);
  for (const ep of ["/youtube/search", "/free/search", "/free/linkedin/search", "/free/youtube/../search", "/api/v1/youtube/web/search_video"]) {
    assert.equal(isFreeEndpoint(ep), false, ep);
    assert.equal(await code(runFree(ep, {}, "trend", deps(f))), "not_allowed", ep);
  }
  assert.equal(f.calls.length, 0);
});

test("moi luot gui provider sft + maxCost 0 + input.body + Bearer", async () => {
  const f = fakeFetch([json(200, { runId: "r1", status: "COMPLETED", price: { amount: { value: 0, currency: "USD" } }, providerResponse: { httpStatus: 200 }, output: { items: [{ id: "a" }] } })]);
  const out = await runFree("/free/youtube/search", { query: "giá vàng", limit: 10 }, "trend", deps(f));
  assert.deepEqual(out, { items: [{ id: "a" }] });
  const c = f.calls[0];
  assert.equal(c.url, "https://api.monid.ai/v1/run");
  assert.equal(c.method, "POST");
  assert.equal(c.body.provider, "sft");
  assert.equal(c.body.maxCost, 0);
  assert.deepEqual(c.body.input, { body: { query: "giá vàng", limit: 10 } });
  assert.equal(c.headers.Authorization, `Bearer ${KEY}`);
});

test("ket qua bao co phi -> bo (not_free); 400 MAX_COST_EXCEEDED / 402 -> not_free", async () => {
  let f = fakeFetch([json(200, { runId: "r1", status: "COMPLETED", price: { amount: { value: 0.001, currency: "USD" } }, output: { items: [{}] } })]);
  assert.equal(await code(runFree("/free/youtube/search", {}, "trend", deps(f))), "not_free");
  f = fakeFetch([json(400, { code: 400, message: "x", errorCode: "MAX_COST_EXCEEDED" })]);
  assert.equal(await code(runFree("/free/youtube/search", {}, "trend", deps(f))), "not_free");
  f = fakeFetch([json(402, { code: 402, message: "x", errorCode: "WALLET_INSUFFICIENT_FUNDS" })]);
  assert.equal(await code(runFree("/free/youtube/search", {}, "trend", deps(f))), "not_free");
});

test("202 -> hoi lai GET /v1/runs/{id} toi khi xong", async () => {
  const f = fakeFetch([
    json(202, { runId: "run_abc", status: "RUNNING" }),
    json(200, { runId: "run_abc", status: "RUNNING" }),
    json(200, { runId: "run_abc", status: "COMPLETED", price: { amount: { value: 0 } }, providerResponse: { httpStatus: 200 }, output: { text: "xin chào" } }),
  ]);
  assert.deepEqual(await runFree("/free/youtube/transcript", { video: "dQw4w9WgXcQ" }, "aiviet", deps(f)), { text: "xin chào" });
  assert.equal(f.calls[1].url, "https://api.monid.ai/v1/runs/run_abc");
  assert.equal(f.calls[1].method, "GET");
});

test("runId la -> khong ghep vao URL", async () => {
  const f = fakeFetch([json(202, { runId: "../../wallet", status: "RUNNING" })]);
  assert.equal(await code(runFree("/free/youtube/search", {}, "trend", deps(f))), "upstream");
  assert.equal(f.calls.length, 1);
});

test("BLOCKED / TIMED_OUT / provider 404 / 429", async () => {
  const run = (d) => runFree("/free/reddit/search", { query: "x" }, "cinema", deps(fakeFetch([json(200, { runId: "r", ...d })])));
  assert.equal(await code(run({ status: "BLOCKED", reason: "budget" })), "blocked");
  assert.equal(await code(run({ status: "TIMED_OUT" })), "timeout");
  assert.equal(await code(run({ status: "COMPLETED", providerResponse: { httpStatus: 404 } })), "empty");
  assert.equal(await code(run({ status: "COMPLETED", providerResponse: { httpStatus: 500 } })), "upstream");
});

test("han muc: vuot han tinh nang -> quota, khong goi mang; rong -> hoan luot", async () => {
  const store = memoryStore(() => Date.UTC(2026, 10, 28, 9));
  const at = Date.UTC(2026, 10, 28, 9);
  const k = quotaKeys("trend", at);
  for (let i = 0; i < MONID_LIMITS.feature.trend; i++) await store.incr(k.feature, 3600);
  const f = fakeFetch([]);
  assert.equal(await code(runFree("/free/youtube/search", {}, "trend", { ...deps(f), store })), "quota");
  assert.equal(f.calls.length, 0);
  // tinh nang khac van con han
  const f2 = fakeFetch([json(404, { code: 404, message: "no match", errorCode: "NOT_FOUND" })]);
  assert.equal(await code(runFree("/free/youtube/search", {}, "cinema", { ...deps(f2), store })), "empty");
  const u = await usage(store, at);
  assert.equal(u.byFeature.cinema, 0, "ket qua rong duoc hoan luot");
  assert.equal(u.day, 0);
});

test("han tong / gio", async () => {
  const at = Date.UTC(2026, 10, 28, 9);
  const store = memoryStore(() => at);
  for (let i = 0; i < MONID_LIMITS.hour; i++) await reserve(store, i % 2 ? "aiviet" : "cinema", at);
  assert.equal(await code(reserve(store, "trend", at)), "quota");
  const u = await usage(store, at);
  assert.equal(u.hour, MONID_LIMITS.hour, "luot bi tu choi duoc hoan");
  // gio sau (UTC) con han gio, han ngay van dem tiep
  const next = at + 3600_000;
  await reserve(store, "trend", next);
  assert.equal((await usage(store, next)).day, MONID_LIMITS.hour + 1);
});

test("429 -> nghi tam (cooldown) theo Retry-After, luot sau khong goi mang", async () => {
  const store = memoryStore();
  const f = fakeFetch([json(429, { code: 429, message: "slow", errorCode: "RATE_LIMITED" }, { "retry-after": "120" })]);
  assert.equal(await code(runFree("/free/tiktok/search", {}, "trend", { ...deps(f), store })), "rate_limited");
  assert.equal(await store.hasFlag(COOLDOWN_KEY), true);
  const f2 = fakeFetch([]);
  assert.equal(await code(runFree("/free/tiktok/search", {}, "trend", { ...deps(f2), store })), "cooldown");
  assert.equal(f2.calls.length, 0);
});

test("loi mang / JSON hong -> MonidError, khong lo loi tho", async () => {
  const boom = async () => { throw new TypeError("fetch failed"); };
  assert.equal(await code(runFree("/free/youtube/search", {}, "trend", deps(boom))), "upstream");
  const bad = fakeFetch([new Response("<html>", { status: 200 })]);
  assert.equal(await code(runFree("/free/youtube/search", {}, "trend", deps(bad))), "upstream");
  const auth = fakeFetch([json(401, { code: 401, message: "bad key", errorCode: "UNAUTHENTICATED" })]);
  assert.equal(await code(runFree("/free/youtube/search", {}, "trend", deps(auth))), "auth");
});

test("cleanKey", () => {
  assert.equal(cleanKey(` "Bearer ${KEY}" `), KEY);
  assert.equal(cleanKey(""), "");
  assert.equal(cleanKey("short"), "");
  assert.equal(cleanKey(undefined), "");
});

test("siteUrl: chi https dung host cua nguon", () => {
  assert.equal(siteUrl("tiktok", "https://www.tiktok.com/@a/video/123"), "https://www.tiktok.com/@a/video/123");
  assert.equal(siteUrl("tiktok", "javascript:alert(1)"), null);
  assert.equal(siteUrl("tiktok", "http://www.tiktok.com/@a/video/1"), null);
  assert.equal(siteUrl("tiktok", "https://www.tiktok.com.evil.io/@a"), null);
  assert.equal(siteUrl("reddit", "/r/movies/comments/abc/x/"), "https://www.reddit.com/r/movies/comments/abc/x/");
  assert.equal(siteUrl("reddit", "https://user:pw@www.reddit.com/r/x"), null);
});

test("youtubeId / tiktokUrl", () => {
  for (const s of ["dQw4w9WgXcQ", "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1", "https://youtu.be/dQw4w9WgXcQ?si=x", "https://m.youtube.com/shorts/dQw4w9WgXcQ", "https://www.youtube.com/embed/dQw4w9WgXcQ"]) {
    assert.equal(youtubeId(s), "dQw4w9WgXcQ", s);
  }
  for (const s of ["https://evil.com/watch?v=dQw4w9WgXcQ", "javascript:dQw4w9WgXcQ", "https://www.youtube.com/watch?v=short", "", null]) {
    assert.equal(youtubeId(s), null, String(s));
  }
  assert.equal(tiktokUrl("https://www.tiktok.com/@hoa.nguyen/video/7311111111111111111?lang=vi"), "https://www.tiktok.com/@hoa.nguyen/video/7311111111111111111");
  assert.equal(tiktokUrl("https://vm.tiktok.com/ZSabc123/"), "https://vm.tiktok.com/ZSabc123/");
  assert.equal(tiktokUrl("https://www.tiktok.com/@a"), null);
  assert.equal(tiktokUrl("https://tiktok.com.evil.io/@a/video/73111111111"), null);
});

test("socialItems YouTube: link + anh dung, sap theo luot xem, thieu so -> null (khong dien 0)", () => {
  const out = { items: [
    { id: "aaaaaaaaaaa", title: "Video A", channel: "Kênh A", views: 100, durationSeconds: 75, postedAt: "2026-11-27T00:00:00Z", thumbnailUrl: "https://evil/x.jpg" },
    { id: "bbbbbbbbbbb", title: "Video B\u202e", author: { name: "Kênh B" }, views: 5000, likes: null },
    { id: "ccccccccccc", title: "Video C" },
    { id: "bad", title: "Không có id hợp lệ" },
    { id: "aaaaaaaaaaa", title: "Trùng" },
  ] };
  const items = socialItems("youtube", out, 10, Date.UTC(2026, 10, 28));
  assert.deepEqual(items.map((i) => i.id), ["bbbbbbbbbbb", "aaaaaaaaaaa", "ccccccccccc"]);
  assert.equal(items[0].title, "Video B", "bo ky tu bidi");
  assert.equal(items[0].author, "Kênh B");
  assert.equal(items[0].likes, null);
  assert.equal(items[1].url, "https://www.youtube.com/watch?v=aaaaaaaaaaa");
  assert.equal(items[1].thumb, "https://i.ytimg.com/vi/aaaaaaaaaaa/mqdefault.jpg", "anh tu dung i.ytimg.com, bo link ngoai");
  assert.equal(items[1].durationSeconds, 75);
  assert.equal(items[2].views, null);
});

test("socialItems TikTok / Reddit", () => {
  const tt = socialItems("tiktok", [
    { id: "1", url: "https://www.tiktok.com/@x/video/1", text: "Mẹo tiết kiệm. Phần 2 #fyp", views: "1200", author: { uniqueId: "x" }, thumbnailUrl: "https://p16.tiktokcdn.com/a.jpg" },
    { id: "2", url: "javascript:alert(1)", text: "xấu" },
  ], 10);
  assert.equal(tt.length, 1);
  assert.equal(tt[0].title, "Mẹo tiết kiệm");
  assert.equal(tt[0].views, 1200);
  assert.equal(tt[0].thumb, null, "anh TikTok co han dung -> khong hien");
  const rd = socialItems("reddit", { posts: [
    { id: "p1", url: "https://www.reddit.com/r/movies/comments/p1/x/", title: "Thảo luận", subreddit: "r/movies", likes: 50, comments: 10 },
    { id: "p2", url: "https://www.reddit.com/r/movies/comments/p2/y/", title: "Hot hơn", subreddit: "movies", likes: 900 },
  ] }, 10);
  assert.deepEqual(rd.map((r) => r.id), ["p2", "p1"]);
  assert.equal(rd[1].community, "movies");
});

test("comments / transcript", () => {
  const c = comments({ comments: [{ id: "1", author: "A", text: "Hay quá", likes: 3 }, { id: "2", text: "[deleted]" }, { id: "3", text: "" }] }, 5);
  assert.deepEqual(c.map((x) => x.text), ["Hay quá"]);
  const t = transcript({ videoId: "x", language: "vi", text: "Xin chào các bạn. Hôm nay mình nói về vàng.", segments: [
    { startMs: 0, durationMs: 2000, text: "Xin chào các bạn." }, { startMs: 2000, durationMs: 3000, text: "Hôm nay mình nói về vàng." }, { startMs: 45000, durationMs: 1000, text: "Hết." },
  ] }, 8000);
  assert.equal(t.language, "vi");
  assert.equal(t.opening, "Xin chào các bạn. Hôm nay mình nói về vàng.");
  assert.equal(t.durationMs, 46000);
  assert.equal(transcript({ text: "" }, 100), null);
  assert.equal(transcript(null, 100), null);
  assert.equal(transcript({ text: "a".repeat(200) }, 50).text.length, 50);
});

test("count / isoDate / cleanText", () => {
  assert.equal(count(-1), null);
  assert.equal(count(NaN), null);
  assert.equal(count("12"), 12);
  assert.equal(count("1.2K"), null, "khong doan so");
  const now = Date.UTC(2026, 10, 28);
  assert.equal(isoDate("2030-01-01T00:00:00Z", now), null);
  assert.equal(isoDate(1764288000, now), new Date(1764288000 * 1000).toISOString());
  assert.equal(cleanText("a\u0000b\u200bc   d", 10), "abc d");
  assert.equal(socialItem("youtube", { id: "aaaaaaaaaaa" }), null, "khong tieu de -> bo");
});

test("rap phim: chi giu bai Reddit nhac dung ten phim", () => {
  const { normTitle, relevantPosts } = core;
  assert.equal(normTitle("Đất Rừng Phương Nam!"), "dat rung phuong nam");
  const posts = [
    { title: "Dune: Part Two – Official Discussion" }, { title: "Dunes of Arrakis fan art" }, { title: "Best sci-fi of 2024? Dune part two" },
    { title: "Up (2009) rewatch" }, { title: "What's up with the ending?" },
  ];
  assert.deepEqual(relevantPosts(posts, "Dune: Part Two").map((p) => p.title), ["Dune: Part Two – Official Discussion", "Best sci-fi of 2024? Dune part two"]);
  assert.deepEqual(relevantPosts(posts, "Up").map((p) => p.title), ["Up (2009) rewatch", "What's up with the ending?"]);
  assert.deepEqual(relevantPosts(posts, "?"), [], "ten rong -> khong lay gi");
  assert.deepEqual(relevantPosts(posts, "a.*b(").length, 0, "ky tu dac biet khong vao RegExp");
});

test("billing.actualCost / reportedCost > 0 -> not_free; PENDING / QUEUED -> van hoi lai", async () => {
  let f = fakeFetch([json(200, { runId: "r1", status: "COMPLETED", billing: { actualCost: { value: 1200, unit: "MICRO_DOLLAR" } }, output: { items: [{}] } })]);
  assert.equal(await code(runFree("/free/youtube/search", {}, "trend", deps(f))), "not_free");
  f = fakeFetch([json(200, { runId: "r1", status: "COMPLETED", billing: { reportedCost: { value: 5, unit: "MICRO_DOLLAR" } }, output: { items: [{}] } })]);
  assert.equal(await code(runFree("/free/youtube/search", {}, "trend", deps(f))), "not_free");
  f = fakeFetch([
    json(202, { runId: "run_q", status: "QUEUED" }),
    json(200, { runId: "run_q", status: "PENDING" }),
    json(200, { runId: "run_q", status: "COMPLETED", billing: { actualCost: { value: 0, unit: "MICRO_DOLLAR" } }, providerResponse: { httpStatus: 200 }, output: { text: "ok" } }),
  ]);
  assert.deepEqual(await runFree("/free/youtube/transcript", { video: "dQw4w9WgXcQ" }, "aiviet", deps(f)), { text: "ok" });
  assert.equal(f.calls.length, 3);
});

test("parseVideo: YouTube (watch / youtu.be / shorts / ma) + TikTok; link khac -> null", async () => {
  const { parseVideo } = core;
  assert.deepEqual(parseVideo("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10"), { source: "youtube", video: "dQw4w9WgXcQ" });
  assert.deepEqual(parseVideo("https://youtu.be/dQw4w9WgXcQ"), { source: "youtube", video: "dQw4w9WgXcQ" });
  assert.deepEqual(parseVideo("https://youtube.com/shorts/dQw4w9WgXcQ"), { source: "youtube", video: "dQw4w9WgXcQ" });
  assert.equal(parseVideo("https://www.tiktok.com/@abc/video/7300000000000000000")?.source, "tiktok");
  assert.equal(parseVideo("https://evil.example/watch?v=dQw4w9WgXcQ"), null);
  assert.equal(parseVideo("javascript:alert(1)"), null);
  assert.equal(parseVideo(42), null);
});

test("idempotency: cung input + khung 30 phut -> cung khoa; ket qua phat lai -> hoan luot", async () => {
  const { idempotencyKey } = core;
  const t = Date.UTC(2026, 10, 28, 9, 5);
  const a = idempotencyKey("cinema", "/free/reddit/search", { query: "Dune", limit: 10 }, t);
  assert.equal(a, idempotencyKey("cinema", "/free/reddit/search", { query: "Dune", limit: 10 }, t + 20 * 60_000));
  assert.notEqual(a, idempotencyKey("cinema", "/free/reddit/search", { query: "Dune", limit: 10 }, t + 31 * 60_000));
  assert.notEqual(a, idempotencyKey("cinema", "/free/reddit/search", { query: "Dune 2", limit: 10 }, t));
  assert.match(a, /^atf-cinema-[0-9a-f]{16}-[0-9a-z]+$/);

  const store = memoryStore(() => t);
  const f = fakeFetch([json(200, { runId: "r1", status: "COMPLETED", createdAt: new Date(t - 60_000).toISOString(), providerResponse: { httpStatus: 200 }, output: { posts: [{}] } })]);
  await runFree("/free/reddit/search", { query: "Dune", limit: 10 }, "cinema", { ...deps(f, { now: () => t }), store });
  assert.equal(f.calls[0].headers["Idempotency-Key"], a);
  assert.equal((await usage(store, t)).byFeature.cinema, 0, "luot phat lai khong tinh");
  const f2 = fakeFetch([json(200, { runId: "r2", status: "COMPLETED", createdAt: new Date(t).toISOString(), providerResponse: { httpStatus: 200 }, output: { posts: [{}] } })]);
  await runFree("/free/reddit/search", { query: "Dune", limit: 10 }, "cinema", { ...deps(f2, { now: () => t }), store });
  assert.equal((await usage(store, t)).byFeature.cinema, 1, "luot moi van tinh");
});

test("rap phim: uu tien subreddit ve phim, giu thu tu trong nhom", () => {
  const { rankFilmPosts } = core;
  const ps = [{ id: "a", community: "PrequelMemes" }, { id: "b", community: "movies" }, { id: "c", community: null }, { id: "d", community: "boxoffice" }];
  assert.deepEqual(rankFilmPosts(ps).map((p) => p.id), ["b", "d", "a", "c"]);
});

test("instagram: phat lai 202 COMPLETED khong kem output -> lay qua GET /v1/runs/{id}, khong coi la rong", async () => {
  const t = Date.UTC(2026, 10, 28, 9);
  const post = { id: "Dg8DVEgiXGC", url: "https://www.instagram.com/reel/Dg8DVEgiXGC/", author: { handle: "netflix", displayName: "Netflix US" },
    text: "Even Cameron Diaz has bad days.\n\nBAD DAY", mediaType: "video", likes: 435, comments: 10, views: 38984, postedAt: "2026-11-27T19:00:03.000Z",
    thumbnailUrl: "https://scontent-hou1-1.cdninstagram.com/v/x.jpg?oe=6B262597" };
  const f = fakeFetch([
    json(202, { runId: "run_ig1", status: "COMPLETED", createdAt: new Date(t - 120_000).toISOString(), output: null }),
    json(200, { runId: "run_ig1", status: "COMPLETED", createdAt: new Date(t - 120_000).toISOString(), providerResponse: { httpStatus: 200 }, output: { handle: "netflix", posts: [post] } }),
  ]);
  const out = await runFree("/free/instagram/posts", { handle: "netflix", limit: 12 }, "trend", deps(f, { now: () => t }));
  assert.equal(f.calls[1].url, "https://api.monid.ai/v1/runs/run_ig1");
  const [it] = socialItems("instagram", out, 6, t);
  assert.equal(it.title, "Even Cameron Diaz has bad days");
  assert.equal(it.author, "Netflix US");
  assert.equal(it.url, "https://www.instagram.com/reel/Dg8DVEgiXGC/");
  assert.equal(it.likes, 435);
  assert.equal(it.thumb, null, "anh CDN Instagram co chu ky, het han -> khong hien");
});

test("instagram: chi link instagram.com https; xep theo luot thich (khong tron luot xem video voi thich anh)", () => {
  assert.equal(siteUrl("instagram", "https://www.instagram.com/p/abc/"), "https://www.instagram.com/p/abc/");
  assert.equal(siteUrl("instagram", "https://instagram.com.evil.io/p/abc/"), null);
  assert.equal(siteUrl("instagram", "javascript:alert(1)"), null);
  const items = socialItems("instagram", { posts: [
    { id: "a", url: "https://www.instagram.com/reel/a/", text: "Video", likes: 100, views: 90000 },
    { id: "b", url: "https://www.instagram.com/p/b/", text: "Anh", likes: 5000 },
  ] }, 6);
  assert.deepEqual(items.map((i) => i.id), ["b", "a"]);
});

test("instagram 429 -> chi nghi tam Instagram (5 phut), nguon khac van chay", async () => {
  const store = memoryStore();
  const f = fakeFetch([json(429, { code: 429, message: "slow", errorCode: "RATE_LIMITED" })]);
  assert.equal(await code(runFree("/free/instagram/posts", { handle: "netflix" }, "trend", { ...deps(f), store })), "rate_limited");
  assert.equal(await store.hasFlag(COOLDOWN_KEY), false, "khong chan toan bo Monid");
  assert.equal(await store.hasFlag(`${COOLDOWN_KEY}:instagram`), true);
  const f2 = fakeFetch([]);
  assert.equal(await code(runFree("/free/instagram/posts", { handle: "cafef.vn" }, "trend", { ...deps(f2), store })), "cooldown");
  assert.equal(f2.calls.length, 0);
  const f3 = fakeFetch([json(200, { runId: "r", status: "COMPLETED", providerResponse: { httpStatus: 200 }, output: { posts: [{}] } })]);
  assert.equal(await code(runFree("/free/reddit/search", { query: "Dune" }, "cinema", { ...deps(f3), store })), "ok", "Rap phim khong bi anh huong");
});

test("instagram: bo bai ghim cu (> 45 ngay); toan bai cu -> 3 bai moi nhat", () => {
  const now = Date.UTC(2026, 10, 28);
  const d = (days) => new Date(now - days * 86_400_000).toISOString();
  const items = socialItems("instagram", { posts: [
    { id: "pin", url: "https://www.instagram.com/p/pin/", text: "Bai ghim", likes: 99999, postedAt: d(900) },
    { id: "a", url: "https://www.instagram.com/p/a/", text: "Moi 1", likes: 50, postedAt: d(2) },
    { id: "b", url: "https://www.instagram.com/p/b/", text: "Moi 2", likes: 80, postedAt: d(10) },
  ] }, 6, now);
  assert.deepEqual(items.map((i) => i.id), ["b", "a"]);
  const old = socialItems("instagram", { posts: [
    { id: "o1", url: "https://www.instagram.com/p/o1/", text: "Cu 1", likes: 10, postedAt: d(100) },
    { id: "o2", url: "https://www.instagram.com/p/o2/", text: "Cu 2", likes: 5, postedAt: d(60) },
    { id: "o3", url: "https://www.instagram.com/p/o3/", text: "Cu 3", likes: 1, postedAt: d(400) },
    { id: "o4", url: "https://www.instagram.com/p/o4/", text: "Cu 4", likes: 900, postedAt: d(800) },
  ] }, 6, now);
  assert.deepEqual(old.map((i) => i.id), ["o1", "o2", "o3"], "khong de khoi trong; bai ghim rat cu bi bo");
});
