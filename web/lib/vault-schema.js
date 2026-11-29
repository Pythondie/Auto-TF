// Luat du lieu dung chung client + server cho kho "Toc vinhuni" (Turso + localStorage).
// File thuan (khong secret, khong import server) -> client dung de kiem tra JSON nhap vao,
// server dung de kiem tra MOI ban ghi truoc khi ghi Turso.

export const TABLES = {
  media_items: { limit: 1000, kinds: ["channel", "movie", "short"] },
  browser_bookmarks: { limit: 500 },
  tool_history: { limit: 500, tools: ["calc", "osint"] },
};
export const TABLE_NAMES = Object.keys(TABLES);
export const MAX_OPS = 200;

const ID_RE = /^[A-Za-z0-9_-]{6,64}$/;

export class VaultError extends Error {}

function str(v, max, name, { required = true } = {}) {
  if (v === undefined || v === null || v === "") {
    if (required) throw new VaultError(`Thiếu ${name}`);
    return "";
  }
  if (typeof v !== "string") throw new VaultError(`${name} phải là chuỗi`);
  const s = v.trim();
  if (s.length > max) throw new VaultError(`${name} dài quá ${max} ký tự`);
  return s;
}

function httpUrl(v, name = "url") {
  const s = str(v, 2048, name);
  let u;
  try {
    u = new URL(s);
  } catch {
    throw new VaultError(`${name} không hợp lệ`);
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new VaultError(`${name} chỉ nhận http / https`);
  if (u.username || u.password) throw new VaultError(`${name} không được chứa tài khoản`);
  return u.href;
}

function time(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 1_500_000_000_000 || n > 4_000_000_000_000) return Date.now();
  return Math.trunc(n);
}

function meta(v, maxBytes) {
  if (v === undefined || v === null) return {};
  if (typeof v !== "object" || Array.isArray(v)) throw new VaultError("meta phải là object");
  const json = JSON.stringify(v);
  if (json.length > maxBytes) throw new VaultError(`meta lớn quá ${maxBytes} byte`);
  return JSON.parse(json);
}

/** Chuan hoa + kiem tra 1 ban ghi. Nem VaultError neu sai. */
export function cleanItem(table, raw) {
  if (!raw || typeof raw !== "object") throw new VaultError("Bản ghi không hợp lệ");
  const id = str(raw.id, 64, "id");
  if (!ID_RE.test(id)) throw new VaultError("id không hợp lệ");
  const created_at = time(raw.created_at);

  if (table === "media_items") {
    const kind = str(raw.kind, 16, "kind");
    if (!TABLES.media_items.kinds.includes(kind)) throw new VaultError("kind không hợp lệ");
    const m = meta(raw.meta, 8192);
    if (Array.isArray(m.sources)) {
      m.sources = m.sources.slice(0, 8).map((s) => httpUrl(s, "nguồn dự phòng"));
    }
    return {
      id, kind, created_at,
      title: str(raw.title, 200, "title"),
      url: httpUrl(raw.url),
      meta: m,
      updated_at: time(raw.updated_at ?? created_at),
    };
  }
  if (table === "browser_bookmarks") {
    return { id, created_at, title: str(raw.title, 200, "title"), url: httpUrl(raw.url) };
  }
  if (table === "tool_history") {
    const tool = str(raw.tool, 16, "tool");
    if (!TABLES.tool_history.tools.includes(tool)) throw new VaultError("tool không hợp lệ");
    return {
      id, tool, created_at,
      input: str(raw.input, 500, "input"),
      output: str(raw.output, 2000, "output", { required: false }),
      meta: meta(raw.meta, 4096),
    };
  }
  throw new VaultError("Bảng không hợp lệ");
}

/** Kiem tra danh sach thao tac ghi: [{op:"put", table, item} | {op:"del", table, id}] */
export function cleanOps(ops) {
  if (!Array.isArray(ops) || ops.length === 0) throw new VaultError("Không có thao tác nào");
  if (ops.length > MAX_OPS) throw new VaultError(`Tối đa ${MAX_OPS} thao tác mỗi lần`);
  return ops.map((o) => {
    if (!o || !TABLE_NAMES.includes(o.table)) throw new VaultError("Bảng không hợp lệ");
    if (o.op === "put") return { op: "put", table: o.table, item: cleanItem(o.table, o.item) };
    if (o.op === "del") {
      if (typeof o.id !== "string" || !ID_RE.test(o.id)) throw new VaultError("id không hợp lệ");
      return { op: "del", table: o.table, id: o.id };
    }
    throw new VaultError("op không hợp lệ");
  });
}

/** Kiem tra file JSON sao luu -> { tables, skipped } (bo qua ban ghi loi thay vi that bai ca file). */
export function parseBackup(json) {
  const data = typeof json === "string" ? JSON.parse(json) : json;
  if (!data || typeof data !== "object") throw new VaultError("File không đúng định dạng");
  const src = data.tables || data;
  const tables = {};
  let skipped = 0;
  for (const name of TABLE_NAMES) {
    const list = Array.isArray(src[name]) ? src[name].slice(0, TABLES[name].limit) : [];
    tables[name] = [];
    for (const raw of list) {
      try {
        tables[name].push(cleanItem(name, raw));
      } catch {
        skipped += 1;
      }
    }
  }
  return { tables, skipped };
}
