// Bo nap module cho `node --test`: cho phep import lib/*.js (ESM, khong duoi file) ngoai Next.js
// va thay db / fetcher / server bang ban gia (tests/mocks) -> kiem thu khong can Turso / mang / GitHub.
// Can ban that cua module bi mock: import(new URL("../lib/server.js?real", import.meta.url).href).
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const LIB = fileURLToPath(new URL("../lib/", import.meta.url));
const MOCKS = { "db.js": "db.mjs", "fetcher.js": "fetcher.mjs", "server.js": "server.mjs" };

export async function resolve(specifier, context, next) {
  // "next/server" khong khai bao "exports" -> ESM cua Node can duoi file day du
  if (specifier === "next/server") return next("next/server.js", context);
  if (specifier === "server-only") return { url: new URL("./mocks/empty.mjs", import.meta.url).href, shortCircuit: true };
  if (specifier.startsWith(".") && context.parentURL?.startsWith("file:")) {
    let path = fileURLToPath(new URL(specifier, context.parentURL));
    if (!/\.[cm]?js$/.test(path) && existsSync(`${path}.js`)) path = `${path}.js`;
    else if (!/\.[cm]?[jt]s$/.test(path) && existsSync(`${path}.ts`)) path = `${path}.ts`; // lib/phim/*.ts (Node tu bo kieu)
    if (path.startsWith(LIB)) {
      const mock = MOCKS[path.slice(LIB.length)];
      if (mock && !process.env.NO_MOCK) return { url: new URL(`./mocks/${mock}`, import.meta.url).href, shortCircuit: true };
    }
    if (existsSync(path)) return { url: pathToFileURL(path).href, shortCircuit: true };
  }
  return next(specifier, context);
}

export async function load(url, context, next) {
  // lib/*.js viet bang ESM nhung package.json khong khai bao "type": "module"
  // (bo query: test co the nap ban THAT cua module bi mock bang URL tuyet doi "...lib/x.js?real")
  if (url.startsWith(pathToFileURL(LIB).href) && url.split("?")[0].endsWith(".js")) return next(url, { ...context, format: "module" });
  return next(url, context);
}
