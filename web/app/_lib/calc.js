// Engine may tinh (Pratt parser) - KHONG dung eval / new Function (CSP chan, va khong an toan).
//
//   DEC: so thuc. + - × ÷ ^ (luy thua), x% (phan tram), n! (giai thua), ( ),
//        ham sqrt √ sin cos tan asin acos atan ln log abs round floor ceil, hang so π pi e, ans.
//        Luong giac tinh theo do (deg) hoac radian.
//   HEX / BIN: so nguyen BigInt. + - × ÷ (chia lay nguyen) mod, AND OR XOR NOT << >>, ( ).

export const BASES = { DEC: 10, HEX: 16, BIN: 2 };

const FUNCS = {
  sqrt: Math.sqrt, "√": Math.sqrt, abs: Math.abs, ln: Math.log, log: Math.log10,
  round: Math.round, floor: Math.floor, ceil: Math.ceil, exp: Math.exp, cbrt: Math.cbrt,
};
const TRIG = { sin: Math.sin, cos: Math.cos, tan: Math.tan };
const ATRIG = { asin: Math.asin, acos: Math.acos, atan: Math.atan };

export class CalcError extends Error {}

function tokenize(src, mode) {
  const s = src
    .replace(/[×✕*]/g, "*")
    .replace(/[÷:]/g, "/")
    .replace(/−/g, "-")
    .replace(/,/g, ".");
  const tokens = [];
  let i = 0;
  const digit = mode === "HEX" ? /[0-9a-f]/i : mode === "BIN" ? /[01]/ : /[0-9.]/;

  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i += 1; continue; }

    // Tu khoa / ham / hang so (DEC) va toan tu chu (HEX/BIN)
    const word = /^[a-zA-Zπ√]+/.exec(s.slice(i))?.[0];
    if (word) {
      const w = word.toLowerCase();
      const programmer = mode !== "DEC";
      if (programmer && ["and", "or", "xor", "not", "mod"].includes(w)) {
        tokens.push({ t: "op", v: w });
        i += word.length;
        continue;
      }
      if (programmer && /^[0-9a-f]+$/i.test(word) && mode === "HEX") {
        // chu cai A-F la chu so hex: de nhanh "so" ben duoi xu ly
      } else if (!programmer) {
        if (w === "pi" || w === "π") { tokens.push({ t: "num", v: Math.PI }); i += word.length; continue; }
        if (w === "e") { tokens.push({ t: "num", v: Math.E }); i += 1; continue; }
        if (w === "ans") { tokens.push({ t: "ans" }); i += 3; continue; }
        if (w === "mod") { tokens.push({ t: "op", v: "mod" }); i += 3; continue; }
        if (FUNCS[w] || TRIG[w] || ATRIG[w]) { tokens.push({ t: "fn", v: w }); i += word.length; continue; }
        if (w.startsWith("√")) { tokens.push({ t: "fn", v: "√" }); i += 1; continue; }
        throw new CalcError(`Không hiểu "${word}"`);
      } else {
        if (w === "ans") { tokens.push({ t: "ans" }); i += 3; continue; }
        throw new CalcError(`Không hiểu "${word}" ở chế độ ${mode}`);
      }
    }

    if (digit.test(c) || (mode === "DEC" && c === "." )) {
      let j = i;
      while (j < s.length && digit.test(s[j])) j += 1;
      const raw = s.slice(i, j);
      if (mode === "DEC") {
        if ((raw.match(/\./g) || []).length > 1) throw new CalcError("Số không hợp lệ");
        tokens.push({ t: "num", v: Number(raw) });
      } else {
        tokens.push({ t: "num", v: BigInt(mode === "HEX" ? `0x${raw}` : `0b${raw}`) });
      }
      i = j;
      continue;
    }
    if (mode !== "DEC" && /[2-9]/.test(c) && mode === "BIN") throw new CalcError("Chế độ BIN chỉ nhận 0 và 1");

    const two = s.slice(i, i + 2);
    if (two === "<<" || two === ">>" || two === "**") {
      tokens.push({ t: "op", v: two === "**" ? "^" : two });
      i += 2;
      continue;
    }
    if ("+-*/^%!()&|~".includes(c)) {
      const map = { "&": "and", "|": "or", "~": "not" };
      tokens.push(c === "(" || c === ")" ? { t: c } : { t: "op", v: map[c] || c });
      i += 1;
      continue;
    }
    throw new CalcError(`Ký tự không hợp lệ "${c}"`);
  }
  return tokens;
}

const BINARY = {
  DEC: { "+": 10, "-": 10, "*": 20, "/": 20, mod: 20, "^": 40 },
  INT: { or: 2, xor: 3, and: 4, "<<": 6, ">>": 6, "+": 10, "-": 10, "*": 20, "/": 20, mod: 20, "%": 20 },
};
const RIGHT_ASSOC = new Set(["^"]);

function factorial(n) {
  if (!Number.isInteger(n) || n < 0) throw new CalcError("Giai thừa chỉ cho số nguyên ≥ 0");
  if (n > 170) return Infinity;
  let r = 1;
  for (let k = 2; k <= n; k += 1) r *= k;
  return r;
}

/**
 * @param {string} expr
 * @param {{ mode?: "DEC"|"HEX"|"BIN", angle?: "deg"|"rad", ans?: number|bigint }} opts
 * @returns {number|bigint}
 */
export function evaluate(expr, { mode = "DEC", angle = "deg", ans } = {}) {
  const tokens = tokenize(expr, mode);
  if (tokens.length === 0) throw new CalcError("Chưa nhập biểu thức");
  const int = mode !== "DEC";
  const table = int ? BINARY.INT : BINARY.DEC;
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];

  function prefix() {
    const tok = next();
    if (!tok) throw new CalcError("Biểu thức chưa hoàn chỉnh");
    if (tok.t === "num") return tok.v;
    if (tok.t === "ans") {
      if (ans === undefined || ans === null) throw new CalcError("Chưa có kết quả trước (ans)");
      return int ? BigInt(typeof ans === "bigint" ? ans : Math.trunc(Number(ans))) : Number(ans);
    }
    if (tok.t === "(") {
      const v = expression(0);
      if (peek()?.t !== ")") throw new CalcError("Thiếu dấu )");
      next();
      return v;
    }
    if (tok.t === "op" && tok.v === "-") return -expression(30);
    if (tok.t === "op" && tok.v === "+") return expression(30);
    if (tok.t === "op" && tok.v === "not") {
      if (!int) throw new CalcError("NOT chỉ dùng ở HEX/BIN");
      return ~expression(30);
    }
    if (tok.t === "fn") {
      // cho phep "sqrt 9" hoac "sqrt(9)"
      const arg = expression(30);
      const f = tok.v;
      if (TRIG[f]) return TRIG[f](angle === "deg" ? (arg * Math.PI) / 180 : arg);
      if (ATRIG[f]) {
        const r = ATRIG[f](arg);
        return angle === "deg" ? (r * 180) / Math.PI : r;
      }
      return FUNCS[f](arg);
    }
    throw new CalcError("Biểu thức không hợp lệ");
  }

  function postfix(left) {
    let v = left;
    for (;;) {
      const tok = peek();
      if (tok?.t === "op" && tok.v === "!" && !int) { next(); v = factorial(v); continue; }
      if (tok?.t === "op" && tok.v === "%" && !int) { next(); v /= 100; continue; }
      // Nhan ngam: 2(3+4), 2π, (1+2)(3+4)
      if (tok && (tok.t === "(" || tok.t === "fn" || (tok.t === "num" && !int) || tok.t === "ans")) {
        v = binary("*", v, expression(20 + 1));
        continue;
      }
      return v;
    }
  }

  function binary(op, a, b) {
    if (int) {
      switch (op) {
        case "+": return a + b;
        case "-": return a - b;
        case "*": return a * b;
        case "/": if (b === 0n) throw new CalcError("Không thể chia cho 0"); return a / b;
        case "%": case "mod": if (b === 0n) throw new CalcError("Không thể chia cho 0"); return a % b;
        case "and": return a & b;
        case "or": return a | b;
        case "xor": return a ^ b;
        case "<<": if (b > 4096n) throw new CalcError("Dịch bit quá lớn"); return a << b;
        case ">>": return a >> b;
        default: throw new CalcError(`Toán tử ${op} không hợp lệ`);
      }
    }
    switch (op) {
      case "+": return a + b;
      case "-": return a - b;
      case "*": return a * b;
      case "/": if (b === 0) throw new CalcError("Không thể chia cho 0"); return a / b;
      case "mod": return a % b;
      case "^": return a ** b;
      default: throw new CalcError(`Toán tử ${op} không hợp lệ`);
    }
  }

  function expression(minPrec) {
    let left = postfix(prefix());
    for (;;) {
      const tok = peek();
      if (!tok || tok.t !== "op") break;
      const prec = table[tok.v];
      if (prec === undefined || prec < minPrec) break;
      next();
      const right = expression(RIGHT_ASSOC.has(tok.v) ? prec : prec + 1);
      left = postfix(binary(tok.v, left, right));
    }
    return left;
  }

  const value = expression(0);
  if (pos < tokens.length) throw new CalcError(peek()?.t === ")" ? "Thừa dấu )" : "Biểu thức không hợp lệ");
  if (!int && !Number.isFinite(value)) throw new CalcError(Number.isNaN(value) ? "Không xác định" : "Kết quả quá lớn");
  return value;
}

/** Hien thi so thuc gon (12 chu so co nghia). */
export function formatDec(v) {
  if (typeof v === "bigint") return v.toString(10);
  if (Object.is(v, -0)) return "0";
  const abs = Math.abs(v);
  if (abs !== 0 && (abs >= 1e15 || abs < 1e-9)) return v.toExponential(10).replace(/\.?0+e/, "e");
  return String(Number(v.toPrecision(12)));
}

/** Gia tri -> chuoi theo he co so. So thuc khong nguyen -> null o HEX/BIN. */
export function formatIn(v, mode) {
  if (mode === "DEC") return formatDec(v);
  let n;
  if (typeof v === "bigint") n = v;
  else if (Number.isInteger(v) && Math.abs(v) <= Number.MAX_SAFE_INTEGER) n = BigInt(v);
  else return null;
  const neg = n < 0n;
  const s = (neg ? -n : n).toString(BASES[mode]).toUpperCase();
  const grouped = mode === "BIN" ? s.replace(/\B(?=(\d{4})+(?!\d))/g, " ") : s.replace(/\B(?=([0-9A-F]{4})+(?![0-9A-F]))/g, " ");
  return (neg ? "-" : "") + grouped;
}

/** Doi gia tri sang dang dung de NHAP lai o he co so moi (khong co khoang trang). */
export function toInput(v, mode) {
  const s = formatIn(v, mode);
  return s === null ? null : s.replace(/\s/g, "");
}
