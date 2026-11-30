// lib/server gia: github() tra JSON theo bang globalThis.__gh ({ "METHOD path": [status, body] }), ghi lai moi lan goi.
export const GH_REF = "main";
export const GH_PAT = "test-pat";
export const GH_REPO = "o/r";
export const etagStats = { hits: 0, misses: 0 };
export const telegram = [];
export async function sendTelegram(text) { telegram.push(text); }
export async function github(path, init = {}) {
  const method = (init.method || "GET").toUpperCase();
  globalThis.__ghCalls = [...(globalThis.__ghCalls || []), `${method} ${path}`];
  const table = globalThis.__gh || {};
  const key = Object.keys(table).find((k) => k === `${method} ${path}` || (k.endsWith("*") && `${method} ${path}`.startsWith(k.slice(0, -1))));
  const [status, body] = key ? table[key] : [404, { message: "Not Found" }];
  return new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}
