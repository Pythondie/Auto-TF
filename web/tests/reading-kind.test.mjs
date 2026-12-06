// Loai luan giai (Tarot | Kinh Dich): 1 cho quyet dinh parse / AI / loi nhan cho POST /api/tarot.
import { test } from "node:test";
import assert from "node:assert/strict";

const { readingKind } = await import("../lib/reading-kind.js");
const { TarotInputError } = await import("../lib/tarot-ai.js");

test("body khong co kind -> Tarot (giu tuong thich client cu)", () => {
  const k = readingKind({});
  assert.equal(k.kind, "tarot");
  assert.match(k.offMessage, /từng lá/);
  assert.match(k.quotaMessage(3), /3 lượt luận giải Tarot/);
});

test("kind iching -> Kinh Dich: parse que tu 6 hao, loi nhan rieng", () => {
  const k = readingKind({ kind: "iching" });
  assert.equal(k.kind, "iching");
  const cast = k.parse({ kind: "iching", lines: [9, 7, 7, 8, 8, 8], question: "Đổi việc?" });
  assert.equal(cast.primary.number, 11);
  assert.equal(cast.relating.number, 46);
  assert.equal(cast.question, "Đổi việc?");
  assert.match(k.offMessage, /lời quẻ/);
  assert.match(k.quotaMessage(3), /3 lượt luận quẻ Kinh Dịch/);
});

test("kind la -> Tarot; du lieu sai van nem TarotInputError (route tra 400)", () => {
  assert.equal(readingKind({ kind: "tuvi" }).kind, "tarot");
  assert.throws(() => readingKind({ kind: "iching" }).parse({ lines: [1, 2] }), TarotInputError);
  assert.throws(() => readingKind({}).parse({ spread: "x" }), TarotInputError);
});
