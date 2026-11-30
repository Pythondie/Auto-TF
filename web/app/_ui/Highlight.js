// To sang phan khop tim kiem bang <mark> (ranges: [[from, to), ...] tren chuoi goc, da sap xep, khong chong lan).
export default function Highlight({ text, ranges }) {
  const str = String(text ?? "");
  if (!ranges?.length) return str;
  const out = [];
  let at = 0;
  ranges.forEach(([from, to], i) => {
    if (from > at) out.push(str.slice(at, from));
    out.push(<mark key={i} className="ui-mark">{str.slice(from, to)}</mark>);
    at = to;
  });
  if (at < str.length) out.push(str.slice(at));
  return out;
}
