// Tu vi - phong thuy (tham khao / giai tri): menh nap am, con giap, tam hop - tu hanh xung, cung phi Bat trach,
// huong tot / xau, mau hop, cung hoang dao va "van trinh hom nay" (co so: quan he Chi ngay - Chi tuoi + ngu hanh
// nap am ngay - menh; phan loi binh chon theo hat giong ngay + tuoi nen ca ngay khong doi). Ham thuan, co test.
import {
  CAN, CHI, CON_GIAP, dayChiIndex, dayCycle, napAm, solarToLunar, yearCanChi, yearChiIndex, yearCycle,
} from "./lunar";

// ------------------------------------------------------------------ ngu hanh
const SINH = { Kim: "Thủy", Thủy: "Mộc", Mộc: "Hỏa", Hỏa: "Thổ", Thổ: "Kim" }; // A sinh B
const KHAC = { Kim: "Mộc", Mộc: "Thổ", Thổ: "Thủy", Thủy: "Hỏa", Hỏa: "Kim" }; // A khac B
const generates = (a) => Object.keys(SINH).find((k) => SINH[k] === a); // hanh sinh ra a

export const ELEMENT_INFO = {
  Kim: { colors: ["trắng", "bạc", "xám ghi"], support: ["vàng", "nâu đất"], avoid: ["đỏ", "hồng", "tím"], numbers: [4, 9], trait: "quyết đoán, nguyên tắc, trọng chữ tín" },
  Mộc: { colors: ["xanh lá"], support: ["đen", "xanh dương"], avoid: ["trắng", "xám", "bạc"], numbers: [3, 8], trait: "nhân hậu, sáng tạo, thích phát triển" },
  Thủy: { colors: ["đen", "xanh dương"], support: ["trắng", "bạc", "xám"], avoid: ["vàng", "nâu đất"], numbers: [1, 6], trait: "linh hoạt, thông minh, giỏi giao tiếp" },
  Hỏa: { colors: ["đỏ", "hồng", "tím"], support: ["xanh lá"], avoid: ["đen", "xanh dương"], numbers: [2, 7], trait: "nhiệt huyết, dám nghĩ dám làm, nóng vội" },
  Thổ: { colors: ["vàng", "nâu đất"], support: ["đỏ", "hồng", "tím"], avoid: ["xanh lá"], numbers: [5, 10], trait: "điềm đạm, thực tế, đáng tin cậy" },
};

/** Quan he ngu hanh tu goc nhin "toi" (me) voi "ngay" (other): 1 tot, 0 binh, -1 xau + mo ta. */
export function elementRelation(me, other) {
  if (me === other) return { score: 0.5, text: `cùng hành ${me} – bình hòa` };
  if (SINH[other] === me) return { score: 1, text: `${other} sinh ${me} – được nâng đỡ` };
  if (SINH[me] === other) return { score: 0, text: `${me} sinh ${other} – hao sức cho người khác` };
  if (KHAC[me] === other) return { score: 0.25, text: `${me} khắc ${other} – thắng nhưng vất vả` };
  return { score: -1, text: `${other} khắc ${me} – dễ gặp trở ngại` };
}

// ------------------------------------------------------------------ con giap: hop / xung
const TAM_HOP = [[8, 0, 4], [2, 6, 10], [5, 9, 1], [11, 3, 7]];
const TU_HANH_XUNG = [[0, 6, 3, 9], [2, 8, 5, 11], [4, 10, 1, 7]];
const LUC_HOP = { 0: 1, 1: 0, 2: 11, 11: 2, 3: 10, 10: 3, 4: 9, 9: 4, 5: 8, 8: 5, 6: 7, 7: 6 };
const LUC_XUNG = (c) => (c + 6) % 12;

export function zodiacRelations(chi) {
  const tamHop = TAM_HOP.find((g) => g.includes(chi)).filter((c) => c !== chi);
  const xung = TU_HANH_XUNG.find((g) => g.includes(chi)).filter((c) => c !== chi);
  return { tamHop: tamHop.map((c) => CHI[c]), lucHop: CHI[LUC_HOP[chi]], xung: xung.map((c) => CHI[c]), lucXung: CHI[LUC_XUNG(chi)] };
}

/** Chi ngay so voi Chi tuoi: { score, text }. */
export function chiRelation(personChi, dayChi) {
  if (LUC_HOP[personChi] === dayChi) return { score: 1, text: `ngày ${CHI[dayChi]} lục hợp với tuổi ${CHI[personChi]}` };
  if (TAM_HOP.some((g) => g.includes(personChi) && g.includes(dayChi) && personChi !== dayChi)) return { score: 1, text: `ngày ${CHI[dayChi]} tam hợp với tuổi ${CHI[personChi]}` };
  if (LUC_XUNG(personChi) === dayChi) return { score: -1, text: `ngày ${CHI[dayChi]} xung với tuổi ${CHI[personChi]}` };
  if (personChi === dayChi) return { score: 0, text: `ngày ${CHI[dayChi]} trùng tuổi – giữ nhịp ổn định` };
  return { score: 0, text: `ngày ${CHI[dayChi]} không xung không hợp với tuổi ${CHI[personChi]}` };
}

// ------------------------------------------------------------------ cung phi Bat trach
const QUAI = {
  1: { name: "Khảm", element: "Thủy", group: "Đông tứ mệnh" },
  2: { name: "Khôn", element: "Thổ", group: "Tây tứ mệnh" },
  3: { name: "Chấn", element: "Mộc", group: "Đông tứ mệnh" },
  4: { name: "Tốn", element: "Mộc", group: "Đông tứ mệnh" },
  6: { name: "Càn", element: "Kim", group: "Tây tứ mệnh" },
  7: { name: "Đoài", element: "Kim", group: "Tây tứ mệnh" },
  8: { name: "Cấn", element: "Thổ", group: "Tây tứ mệnh" },
  9: { name: "Ly", element: "Hỏa", group: "Đông tứ mệnh" },
};
// Thu tu: Sinh Khi, Thien Y, Dien Nien, Phuc Vi | Hoa Hai, Ngu Quy, Luc Sat, Tuyet Menh
const DIRS = {
  1: ["Đông Nam", "Đông", "Nam", "Bắc", "Tây", "Đông Bắc", "Tây Bắc", "Tây Nam"],
  2: ["Đông Bắc", "Tây", "Tây Bắc", "Tây Nam", "Đông", "Đông Nam", "Nam", "Bắc"],
  3: ["Nam", "Bắc", "Đông Nam", "Đông", "Tây Nam", "Tây Bắc", "Đông Bắc", "Tây"],
  4: ["Bắc", "Nam", "Đông", "Đông Nam", "Tây Bắc", "Tây Nam", "Tây", "Đông Bắc"],
  6: ["Tây", "Đông Bắc", "Tây Nam", "Tây Bắc", "Đông Nam", "Đông", "Bắc", "Nam"],
  7: ["Tây Bắc", "Tây Nam", "Đông Bắc", "Tây", "Bắc", "Nam", "Đông Nam", "Đông"],
  8: ["Tây Nam", "Tây Bắc", "Tây", "Đông Bắc", "Nam", "Bắc", "Đông", "Đông Nam"],
  9: ["Đông", "Đông Nam", "Bắc", "Nam", "Đông Bắc", "Tây", "Tây Nam", "Tây Bắc"],
};
const GOOD = [
  ["Sinh Khí", "tài lộc, danh tiếng – hợp hướng cửa chính, bàn làm việc"],
  ["Thiên Y", "sức khỏe, quý nhân – hợp hướng giường ngủ, bếp"],
  ["Diên Niên", "hòa thuận, tình cảm bền lâu – hợp phòng ngủ đôi"],
  ["Phục Vị", "bình an, củng cố tinh thần – hợp bàn học, bàn thờ"],
];
const BAD = [
  ["Họa Hại", "thị phi, việc nhỏ không thuận"],
  ["Ngũ Quỷ", "mất mát, tranh cãi"],
  ["Lục Sát", "trắc trở tình cảm, kiện tụng"],
  ["Tuyệt Mệnh", "xấu nhất – nên tránh đặt cửa, giường"],
];

const digitSum = (n) => { let s = n; while (s > 9) s = String(s).split("").reduce((a, d) => a + Number(d), 0); return s; };

/** So cung phi (Kua) theo nam am lich + gioi tinh ("male" | "female"). */
export function kuaNumber(lunarYear, gender) {
  const s = digitSum(lunarYear % 100);
  let k;
  if (gender === "female") k = digitSum(lunarYear < 2000 ? s + 5 : s + 6);
  else { k = (lunarYear < 2000 ? 10 : 9) - s; if (k <= 0) k += 9; k = digitSum(k); }
  if (k === 5) k = gender === "female" ? 8 : 2;
  return k;
}

export function baTrach(kua) {
  const q = QUAI[kua];
  const d = DIRS[kua];
  return {
    kua, ...q,
    good: GOOD.map(([name, meaning], i) => ({ name, meaning, dir: d[i] })),
    bad: BAD.map(([name, meaning], i) => ({ name, meaning, dir: d[i + 4] })),
  };
}

// ------------------------------------------------------------------ cung hoang dao
const SIGNS = [
  ["Ma Kết", 1, 19], ["Bảo Bình", 2, 18], ["Song Ngư", 3, 20], ["Bạch Dương", 4, 19], ["Kim Ngưu", 5, 20], ["Song Tử", 6, 20],
  ["Cự Giải", 7, 22], ["Sư Tử", 8, 22], ["Xử Nữ", 9, 22], ["Thiên Bình", 10, 22], ["Bọ Cạp", 11, 21], ["Nhân Mã", 12, 21],
];
const SIGN_INFO = {
  "Bạch Dương": ["Lửa", "nhiệt tình, tiên phong, thẳng thắn"], "Kim Ngưu": ["Đất", "kiên định, thực tế, yêu cái đẹp"],
  "Song Tử": ["Khí", "nhanh nhạy, tò mò, giỏi ăn nói"], "Cự Giải": ["Nước", "giàu cảm xúc, chu đáo, trọng gia đình"],
  "Sư Tử": ["Lửa", "tự tin, hào phóng, thích tỏa sáng"], "Xử Nữ": ["Đất", "tỉ mỉ, chăm chỉ, cầu toàn"],
  "Thiên Bình": ["Khí", "hòa nhã, công bằng, có gu thẩm mỹ"], "Bọ Cạp": ["Nước", "sâu sắc, bản lĩnh, trung thành"],
  "Nhân Mã": ["Lửa", "lạc quan, phóng khoáng, thích khám phá"], "Ma Kết": ["Đất", "kỷ luật, tham vọng, bền bỉ"],
  "Bảo Bình": ["Khí", "độc lập, sáng tạo, nhân văn"], "Song Ngư": ["Nước", "mơ mộng, đồng cảm, giàu trực giác"],
};
export function westernSign(day, month) {
  const [name, , cut] = SIGNS[month - 1];
  const sign = day <= cut ? name : SIGNS[month % 12][0];
  const [element, trait] = SIGN_INFO[sign];
  return { name: sign, element, trait };
}

// ------------------------------------------------------------------ ho so
/** Ho so tu ngay sinh duong lich "YYYY-MM-DD" + gioi tinh. null neu ngay khong hop le. */
export function profile(birth, gender = "male") {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(birth || ""));
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 1900 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const date = new Date(y, mo - 1, d);
  if (date.getMonth() !== mo - 1) return null;
  const lunar = solarToLunar(d, mo, y);
  const chi = yearChiIndex(lunar.year);
  const menh = napAm(yearCycle(lunar.year));
  const kua = kuaNumber(lunar.year, gender);
  return {
    birth, gender,
    lunar: { day: lunar.day, month: lunar.month, year: lunar.year, leap: lunar.leap },
    canChi: yearCanChi(lunar.year),
    chi, conGiap: CON_GIAP[chi], chiName: CHI[chi],
    menh, element: ELEMENT_INFO[menh.element],
    relations: zodiacRelations(chi),
    baTrach: baTrach(kua),
    sign: westernSign(d, mo),
    beforeTet: lunar.year !== y,
  };
}

// ------------------------------------------------------------------ van trinh hom nay
/** PRNG xac dinh (mulberry32) tu chuoi -> cung ngay + cung tuoi luon ra cung ket qua. */
export function seeded(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i += 1) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LINES = {
  work: [
    ["Công việc dễ vướng chậm trễ; kiểm tra kỹ giấy tờ, đừng ký vội.", "Tránh tranh luận với cấp trên; làm phần chắc tay trước."],
    ["Nhịp làm việc đều; hoàn thành việc tồn đọng là đủ thắng.", "Ngày hợp để lên kế hoạch hơn là bắt đầu việc lớn."],
    ["Ý tưởng được ghi nhận; mạnh dạn trình bày đề xuất.", "Có người hỗ trợ đúng lúc – việc khó gỡ được nút thắt."],
  ],
  love: [
    ["Dễ hiểu lầm vì lời nói vô tình; nói chậm, nghe nhiều.", "Đừng so sánh chuyện cũ; giữ bình tĩnh khi bất đồng."],
    ["Tình cảm êm ả; một tin nhắn hỏi han là đủ ấm áp.", "Người độc thân nên mở lòng ở những buổi gặp gỡ nhỏ."],
    ["Cảm xúc thăng hoa; hợp hẹn hò hoặc bày tỏ điều chưa nói.", "Gia đạo vui vẻ, người thân đem lại tin tốt."],
  ],
  money: [
    ["Hạn chế cho vay, mua sắm theo cảm hứng.", "Chi phí phát sinh nhỏ – nên để dành một khoản dự phòng."],
    ["Thu chi cân bằng; hợp rà soát lại các khoản đăng ký hằng tháng.", "Tài lộc đều đặn, chưa phải lúc đầu tư mạo hiểm."],
    ["Có lộc nhỏ hoặc khoản thu bất ngờ.", "Hợp đàm phán giá, chốt giao dịch đã chuẩn bị kỹ."],
  ],
  health: [
    ["Dễ mệt mỏi, đau đầu; ngủ sớm và uống đủ nước.", "Cẩn thận khi di chuyển, tránh vội vàng."],
    ["Sức khỏe ổn; dành 15 phút vận động nhẹ.", "Ăn uống điều độ, bớt đồ ngọt và cà phê buổi tối."],
    ["Tinh thần sảng khoái, hợp tập luyện hoặc đi bộ ngoài trời.", "Năng lượng dồi dào – tranh thủ học điều mới."],
  ],
};
const ADVICE = [
  "Chậm một nhịp, việc sẽ tròn hơn.", "Giữ lời hứa nhỏ – lòng tin lớn tự đến.", "Dọn gọn bàn làm việc để đầu óc thông suốt.",
  "Một lời cảm ơn hôm nay đáng giá hơn bạn nghĩ.", "Việc khó nhất, làm đầu tiên.", "Bớt lướt mạng, thêm 20 phút đọc sách.",
  "Đừng để cảm xúc quyết định thay lý trí.", "Hỏi khi chưa rõ – không ai cười người ham học.",
];
const CATS = [["work", "Công việc"], ["love", "Tình cảm"], ["money", "Tài chính"], ["health", "Sức khỏe"]];

/** Van trinh 1 ngay cho ho so: diem 1-5 tung muc + loi binh + mau / so / huong may man. */
export function dailyFortune(p, date = new Date()) {
  const l = solarToLunar(date.getDate(), date.getMonth() + 1, date.getFullYear());
  const dChi = dayChiIndex(l.jd);
  const dNap = napAm(dayCycle(l.jd));
  const chiRel = chiRelation(p.chi, dChi);
  const elRel = elementRelation(p.menh.element, dNap.element);
  const base = chiRel.score * 0.9 + elRel.score * 0.6; // -1.5 .. 1.5
  const key = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}|${p.birth}|${p.gender}`;
  const rnd = seeded(key);
  const cats = CATS.map(([id, label]) => {
    const raw = 3 + base + (rnd() - 0.5) * 2.2;
    const stars = Math.max(1, Math.min(5, Math.round(raw)));
    const tier = stars <= 2 ? 0 : stars === 3 ? 1 : 2;
    const pool = LINES[id][tier];
    return { id, label, stars, text: pool[Math.floor(rnd() * pool.length)] };
  });
  const overall = Math.round((cats.reduce((a, c) => a + c.stars, 0) / cats.length) * 10) / 10;
  const lucky = ELEMENT_INFO[generates(p.menh.element)]; // hanh sinh ra menh = mau "tuong sinh"
  return {
    dayName: `${CAN[(l.jd + 9) % 10]} ${CHI[dChi]}`,
    dayNapAm: dNap,
    reasons: [chiRel.text, `nạp âm ngày ${dNap.name} (${dNap.element}) – ${elRel.text}`],
    cats, overall,
    color: [...ELEMENT_INFO[p.menh.element].colors.slice(0, 1), ...lucky.colors.slice(0, 1)],
    number: ELEMENT_INFO[p.menh.element].numbers[Math.floor(rnd() * 2)],
    direction: p.baTrach.good[Math.floor(rnd() * 4)].dir,
    advice: ADVICE[Math.floor(rnd() * ADVICE.length)],
  };
}
