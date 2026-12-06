// Hop tuoi (lib/hop-tuoi): 5 tieu chi x 2 diem, Kim Lau / Tam Tai / Hoang Oc.
import test from "node:test";
import assert from "node:assert/strict";

const { matchCouple, verdictOf, yearCheck, weddingYears, lunarAge } = await import("../lib/hop-tuoi.js");

test("matchCouple: 5 tieu chi, tong 0..10, ket luan theo diem; ngay sai -> null", () => {
  const m = matchCouple({ birth: "1995-06-15", gender: "male" }, { birth: "1998-03-10", gender: "female" });
  assert.equal(m.criteria.length, 5);
  assert.ok(m.criteria.every((c) => c.max === 2 && c.score >= 0 && c.score <= 2 && c.text));
  assert.equal(m.total, Math.round(m.criteria.reduce((s, c) => s + c.score, 0) * 10) / 10);
  assert.equal(m.a.canChi, "Ất Hợi");
  assert.equal(m.b.canChi, "Mậu Dần");
  assert.match(m.criteria.find((c) => c.id === "chi").text, /Hợi – Dần lục hợp/);
  assert.equal(m.verdict.label, verdictOf(m.total).label);
  assert.equal(matchCouple({ birth: "1995-02-30", gender: "male" }, { birth: "1998-03-10", gender: "female" }), null);
});

test("tuoi xung (Ty - Ngo) diem dia chi 0; tam hop 2", () => {
  const xung = matchCouple({ birth: "1984-06-01", gender: "male" }, { birth: "1990-06-01", gender: "female" }); // Giap Ty - Canh Ngo
  assert.equal(xung.criteria.find((c) => c.id === "chi").score, 0);
  const hop = matchCouple({ birth: "1992-06-01", gender: "male" }, { birth: "1996-06-01", gender: "female" }); // Nham Than - Binh Ty
  assert.equal(hop.criteria.find((c) => c.id === "chi").score, 2);
});

test("yearCheck: Kim Lau theo tuoi mu, Tam Tai theo nhom tam hop, Hoang Oc", () => {
  assert.equal(lunarAge(1998, 2027), 30);
  assert.match(yearCheck(1998, 2, 2027).kimLau, /Thê/); // 30 % 9 = 3
  assert.equal(yearCheck(1998, 2, 2028).kimLau, null);
  // Dan - Ngo - Tuat: Tam Tai nam Than, Dau, Tuat
  assert.deepEqual(yearCheck(1998, 2, 2028).tamTaiYears, ["Thân", "Dậu", "Tuất"]);
  assert.equal(yearCheck(1998, 2, 2028).tamTai, true); // 2028 Mau Than
  assert.equal(yearCheck(1998, 2, 2027).tamTai, false);
  // Hoang Oc: Tam Dia Sat o tuoi 12, 18, 21, 27, 30, 36
  for (const age of [12, 18, 21, 27, 30, 36]) assert.equal(yearCheck(2000, 4, 2000 + age - 1).hoangOc.name, "Tam Địa Sát", `tuổi ${age}`);
});

test("weddingYears: danh dau nam Kim Lau tuoi nu la khong nen cuoi", () => {
  const m = matchCouple({ birth: "1995-06-15", gender: "male" }, { birth: "1998-03-10", gender: "female" });
  const ys = weddingYears(m, 2026, 4);
  assert.deepEqual(ys.map((y) => y.year), [2026, 2027, 2028, 2029]);
  assert.equal(ys.find((y) => y.year === 2027).ok, false);
  assert.ok(ys.some((y) => y.ok));
  assert.equal(ys[0].canChi, "Bính Ngọ");
});

test("matchCouple theo quan he: ban / lam an doi tieu chi, trong so va ket luan; tong max 10", () => {
  const A = { birth: "2007-04-13", gender: "male", name: "Đại" };
  const B = { birth: "2007-04-13", gender: "female", name: "Nhi" };
  const doi = matchCouple(A, B, "doi");
  const ban = matchCouple(A, B, "ban");
  const laman = matchCouple(A, B, "laman");
  for (const m of [doi, ban, laman]) {
    assert.equal(m.criteria.reduce((s, c) => s + c.max, 0), 10);
    assert.ok(m.criteria.every((c) => c.score >= 0 && c.score <= c.max));
    assert.equal(m.total, Math.round(m.criteria.reduce((s, c) => s + c.score, 0) * 10) / 10);
  }
  assert.deepEqual([doi.relation, ban.relation, laman.relation], ["doi", "ban", "laman"]);
  assert.notDeepEqual(ban.criteria.map((c) => c.id), doi.criteria.map((c) => c.id));
  assert.equal(laman.criteria.length, 4);
  assert.notEqual(ban.total, doi.total); // cung sinh nhat: tinh cach (hoang dao) 1.5/1.5 keo diem ban be len
  assert.equal(ban.verdict.label, verdictOf(ban.total, "ban").label);
  assert.match(laman.verdict.label, /Đại cát|Hợp tác tốt|Cần điều khoản rõ|Nên cân nhắc/);
  assert.match(laman.criteria.find((c) => c.id === "cung").text, /Ngũ Quỷ: dễ mất lòng tin/);
  // Menh lam an co huong: Hoa (1987 Dinh Mao - Lo Trung Hoa) sinh Tho (1990 Canh Ngo - Lo Bang Tho)
  const biz = matchCouple({ birth: "1987-06-01", gender: "male", name: "An" }, { birth: "1990-06-01", gender: "male", name: "Bình" }, "laman");
  assert.match(biz.criteria[0].text, /An là quý nhân, kéo tài lộc cho Bình/);
  assert.equal(biz.criteria[0].score, 3);
  assert.equal(matchCouple(A, B, "zzz").relation, "doi");
});
