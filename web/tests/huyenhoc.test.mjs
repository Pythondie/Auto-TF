import test from "node:test";
import assert from "node:assert/strict";

const lunar = await import("../lib/lunar.js");
const tuvi = await import("../lib/tuvi.js");
const tarot = await import("../lib/tarot.js");
const pomo = await import("../lib/pomodoro.js");

test("am lich: cac moc Tet da biet", () => {
  // Tet Giap Thin 10/02/2024, Tet At Ty 29/01/2025, Tet Binh Ngo 17/02/2026
  assert.deepEqual(lunar.solarToLunar(10, 2, 2024).day, 1);
  assert.equal(lunar.solarToLunar(10, 2, 2024).month, 1);
  assert.equal(lunar.solarToLunar(10, 2, 2024).year, 2024);
  assert.equal(lunar.solarToLunar(9, 2, 2024).year, 2023);
  const t25 = lunar.solarToLunar(29, 1, 2025);
  assert.deepEqual([t25.day, t25.month, t25.year], [1, 1, 2025]);
  const t26 = lunar.solarToLunar(17, 2, 2026);
  assert.deepEqual([t26.day, t26.month, t26.year], [1, 1, 2026]);
  // Thang 6 nhuan nam 2025: 25/07/2025 = mung 1 thang 6 nhuan
  const leap = lunar.solarToLunar(25, 7, 2025);
  assert.deepEqual([leap.day, leap.month, leap.leap], [1, 6, true]);
});

test("can chi nam / ngay + nap am", () => {
  assert.equal(lunar.yearCanChi(1984), "Giáp Tý");
  assert.equal(lunar.yearCanChi(2024), "Giáp Thìn");
  assert.equal(lunar.yearCanChi(2026), "Bính Ngọ");
  assert.equal(lunar.napAm(lunar.yearCycle(1984)).name, "Hải Trung Kim");
  assert.equal(lunar.napAm(lunar.yearCycle(2024)).name, "Phú Đăng Hỏa");
  assert.equal(lunar.napAm(lunar.yearCycle(2026)).element, "Thủy");
  // 01/01/2000 la ngay Mau Ngo
  assert.equal(lunar.dayCanChi(lunar.jdFromDate(1, 1, 2000)), "Mậu Ngọ");
  const info = lunar.lunarInfo(new Date(2024, 1, 10));
  assert.equal(info.yearName, "Giáp Thìn");
  assert.equal(info.monthName, "Bính Dần");
  assert.equal(info.luckyHours.length, 6);
});

test("cung phi bat trach", () => {
  assert.equal(tuvi.kuaNumber(1990, "male"), 1); // Kham
  assert.equal(tuvi.kuaNumber(1990, "female"), 8); // Can (5 -> 8)
  assert.equal(tuvi.kuaNumber(1986, "male"), 2); // 10-(8+6->5)=5 -> Khon
  assert.equal(tuvi.kuaNumber(2000, "male"), 9);
  assert.equal(tuvi.kuaNumber(2000, "female"), 6);
  assert.equal(tuvi.kuaNumber(2005, "male"), 4);
  const b = tuvi.baTrach(1);
  assert.equal(b.name, "Khảm");
  assert.equal(b.good[0].dir, "Đông Nam");
  assert.equal(b.bad[3].dir, "Tây Nam");
  for (const k of [1, 2, 3, 4, 6, 7, 8, 9]) {
    const t = tuvi.baTrach(k);
    assert.equal(new Set([...t.good, ...t.bad].map((x) => x.dir)).size, 8, `kua ${k} du 8 huong`);
  }
});

test("ho so tu ngay sinh", () => {
  const p = tuvi.profile("1995-08-15", "female");
  assert.equal(p.canChi, "Ất Hợi");
  assert.equal(p.conGiap, "Lợn");
  assert.equal(p.menh.name, "Sơn Đầu Hỏa");
  assert.equal(p.sign.name, "Sư Tử");
  assert.deepEqual(p.relations.tamHop.sort(), ["Mão", "Mùi"]);
  // Sinh truoc Tet -> tinh theo nam am truoc
  const q = tuvi.profile("2024-02-01", "male");
  assert.equal(q.canChi, "Quý Mão");
  assert.equal(q.beforeTet, true);
  assert.equal(tuvi.profile("2023-02-30"), null);
  assert.equal(tuvi.profile("abc"), null);
});

test("van trinh hom nay xac dinh theo ngay + tuoi", () => {
  const p = tuvi.profile("1995-08-15", "male");
  const d = new Date(2026, 10, 28);
  const a = tuvi.dailyFortune(p, d);
  const b = tuvi.dailyFortune(p, d);
  assert.deepEqual(a, b);
  assert.equal(a.cats.length, 4);
  for (const c of a.cats) assert.ok(c.stars >= 1 && c.stars <= 5 && c.text);
  assert.ok(a.reasons.length === 2);
  assert.ok(p.baTrach.good.some((g) => g.dir === a.direction));
});

test("tarot: 78 la duy nhat, rut khong trung", () => {
  assert.equal(tarot.DECK.length, 78);
  assert.equal(new Set(tarot.DECK.map((c) => c.id)).size, 78);
  assert.equal(tarot.DECK.filter((c) => c.arcana === "major").length, 22);
  for (const c of tarot.DECK) assert.ok(c.upright && c.reversed && c.name, c.id);
  for (let i = 0; i < 50; i += 1) {
    const r = tarot.draw("five");
    assert.equal(r.length, 5);
    assert.equal(new Set(r.map((x) => x.card.id)).size, 5);
  }
  const n = tarot.cryptoInt(7);
  assert.ok(n >= 0 && n < 7);
  // rng xac dinh -> ket qua lap lai
  const mk = () => { let s = 1; return (k) => { s = (s * 16807) % 2147483647; return s % k; }; };
  assert.deepEqual(tarot.draw("three", { rng: mk() }), tarot.draw("three", { rng: mk() }));
  assert.ok(Array.isArray(tarot.summarize(tarot.draw("three"))));
});

test("pomodoro: pha, cai dat, thong ke", () => {
  const s = pomo.sanitizeSettings({ focus: "50", short: -3, every: 99, notify: 1, ambient: "x" });
  assert.equal(s.focus, 50);
  assert.equal(s.short, 1);
  assert.equal(s.every, 12);
  assert.equal(s.notify, true);
  assert.equal(s.ambient, "off");
  assert.deepEqual(pomo.sanitizeSettings(null), pomo.sanitizeSettings({}));
  const d = pomo.sanitizeSettings({});
  assert.equal(pomo.nextPhase("focus", 1, d), "short");
  assert.equal(pomo.nextPhase("focus", 4, d), "long");
  assert.equal(pomo.nextPhase("short", 2, d), "focus");
  assert.equal(pomo.nextPhase("long", 4, d), "focus");
  assert.equal(pomo.formatClock(25 * 60_000), "25:00");
  assert.equal(pomo.formatClock(1), "00:01");
  assert.equal(pomo.formatClock(90 * 60_000), "1:30:00");
  assert.equal(pomo.remainingMs(1000, 5000), 0);

  const today = new Date(2026, 10, 28);
  let st = {};
  st = pomo.recordFocus(st, 25, new Date(2026, 10, 26));
  st = pomo.recordFocus(st, 25, new Date(2026, 10, 27));
  assert.equal(pomo.streak(st, today), 2); // hom nay chua hoc -> van giu chuoi
  st = pomo.recordFocus(st, 25, today);
  st = pomo.recordFocus(st, 50, today);
  assert.equal(pomo.streak(st, today), 3);
  assert.deepEqual(st["2026-11-28"], { sessions: 2, minutes: 75 });
  const week = pomo.lastDays(st, 7, today);
  assert.equal(week.length, 7);
  assert.equal(week[6].minutes, 75);
  assert.equal(pomo.totals(st).sessions, 4);
});
