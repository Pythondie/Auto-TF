// Xem hop tuoi 2 nguoi (vo chong / nguoi yeu / ban be / lam an) - ham thuan, dung o client + test.
// Thang 10 diem theo 5 tieu chi pho bien (moi tieu chi 0..2):
//   1. Ngu hanh nap am menh nam sinh   2. Thien can   3. Dia chi (tam hop / luc hop / xung / hai)
//   4. Cung phi Bat trach (Sinh Khi, Dien Nien, Thien Y, Phuc Vi... cua nguoi nay dat vao cung nguoi kia)
//   5. Ngu hanh cung phi (thien menh)
// Kem: cung hoang dao (nguyen to), va loi khuyen nam cuoi: Kim Lau (tuoi nu), Tam Tai, Hoang Oc.
import { CAN, CHI } from "./lunar";
import { profile } from "./tuvi";

const SINH = { Kim: "Thủy", Thủy: "Mộc", Mộc: "Hỏa", Hỏa: "Thổ", Thổ: "Kim" };
const KHAC = { Kim: "Mộc", Mộc: "Thổ", Thổ: "Thủy", Thủy: "Hỏa", Hỏa: "Kim" };
const TAM_HOP = [[8, 0, 4], [2, 6, 10], [5, 9, 1], [11, 3, 7]];
const TU_HANH_XUNG = [[0, 6, 3, 9], [2, 8, 5, 11], [4, 10, 1, 7]];
const LUC_HOP = { 0: 1, 1: 0, 2: 11, 11: 2, 3: 10, 10: 3, 4: 9, 9: 4, 5: 8, 8: 5, 6: 7, 7: 6 };
const LUC_HAI = { 0: 7, 7: 0, 1: 6, 6: 1, 2: 5, 5: 2, 3: 4, 4: 3, 8: 11, 11: 8, 9: 10, 10: 9 };
const CAN_HOP = { 0: 5, 5: 0, 1: 6, 6: 1, 2: 7, 7: 2, 3: 8, 8: 3, 4: 9, 9: 4 };
const CAN_KHAC = new Set(["0-6", "1-7", "2-8", "3-9", "4-0", "5-1", "6-2", "7-3", "8-4", "9-5"]);
const QUAI_DIR = { 1: "Bắc", 2: "Tây Nam", 3: "Đông", 4: "Đông Nam", 6: "Tây Bắc", 7: "Tây", 8: "Đông Bắc", 9: "Nam" };
const STAR_SCORE = { "Sinh Khí": 2, "Thiên Y": 2, "Diên Niên": 2, "Phục Vị": 1.5, "Họa Hại": 0.5, "Lục Sát": 0, "Ngũ Quỷ": 0, "Tuyệt Mệnh": 0 };

/** Quan he ngu hanh 2 chieu: 2 tuong sinh, 1 binh hoa, 0 tuong khac. */
function elementPair(a, b) {
  if (a === b) return { score: 1, text: `cùng hành ${a} – bình hòa, dễ hiểu nhau nhưng dễ “cứng đầu” như nhau` };
  if (SINH[a] === b) return { score: 2, text: `${a} sinh ${b} – tương sinh, người ${a} nâng đỡ người ${b}` };
  if (SINH[b] === a) return { score: 2, text: `${b} sinh ${a} – tương sinh, người ${b} nâng đỡ người ${a}` };
  if (KHAC[a] === b) return { score: 0, text: `${a} khắc ${b} – tương khắc, cần nhường nhịn` };
  return { score: 0, text: `${b} khắc ${a} – tương khắc, cần nhường nhịn` };
}

function canPair(x, y) {
  if (CAN_HOP[x] === y) return { score: 2, text: `${CAN[x]} – ${CAN[y]} tương hợp` };
  if (CAN_KHAC.has(`${x}-${y}`) || CAN_KHAC.has(`${y}-${x}`)) return { score: 0, text: `${CAN[x]} – ${CAN[y]} tương khắc` };
  return { score: 1, text: `${CAN[x]} – ${CAN[y]} bình hòa` };
}

function chiPair(x, y) {
  if (x !== y && TAM_HOP.some((g) => g.includes(x) && g.includes(y))) return { score: 2, text: `${CHI[x]} – ${CHI[y]} tam hợp` };
  if (LUC_HOP[x] === y) return { score: 2, text: `${CHI[x]} – ${CHI[y]} lục hợp` };
  if ((x + 6) % 12 === y) return { score: 0, text: `${CHI[x]} – ${CHI[y]} lục xung` };
  if (LUC_HAI[x] === y) return { score: 0, text: `${CHI[x]} – ${CHI[y]} lục hại` };
  if (x !== y && TU_HANH_XUNG.some((g) => g.includes(x) && g.includes(y))) return { score: 0.5, text: `${CHI[x]} – ${CHI[y]} trong tứ hành xung` };
  return { score: 1, text: x === y ? `cùng tuổi ${CHI[x]} – bình hòa` : `${CHI[x]} – ${CHI[y]} không xung không hợp` };
}

/** Sao Bat trach khi dat cung phi cua `b` vao bang huong cua `a`. */
function cungPair(a, b) {
  const dir = QUAI_DIR[b.baTrach.kua];
  const all = [...a.baTrach.good, ...a.baTrach.bad];
  const star = all.find((s) => s.dir === dir)?.name || "Phục Vị";
  return { star, score: STAR_SCORE[star] ?? 1, text: `cung ${a.baTrach.name} gặp ${b.baTrach.name}: ${star}` };
}

const ZODIAC_EL = { Lửa: ["Lửa", "Khí"], Khí: ["Khí", "Lửa"], Đất: ["Đất", "Nước"], Nước: ["Nước", "Đất"] };

// Ket luan theo tung loai quan he (cung thang 10 diem).
const VERDICTS = {
  doi: [
    ["rat-hop", "Rất hợp", "Trời sinh một cặp – nâng đỡ nhau, càng ở lâu càng hợp."],
    ["hop", "Hợp", "Hợp nhau ở nhiều mặt, chỉ cần giữ lửa và lắng nghe."],
    ["tam-hop", "Tạm hợp", "Có điểm hợp có điểm vênh – vun đắp thì vẫn bền."],
    ["khac", "Khắc khẩu", "Dễ va chạm – cần nhiều nhường nhịn, nhưng không phải là hết đường."],
  ],
  ban: [
    ["rat-hop", "Tri kỷ", "Hợp cạ từ trong máu – kiểu bạn chơi cả đời, nói nửa câu đã hiểu."],
    ["hop", "Hợp cạ", "Chơi vui, dễ chia sẻ; thỉnh thoảng lệch sóng nhưng nhanh làm lành."],
    ["tam-hop", "Bạn xã giao", "Hợp ở vài chuyện – chơi lâu cần chịu khó hiểu cách nghĩ của nhau."],
    ["khac", "Dễ cấn", "Hay khác ý, dễ giận vặt – giữ khoảng cách vừa đủ thì vẫn ổn."],
  ],
  laman: [
    ["rat-hop", "Đại cát", "Hợp tác sinh tài – người này mở đường, người kia giữ lộc."],
    ["hop", "Hợp tác tốt", "Làm ăn thuận, chỉ cần chia việc rõ ràng và minh bạch tiền nong."],
    ["tam-hop", "Cần điều khoản rõ", "Có lợi có hại – nên ghi rõ phần vốn, phần việc và cách chia lợi nhuận."],
    ["khac", "Nên cân nhắc", "Dễ bất đồng, hao tài – nếu vẫn hợp tác thì nên có người thứ ba đứng giữa."],
  ],
};

export function verdictOf(total, relation = "doi") {
  const v = VERDICTS[relation] || VERDICTS.doi;
  const [id, label, text] = total >= 8 ? v[0] : total >= 6 ? v[1] : total >= 4 ? v[2] : v[3];
  return { id, label, text };
}

// Sao Bat trach nhin theo goc lam an.
const STAR_BIZ = {
  "Sinh Khí": "vượng tài, làm gì cũng thuận", "Thiên Y": "có quý nhân, gặp khó có người đỡ", "Diên Niên": "hợp tác bền lâu, giữ chữ tín",
  "Phục Vị": "ổn định, ít đột phá", "Họa Hại": "dễ hao hụt vặt, lục đục nhỏ", "Lục Sát": "dễ tranh chấp, kiện tụng",
  "Ngũ Quỷ": "dễ mất lòng tin, thị phi", "Tuyệt Mệnh": "dễ đổ vỡ, thất thoát lớn",
};
// Cap nguyen to cung hoang dao ky nhau (Lua - Nuoc, Khi - Dat).
const ZODIAC_OPP = { Lửa: "Nước", Nước: "Lửa", Khí: "Đất", Đất: "Khí" };

/** Menh nap am theo goc tai loc: ai sinh ai = ai la quy nhan cua ai. */
function bizMenh(pa, pb, nameA, nameB) {
  const a = pa.menh.element;
  const b = pb.menh.element;
  if (a === b) return { score: 1, text: `cùng hành ${a} – cùng chí hướng, nhưng dễ giẫm chân nhau` };
  if (SINH[a] === b) return { score: 2, text: `${a} sinh ${b} – ${nameA} là quý nhân, kéo tài lộc cho ${nameB}` };
  if (SINH[b] === a) return { score: 2, text: `${b} sinh ${a} – ${nameB} là quý nhân, kéo tài lộc cho ${nameA}` };
  if (KHAC[a] === b) return { score: 0, text: `${a} khắc ${b} – ${nameA} dễ lấn át, ${nameB} dễ thiệt` };
  return { score: 0, text: `${b} khắc ${a} – ${nameB} dễ lấn át, ${nameA} dễ thiệt` };
}

function zodiacPair(sa, sb) {
  if ((ZODIAC_EL[sa.element] || []).includes(sb.element)) return { score: 2, text: `${sa.name} và ${sb.name} cùng nhịp – hiểu ý nhau nhanh` };
  if (ZODIAC_OPP[sa.element] === sb.element) return { score: 0.5, text: `${sa.name} (${sa.element}) và ${sb.name} (${sb.element}) trái tính – dễ lệch sóng` };
  return { score: 1, text: `${sa.name} và ${sb.name} khác kiểu – bù trừ cho nhau` };
}

// Trong so tieu chi theo quan he: diem goc 0..2 duoc quy ve thang `max` (tong max = 10).
const weigh = (c, max) => ({ ...c, score: Math.round((c.score / 2) * max * 100) / 100, max });

/**
 * a, b: { birth: "YYYY-MM-DD", gender: "male" | "female", name? }; relation: "doi" | "ban" | "laman".
 * Tra null neu ngay sinh sai. { a, b, relation, criteria: [{ id, label, score, max, text }], total (0..10), verdict, zodiac }
 *  - doi:   5 tieu chi x 2 (menh, can, chi, cung phi Bat trach, thien menh) – kieu xem tuoi vo chong.
 *  - ban:   con giap hop ca 3, menh 2.5, can 2, cung hoang dao (tinh cach) 1.5, cung phi 1.
 *  - laman: menh tai loc 3 (ai sinh ai), con giap 2.5, can 2, cung phi theo goc tai van 2.5.
 */
export function matchCouple(a, b, relation = "doi") {
  const pa = profile(a?.birth, a?.gender);
  const pb = profile(b?.birth, b?.gender);
  if (!pa || !pb) return null;
  const rel = VERDICTS[relation] ? relation : "doi";
  const nameA = a?.name || "người A";
  const nameB = b?.name || "người B";
  const canA = (((pa.lunar.year + 6) % 10) + 10) % 10;
  const canB = (((pb.lunar.year + 6) % 10) + 10) % 10;
  const menh = elementPair(pa.menh.element, pb.menh.element);
  const can = canPair(canA, canB);
  const chi = chiPair(pa.chi, pb.chi);
  const cung = cungPair(pa, pb);
  const thienMenh = elementPair(pa.baTrach.element, pb.baTrach.element);
  const zp = zodiacPair(pa.sign, pb.sign);
  let criteria;
  if (rel === "ban") {
    criteria = [
      weigh({ id: "chi", label: "Con giáp (hợp cạ)", score: chi.score, text: chi.text }, 3),
      weigh({ id: "menh", label: "Mệnh (ngũ hành nạp âm)", score: menh.score, text: `${pa.menh.name} & ${pb.menh.name}: ${menh.text}` }, 2.5),
      weigh({ id: "can", label: "Thiên can", score: can.score, text: can.text }, 2),
      weigh({ id: "tinhcach", label: "Tính cách (cung hoàng đạo)", score: zp.score, text: zp.text }, 1.5),
      weigh({ id: "cung", label: "Cung phi", score: cung.score, text: cung.text }, 1),
    ];
  } else if (rel === "laman") {
    const biz = bizMenh(pa, pb, nameA, nameB);
    criteria = [
      weigh({ id: "menh", label: "Mệnh – tài lộc", score: biz.score, text: `${pa.menh.name} & ${pb.menh.name}: ${biz.text}` }, 3),
      weigh({ id: "chi", label: "Con giáp – hợp tác", score: chi.score, text: chi.score < 1 ? `${chi.text} – kỵ chung vốn` : chi.text }, 2.5),
      weigh({ id: "can", label: "Thiên can – chí hướng", score: can.score, text: can.text }, 2),
      weigh({ id: "cung", label: "Cung phi – vận khí chung", score: cung.score, text: `${cung.star}: ${STAR_BIZ[cung.star] || "bình thường"}` }, 2.5),
    ];
  } else {
    criteria = [
      { id: "menh", label: "Mệnh (ngũ hành nạp âm)", score: menh.score, max: 2, text: `${pa.menh.name} & ${pb.menh.name}: ${menh.text}` },
      { id: "can", label: "Thiên can", score: can.score, max: 2, text: can.text },
      { id: "chi", label: "Địa chi (con giáp)", score: chi.score, max: 2, text: chi.text },
      { id: "cung", label: "Cung phi Bát Trạch", score: cung.score, max: 2, text: cung.text },
      { id: "thienmenh", label: "Thiên mệnh (hành cung phi)", score: thienMenh.score, max: 2, text: `${pa.baTrach.element} & ${pb.baTrach.element}: ${thienMenh.text}` },
    ];
  }
  const total = Math.round(criteria.reduce((s, c) => s + c.score, 0) * 10) / 10;
  const zodiac = {
    a: pa.sign, b: pb.sign,
    good: zp.score === 2,
    text: zp.score === 2
      ? `${pa.sign.name} (${pa.sign.element}) và ${pb.sign.name} (${pb.sign.element}) hút nhau tự nhiên`
      : `${pa.sign.name} (${pa.sign.element}) và ${pb.sign.name} (${pb.sign.element}) khác nhịp – bù trừ cho nhau`,
  };
  return { a: pa, b: pb, relation: rel, criteria, total, verdict: verdictOf(total, rel), zodiac };
}

// ------------------------------------------------------------------ loi khuyen theo nam
const KIM_LAU = { 1: "Kim Lâu Thân (hại bản thân)", 3: "Kim Lâu Thê (hại người phối ngẫu)", 6: "Kim Lâu Tử (hại con cái)", 8: "Kim Lâu Lục Súc (hại kinh tế)" };
const TAM_TAI = [[[8, 0, 4], [2, 3, 4]], [[2, 6, 10], [8, 9, 10]], [[5, 9, 1], [11, 0, 1]], [[11, 3, 7], [5, 6, 7]]];
const HOANG_OC = [["Nhất Cát", true], ["Nhì Nghi", true], ["Tam Địa Sát", false], ["Tứ Tấn Tài", true], ["Ngũ Thọ Tử", false], ["Lục Hoang Ốc", false]];
const yearChi = (y) => (((y + 8) % 12) + 12) % 12;

/** Tuoi mu (tuoi am) o nam am lich `year`. */
export const lunarAge = (birthLunarYear, year) => year - birthLunarYear + 1;

/** Kim Lau / Tam Tai / Hoang Oc cua nguoi sinh nam am `birthLunarYear` (Chi `chi`) trong nam am `year`. */
export function yearCheck(birthLunarYear, chi, year) {
  const age = lunarAge(birthLunarYear, year);
  const kimLau = KIM_LAU[age % 9] || null;
  const tt = TAM_TAI.find(([g]) => g.includes(chi))[1];
  const tamTai = tt.includes(yearChi(year));
  const tens = Math.floor(age / 10);
  const hoang = HOANG_OC[(((tens - 1 + (age % 10)) % 6) + 6) % 6];
  return { year, age, kimLau, tamTai, tamTaiYears: tt.map((c) => CHI[c]), hoangOc: { name: hoang[0], good: hoang[1] } };
}

/**
 * Nam nen cuoi trong `span` nam tu `fromYear` (am lich): khong Kim Lau tuoi nu (truyen thong), canh bao Tam Tai.
 * couple: ket qua matchCouple. Tra [{ year, canChi, ok, notes[] }].
 */
export function weddingYears(couple, fromYear, span = 4) {
  const female = couple.a.gender === "female" ? couple.a : couple.b.gender === "female" ? couple.b : null;
  const out = [];
  for (let y = fromYear; y < fromYear + span; y += 1) {
    const notes = [];
    let ok = true;
    if (female) {
      const c = yearCheck(female.lunar.year, female.chi, y);
      if (c.kimLau) { ok = false; notes.push(`nữ ${c.age} tuổi mụ phạm ${c.kimLau}`); } else notes.push(`nữ ${c.age} tuổi mụ không phạm Kim Lâu`);
    }
    for (const p of [couple.a, couple.b]) {
      if (yearCheck(p.lunar.year, p.chi, y).tamTai) notes.push(`tuổi ${p.chiName} gặp Tam Tai`);
    }
    out.push({ year: y, canChi: `${CAN[(((y + 6) % 10) + 10) % 10]} ${CHI[yearChi(y)]}`, ok, notes });
  }
  return out;
}
