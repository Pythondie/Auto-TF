// Kiem thu lop AI hop nhat (lib/ai.js + lib/gemini.js + lib/openrouter.js), fetch gia (khong goi mang that):
// xoay vong KEY1 -> KEY2 -> KEY3 -> KEY4 (Gemini) -> OPENROUTER_API_KEY, chuyen key ngay khi 404 / 429 / 401 / 403 /
// loi mang / qua thoi gian; chuan hoa endpoint + model; goi y cho admin chi co TEN bien, khong bao gio co gia tri key.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";

const ENV_NAMES = ["KEY1", "KEY2", "KEY3", "KEY4", "GEMINI_MODEL", "GEMINI_FALLBACK_MODELS", "GEMINI_API_URL",
  "OPENROUTER_API_KEY", "OPENROUTER_API_URL", "OPENROUTER_MODEL", "OPENROUTER_FALLBACK_MODELS", "AFFILIATE_AI_MODEL", "VERCEL_ENV"];
for (const n of ENV_NAMES) delete process.env[n];

const ai = await import("../lib/ai.js");
const gm = await import("../lib/gemini.js");
const or = await import("../lib/openrouter.js");

const K = { KEY1: "AIzaSyKEY1-secret-value-aaaa", KEY2: "AIzaSyKEY2-secret-value-bbbb", KEY3: "AIzaSyKEY3-secret-value-cccc", KEY4: "AIzaSyKEY4-secret-value-dddd" };
const OR_KEY = "sk-or-v1-openrouter-secret-zzzz";
const ALL_SECRETS = [...Object.values(K), OR_KEY];
const setKeys = (names = Object.keys(K), { openrouter = true } = {}) => {
  for (const n of names) process.env[n] = K[n];
  if (openrouter) process.env.OPENROUTER_API_KEY = OR_KEY;
};
afterEach(() => { for (const n of ENV_NAMES) delete process.env[n]; });

const MSG = [{ role: "system", content: "Chỉ trả JSON" }, { role: "user", content: "<du_lieu>x</du_lieu>" }];
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const geminiOk = (text) => json({ candidates: [{ content: { parts: [{ text }] } }], modelVersion: "gemini-flash-lite-latest" });
const orOk = (text) => json({ choices: [{ message: { content: text } }], model: "openrouter/free" });
const keyOf = (init) => init.headers["x-goog-api-key"];
const nameOf = (init) => Object.entries(K).find(([, v]) => v === keyOf(init))?.[0];
const noSecret = (x) => { const s = JSON.stringify(x); for (const v of ALL_SECRETS) assert.ok(!s.includes(v), `lo gia tri key: ${v.slice(0, 8)}…`); };

/** fetch gia theo kich ban: map tu ten key Gemini / "OR" -> ham tra Response (hoac nem loi). Ghi lai moi request. */
function scripted(plan) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const isGemini = String(url).includes("generativelanguage.googleapis.com") || String(url).includes(":generateContent");
    const who = isGemini ? nameOf(init) : "OR";
    calls.push({ who, url: String(url), init, body: JSON.parse(init.body) });
    const step = plan[who];
    if (!step) throw new Error(`khong mong doi request toi ${who}`);
    return step(init, url);
  };
  return { calls, fetchImpl };
}
const timeoutErr = () => { throw Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" }); };
const networkErr = () => { throw new TypeError("fetch failed"); };

// ---------------------------------------------------------------------------- xoay vong key
test("KEY1 404 -> KEY2 429 -> KEY3 401 -> KEY4 timeout -> OPENROUTER_API_KEY OK", async () => {
  setKeys();
  const { calls, fetchImpl } = scripted({
    KEY1: () => json({ error: { code: 404, message: "models/gemini-x is not found for API version v1beta", status: "NOT_FOUND" } }, 404),
    KEY2: () => json({ error: { code: 429, message: "Quota exceeded", status: "RESOURCE_EXHAUSTED" } }, 429),
    KEY3: () => json({ error: { code: 401, message: "API key not valid", status: "UNAUTHENTICATED" } }, 401),
    KEY4: timeoutErr,
    OR: () => orOk("{\"ok\":true}"),
  });
  const r = await ai.aiChat({ messages: MSG, fetchImpl, timeoutMs: 60_000 });
  assert.deepEqual(calls.map((c) => c.who), ["KEY1", "KEY2", "KEY3", "KEY4", "OR"]);
  assert.equal(r.provider, "openrouter");
  assert.equal(r.key, "OPENROUTER_API_KEY");
  assert.equal(r.content, "{\"ok\":true}");
  assert.deepEqual(r.attempts.map((a) => [a.key, a.status, a.code]), [
    ["KEY1", 404, "ai_model_not_found"], ["KEY2", 429, "ai_rate_limited"], ["KEY3", 401, "ai_auth"], ["KEY4", 0, "ai_timeout"], ["OPENROUTER_API_KEY", 200, "ok"],
  ]);
  // Model 404 o KEY1 -> KEY2 tro di dung model du phong ke tiep
  assert.match(calls[0].url, /models\/gemini-flash-lite-latest:generateContent$/);
  assert.match(calls[1].url, /models\/gemini-flash-latest:generateContent$/);
  assert.equal(ai.attemptsSummary(r.attempts), "KEY1 lỗi 404 → KEY2 lỗi 429 → KEY3 lỗi 401 → KEY4 lỗi quá thời gian → OPENROUTER_API_KEY OK");
  noSecret(r);
});

test("Key Gemini: chi o header x-goog-api-key (khong o URL), body Gemini dung dinh dang", async () => {
  setKeys(["KEY1"], { openrouter: false });
  const { calls, fetchImpl } = scripted({ KEY1: () => geminiOk("{\"title\":\"X\"}") });
  const r = await ai.aiChat({ messages: MSG, json: true, temperature: 0.2, maxTokens: 700, fetchImpl });
  assert.equal(r.provider, "gemini");
  assert.equal(r.key, "KEY1");
  assert.equal(calls[0].url, "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent");
  assert.ok(!calls[0].url.includes("key="));
  assert.equal(keyOf(calls[0].init), K.KEY1);
  assert.ok(!("Authorization" in calls[0].init.headers));
  assert.equal(calls[0].body.systemInstruction.parts[0].text, "Chỉ trả JSON");
  assert.deepEqual(calls[0].body.contents, [{ role: "user", parts: [{ text: "<du_lieu>x</du_lieu>" }] }]);
  assert.equal(calls[0].body.generationConfig.responseMimeType, "application/json");
  assert.equal(calls[0].body.generationConfig.temperature, 0.2);
  assert.ok(calls[0].init.signal, "moi request phai co timeout");
  noSecret(r);
});

test("KEY1 OK -> khong goi key sau / OpenRouter; phan 'thought' bi bo", async () => {
  setKeys();
  const { calls, fetchImpl } = scripted({
    KEY1: () => json({ candidates: [{ content: { parts: [{ text: "nghĩ...", thought: true }, { text: "{\"a\":1}" }] } }] }),
  });
  const r = await ai.aiChat({ messages: MSG, fetchImpl });
  assert.equal(calls.length, 1);
  assert.equal(r.content, "{\"a\":1}");
});

test("Chi co KEY2 + KEY4 (KEY1/KEY3 trong) -> bo qua key trong, giu thu tu; 403 / loi mang / 5xx deu chuyen key", async () => {
  setKeys(["KEY2", "KEY4"], { openrouter: false });
  process.env.KEY1 = "   ";
  const { calls, fetchImpl } = scripted({
    KEY2: () => json({ error: { code: 403, message: "Permission denied", status: "PERMISSION_DENIED" } }, 403),
    KEY4: () => geminiOk("ok"),
  });
  const r = await ai.aiChat({ messages: MSG, fetchImpl });
  assert.deepEqual(calls.map((c) => c.who), ["KEY2", "KEY4"]);
  assert.equal(r.key, "KEY4");

  setKeys(["KEY1", "KEY2", "KEY3"], { openrouter: false });
  const s2 = scripted({ KEY1: networkErr, KEY2: () => new Response("<html>bad gateway</html>", { status: 502 }), KEY3: () => geminiOk("ok") });
  const r2 = await ai.aiChat({ messages: MSG, fetchImpl: s2.fetchImpl });
  assert.equal(r2.key, "KEY3");
  assert.deepEqual(r2.attempts.map((a) => a.code), ["ai_network", "ai_upstream", "ok"]);
});

test("400 API_KEY_INVALID (key sai dinh dang) -> chuyen key; 400 khac (yeu cau sai) -> sang thang OpenRouter", async () => {
  setKeys(["KEY1", "KEY2", "KEY3"]);
  const { calls, fetchImpl } = scripted({
    KEY1: () => json({ error: { code: 400, message: "API key not valid. Please pass a valid API key.", status: "INVALID_ARGUMENT", details: [{ reason: "API_KEY_INVALID" }] } }, 400),
    KEY2: () => json({ error: { code: 400, message: "Invalid JSON payload received.", status: "INVALID_ARGUMENT" } }, 400),
    OR: () => orOk("ok"),
  });
  const r = await ai.aiChat({ messages: MSG, fetchImpl });
  assert.deepEqual(calls.map((c) => c.who), ["KEY1", "KEY2", "OR"]);
  assert.equal(r.provider, "openrouter");
});

test("Moi key Gemini + OpenRouter loi -> AiError co hint chi gom ten bien + trang thai, khong lo key", async () => {
  setKeys();
  const leaky = (init) => json({ error: { code: 429, message: `Quota exceeded for key ${keyOf(init)}`, status: "RESOURCE_EXHAUSTED" } }, 429);
  const { calls, fetchImpl } = scripted({
    KEY1: leaky, KEY2: leaky, KEY3: leaky, KEY4: () => json({ error: { code: 401, message: "API key expired" } }, 401),
    OR: () => json({ error: { message: `No endpoints found. key=${OR_KEY}` } }, 404),
  });
  let caught;
  await assert.rejects(ai.aiChat({ messages: MSG, fetchImpl, timeoutMs: 60_000 }), (e) => { caught = e; return e instanceof ai.AiError; });
  assert.ok(calls.filter((c) => c.who === "OR").length >= 1);
  assert.match(caught.hint, /^KEY1 lỗi 429 → KEY2 lỗi 429 → KEY3 lỗi 429 → KEY4 lỗi 401 → OPENROUTER_API_KEY lỗi 404/);
  assert.match(caught.hint, /aistudio\.google\.com\/apikey/);
  assert.match(caught.message, /Mọi key AI đều lỗi/);
  assert.ok(caught.attempts.every((a) => /^(KEY[1-4]|OPENROUTER_API_KEY)$/.test(a.key)));
  noSecret({ m: caught.message, h: caught.hint, a: caught.attempts });
});

test("Khong co KEY1..KEY4 -> goi thang OpenRouter; khong co gi -> ai_not_configured", async () => {
  await assert.rejects(ai.aiChat({ messages: MSG, fetchImpl: async () => assert.fail("khong duoc goi mang") }), (e) => e.code === "ai_not_configured" && /KEY1/.test(e.hint));
  assert.equal(ai.aiConfigured(), false);
  process.env.OPENROUTER_API_KEY = OR_KEY;
  assert.equal(ai.aiConfigured(), true);
  const { calls, fetchImpl } = scripted({ OR: () => orOk("ok") });
  const r = await ai.aiChat({ messages: MSG, fetchImpl });
  assert.deepEqual(calls.map((c) => c.who), ["OR"]);
  assert.equal(calls[0].init.headers.Authorization, `Bearer ${OR_KEY}`);
  assert.equal(r.provider, "openrouter");
  delete process.env.OPENROUTER_API_KEY;
  process.env.KEY3 = K.KEY3;
  assert.equal(ai.aiConfigured(), true);
});

test("Het ngan sach thoi gian -> khong thu them key, nhuong OpenRouter", async () => {
  setKeys();
  const { calls, fetchImpl } = scripted({
    KEY1: async () => { await new Promise((r) => setTimeout(r, 400)); return json({ error: { code: 429 } }, 429); },
    KEY2: () => geminiOk("khong duoc goi"),
    OR: () => orOk("ok"),
  });
  // 9.7s: KEY1 duoc min(9s, 9.7-7=2.7s); sau 0.4s chi con 2.3s (< 2.5s) ngoai phan du phong 7s -> bo qua KEY2..KEY4
  const r = await ai.aiChat({ messages: MSG, fetchImpl, timeoutMs: 9_700 });
  assert.equal(r.provider, "openrouter");
  assert.deepEqual(calls.map((c) => c.who), ["KEY1", "OR"]);
});

// ---------------------------------------------------------------------------- chuan hoa
test("normalizeGeminiModel / geminiEndpoint: bo models/, :generateContent, query; noi duong dan dung", () => {
  assert.equal(gm.normalizeGeminiModel("models/gemini-flash-latest"), "gemini-flash-latest");
  assert.equal(gm.normalizeGeminiModel(" 'gemini-3.5-flash-lite' "), "gemini-3.5-flash-lite");
  assert.equal(gm.normalizeGeminiModel("https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent"), "gemini-4-hydrogen");
  assert.equal(gm.normalizeGeminiModel("https://aistudio.google.com/prompts/new_chat?model=gemini-flash-latest"), "gemini-flash-latest");
  assert.equal(gm.normalizeGeminiModel("gemini x"), "");
  const base = "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent";
  for (const raw of ["", "https://generativelanguage.googleapis.com", "https://generativelanguage.googleapis.com/", "https://generativelanguage.googleapis.com/v1beta",
    "https://generativelanguage.googleapis.com/v1beta/", "https://generativelanguage.googleapis.com//v1beta//models", "https://generativelanguage.googleapis.com/v1beta/models/gemini-old:generateContent"]) {
    assert.equal(gm.geminiEndpoint("models/gemini-flash-latest", raw, { production: true }).url, base, raw);
  }
  assert.equal(gm.geminiEndpoint("gemini-flash-latest", "https://proxy.example/gemini/v1", { production: true }).url, "https://proxy.example/gemini/v1/models/gemini-flash-latest:generateContent");
  assert.equal(gm.geminiEndpoint("gemini-flash-latest", "http://127.0.0.1:8090", { production: false }).url, "http://127.0.0.1:8090/v1beta/models/gemini-flash-latest:generateContent");
  assert.ok(gm.geminiEndpoint("gemini-flash-latest", "http://127.0.0.1:8090", { production: true }).error);
  assert.ok(gm.geminiEndpoint("gemini-flash-latest", "http://evil.example/v1beta", { production: false }).error);
  assert.ok(gm.geminiEndpoint("gemini-flash-latest", "https://u:p@x.example/v1beta").error);
});

test("geminiModelChain: GEMINI_MODEL > GEMINI_FALLBACK_MODELS > mac dinh; bo model da tat", () => {
  assert.deepEqual(gm.geminiModelChain({}).models, ["gemini-flash-lite-latest", "gemini-flash-latest"]);
  const c = gm.geminiModelChain({ GEMINI_MODEL: "models/gemini-2.0-flash", GEMINI_FALLBACK_MODELS: "gemini-4-hydrogen, bad model" });
  assert.deepEqual(c.models, ["gemini-4-hydrogen", "gemini-flash-lite-latest", "gemini-flash-latest"]);
  assert.equal(c.issues.length, 2);
  assert.deepEqual(gm.geminiKeys({ KEY1: " \"AIza1\" ", KEY2: "", KEY3: "AIza1", KEY4: "Bearer AIza4" }).map((k) => k.name), ["KEY1", "KEY4"]);
});

test("OpenRouter normalizeEndpoint: noi URL dung, 1 lan /chat/completions", () => {
  const def = "https://openrouter.ai/api/v1/chat/completions";
  for (const raw of ["", "https://openrouter.ai", "https://openrouter.ai/api", "https://openrouter.ai/api/v1", "https://openrouter.ai/api/v1/",
    "https://openrouter.ai/v1", "https://openrouter.ai/api/v1/chat", "https://openrouter.ai/api/v1/chat/completions", "https://openrouter.ai/api/v1/chat/completions/chat/completions", "https://openrouter.ai/api/v1/v1"]) {
    assert.equal(or.normalizeEndpoint(raw, { production: true }).url, def, raw);
  }
  assert.equal(or.normalizeEndpoint("https://proxy.example/openai", { production: true }).url, "https://proxy.example/openai/v1/chat/completions");
  assert.ok(or.normalizeEndpoint("http://127.0.0.1:8090/v1", { production: true }).error);
  assert.equal(or.normalizeModel("https://openrouter.ai/meta-llama/llama-3.3-70b-instruct"), "meta-llama/llama-3.3-70b-instruct");
  assert.equal(or.normalizeModel("khong-hop-le"), "");
});

test("OpenRouter: model 404 (JSON) -> model du phong; 404 HTML (sai duong dan) -> dung + goi y OPENROUTER_API_URL", async () => {
  process.env.OPENROUTER_API_KEY = OR_KEY;
  process.env.OPENROUTER_MODEL = "meta-llama/llama-3.3-70b-instruct:free";
  const seen = [];
  const r = await or.chatWithInfo({ messages: MSG, fetchImpl: async (url, init) => {
    const { model } = JSON.parse(init.body);
    seen.push(model);
    return model === "openrouter/free" ? orOk("ok") : json({ error: { message: `No endpoints found for ${model}.` } }, 404);
  } });
  assert.deepEqual(seen, ["meta-llama/llama-3.3-70b-instruct:free", "openrouter/free"]);
  assert.equal(r.content, "ok");

  process.env.OPENROUTER_API_URL = "https://proxy.example/wrong";
  let n = 0;
  await assert.rejects(or.chatWithInfo({ messages: MSG, fetchImpl: async () => { n += 1; return new Response("<html>Not Found</html>", { status: 404 }); } }),
    (e) => e.code === "ai_endpoint_not_found" && /OPENROUTER_API_URL/.test(e.hint) && !e.hint.includes(OR_KEY));
  assert.equal(n, 1);
});

test("aiDiagnostics: chi ten bien + co/khong, khong bao gio gia tri key", () => {
  setKeys(["KEY1", "KEY3"]);
  process.env.KEY2 = K.KEY1; // trung KEY1 -> bi bo qua + canh bao
  const d = ai.aiDiagnostics("bad model");
  assert.equal(d.configured, true);
  assert.deepEqual(d.order, ["KEY1", "KEY3", "OPENROUTER_API_KEY"]);
  assert.deepEqual(d.gemini.keys, { KEY1: true, KEY2: false, KEY3: true, KEY4: false });
  assert.ok(d.issues.some((t) => t.startsWith("KEY2 trùng")));
  assert.ok(d.issues.some((t) => /AFFILIATE_AI_MODEL/.test(t)));
  noSecret(d);
  for (const n of ENV_NAMES) delete process.env[n];
  const empty = ai.aiDiagnostics();
  assert.equal(empty.configured, false);
  assert.match(empty.issues[0], /KEY1\.\.KEY4/);
});
