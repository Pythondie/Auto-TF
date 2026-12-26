// Xem ngay tot xau (lich van su Viet Nam) - ham thuan, dung o client / server / test.
//
// Moi ngay duoc cham tu cac lop truyen thong (doi chieu lich van nien pho bien, vd. 1/1/2025 = Canh Ngo, Thien Lao
// hac dao, truc Pha, sao Sam, Hy than Tay Bac, Tai than Tay Nam):
//   - 12 Than: ngay Hoang dao / Hac dao (theo thang AM lich + Chi ngay); gio Hoang dao theo Chi ngay.
//   - 12 Truc (Kien Tru): theo thang TIET KHI (Lap xuan -> thang Dan) + Chi ngay.
//   - Nhi thap bat tu (28 sao): vong 28 ngay, sao Giac luon roi vao thu Nam.
//   - Can - Chi ngay: bao / nghia / che / chuyen / phat nhat.
//   - Ngay ky: Tam nuong, Nguyet ky, Duong cong ky nhat.
//   - Tuoi xung (thien khac dia xung) / tuoi hop (tam hop, luc hop); huong Hy than, Tai than.
// Tim ngay: cham them theo viec (cuoi hoi, khai truong...) + loai ngay xung tuoi nguoi xem.
import { CAN, CHI, CHI_HOURS, dayCycle, jdFromDate, napAm, solarMonthChi, solarTerm, solarToLunar } from "./lunar";

const CAN_EL = ["Mộc", "Mộc", "Hỏa", "Hỏa", "Thổ", "Thổ", "Kim", "Kim", "Thủy", "Thủy"];
const CHI_EL = ["Thủy", "Thổ", "Mộc", "Mộc", "Thổ", "Hỏa", "Hỏa", "Thổ", "Kim", "Kim", "Thổ", "Thủy"];
const SINH = { Kim: "Thủy", Thủy: "Mộc", Mộc: "Hỏa", Hỏa: "Thổ", Thổ: "Kim" };
const KHAC = { Kim: "Mộc", Mộc: "Thổ", Thổ: "Thủy", Thủy: "Hỏa", Hỏa: "Kim" };
const WEEKDAYS = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

// ------------------------------------------------------------------ 12 Than (Hoang dao / Hac dao)
export const THAN = [
  { name: "Thanh Long", good: true, note: "rồng xanh – đại cát, mọi việc hanh thông" },
  { name: "Minh Đường", good: true, note: "gặp quý nhân, công việc sáng sủa" },
  { name: "Thiên Hình", good: false, note: "dễ vướng thị phi, kiện tụng" },
  { name: "Chu Tước", good: false, note: "khẩu thiệt, tránh tranh cãi, ký giấy tờ" },
  { name: "Kim Quỹ", good: true, note: "rương vàng – tốt cho cầu tài, cưới hỏi" },
  { name: "Kim Đường", good: true, note: "còn gọi Bảo Quang – làm việc gì cũng thuận" },
  { name: "Bạch Hổ", good: false, note: "hung – kỵ việc lớn, đề phòng tai nạn" },
  { name: "Ngọc Đường", good: true, note: "tốt cho học hành, cầu danh, khai trương" },
  { name: "Thiên Lao", good: false, note: "trói buộc, trì trệ – nên giữ yên" },
  { name: "Huyền Vũ", good: false, note: "dễ hao tài, mất đồ, bị lừa" },
  { name: "Tư Mệnh", good: true, note: "ban ngày rất tốt, được che chở" },
  { name: "Câu Trận", good: false, note: "vướng víu, kéo dài – kỵ động thổ, kiện tụng" },
];
/** Than cua ngay: thang am 1,7 -> Thanh Long o Ty; 2,8 -> Dan; ... 6,12 -> Tuat. */
export const dayThan = (lunarMonth, dayChi) => THAN[(dayChi - 2 * ((lunarMonth - 1) % 6) + 12) % 12];
/** Than cua gio: ngay Ty / Ngo -> gio Than la Thanh Long; Suu / Mui -> Tuat; ... */
export const hourThan = (dayChi, hourChi) => THAN[(hourChi - ((8 + 2 * (dayChi % 6)) % 12) + 12) % 12];

// ------------------------------------------------------------------ 12 Truc
export const TRUC = [
  { name: "Kiến", score: 1, good: "xuất hành, khai trương, nhậm chức, cưới hỏi", bad: "động thổ, đào giếng, an táng" },
  { name: "Trừ", score: 0.5, good: "chữa bệnh, giải hạn, dọn dẹp bỏ cái cũ", bad: "cưới hỏi, khai trương, đi xa" },
  { name: "Mãn", score: 1, good: "cầu tài, khai trương, nhập kho, cúng tế", bad: "kiện tụng, nhậm chức, uống thuốc" },
  { name: "Bình", score: 0.5, good: "việc thường ngày, sửa sang nhà, cưới hỏi", bad: "đào kênh, khơi mương" },
  { name: "Định", score: 1, good: "cưới hỏi, ký kết, nhập học, mua bán", bad: "kiện tụng, đi xa, chữa bệnh" },
  { name: "Chấp", score: 0.5, good: "lập khế ước, giao dịch, xây đắp nền", bad: "chuyển nhà, đi xa, mở cửa hàng, xuất tiền" },
  { name: "Phá", score: -1.5, good: "chữa bệnh, phá dỡ nhà cũ", bad: "hầu hết việc lớn: cưới hỏi, khai trương, ký kết" },
  { name: "Nguy", score: -1, good: "cúng bái, việc nhỏ cẩn trọng", bad: "leo cao, đi thuyền, khởi công, việc mạo hiểm" },
  { name: "Thành", score: 1.5, good: "khai trương, cưới hỏi, nhập học, xây dựng, chuyển nhà", bad: "kiện tụng, tranh chấp" },
  { name: "Thu", score: 0, good: "thu tiền, nhập kho, mua sắm, thu hoạch", bad: "khai trương, an táng, xuất hành" },
  { name: "Khai", score: 1.5, good: "khai trương, cưới hỏi, động thổ, nhập học, xuất hành", bad: "an táng, chôn cất" },
  { name: "Bế", score: -1.5, good: "đắp đê, lấp hố, xây tường", bad: "khai trương, nhậm chức, chữa mắt, việc lớn" },
];
/** Truc Kien roi vao ngay co Chi trung Chi thang (thang tiet khi). */
export const dayTruc = (monthChi, dayChi) => TRUC[(dayChi - monthChi + 12) % 12];

// ------------------------------------------------------------------ 28 sao
export const SAO = [
  ["Giác", "Giác Mộc Giao", true, "tốt cho cưới hỏi, xây dựng, thi cử; kỵ an táng"],
  ["Cang", "Cang Kim Long", false, "kỵ cưới hỏi, xây nhà, khai trương"],
  ["Đê", "Đê Thổ Lạc", false, "kỵ khởi công, cưới hỏi, đi thuyền"],
  ["Phòng", "Phòng Nhật Thố", true, "tốt cho cưới hỏi, xây dựng, mua bán"],
  ["Tâm", "Tâm Nguyệt Hồ", false, "kỵ khởi công, kiện tụng, cưới hỏi"],
  ["Vĩ", "Vĩ Hỏa Hổ", true, "tốt cho cưới hỏi, xây dựng, khai trương"],
  ["Cơ", "Cơ Thủy Báo", true, "tốt cho xây dựng, khai trương, nhập trạch"],
  ["Đẩu", "Đẩu Mộc Giải", true, "tốt cho xây dựng, may mặc, khai trương"],
  ["Ngưu", "Ngưu Kim Ngưu", false, "kỵ cưới hỏi, khởi công, xây nhà"],
  ["Nữ", "Nữ Thổ Bức", false, "kỵ cưới hỏi, kiện tụng, khai trương"],
  ["Hư", "Hư Nhật Thử", false, "kỵ khởi công, cưới hỏi, khai trương"],
  ["Nguy", "Nguy Nguyệt Yến", false, "kỵ xây dựng, đi thuyền, leo cao"],
  ["Thất", "Thất Hỏa Trư", true, "rất tốt cho cưới hỏi, xây dựng, khai trương"],
  ["Bích", "Bích Thủy Du", true, "tốt cho cưới hỏi, xây dựng, mua bán"],
  ["Khuê", "Khuê Mộc Lang", false, "kỵ khai trương, động thổ; tốt cho học hành"],
  ["Lâu", "Lâu Kim Cẩu", true, "tốt cho cưới hỏi, xây dựng, khai trương"],
  ["Vị", "Vị Thổ Trĩ", true, "tốt cho cưới hỏi, xây dựng, cầu tài"],
  ["Mão", "Mão Nhật Kê", false, "kỵ cưới hỏi, khai trương, xây nhà"],
  ["Tất", "Tất Nguyệt Ô", true, "tốt cho xây dựng, cưới hỏi, đi xa"],
  ["Chủy", "Chủy Hỏa Hầu", false, "kỵ khởi công, kiện tụng, an táng"],
  ["Sâm", "Sâm Thủy Viên", true, "tốt cho xây dựng, nhập học, buôn bán; kỵ cưới hỏi"],
  ["Tỉnh", "Tỉnh Mộc Hãn", true, "tốt cho xây dựng, nhập học, thi cử"],
  ["Quỷ", "Quỷ Kim Dương", false, "kỵ cưới hỏi, xây nhà, khai trương"],
  ["Liễu", "Liễu Thổ Chướng", false, "kỵ khởi công, cưới hỏi, an táng"],
  ["Tinh", "Tinh Nhật Mã", false, "kỵ cưới hỏi, mở cửa hàng"],
  ["Trương", "Trương Nguyệt Lộc", true, "tốt cho cưới hỏi, khai trương, xây dựng"],
  ["Dực", "Dực Hỏa Xà", false, "kỵ cưới hỏi, xây nhà, khai trương"],
  ["Chẩn", "Chẩn Thủy Dẫn", true, "tốt cho cưới hỏi, xây dựng, xuất hành"],
].map(([name, full, good, note]) => ({ name, full, good, note }));
const SAO_ANCHOR = jdFromDate(1, 1, 2025); // = sao Sam (chi so 20)
export const daySao = (jd) => SAO[(((jd - SAO_ANCHOR + 20) % 28) + 28) % 28];

// ------------------------------------------------------------------ ngay ky
const TAM_NUONG = [3, 7, 13, 18, 22, 27];
const NGUYET_KY = [5, 14, 23];
const DUONG_CONG = { 1: [13], 2: [11], 3: [9], 4: [7], 5: [5], 6: [3], 7: [8, 29], 8: [27], 9: [25], 10: [23], 11: [21], 12: [19] };
export function badDays(lunar) {
  const out = [];
  if (TAM_NUONG.includes(lunar.day)) out.push({ name: "Tam Nương", note: "kỵ cưới hỏi, khai trương, xuất hành, khởi công" });
  if (NGUYET_KY.includes(lunar.day)) out.push({ name: "Nguyệt Kỵ", note: "“mùng năm, mười bốn, hăm ba” – kỵ đi xa, việc lớn" });
  if (DUONG_CONG[lunar.month]?.includes(lunar.day)) out.push({ name: "Dương Công Kỵ", note: "đại kỵ – tránh mọi việc trọng đại" });
  return out;
}

// ------------------------------------------------------------------ loi khuyen cuoi (P0-4)
// Ngay ky (Tam Nuong, Nguyet Ky, Duong Cong Ky) THANG muc "Nên" cua truc: truc Khai "nên cưới hỏi" nhung ngay
// pham Tam Nuong thi cuoi hoi phai bi gach khoi "Nên". Moi ngay ky chan cac viec sau (so khop theo cum tu):
const BIG = ["cưới hỏi", "khai trương", "xuất hành", "đi xa", "khởi công", "động thổ", "xây dựng", "chuyển nhà"];
const KY_BLOCKS = {
  "Tam Nương": ["cưới hỏi", "khai trương", "xuất hành", "đi xa", "khởi công", "động thổ", "xây dựng"],
  "Nguyệt Kỵ": BIG,
  "Dương Công Kỵ": [...BIG, "nhậm chức", "ký kết", "nhập học", "mua bán", "cầu tài", "nhập kho", "lập khế ước", "giao dịch"],
};
const split = (txt) => String(txt || "").split(",").map((x) => x.trim()).filter(Boolean);

/**
 * Loi khuyen da hop nhat cho 1 ngay (ket qua dayDetail):
 *  - nen: [{ text, blockedBy }] - viec trong "Nên" cua truc; blockedBy = ten ngay ky chan viec do (null = van nen);
 *  - ky: viec nen tranh (truc ky + viec bi ngay ky chan, khong trung);
 *  - note: 1 cau giai thich vi sao gach (null neu khong gach gi);
 *  - verdict: { tone: "tot" | "xau" | "trung-tinh", label, avoid, text } - dong "Kết luận cuối".
 */
export function dayAdvice(det) {
  const blockers = (det.ky || []).map((k) => ({ name: k.name, words: KY_BLOCKS[k.name] || [] }));
  const blockOf = (item) => blockers.find((b) => b.words.some((w) => item.toLowerCase().includes(w)))?.name || null;
  const nen = split(det.truc?.good).map((text) => ({ text, blockedBy: blockOf(text) }));
  const struck = nen.filter((n) => n.blockedBy);
  const tranh = [...new Set([...struck.map((n) => n.text), ...split(det.truc?.bad)])];
  let note = null;
  if (struck.length) {
    const by = [...new Set(struck.map((n) => n.blockedBy))].join(", ");
    note = `Hôm nay phạm ${by} nên “${struck.map((n) => n.text).join(", ")}” bị gạch khỏi mục Nên, dù trực ${det.truc.name} vốn hợp ${struck.length > 1 ? "các việc này" : "việc này"}.`;
  }
  // Viec quan trong nhat can tranh: ngay ky lon nhat > viec bi gach > ky cua truc
  const worst = (det.ky || []).find((k) => k.name === "Dương Công Kỵ") || (det.ky || [])[0];
  const avoid = worst
    ? (worst.name === "Dương Công Kỵ" ? "mọi việc trọng đại" : (KY_BLOCKS[worst.name] || []).slice(0, 3).join(", "))
    : split(det.truc?.bad)[0] || "";
  const lv = det.level?.id;
  let tone = "trung-tinh";
  if (lv === "xau" || lv === "rat-xau" || (det.ky || []).some((k) => k.name === "Dương Công Kỵ")) tone = "xau";
  else if ((lv === "tot" || lv === "rat-tot") && !(det.ky || []).length) tone = "tot";
  const label = tone === "tot" ? "Ngày tốt" : tone === "xau" ? "Ngày xấu" : "Trung tính";
  const lead = tone === "tot"
    ? "hợp làm việc quan trọng"
    : tone === "xau"
      ? "nên hoãn việc lớn"
      : (det.ky || []).length ? `việc nhỏ thường ngày vẫn ổn, việc lớn nên chọn ngày khác (phạm ${det.ky.map((k) => k.name).join(", ")})` : "làm việc thường ngày được, việc lớn nên cân nhắc";
  const text = `${label}: ${lead}${avoid ? `. Tránh nhất: ${avoid}` : ""}.`;
  return { nen, ky: tranh, note, verdict: { tone, label, avoid, text } };
}

// ------------------------------------------------------------------ can chi ngay + huong
function canChiRelation(can, chi) {
  const a = CAN_EL[can];
  const b = CHI_EL[chi];
  if (a === b) return { name: "Chuyên nhật", good: true, text: `Can Chi cùng hành ${a}` };
  if (SINH[b] === a) return { name: "Nghĩa nhật", good: true, text: `Chi sinh Can (${b} sinh ${a})` };
  if (SINH[a] === b) return { name: "Bảo nhật", good: true, text: `Can sinh Chi (${a} sinh ${b})` };
  if (KHAC[a] === b) return { name: "Chế nhật", good: true, text: `Can khắc Chi (${a} khắc ${b})` };
  return { name: "Phạt nhật", good: false, text: `Chi khắc Can (${b} khắc ${a})` };
}
const HY_THAN = ["Đông Bắc", "Tây Bắc", "Tây Nam", "Nam", "Đông Nam", "Đông Bắc", "Tây Bắc", "Tây Nam", "Nam", "Đông Nam"];
const TAI_THAN = ["Đông Nam", "Đông Nam", "Đông", "Đông", "Bắc", "Nam", "Tây Nam", "Tây Nam", "Tây", "Tây Bắc"];

const TAM_HOP = [[8, 0, 4], [2, 6, 10], [5, 9, 1], [11, 3, 7]];
const LUC_HOP = { 0: 1, 1: 0, 2: 11, 11: 2, 3: 10, 10: 3, 4: 9, 9: 4, 5: 8, 8: 5, 6: 7, 7: 6 };
/** Tuoi hop ngay: tam hop + luc hop (ten Chi). */
export const agesMatching = (dayChi) => [...TAM_HOP.find((g) => g.includes(dayChi)).filter((c) => c !== dayChi), LUC_HOP[dayChi]].map((c) => CHI[c]);
/** Chi so 60 Giap Ty tu (can, chi) cung am duong. */
const cycleOf = (can, chi) => { for (let i = can; i < 60; i += 10) if (i % 12 === chi) return i; return -1; };
const CAN_XUNG = { 0: 6, 1: 7, 2: 8, 3: 9, 6: 0, 7: 1, 8: 2, 9: 3 }; // Giap-Canh, At-Tan, Binh-Nham, Dinh-Quy (Mau Ky khong xung)
/**
 * Tuoi xung ngay (sach "Mot tram dieu nen biet ve phong tuc VN"): cac tuoi Chi luc xung + cac tuoi Can tu xung,
 * chi giu tuoi co nap am khac / bi khac nap am ngay (tuong hoa, tuong sinh bo qua). Vd Canh Ngo -> Nham Ty, Binh Ty, Giap Than, Giap Dan.
 */
export function agesClashing(dayCan, dayChi) {
  const el = napAm(cycleOf(dayCan, dayChi)).element;
  const clash = (c, h) => { const e = napAm(cycleOf(c, h)).element; return KHAC[e] === el || KHAC[el] === e; };
  const out = [];
  const xungChi = (dayChi + 6) % 12;
  for (let c = (dayCan + 6) % 10, k = 0; k < 5; k += 1, c = (c + 2) % 10) if (clash(c, xungChi)) out.push(`${CAN[c]} ${CHI[xungChi]}`);
  const xc = CAN_XUNG[dayCan];
  if (xc !== undefined) {
    for (let h = xc % 2, k = 0; k < 6; k += 1, h += 2) {
      const name = `${CAN[xc]} ${CHI[h]}`;
      if (clash(xc, h) && !out.includes(name)) out.push(name);
    }
  }
  return out;
}

// ------------------------------------------------------------------ chi tiet 1 ngay
const ymd = (d) => ({ y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() });

/**
 * Chi tiet ngay (Date hoac { y, m, d }). person (tuy chon): { chi, menhElement } cua nguoi xem -> cham rieng.
 * score 0..10 (cang cao cang tot), level: "rat-tot" | "tot" | "binh" | "xau" | "rat-xau".
 */
export function dayDetail(date, person = null) {
  const { y, m, d } = date instanceof Date ? ymd(date) : date;
  const l = solarToLunar(d, m, y);
  const jd = l.jd;
  const can = (jd + 9) % 10;
  const chi = (jd + 1) % 12;
  const than = dayThan(l.month, chi);
  const truc = dayTruc(solarMonthChi(jd), chi);
  const sao = daySao(jd);
  const rel = canChiRelation(can, chi);
  const ky = badDays(l);
  const hours = CHI.map((name, i) => ({ chi: name, hours: CHI_HOURS[i], than: hourThan(chi, i) }));
  let score = 5 + (than.good ? 1.5 : -1.5) + truc.score + (sao.good ? 1 : -1) + (rel.good ? 0.4 : -0.8) - ky.length * 1.6;
  const reasons = [
    `${than.good ? "Hoàng đạo" : "Hắc đạo"} ${than.name}`,
    `trực ${truc.name}`,
    `sao ${sao.name} ${sao.good ? "tốt" : "xấu"}`,
    `${rel.name.toLowerCase()}`,
    ...ky.map((k) => k.name),
  ];
  let personal = null;
  if (person && Number.isInteger(person.chi)) {
    const clash = (person.chi + 6) % 12 === chi;
    const harmony = LUC_HOP[person.chi] === chi || TAM_HOP.some((g) => g.includes(person.chi) && g.includes(chi) && person.chi !== chi);
    const dayEl = napAm(dayCycle(jd)).element;
    const elKhac = person.menhElement && KHAC[dayEl] === person.menhElement;
    const elSinh = person.menhElement && SINH[dayEl] === person.menhElement;
    let delta = 0;
    const notes = [];
    if (clash) { delta -= 2.5; notes.push(`ngày ${CHI[chi]} xung tuổi ${CHI[person.chi]}`); }
    if (harmony) { delta += 1; notes.push(`ngày ${CHI[chi]} hợp tuổi ${CHI[person.chi]}`); }
    if (elSinh) { delta += 0.5; notes.push(`nạp âm ngày (${dayEl}) sinh mệnh ${person.menhElement}`); }
    if (elKhac) { delta -= 1; notes.push(`nạp âm ngày (${dayEl}) khắc mệnh ${person.menhElement}`); }
    if (!notes.length) notes.push(`ngày ${CHI[chi]} không xung không hợp tuổi ${CHI[person.chi]}`);
    score += delta;
    personal = { clash, harmony, delta, notes };
  }
  score = Math.max(0, Math.min(10, Math.round(score * 10) / 10));
  return {
    solar: { y, m, d, weekday: WEEKDAYS[new Date(y, m - 1, d).getDay()] },
    lunar: { day: l.day, month: l.month, year: l.year, leap: l.leap },
    jd,
    canChi: `${CAN[can]} ${CHI[chi]}`,
    can, chi,
    napAm: napAm(dayCycle(jd)),
    term: solarTerm(jd).name,
    than, truc, sao, rel, ky,
    hours,
    goodHours: hours.filter((h) => h.than.good),
    hyThan: HY_THAN[can],
    taiThan: TAI_THAN[can],
    ageMatch: agesMatching(chi),
    ageClash: agesClashing(can, chi),
    score,
    level: levelOf(score),
    reasons,
    personal,
  };
}

export function levelOf(score) {
  if (score >= 8) return { id: "rat-tot", label: "Rất tốt" };
  if (score >= 6.3) return { id: "tot", label: "Tốt" };
  if (score >= 4.5) return { id: "binh", label: "Bình thường" };
  if (score >= 3) return { id: "xau", label: "Xấu" };
  return { id: "rat-xau", label: "Rất xấu" };
}

// ------------------------------------------------------------------ tim ngay tot theo viec
export const ACTIVITIES = [
  { id: "cuoi", label: "Cưới hỏi", good: ["Thành", "Khai", "Định", "Mãn", "Bình"], bad: ["Phá", "Bế", "Nguy", "Trừ", "Kiến"], strict: true, sao: true },
  { id: "khaitruong", label: "Khai trương", good: ["Khai", "Mãn", "Thành", "Kiến", "Định"], bad: ["Phá", "Bế", "Thu", "Nguy", "Chấp"], strict: true, sao: true },
  { id: "dongtho", label: "Động thổ, xây nhà", good: ["Khai", "Thành", "Định", "Bình", "Chấp"], bad: ["Kiến", "Phá", "Bế", "Nguy"], strict: true, sao: true },
  { id: "nhaptrach", label: "Chuyển nhà", good: ["Thành", "Khai", "Định", "Mãn", "Bình"], bad: ["Phá", "Bế", "Nguy", "Chấp"], strict: true, sao: true },
  { id: "xuathanh", label: "Xuất hành, đi xa", good: ["Kiến", "Khai", "Thành", "Mãn"], bad: ["Phá", "Bế", "Nguy", "Chấp", "Thu"], strict: true },
  { id: "kyket", label: "Ký hợp đồng", good: ["Chấp", "Định", "Thành", "Khai", "Mãn"], bad: ["Phá", "Bế", "Nguy"], sao: true },
  { id: "muaxe", label: "Mua xe, tài sản", good: ["Thành", "Khai", "Mãn", "Định", "Thu"], bad: ["Phá", "Bế", "Nguy"], sao: true },
  { id: "nhaphoc", label: "Nhập học, thi cử", good: ["Thành", "Khai", "Định", "Kiến"], bad: ["Phá", "Bế"] },
  { id: "cattoc", label: "Cắt tóc, làm đẹp", good: ["Trừ", "Thành", "Khai", "Mãn"], bad: ["Phá", "Bế"] },
  { id: "chuabenh", label: "Khám chữa bệnh", good: ["Trừ", "Phá", "Khai"], bad: ["Mãn", "Bế"] },
];

/** Diem 1 ngay cho 1 viec (null = loai: ngay ky voi viec trong dai, hoac xung tuoi). */
export function activityScore(detail, act) {
  if (act.strict && detail.ky.length) return null;
  if (detail.personal?.clash) return null;
  let s = detail.score;
  if (act.good.includes(detail.truc.name)) s += 1.8;
  if (act.bad.includes(detail.truc.name)) s -= 3;
  if (act.sao && !detail.sao.good) s -= 1;
  if (act.strict && !detail.than.good) s -= 1;
  return Math.max(0, Math.min(10, Math.round(s * 10) / 10));
}

/**
 * Tim ngay tot cho viec `activity` trong `days` ngay ke tu `from` (Date). person nhu dayDetail.
 * Tra toi da `limit` ngay, xep theo diem giam dan: [{ detail, score }].
 */
export function findGoodDays(activity, { from = new Date(), days = 60, limit = 8, person = null } = {}) {
  const act = ACTIVITIES.find((a) => a.id === activity) || ACTIVITIES[0];
  const out = [];
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  for (let i = 0; i < Math.min(366, days); i += 1) {
    const dt = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const detail = dayDetail(dt, person);
    const score = activityScore(detail, act);
    if (score !== null && score >= 6) out.push({ detail, score });
  }
  return out.sort((a, b) => b.score - a.score || a.detail.jd - b.detail.jd).slice(0, limit);
}

/** Luoi lich 1 thang (thang duong m, 1..12): [{ y, m, d, lunarDay, lunarMonth, good, level }]. */
export function monthDays(y, m, person = null) {
  const n = new Date(y, m, 0).getDate();
  return Array.from({ length: n }, (_, i) => {
    const det = dayDetail({ y, m, d: i + 1 }, person);
    return { y, m, d: i + 1, lunarDay: det.lunar.day, lunarMonth: det.lunar.month, good: det.than.good, level: det.level.id, clash: Boolean(det.personal?.clash) };
  });
}
