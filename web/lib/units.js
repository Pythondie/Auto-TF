// Doi don vi (ham thuan, chay tren trinh duyet): do dai, khoi luong (ca luong / chi vang), dien tich (sao, mau
// Bac Bo / Nam Bo), the tich, nhiet do, toc do, du lieu, thoi gian, ap suat, nang luong.
// Moi don vi: [id, ten, he so ra don vi goc] - rieng nhiet do dung ham.

export const UNIT_GROUPS = {
  length: {
    label: "Độ dài",
    units: [["mm", "Milimét", 0.001], ["cm", "Xentimét", 0.01], ["m", "Mét", 1], ["km", "Kilômét", 1000], ["in", "Inch", 0.0254], ["ft", "Foot", 0.3048], ["yd", "Yard", 0.9144], ["mi", "Dặm (mile)", 1609.344], ["nmi", "Hải lý", 1852], ["thuoc", "Thước (VN, 40 cm)", 0.4], ["tac", "Tấc", 0.1]],
  },
  mass: {
    label: "Khối lượng",
    units: [["mg", "Miligam", 1e-6], ["g", "Gam", 0.001], ["kg", "Kilôgam", 1], ["yen", "Yến", 10], ["ta", "Tạ", 100], ["t", "Tấn", 1000], ["lb", "Pound", 0.45359237], ["oz", "Ounce", 0.028349523125], ["ozt", "Ounce troy (vàng)", 0.0311034768], ["luong", "Lượng / cây vàng", 0.0375], ["chi", "Chỉ vàng", 0.00375], ["phan", "Phân vàng", 0.000375], ["ct", "Carat", 0.0002]],
  },
  area: {
    label: "Diện tích",
    units: [["cm2", "cm²", 1e-4], ["m2", "m²", 1], ["ha", "Héc-ta", 10_000], ["km2", "km²", 1e6], ["saobb", "Sào Bắc Bộ (360 m²)", 360], ["saotb", "Sào Trung Bộ (500 m²)", 500], ["maubb", "Mẫu Bắc Bộ (3.600 m²)", 3600], ["maunb", "Mẫu Nam Bộ / công (1.000 m²)", 1000], ["ac", "Mẫu Anh (acre)", 4046.8564224], ["ft2", "ft²", 0.09290304]],
  },
  volume: {
    label: "Thể tích",
    units: [["ml", "Mililít", 0.001], ["l", "Lít", 1], ["m3", "m³", 1000], ["cup", "Cốc (US)", 0.2365882365], ["galus", "Gallon (US)", 3.785411784], ["galuk", "Gallon (UK)", 4.54609], ["floz", "Fl oz (US)", 0.0295735295625], ["tsp", "Thìa cà phê", 0.00492892159375], ["tbsp", "Thìa canh", 0.01478676478125]],
  },
  temp: {
    label: "Nhiệt độ",
    units: [["c", "°C"], ["f", "°F"], ["k", "Kelvin"]],
  },
  speed: {
    label: "Tốc độ",
    units: [["ms", "m/s", 1], ["kmh", "km/h", 1 / 3.6], ["mph", "mph", 0.44704], ["kn", "Hải lý/giờ (knot)", 1852 / 3600], ["mach", "Mach", 340.3]],
  },
  data: {
    label: "Dữ liệu",
    units: [["b", "Bit", 0.125], ["B", "Byte", 1], ["KB", "KB (1000)", 1e3], ["MB", "MB", 1e6], ["GB", "GB", 1e9], ["TB", "TB", 1e12], ["KiB", "KiB (1024)", 1024], ["MiB", "MiB", 1024 ** 2], ["GiB", "GiB", 1024 ** 3], ["TiB", "TiB", 1024 ** 4]],
  },
  time: {
    label: "Thời gian",
    units: [["ms", "Mili giây", 0.001], ["s", "Giây", 1], ["min", "Phút", 60], ["h", "Giờ", 3600], ["d", "Ngày", 86400], ["w", "Tuần", 604800], ["mo", "Tháng (30,44 ngày)", 2629746], ["y", "Năm (365,24 ngày)", 31556952]],
  },
  pressure: {
    label: "Áp suất",
    units: [["pa", "Pascal", 1], ["kpa", "kPa", 1000], ["bar", "Bar", 1e5], ["atm", "Atm", 101325], ["psi", "PSI", 6894.757293168], ["mmhg", "mmHg", 133.322387415]],
  },
  energy: {
    label: "Năng lượng",
    units: [["j", "Jun", 1], ["kj", "kJ", 1000], ["cal", "Calo", 4.184], ["kcal", "kcal (Calo thực phẩm)", 4184], ["wh", "Wh", 3600], ["kwh", "kWh (số điện)", 3.6e6]],
  },
};

const toKelvin = { c: (v) => v + 273.15, f: (v) => ((v - 32) * 5) / 9 + 273.15, k: (v) => v };
const fromKelvin = { c: (v) => v - 273.15, f: (v) => ((v - 273.15) * 9) / 5 + 32, k: (v) => v };

/** Doi value tu don vi `from` sang `to` trong nhom `group`. NaN neu khong hop le. */
export function convert(group, value, from, to) {
  const v = Number(value);
  if (!Number.isFinite(v)) return NaN;
  if (group === "temp") return toKelvin[from] && fromKelvin[to] ? fromKelvin[to](toKelvin[from](v)) : NaN;
  const units = UNIT_GROUPS[group]?.units || [];
  const a = units.find((u) => u[0] === from);
  const b = units.find((u) => u[0] === to);
  return a && b ? (v * a[2]) / b[2] : NaN;
}

/** Hien so de doc: toi da `digits` chu so co nghia, dau phay thap phan kieu Viet. */
export function formatNumber(n, digits = 8) {
  if (!Number.isFinite(n)) return "–";
  if (n === 0) return "0";
  const abs = Math.abs(n);
  if (abs >= 1e15 || abs < 1e-6) return Number(n.toPrecision(5)).toExponential().replace(".", ",").replace("e+", "e");
  return Number(n.toPrecision(digits)).toLocaleString("vi-VN", { maximumFractionDigits: 10 });
}
