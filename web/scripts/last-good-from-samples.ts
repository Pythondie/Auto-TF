// Sinh file last-good commit san (web/data/last-good/<resource>.json) tu mau nguon THAT trong docs/data/samples
// (do workflow data-probe ghi tu may chu nuoc ngoai). fetchedAt = gio do mau that (probe/probed-at.txt), KHONG bia.
// Mau nao parse loi -> giu nguyen file cu cua resource do (khong ghi de ban tot bang ban hong).
//
//   cd web && node --no-warnings --import ./tests/register.mjs scripts/last-good-from-samples.ts
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { parsePnj, parseXau } from "../lib/data/adapters/gold";
import { mergeFx, parseEr, parseVcb } from "../lib/data/adapters/fx";
import { INTEREST_SOURCES, parseTermTable } from "../lib/data/adapters/interest";
import { parseBidv, parseTechcombank, parseVietinbank } from "../lib/data/adapters/fxbank";
import type { Snapshot } from "../lib/data/types";

const SAMPLES = new URL("../../docs/data/samples/", import.meta.url);
const OUT = new URL("../data/last-good/", import.meta.url);
const read = (name: string) => readFileSync(new URL(name, SAMPLES), "utf8");

const at = new Date(read("probe/probed-at.txt").trim()).toISOString();
mkdirSync(OUT, { recursive: true });

function write(resource: string, build: () => Snapshot<unknown[]>): void {
  try {
    const snap = build();
    writeFileSync(new URL(`${resource}.json`, OUT), `${JSON.stringify(snap, null, 2)}\n`);
    console.log(`${resource}: ${snap.data.length} dòng · ${snap.sources.join(", ")} · ${snap.fetchedAt}`);
  } catch (err) {
    console.error(`${resource}: GIỮ file cũ – mẫu lỗi: ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
  }
}

write("gold", () => ({
  data: [...parsePnj(JSON.parse(read("gold-pnj.json")), at), parseXau(JSON.parse(read("gold-xau.json")), at)],
  fetchedAt: at,
  sources: ["PNJ", "gold-api.com"],
}));

write("fx", () => ({
  data: mergeFx(parseVcb(read("fx-vcb.xml"), at), parseEr(JSON.parse(read("fx-er-api.json")), at)),
  fetchedAt: at,
  sources: ["Vietcombank", "open.er-api"],
}));

write("interest", () => ({
  data: [
    ...parseTermTable(read("interest-vietinbank.html"), "vietinbank", INTEREST_SOURCES.vietinbank.name, at),
    ...parseTermTable(read("interest-agribank.html"), "agribank", INTEREST_SOURCES.agribank.name, at),
  ],
  fetchedAt: at,
  sources: [INTEREST_SOURCES.vietinbank.name, INTEREST_SOURCES.agribank.name],
}));

// Ty gia theo ngan hang (Phase 3): mau do data-probe target=phase3 ghi o docs/data/samples/phase3 (gio do rieng).
const at3 = new Date(read("phase3/probed-at.txt").trim()).toISOString();
write("fxbank", () => ({
  data: [
    ...parseBidv(JSON.parse(read("phase3/fx-bidv-post.body")), at3),
    ...parseTechcombank(JSON.parse(read("phase3/fx-tcb.body")), at3),
    ...parseVietinbank(read("phase3/fx-vietinbank.body"), at3),
  ],
  fetchedAt: at3,
  sources: ["BIDV", "Techcombank", "VietinBank"],
}));
