// Rut gon bao cao vi pham CSP (dang cu "csp-report" va Reporting API "reports+json") thanh dong log an toan.

const MAX_REPORTS = 10;

/** Bo query / fragment (co the chua token), cat ngan, chi giu ky tu in duoc. */
export function cleanReportUrl(value) {
  const s = String(value ?? "").replace(/[^\x20-\x7e]/g, "").slice(0, 300);
  if (!s) return "";
  if (/^(inline|eval|wasm-eval|trusted-types-sink|trusted-types-policy|data|blob)$/i.test(s)) return s.toLowerCase();
  try {
    const u = new URL(s);
    if (u.protocol === "data:" || u.protocol === "blob:") return u.protocol.slice(0, -1);
    return `${u.origin}${u.pathname}`.slice(0, 160);
  } catch {
    return s.split(/[?#]/)[0].slice(0, 80);
  }
}

const field = (v, n = 60) => String(v ?? "").replace(/[^\x20-\x7e]/g, "").slice(0, n);

function one(raw) {
  if (!raw || typeof raw !== "object") return null;
  const directive = field(raw.effectiveDirective || raw["effective-directive"] || raw.violatedDirective || raw["violated-directive"], 40);
  if (!directive) return null;
  const blocked = cleanReportUrl(raw.blockedURL ?? raw["blocked-uri"]);
  const page = cleanReportUrl(raw.documentURL ?? raw["document-uri"]);
  const where = raw.sourceFile || raw["source-file"] ? ` @${cleanReportUrl(raw.sourceFile ?? raw["source-file"])}:${Number(raw.lineNumber ?? raw["line-number"]) || 0}` : "";
  const sample = field(raw.sample ?? raw["script-sample"], 40);
  const mode = field(raw.disposition, 12) || "enforce";
  return `${mode} ${directive} blocked=${blocked || "?"} page=${page || "?"}${where}${sample ? ` sample="${sample}"` : ""}`;
}

/**
 * @param {unknown} body JSON tu trinh duyet: { "csp-report": {...} } hoac [{ type: "csp-violation", body: {...} }]
 * @returns {string[]} toi da 10 dong log
 */
export function summarizeCspReports(body) {
  const items = Array.isArray(body)
    ? body.filter((r) => r && typeof r === "object" && /csp/i.test(String(r.type || ""))).map((r) => r.body)
    : [body && typeof body === "object" ? body["csp-report"] : null];
  return items.slice(0, MAX_REPORTS).map(one).filter(Boolean);
}
