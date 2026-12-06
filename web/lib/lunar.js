// Am lich Viet Nam (mui gio +7) theo thuat toan cua Ho Ngoc Duc + Can Chi, nap am, gio hoang dao.
// Ham thuan, khong phu thuoc trinh duyet -> dung duoc o client, server va test.
const TZ = 7;
const PI = Math.PI;

export const CAN = ["Giáp", "Ất", "Bính", "Đinh", "Mậu", "Kỷ", "Canh", "Tân", "Nhâm", "Quý"];
export const CHI = ["Tý", "Sửu", "Dần", "Mão", "Thìn", "Tỵ", "Ngọ", "Mùi", "Thân", "Dậu", "Tuất", "Hợi"];
export const CON_GIAP = ["Chuột", "Trâu", "Hổ", "Mèo", "Rồng", "Rắn", "Ngựa", "Dê", "Khỉ", "Gà", "Chó", "Lợn"];
/** Khung gio cua tung Chi (gio Ty 23h-1h...). */
export const CHI_HOURS = ["23h–1h", "1h–3h", "3h–5h", "5h–7h", "7h–9h", "9h–11h", "11h–13h", "13h–15h", "15h–17h", "17h–19h", "19h–21h", "21h–23h"];

export function jdFromDate(dd, mm, yy) {
  const a = Math.floor((14 - mm) / 12);
  const y = yy + 4800 - a;
  const m = mm + 12 * a - 3;
  let jd = dd + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
  if (jd < 2299161) jd = dd + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - 32083;
  return jd;
}

function newMoon(k) {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  const dr = PI / 180;
  let jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
  jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  let C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
  C1 = C1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr);
  C1 -= 0.0004 * Math.sin(dr * 3 * Mpr);
  C1 = C1 + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr));
  C1 = C1 - 0.0074 * Math.sin(dr * (M - Mpr)) + 0.0004 * Math.sin(dr * (2 * F + M));
  C1 = C1 - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
  C1 = C1 + 0.001 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
  const deltat = T < -11
    ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3
    : -0.000278 + 0.000265 * T + 0.000262 * T2;
  return jd1 + C1 - deltat;
}

const newMoonDay = (k) => Math.floor(newMoon(k) + 0.5 + TZ / 24);

function sunLongitude(jdn) {
  const T = (jdn - 2451545.0) / 36525;
  const T2 = T * T;
  const dr = PI / 180;
  const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  let DL = (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
  DL += (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.00029 * Math.sin(dr * 3 * M);
  let L = (L0 + DL) * dr;
  L -= PI * 2 * Math.floor(L / (PI * 2));
  return L;
}

// 24 tiet khi, moi tiet 15 do kinh do mat troi, bat dau tu Xuan phan (0 do)
export const TIET_KHI = [
  "Xuân phân", "Thanh minh", "Cốc vũ", "Lập hạ", "Tiểu mãn", "Mang chủng", "Hạ chí", "Tiểu thử", "Đại thử", "Lập thu",
  "Xử thử", "Bạch lộ", "Thu phân", "Hàn lộ", "Sương giáng", "Lập đông", "Tiểu tuyết", "Đại tuyết", "Đông chí", "Tiểu hàn",
  "Đại hàn", "Lập xuân", "Vũ thủy", "Kinh trập",
];

/** Kinh do mat troi (do, 0..360) luc 12h trua gio VN cua ngay so jd. */
export const sunLongitudeDeg = (jd) => (sunLongitude(jd - TZ / 24) * 180) / PI;
/** Tiet khi cua ngay so jd: { index, name }. */
export function solarTerm(jd) {
  const index = Math.floor(sunLongitudeDeg(jd) / 15) % 24;
  return { index, name: TIET_KHI[index] };
}
/** Chi cua thang theo tiet khi (Lap xuan 315 do -> thang Dan = 2): dung cho 12 Truc. */
export const solarMonthChi = (jd) => (2 + Math.floor((((sunLongitudeDeg(jd) - 315) % 360) + 360) % 360 / 30)) % 12;

const sunSector = (dayNumber) => Math.floor((sunLongitude(dayNumber - 0.5 - TZ / 24) / PI) * 6);

function lunarMonth11(yy) {
  const off = jdFromDate(31, 12, yy) - 2415021;
  const k = Math.floor(off / 29.530588853);
  const nm = newMoonDay(k);
  return sunSector(nm) >= 9 ? newMoonDay(k - 1) : nm;
}

function leapMonthOffset(a11) {
  const k = Math.floor((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let last;
  let i = 1;
  let arc = sunSector(newMoonDay(k + i));
  do {
    last = arc;
    i += 1;
    arc = sunSector(newMoonDay(k + i));
  } while (arc !== last && i < 14);
  return i - 1;
}

/** Duong lich -> am lich. Tra { day, month, year, leap, jd }. */
export function solarToLunar(dd, mm, yy) {
  const jd = jdFromDate(dd, mm, yy);
  const k = Math.floor((jd - 2415021.076998695) / 29.530588853);
  let monthStart = newMoonDay(k + 1);
  if (monthStart > jd) monthStart = newMoonDay(k);
  let a11 = lunarMonth11(yy);
  let b11 = a11;
  let year;
  if (a11 >= monthStart) {
    year = yy;
    a11 = lunarMonth11(yy - 1);
  } else {
    year = yy + 1;
    b11 = lunarMonth11(yy + 1);
  }
  const day = jd - monthStart + 1;
  const diff = Math.floor((monthStart - a11) / 29);
  let leap = false;
  let month = diff + 11;
  if (b11 - a11 > 365) {
    const leapDiff = leapMonthOffset(a11);
    if (diff >= leapDiff) {
      month = diff + 10;
      if (diff === leapDiff) leap = true;
    }
  }
  if (month > 12) month -= 12;
  if (month >= 11 && diff < 4) year -= 1;
  return { day, month, year, leap, jd };
}

/** Chi so trong vong 60 Giap Ty cua nam am lich (1984 = Giap Ty = 0). */
export const yearCycle = (lunarYear) => (((lunarYear - 4) % 60) + 60) % 60;
export const yearCanChi = (y) => `${CAN[(((y + 6) % 10) + 10) % 10]} ${CHI[(((y + 8) % 12) + 12) % 12]}`;
export const yearChiIndex = (y) => (((y + 8) % 12) + 12) % 12;
export const monthCanChi = (month, lunarYear) => `${CAN[(lunarYear * 12 + month + 3) % 10]} ${CHI[(month + 1) % 12]}`;
export const dayCanChi = (jd) => `${CAN[(jd + 9) % 10]} ${CHI[(jd + 1) % 12]}`;
export const dayChiIndex = (jd) => (jd + 1) % 12;

// 30 nap am, moi cap 2 nam trong vong 60 Giap Ty
const NAP_AM = [
  "Hải Trung Kim", "Lư Trung Hỏa", "Đại Lâm Mộc", "Lộ Bàng Thổ", "Kiếm Phong Kim", "Sơn Đầu Hỏa",
  "Giản Hạ Thủy", "Thành Đầu Thổ", "Bạch Lạp Kim", "Dương Liễu Mộc", "Tuyền Trung Thủy", "Ốc Thượng Thổ",
  "Tích Lịch Hỏa", "Tùng Bách Mộc", "Trường Lưu Thủy", "Sa Trung Kim", "Sơn Hạ Hỏa", "Bình Địa Mộc",
  "Bích Thượng Thổ", "Kim Bạch Kim", "Phú Đăng Hỏa", "Thiên Hà Thủy", "Đại Trạch Thổ", "Thoa Xuyến Kim",
  "Tang Đố Mộc", "Đại Khê Thủy", "Sa Trung Thổ", "Thiên Thượng Hỏa", "Thạch Lựu Mộc", "Đại Hải Thủy",
];
const NAP_AM_MEANING = {
  "Hải Trung Kim": "vàng trong biển", "Lư Trung Hỏa": "lửa trong lò", "Đại Lâm Mộc": "gỗ rừng già", "Lộ Bàng Thổ": "đất ven đường",
  "Kiếm Phong Kim": "vàng mũi kiếm", "Sơn Đầu Hỏa": "lửa đỉnh núi", "Giản Hạ Thủy": "nước khe suối", "Thành Đầu Thổ": "đất tường thành",
  "Bạch Lạp Kim": "vàng chân đèn", "Dương Liễu Mộc": "gỗ cây liễu", "Tuyền Trung Thủy": "nước giữa dòng suối", "Ốc Thượng Thổ": "đất mái nhà",
  "Tích Lịch Hỏa": "lửa sấm sét", "Tùng Bách Mộc": "gỗ tùng bách", "Trường Lưu Thủy": "nước chảy dài", "Sa Trung Kim": "vàng trong cát",
  "Sơn Hạ Hỏa": "lửa chân núi", "Bình Địa Mộc": "gỗ đồng bằng", "Bích Thượng Thổ": "đất trên vách", "Kim Bạch Kim": "vàng pha bạch kim",
  "Phú Đăng Hỏa": "lửa ngọn đèn", "Thiên Hà Thủy": "nước trên trời", "Đại Trạch Thổ": "đất đầm lớn", "Thoa Xuyến Kim": "vàng trang sức",
  "Tang Đố Mộc": "gỗ cây dâu", "Đại Khê Thủy": "nước khe lớn", "Sa Trung Thổ": "đất pha cát", "Thiên Thượng Hỏa": "lửa trên trời",
  "Thạch Lựu Mộc": "gỗ cây lựu", "Đại Hải Thủy": "nước biển lớn",
};
export const ELEMENTS = ["Kim", "Mộc", "Thủy", "Hỏa", "Thổ"];

/** Nap am cua 1 vi tri trong vong 60: { name, meaning, element }. */
export function napAm(cycleIndex) {
  const name = NAP_AM[Math.floor((((cycleIndex % 60) + 60) % 60) / 2)];
  return { name, meaning: NAP_AM_MEANING[name], element: name.split(" ").at(-1) };
}
/** Chi so 60 Giap Ty cua 1 ngay (theo so ngay Julius). */
export const dayCycle = (jd) => (((jd + 49) % 60) + 60) % 60;

// Gio hoang dao theo Chi cua ngay (chuoi 12 ky tu Ty..Hoi, 1 = hoang dao)
const GIO_HD = ["110100101100", "001101001011", "110011010010", "101100110100", "001011001101", "010010110011"];
/** Danh sach gio hoang dao cua ngay: [{ chi, hours }]. */
export function luckyHours(jd) {
  const pattern = GIO_HD[dayChiIndex(jd) % 6];
  return CHI.map((chi, i) => ({ chi, hours: CHI_HOURS[i] })).filter((_, i) => pattern[i] === "1");
}

/** Toan bo thong tin am lich cua 1 ngay duong lich (Date). */
export function lunarInfo(date = new Date()) {
  const dd = date.getDate();
  const mm = date.getMonth() + 1;
  const yy = date.getFullYear();
  const l = solarToLunar(dd, mm, yy);
  return {
    solar: { day: dd, month: mm, year: yy },
    lunar: { day: l.day, month: l.month, year: l.year, leap: l.leap },
    jd: l.jd,
    yearName: yearCanChi(l.year),
    monthName: monthCanChi(l.month, l.year),
    dayName: dayCanChi(l.jd),
    dayNapAm: napAm(dayCycle(l.jd)),
    luckyHours: luckyHours(l.jd),
  };
}
