// Lich van su (lib/ngay-tot): doi chieu voi lich van nien pho bien (lichvn, xemngay, sach "Mot tram dieu nen biet...").
import test from "node:test";
import assert from "node:assert/strict";

const { agesClashing, dayDetail, findGoodDays, monthDays, ACTIVITIES, levelOf } = await import("../lib/ngay-tot.js");
const { CAN, CHI } = await import("../lib/lunar.js");

test("1/1/2025: Canh Ngo, Thien Lao hac dao, truc Pha, sao Sam, gio hoang dao, huong, dong chi", () => {
  const d = dayDetail({ y: 2025, m: 1, d: 1 });
  assert.equal(d.canChi, "Canh Ngọ");
  assert.deepEqual([d.lunar.day, d.lunar.month], [2, 12]);
  assert.equal(d.than.name, "Thiên Lao");
  assert.equal(d.than.good, false);
  assert.equal(d.truc.name, "Phá");
  assert.equal(d.sao.name, "Sâm");
  assert.equal(d.term, "Đông chí");
  assert.deepEqual(d.goodHours.map((h) => h.chi), ["Tý", "Sửu", "Mão", "Ngọ", "Thân", "Dậu"]);
  assert.equal(d.hyThan, "Tây Bắc");
  assert.equal(d.taiThan, "Tây Nam");
  assert.deepEqual([...d.ageClash].sort(), ["Bính Tý", "Giáp Dần", "Giáp Thân", "Nhâm Tý"]);
  assert.equal(d.level.label, "Rất xấu");
});

test("12/11/2026: Canh Dan, am 4/10, truc Binh, sao Giac, Lap dong; sao lien tiep dung thu tu 28 tu", () => {
  const d = dayDetail({ y: 2026, m: 11, d: 12 });
  assert.equal(d.canChi, "Canh Dần");
  assert.deepEqual([d.lunar.day, d.lunar.month], [4, 10]);
  assert.equal(d.truc.name, "Bình");
  assert.equal(d.sao.name, "Giác");
  assert.equal(d.term, "Lập đông");
  assert.equal(d.than.good, false);
  const sao = (day) => dayDetail({ y: 2026, m: 11, d: day }).sao.name;
  assert.deepEqual([4, 5, 6, 8, 9, 10, 13].map(sao), ["Sâm", "Tỉnh", "Quỷ", "Tinh", "Trương", "Dực", "Cang"]);
});

test("tuoi xung ngay = luc xung + tu xung can, chi giu nap am khac nhau (bang luc thap hoa giap)", () => {
  const name = (c, h) => agesClashing(CAN.indexOf(c), CHI.indexOf(h)).sort();
  assert.deepEqual(name("Giáp", "Tý"), ["Canh Dần", "Canh Thân", "Mậu Ngọ", "Nhâm Ngọ"]);
  assert.deepEqual(name("Ất", "Sửu"), ["Kỷ Mùi", "Quý Mùi", "Tân Dậu", "Tân Mão"]);
  assert.deepEqual(name("Mậu", "Thìn"), ["Bính Tuất", "Canh Tuất"]);
  assert.deepEqual(name("Nhâm", "Thân"), ["Bính Dần", "Bính Thân", "Canh Dần"]);
  assert.deepEqual(name("Mậu", "Ngọ"), ["Bính Tý", "Giáp Tý"]);
});

test("theo tuoi nguoi xem: ngay xung tuoi tru diem + ghi chu; findGoodDays bo ngay xung / ngay ky, diem 0..10", () => {
  const ty = { chi: 0, menhElement: "Kim" };
  const d = dayDetail({ y: 2025, m: 1, d: 1 }, ty); // ngay Ngo xung tuoi Ty
  assert.equal(d.personal.clash, true);
  assert.match(d.personal.notes.join(" "), /xung tuổi Tý/);
  assert.ok(d.score <= dayDetail({ y: 2025, m: 1, d: 1 }).score);
  for (const act of ACTIVITIES) {
    const found = findGoodDays(act.id, { from: new Date(2026, 11, 1), days: 90, person: ty });
    for (const { detail, score } of found) {
      assert.ok(score >= 6 && score <= 10, `${act.id} ${score}`);
      assert.equal(detail.personal.clash, false);
      if (act.strict) assert.equal(detail.ky.length, 0);
    }
  }
  const cuoi = findGoodDays("cuoi", { from: new Date(2026, 11, 1), days: 60 });
  assert.ok(cuoi.length > 0);
  assert.ok(cuoi.every((x, i) => i === 0 || cuoi[i - 1].score >= x.score));
});

test("monthDays: du ngay, co am lich; levelOf theo nguong", () => {
  const feb = monthDays(2028, 2);
  assert.equal(feb.length, 29);
  assert.ok(feb.every((x) => x.lunarDay >= 1 && x.lunarDay <= 30));
  assert.equal(levelOf(9).id, "rat-tot");
  assert.equal(levelOf(2).id, "rat-xau");
});

// P0-4: ngay ky thang "Nên" + Kết luận cuối
const { dayAdvice } = await import("../lib/ngay-tot.js");

test("dayAdvice: Tam Nương gach cưới hỏi khoi Nên (26/12/2026 - am 18, truc Khai)", () => {
  const det = dayDetail({ y: 2026, m: 12, d: 26 });
  assert.equal(det.lunar.day, 18);
  assert.ok(det.ky.some((k) => k.name === "Tam Nương"));
  const a = dayAdvice(det);
  const cuoi = a.nen.find((n) => n.text === "cưới hỏi");
  assert.equal(cuoi?.blockedBy, "Tam Nương");
  assert.ok(a.ky.includes("cưới hỏi"));
  assert.match(a.note, /Tam Nương/);
  assert.equal(a.note.split(/[.!?](\s|$)/).filter((x) => x && x.trim()).length, 1); // 1 cau
  assert.notEqual(a.verdict.tone, "tot");
  assert.match(a.verdict.text, /^Trung tính|^Ngày xấu/);
  assert.match(a.verdict.text, /Tránh nhất: .*cưới hỏi/);
});

test("dayAdvice: ngay khong pham ky -> khong gach, ket luan theo diem", () => {
  // quet 1 nam: moi ngay deu co ket luan; ngay khong ky thi khong viec nao bi gach; Dương Công Kỵ luon xau
  for (let i = 0; i < 365; i += 1) {
    const dt = new Date(2026, 0, 1 + i);
    const det = dayDetail(dt);
    const a = dayAdvice(det);
    assert.ok(["tot", "xau", "trung-tinh"].includes(a.verdict.tone));
    assert.ok(a.verdict.text.length > 10);
    if (!det.ky.length) {
      assert.ok(a.nen.every((n) => !n.blockedBy));
      assert.equal(a.note, null);
    } else {
      assert.notEqual(a.verdict.tone, "tot");
      // khong con viec lon nao trong Nên ma ngay ky chan
      for (const n of a.nen.filter((x) => !x.blockedBy)) assert.ok(!/cưới hỏi|khai trương|xuất hành|động thổ/.test(n.text), `${dt.toDateString()} ${n.text}`);
    }
    if (det.ky.some((k) => k.name === "Dương Công Kỵ")) assert.equal(a.verdict.tone, "xau");
  }
});
