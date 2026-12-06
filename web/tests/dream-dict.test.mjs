// Tu dien giai mong ngoai tuyen (lib/dream-dict).
import test from "node:test";
import assert from "node:assert/strict";

const { lookupDream, fold, DREAM_SYMBOLS } = await import("../lib/dream-dict.js");

test("go co dau: khop co dau, khong nham chó / cho", () => {
  assert.deepEqual(lookupDream("Đêm qua mơ thấy con chó cắn").map((h) => h.id), ["cho"]);
  assert.deepEqual(lookupDream("Mẹ cho mình tiền").map((h) => h.id), ["tien"]);
  const many = lookupDream("mơ rụng răng rồi bị rắn đuổi, sau đó nước lũ");
  assert.deepEqual(many.map((h) => h.id), ["rang", "ran", "duoi", "nuoc"]);
});

test("go khong dau: van khop; trong / qua ngan -> rong", () => {
  assert.ok(lookupDream("mo thay ran quan nguoi").some((h) => h.id === "ran"));
  assert.deepEqual(lookupDream(""), []);
  assert.deepEqual(lookupDream("a"), []);
  assert.equal(fold("Đường Ánh"), "duong anh");
});

test("khong co con so / so de trong loi giai; danh sach bieu tuong day du", () => {
  assert.ok(DREAM_SYMBOLS.length >= 40);
  for (const s of DREAM_SYMBOLS) {
    const [hit] = lookupDream(`mơ thấy ${s.keys[0]}`);
    assert.ok(hit, s.id);
    assert.doesNotMatch(hit.text, /số đề|đánh con|\b\d{2}\b/);
  }
});
