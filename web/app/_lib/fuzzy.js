// Tim kiem mo (fuzzy) tieng Viet khong dau cho Command Palette.
//   foldMap("Rạp phim") -> { text: "rap phim", map: [chi so ky tu goc ...] } (de to <mark> dung vi tri tren chuoi goc)
//   fuzzyMatch(cmd, query) -> { score, title: [[from,to]...], subtitle: [...] } | null
// Thu tu uu tien: tieu de bat dau bang query > moi tu khop dau tu > khop chuoi con > khop trong tu khoa / mo ta
//   > khop rai rac (subsequence: "rph" -> "Rạp phim") > sai 1 ky tu (typo: "rpa phim").

const COMBINING = /[\u0300-\u036f]/g;

/** Bo dau + chu thuong, giu ban do chi so -> vi tri trong chuoi goc. */
export function foldMap(input) {
  const src = String(input ?? "");
  let text = "";
  const map = [];
  for (let i = 0; i < src.length; i++) {
    const f = src[i].normalize("NFD").replace(COMBINING, "").replace(/[đĐ]/g, "d").toLowerCase();
    for (let k = 0; k < f.length; k++) { text += f[k]; map.push(i); }
  }
  return { text, map };
}

export const fold = (s) => foldMap(s).text;

/** Khoang [from, to) tren chuoi da bo dau -> khoang tren chuoi goc. */
function toOriginal(map, from, to) {
  return [map[from], map[to - 1] + 1];
}

function mergeRanges(ranges) {
  const sorted = ranges.slice().sort((a, b) => a[0] - b[0]);
  const out = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else out.push([r[0], r[1]]);
  }
  return out;
}

const isBoundary = (text, i) => i === 0 || /[\s\-·/(:“"'.,]/.test(text[i - 1]);

const isEnd = (text, i) => i >= text.length || /[\s\-·/):”"'.,]/.test(text[i]);

/** Tim tu trong chuoi: uu tien ca tu ("gia" -> "Giá") > dau tu ("gia" -> "Giao") > giua tu. */
function findWord(text, w) {
  let start = null;
  let any = null;
  let i = text.indexOf(w);
  while (i !== -1) {
    const b = isBoundary(text, i);
    if (b && isEnd(text, i + w.length)) return { at: i, boundary: true, whole: true };
    if (b && !start) start = { at: i, boundary: true };
    if (!any) any = { at: i, boundary: false };
    i = text.indexOf(w, i + 1);
  }
  return start || any;
}

/** Khop rai rac: moi ky tu cua q xuat hien theo thu tu; tra ve vi tri hoac null neu qua thua. */
function subsequence(text, q) {
  const walk = (preferBoundary) => {
    const pos = [];
    let i = 0;
    for (let j = 0; j < q.length; j++) {
      let at = text.indexOf(q[j], i);
      if (at === -1) return null;
      if (preferBoundary && !isBoundary(text, at) && !(pos.length && at === pos[pos.length - 1] + 1)) {
        // uu tien dau tu tiep theo ("rph" -> Rạp PHim) neu van con khop duoc phan con lai
        for (let k = text.indexOf(q[j], at + 1); k !== -1; k = text.indexOf(q[j], k + 1)) {
          if (isBoundary(text, k)) { at = k; break; }
        }
      }
      pos.push(at);
      i = at + 1;
    }
    return pos;
  };
  const pos = walk(true) || walk(false);
  if (!pos) return null;
  const span = pos[pos.length - 1] - pos[0] + 1;
  if (span > q.length * 3 + 2) return null; // qua rai rac -> nhieu
  return { pos, span };
}

/** Khoang cach chinh sua <= 1 (them / bot / thay / dao 2 ky tu ke nhau). */
function withinOneEdit(a, b) {
  if (a === b) return true;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  while (i < la && i < lb && a[i] === b[i]) i++;
  if (la === lb) {
    if (a.slice(i + 1) === b.slice(i + 1)) return true; // thay 1 ky tu
    return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2); // dao
  }
  return la > lb ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

function typoMatch(text, words) {
  const tokens = [];
  const re = /[a-z0-9]+/g;
  let m;
  while ((m = re.exec(text))) tokens.push({ t: m[0], at: m.index });
  const ranges = [];
  for (const w of words) {
    const hit = tokens.find(({ t }) => t.startsWith(w) || (w.length >= 3 && withinOneEdit(t.slice(0, Math.max(w.length, Math.min(t.length, w.length + 1))), w)) || (w.length >= 4 && withinOneEdit(t, w)));
    if (!hit) return null;
    ranges.push([hit.at, hit.at + Math.min(hit.t.length, w.length + 1)]);
  }
  return ranges;
}

/**
 * Cham diem 1 lenh voi truy van. cmd: { title, subtitle?, keywords?, group? }.
 * Tra ve null neu khong khop; diem cang cao cang len dau.
 */
export function fuzzyMatch(cmd, query) {
  const q = fold(query).trim().replace(/\s+/g, " ");
  if (!q) return { score: 1, title: [], subtitle: [] };
  const words = q.split(" ");
  const T = foldMap(cmd.title);
  const S = foldMap(cmd.subtitle || "");
  const extra = fold(`${cmd.keywords || ""} ${cmd.group || ""}`);

  // 1) Moi tu co trong tieu de
  const hits = words.map((w) => findWord(T.text, w));
  if (hits.every(Boolean)) {
    const boundary = hits.filter((h) => h.boundary).length;
    let score = 60 + boundary * 6 - Math.min(hits[0].at, 20) * 0.3;
    const whole = hits.filter((h) => h.whole).length;
    score += whole * 2;
    if (T.text.startsWith(q)) score += 30;
    else if (T.text.includes(q)) score += 12;
    const contiguous = words.length > 1 ? findWord(T.text, q) : null; // ca cum khop lien -> to 1 khoi
    const ranges = contiguous ? [toOriginal(T.map, contiguous.at, contiguous.at + q.length)]
      : hits.map((h, k) => toOriginal(T.map, h.at, h.at + words[k].length));
    return { score, title: mergeRanges(ranges), subtitle: [] };
  }

  // 2) Moi tu co trong tieu de / mo ta / tu khoa (to sang phan khop trong tieu de + mo ta)
  const hay = `${T.text} ${S.text} ${extra}`;
  if (words.every((w) => hay.includes(w))) {
    const tr = [], sr = [];
    for (const w of words) {
      const t = findWord(T.text, w);
      if (t) { tr.push(toOriginal(T.map, t.at, t.at + w.length)); continue; }
      const s = findWord(S.text, w);
      if (s) sr.push(toOriginal(S.map, s.at, s.at + w.length));
    }
    return { score: 40 + tr.length * 4 + sr.length * 2, title: mergeRanges(tr), subtitle: mergeRanges(sr) };
  }

  // 3) Khop rai rac tren tieu de (vd "rph" -> "Rạp phim", "mtinh" -> "Máy tính")
  const compact = q.replace(/ /g, "");
  if (compact.length >= 2) {
    const sub = subsequence(T.text, compact);
    if (sub) {
      return { score: 20 + (compact.length / sub.span) * 10, title: mergeRanges(sub.pos.map((p) => toOriginal(T.map, p, p + 1))), subtitle: [] };
    }
  }

  // 4) Sai chinh ta nhe (1 ky tu moi tu) tren tieu de -> goi y
  if (compact.length >= 3) {
    const tr = typoMatch(T.text, words);
    if (tr) return { score: 10, title: mergeRanges(tr.map(([a, b]) => toOriginal(T.map, a, b))), subtitle: [], typo: true };
  }
  return null;
}
