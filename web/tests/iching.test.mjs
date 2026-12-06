import test from "node:test";
import assert from "node:assert/strict";

const ic = await import("../lib/iching.js");
const tarot = await import("../lib/tarot.js");
const detail = await import("../lib/tarot-detail.js");

test("kinh dich: 64 que du, khong trung, dung thu tu Van Vuong", () => {
  assert.equal(ic.HEXAGRAMS.length, 64);
  assert.equal(new Set(ic.HEXAGRAMS.map((h) => h.lines.join(""))).size, 64);
  ic.HEXAGRAMS.forEach((h, i) => {
    assert.equal(h.number, i + 1);
    assert.ok(h.name && h.han && h.gist && h.meaning && h.advice, h.name);
    assert.ok(["Đại cát", "Cát", "Bình", "Cẩn trọng", "Hung"].includes(h.luck), h.name);
  });
  // Moc da biet (hao tu duoi len)
  assert.equal(ic.hexagramOf([1, 1, 1, 1, 1, 1]).name, "Thuần Càn");
  assert.equal(ic.hexagramOf([0, 0, 0, 0, 0, 0]).name, "Thuần Khôn");
  assert.equal(ic.hexagramOf([1, 0, 0, 0, 1, 0]).number, 3); // Thuy Loi Truan: ha Chan, thuong Kham
  assert.equal(ic.hexagramOf([1, 1, 1, 0, 0, 0]).number, 11); // Dia Thien Thai
  assert.equal(ic.hexagramOf([1, 0, 1, 0, 1, 0]).number, 63); // Thuy Hoa Ky Te
  assert.equal(ic.hexagramOf([0, 1, 0, 1, 0, 1]).number, 64);
  assert.equal(ic.hexagramOf([1, 1, 0, 0, 0, 0]).number, 19); // Dia Trach Lam
});

test("kinh dich: gieo xu, que bien, que ho", () => {
  for (let i = 0; i < 200; i += 1) {
    const { coins, value } = ic.tossCoins();
    assert.equal(coins.length, 3);
    assert.ok(value >= 6 && value <= 9);
    assert.equal(value, coins.reduce((a, b) => a + b, 0));
  }
  const lines = ic.castLines();
  assert.equal(lines.length, 6);
  assert.ok(ic.readCast(lines.map((l) => l.value)).primary);

  // Khong hao dong -> khong co que bien
  const still = ic.readCast([7, 7, 7, 7, 7, 7]);
  assert.equal(still.primary.number, 1);
  assert.equal(still.relating, null);
  assert.deepEqual(still.moving, []);
  assert.equal(still.nuclear.number, 1);
  // Thai (11) hao 1 dong (9) -> hao 1 thanh am: Dia Phong Thang (46)
  const r = ic.readCast([9, 7, 7, 8, 8, 8]);
  assert.equal(r.primary.number, 11);
  assert.deepEqual(r.moving, [1]);
  assert.equal(r.relating.number, 46);
  assert.equal(r.nuclear.number, 54); // ho: ha 2-3-4 (1,1,0)=Doai, thuong 3-4-5 (1,0,0)=Chan -> Quy Muoi
  // 6 hao dong: Can -> Khon
  assert.equal(ic.readCast([9, 9, 9, 9, 9, 9]).relating.number, 2);
  assert.match(ic.readingFocus(ic.readCast([6, 6, 6, 6, 6, 6])), /Cả 6 hào/);
  // Sai du lieu
  for (const bad of [[7, 7, 7], [7, 7, 7, 7, 7, 5], [7, 7, 7, 7, 7, "7"], null]) assert.equal(ic.readCast(bad), null);
});

test("kinh dich AI: kiem tra dau vao, prompt, chuan hoa", async () => {
  const a = await import("../lib/iching-ai.js");
  const { TarotInputError } = await import("../lib/tarot-ai.js");
  const p = a.parseCast({ question: "có nên đổi việc", lines: [9, 7, 7, 8, 8, 8] });
  assert.equal(p.primary.number, 11);
  assert.throws(() => a.parseCast({ lines: [1, 2, 3, 4, 5, 6] }), TarotInputError);
  assert.throws(() => a.parseCast({}), TarotInputError);
  const msgs = a.buildMessages(p);
  assert.match(msgs[1].content, /<cau_hoi>có nên đổi việc/);
  assert.match(msgs[1].content, /Quẻ chủ: Quẻ 11 Địa Thiên Thái/);
  assert.match(msgs[1].content, /Quẻ biến: Quẻ 46/);
  assert.match(a.buildMessages(p, { humor: true, slang: [{ phrase: "x", meaning: "y" }] })[1].content, /<trend>/);
  const n = a.normalizeIching(JSON.stringify({ tong_quan: "A", que_chu: "B", tra_loi: "C", loi_khuyen: ["D", ""] }));
  assert.equal(n.primary, "B");
  assert.deepEqual(n.advice, ["D"]);
  assert.equal(a.normalizeIching("{}"), null);
});

test("tarot: kieu trai moi hop le, vi tri co giai nghia", () => {
  assert.ok(Object.keys(tarot.SPREADS).length >= 12);
  for (const [id, s] of Object.entries(tarot.SPREADS)) {
    assert.ok(s.label && s.short && s.group, id);
    assert.equal(new Set(s.positions).size, s.positions.length, `${id}: vi tri trung`);
    for (const pos of s.positions) assert.ok(detail.POSITION_HINT[pos], `${id}: thieu giai nghia "${pos}"`);
    const r = tarot.draw(id);
    assert.equal(r.length, s.positions.length);
    assert.equal(new Set(r.map((x) => x.card.id)).size, r.length);
  }
  assert.equal(tarot.draw("celtic").length, 10);
  const yes = tarot.summarize([{ position: "Câu trả lời", card: tarot.findCard("major-19"), reversed: false }]);
  assert.match(yes[0], /CÓ \(rõ\)/);
  const no = tarot.summarize([{ position: "Câu trả lời", card: tarot.findCard("cups-5"), reversed: true }]);
  assert.match(no[0], /KHÔNG \(nhẹ\)/);
});
