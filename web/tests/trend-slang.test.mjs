// "Muoi trend" cho AI Tarot: doc nguon cong khai (Google Trends RSS, Reddit), Gemini + Google Search grounding (ghi chu tu do)
// -> AI chuan hoa JSON,
// loc noi dung xau, cache Turso (SQLite gia), du phong tu long co san; prompt Tarot co che do pha tro.
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";

for (const n of ["KEY1", "KEY2", "KEY3", "KEY4", "OPENROUTER_API_KEY", "GEMINI_API_URL", "GEMINI_MODEL"]) delete process.env[n];

const tr = await import("../lib/trend-slang.js");
const gm = await import("../lib/gemini.js");
const tarot = await import("../lib/tarot-ai.js");
const { sqlite } = await import("./mocks/db.mjs");

beforeEach(() => { tr.__resetTrendCache(); sqlite.exec("DROP TABLE IF EXISTS trend_slang"); });
afterEach(() => { delete process.env.KEY1; });

const RSS = `<?xml version="1.0"?><rss><channel><title>Daily Search Trends</title>
<item><title>Mưa lớn Hà Nội</title></item><item><title><![CDATA[Tom &amp; Jerry]]></title></item><item><title>đụ má</title></item></channel></rss>`;
const REDDIT = JSON.stringify({ data: { children: [{ data: { title: "Gen Z nói gì hôm nay" } }, { data: { title: "fuck this" } }] } });
const TREND_JSON = JSON.stringify({
  items: [
    { phrase: "Ét o ét", meaning: "cầu cứu", example: "Deadline ét o ét" },
    { phrase: "Meme mới A", meaning: "nghĩa A", example: "ví dụ A" },
    { phrase: "Meme mới B", meaning: "nghĩa B", example: "ví dụ B" },
    { phrase: "meme mới b", meaning: "trùng", example: "" },
    { phrase: "Câu bậy", meaning: "đéo hiểu", example: "" },
  ],
  topics: ["Concert cuối tuần", "Thi cuối kỳ"],
});

const res = (body, status = 200, type = "application/json") => new Response(body, { status, headers: { "content-type": type } });
const gemini = (text) => res(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }));

function fakeFetch({ geminiText = () => TREND_JSON, failSearch = false } = {}) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const u = String(url);
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ u, body });
    if (u.includes("trends.google.com")) return res(RSS, 200, "application/rss+xml");
    if (u.includes("reddit.com")) return res(REDDIT);
    if (u.includes("generateContent")) {
      if (failSearch && body?.tools) return res(JSON.stringify({ error: { code: 400, message: "Search grounding is not supported", status: "INVALID_ARGUMENT" } }), 400);
      return gemini(body?.tools ? "Ét o ét – cầu cứu – deadline dí. Meme mới A – nghĩa A." : geminiText(body));
    }
    throw new Error(`khong mong doi ${u}`);
  };
  return { calls, fetchImpl };
}

test("RSS + loc noi dung xau", () => {
  assert.deepEqual(tr.parseRssTitles(RSS), ["Mưa lớn Hà Nội", "Tom & Jerry"]);
  const t = tr.parseTrend("```json\n" + TREND_JSON + "\n```");
  assert.deepEqual(t.items.map((x) => x.phrase), ["Ét o ét", "Meme mới A", "Meme mới B"]);
  assert.deepEqual(t.topics, ["Concert cuối tuần", "Thi cuối kỳ"]);
  assert.equal(tr.parseTrend('{"items":[{"phrase":"a","meaning":"b"}]}'), null); // qua it
});

test("Gemini search: gui tools google_search, bo JSON mode", () => {
  const b = gm.toGeminiBody([{ role: "user", content: "x" }], { temperature: 0.5, maxTokens: 100, json: true, search: true });
  assert.deepEqual(b.tools, [{ google_search: {} }]);
  assert.equal(b.generationConfig.responseMimeType, undefined);
  const plain = gm.toGeminiBody([{ role: "user", content: "x" }], { temperature: 0.5, maxTokens: 100, json: true });
  assert.equal(plain.tools, undefined);
  assert.equal(plain.generationConfig.responseMimeType, "application/json");
});

test("refreshTrends: tin hieu cong khai -> Gemini search -> Turso", async () => {
  process.env.KEY1 = "AIzaSyTEST-trend";
  const { calls, fetchImpl } = fakeFetch();
  const v = await tr.refreshTrends({ fetchImpl, now: 1_800_000_000_000 });
  assert.equal(v.items.length, 3);
  assert.equal(v.source, "Google Search + Google Trends + Reddit");
  const gs = calls.filter((c) => c.u.includes("generateContent"));
  assert.equal(gs.length, 2);
  assert.deepEqual(gs.find((c) => c.body.tools).body.tools, [{ google_search: {} }]);
  const g = gs.find((c) => !c.body.tools);
  assert.equal(g.body.generationConfig.responseMimeType, "application/json");
  const prompt = g.body.contents[0].parts[0].text;
  assert.match(prompt, /Ghi chú tìm kiếm Google mới nhất:\nÉt o ét – cầu cứu/);
  assert.match(prompt, /Mưa lớn Hà Nội/);
  assert.match(prompt, /Gen Z nói gì hôm nay/);
  assert.doesNotMatch(prompt, /đụ má|fuck/);
  const row = sqlite.prepare("SELECT data, fetched_at FROM trend_slang WHERE id='vn2'").get();
  assert.equal(Number(row.fetched_at), 1_800_000_000_000);
  assert.equal(JSON.parse(row.data).items.length, 3);
});

test("refreshTrends: model khong ho tro search -> van tong hop tu Google Trends / Reddit", async () => {
  process.env.KEY1 = "AIzaSyTEST-trend";
  const { calls, fetchImpl } = fakeFetch({ failSearch: true });
  const v = await tr.refreshTrends({ fetchImpl });
  assert.equal(v.source, "Google Trends + Reddit");
  const gs = calls.filter((c) => c.u.includes("generateContent"));
  assert.equal(gs.at(-1).body.tools, undefined);
  assert.doesNotMatch(gs.at(-1).body.contents[0].parts[0].text, /Ghi chú tìm kiếm/);
});

test("getTrends: chua co gi -> tu long co san; co Turso -> doc cache", async () => {
  const empty = await tr.getTrends({ background: false });
  assert.equal(empty.at, 0);
  assert.equal(empty.items.length, tr.STATIC_SLANG.length);
  assert.equal(tr.pickSlang(empty, 8).length, 8);

  process.env.KEY1 = "AIzaSyTEST-trend";
  const { fetchImpl } = fakeFetch();
  await tr.refreshTrends({ fetchImpl });
  tr.__resetTrendCache(); // instance moi -> phai doc tu Turso
  const cached = await tr.getTrends({ background: false });
  assert.ok(cached.fresh);
  assert.equal(cached.items[0].phrase, "Ét o ét");
  const picked = tr.pickSlang(cached, 8, () => 0.3);
  assert.equal(picked.length, 8);
  assert.ok(picked.some((x) => x.phrase === "Meme mới A"));
  assert.equal(new Set(picked.map((x) => x.phrase.toLowerCase())).size, 8); // khong trung
});

test("Tarot pha tro: prompt co <trend> + cau chot", () => {
  const p = tarot.parseReading({ spread: "one", question: "Tuần sau thi có qua không", cards: [{ id: "major-19" }] });
  const plain = tarot.buildMessages(p);
  assert.doesNotMatch(plain[1].content, /<trend>/);
  const fun = tarot.buildMessages(p, { humor: true, slang: tr.STATIC_SLANG.slice(0, 3) });
  assert.match(fun[0].content, /cau_chot/);
  assert.match(fun[1].content, /<trend>\n- Ét o ét: SOS, cầu cứu/);
  const n = tarot.normalizeReading(JSON.stringify({ tong_quan: "Sáng sủa", cac_la: [], tra_loi: "Qua", loi_khuyen: [], cau_chot: "Mặt Trời chiếu – điểm cũng chiếu, gét gô!" }), p.cards);
  assert.equal(n.punchline, "Mặt Trời chiếu – điểm cũng chiếu, gét gô!");
});
