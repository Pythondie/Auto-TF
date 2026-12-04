// Tai trang web tu xa an toan (chong SSRF) cho trinh duyet ao. CHI dung phia server.
//
//  - Chi http/https, cong 80/443, khong user:pass trong URL.
//  - Phan giai DNS NGAY TRONG luc ket noi (lookup cua undici) va chan moi IP noi bo / dac biet
//    -> khong bi DNS rebinding (kiem tra truoc roi ket noi sau se co khe ho TOCTOU).
//  - Tu xu ly redirect (toi da 5 lan), kiem tra lai tung buoc.
//  - Gioi han thoi gian + dung luong, chi nhan HTML / text.
import "server-only";
import dns from "node:dns";
import net from "node:net";
import { Agent, request } from "undici";

const MAX_REDIRECTS = 5;
const MAX_BYTES = 3 * 1024 * 1024;
const TIMEOUT_MS = 10_000;
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 TocVinhuniReader/1.0";
// UA trinh duyet thuong (khong hau to bot) - chi dung khi can (giai ma link rut gon affiliate cua chinh admin).
export const BROWSER_UA = Object.freeze({
  desktop: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
  mobile: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
});

// ---------------------------------------------------------------------------
// Dai IP bi chan
// ---------------------------------------------------------------------------
const blocked = new net.BlockList();
for (const [ip, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16],
  ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
]) blocked.addSubnet(ip, prefix, "ipv4");
for (const [ip, prefix] of [
  ["::", 128], ["::1", 128], ["fc00::", 7], ["fe80::", 10], ["fec0::", 10], ["ff00::", 8],
  ["2001:db8::", 32], ["2001::", 32], ["2002::", 16], ["100::", 64],
  ["64:ff9b:1::", 48], // NAT64 noi bo (RFC 8215) - chi dung trong mang rieng
]) blocked.addSubnet(ip, prefix, "ipv6");

/** "::ffff:1.2.3.4" / "0:0:0:0:0:ffff:102:304" -> 8 nhom 16 bit (null neu khong hop le). */
function ipv6Groups(ip) {
  let s = String(ip).toLowerCase().split("%")[0];
  const dotted = /(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(s);
  if (dotted) {
    const [a, b, c, d] = dotted.slice(1).map(Number);
    s = `${s.slice(0, dotted.index)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const halves = s.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const fill = halves.length === 2 ? 8 - head.length - tail.length : 0;
  if (fill < 0 || (halves.length === 1 && head.length !== 8)) return null;
  const groups = [...head, ...Array(fill).fill("0"), ...tail].map((h) => parseInt(h, 16));
  return groups.length === 8 && groups.every((g) => Number.isInteger(g) && g >= 0 && g <= 0xffff) ? groups : null;
}

/**
 * IPv6 mang theo IPv4 -> tach IPv4 ra de kiem tra theo dai IPv4 (chong vuot SSRF bang "::127.0.0.1" ...):
 *   ::a.b.c.d (::/96, IPv4-compatible) · ::ffff:a.b.c.d (mapped) · ::ffff:0:a.b.c.d (SIIT)
 *   64:ff9b::/96 (NAT64 cong khai). (64:ff9b:1::/48 - NAT64 noi bo - bi chan han trong danh sach IPv6.)
 */
function embeddedV4(ip) {
  const g = ipv6Groups(ip);
  if (!g) return null;
  const zero = (from, to) => g.slice(from, to).every((x) => x === 0);
  const v4 = `${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`;
  if (zero(0, 5) && (g[5] === 0 || g[5] === 0xffff)) return v4; // "::" -> 0.0.0.0, "::1" -> 0.0.0.1: deu nam trong 0/8
  if (zero(0, 4) && g[4] === 0xffff && g[5] === 0) return v4;
  if (g[0] === 0x64 && g[1] === 0xff9b && zero(2, 6)) return v4;
  return null;
}

export function isBlockedIp(ip) {
  const family = net.isIP(ip);
  if (family === 4) return blocked.check(ip, "ipv4");
  if (family === 6) {
    if (blocked.check(ip, "ipv6")) return true;
    const v4 = embeddedV4(ip);
    return v4 ? blocked.check(v4, "ipv4") : false;
  }
  return true;
}

function safeLookup(hostname, options, callback) {
  dns.lookup(hostname, { all: true, verbatim: true }, (err, addresses) => {
    if (err) return callback(err);
    const list = (addresses || []).filter((a) => !isBlockedIp(a.address));
    if (list.length === 0 || list.length !== addresses.length) {
      const e = new Error("Địa chỉ mạng nội bộ / đặc biệt bị chặn");
      e.code = "EBLOCKED";
      return callback(e);
    }
    if (options?.all) return callback(null, list);
    return callback(null, list[0].address, list[0].family);
  });
}

const agent = new Agent({
  connect: { lookup: safeLookup, timeout: TIMEOUT_MS },
  headersTimeout: TIMEOUT_MS,
  bodyTimeout: TIMEOUT_MS,
  connections: 16,
});

// ---------------------------------------------------------------------------
export class FetchError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

/** Kiem tra + chuan hoa URL nguoi dung nhap. */
export function checkUrl(input) {
  let url;
  try {
    url = new URL(String(input || "").trim());
  } catch {
    throw new FetchError("URL không hợp lệ");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new FetchError("Chỉ hỗ trợ http / https");
  if (url.username || url.password) throw new FetchError("URL không được chứa tài khoản / mật khẩu");
  if (url.port && url.port !== "80" && url.port !== "443") throw new FetchError("Chỉ cho phép cổng 80 / 443");
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new FetchError("Địa chỉ nội bộ bị chặn");
  }
  if (net.isIP(host) && isBlockedIp(host)) throw new FetchError("Địa chỉ mạng nội bộ / đặc biệt bị chặn");
  url.hash = "";
  return url;
}

function header(headers, name) {
  const v = headers[name];
  return Array.isArray(v) ? v.join(", ") : v || "";
}

/**
 * Huy body chua doc. undici phat su kien "error" (RequestAbortedError) khi destroy() body dang mo;
 * khong co listener -> uncaughtException lam sap instance -> luon gan listener rong truoc.
 */
function discard(stream) {
  stream.on("error", () => {});
  stream.destroy();
}

async function readLimited(body, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of body) {
    size += chunk.length;
    if (size > limit) {
      discard(body);
      throw new FetchError(`Trang quá lớn (giới hạn ${Math.round(limit / 1024 / 1024)} MB)`, 413);
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function decode(buf, contentType) {
  let charset = /charset=["']?([\w-]+)/i.exec(contentType)?.[1];
  if (!charset) {
    const head = buf.subarray(0, 4096).toString("latin1");
    charset = /<meta[^>]+charset=["']?([\w-]+)/i.exec(head)?.[1];
  }
  try {
    return new TextDecoder((charset || "utf-8").toLowerCase()).decode(buf);
  } catch {
    return new TextDecoder("utf-8").decode(buf);
  }
}

/**
 * Tai URL (theo redirect an toan).
 * @param {string} input
 * @param {{ body?: boolean, timeoutMs?: number, maxBytes?: number, json?: boolean }} opts
 *   body=false: chi lay header (kiem tra iframe / phan giai link rut gon)
 *   timeoutMs: tong thoi gian toi da (ca redirect + doc body) - AbortController huy ket noi khi qua han
 *   maxBytes: gioi han kich thuoc body (doc dang stream, cat ngay khi vuot)
 *   json: chap nhan application/json (API tim kiem)
 *   userAgent / acceptLanguage: ghi de header (mac dinh UA co hau to TocVinhuniReader)
 * Ket qua (va ca FetchError khi loi giua chung) co `hops`: moi URL da di qua theo thu tu (URL dau + tung Location)
 * -> van biet URL dich cua link rut gon ke ca khi trang dich chan / loi mang o buoc cuoi.
 */
export async function safeFetch(input, { body = true, timeoutMs = TIMEOUT_MS, maxBytes = MAX_BYTES, json = false, userAgent = UA, acceptLanguage = "vi,en;q=0.8" } = {}) {
  const url = checkUrl(input);
  const hops = [url.href];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new DOMException("timeout", "TimeoutError")), timeoutMs);
  try {
    const res = await fetchHops(url, { body, maxBytes, json, signal: controller.signal, hops, userAgent, acceptLanguage });
    return { ...res, hops };
  } catch (err) {
    const e = controller.signal.aborted && !(err instanceof FetchError) ? new FetchError("Hết thời gian chờ trang phản hồi", 504) : err;
    if (e && typeof e === "object") e.hops = hops;
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchHops(url, { body, maxBytes, json, signal, hops, userAgent, acceptLanguage }) {
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    let res;
    try {
      res = await request(url, {
        dispatcher: agent,
        method: "GET",
        signal,
        headers: {
          "user-agent": userAgent,
          accept: json ? "application/json,text/javascript;q=0.9,*/*;q=0.5" : "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5",
          "accept-language": acceptLanguage,
        },
      });
    } catch (err) {
      const blockedErr = err?.code === "EBLOCKED" || err?.cause?.code === "EBLOCKED";
      if (blockedErr) throw new FetchError("Địa chỉ mạng nội bộ / đặc biệt bị chặn", 403);
      if (err?.name === "TimeoutError" || err?.name === "AbortError") throw new FetchError("Hết thời gian chờ trang phản hồi", 504);
      throw new FetchError(`Không kết nối được: ${err?.cause?.code || err?.code || err?.message || "lỗi mạng"}`, 502);
    }

    const { statusCode, headers } = res;
    if (statusCode >= 300 && statusCode < 400 && headers.location) {
      discard(res.body);
      let next;
      try {
        next = new URL(header(headers, "location"), url).href;
      } catch {
        throw new FetchError("Chuyển hướng tới URL không hợp lệ", 502);
      }
      hops.push(next); // ghi lai TRUOC khi kiem tra -> biet duoc dich ke ca khi bi chan
      if (hop === MAX_REDIRECTS) throw new FetchError("Quá nhiều lần chuyển hướng", 508);
      url = checkUrl(next);
      continue;
    }

    const contentType = header(headers, "content-type");
    const meta = {
      url: url.href,
      status: statusCode,
      contentType,
      xFrameOptions: header(headers, "x-frame-options"),
      csp: header(headers, "content-security-policy"),
    };
    if (!body) {
      discard(res.body);
      return meta;
    }
    const allowed = json
      ? /application\/(x-)?(json|javascript)|text\/javascript|text\/plain/i
      : /text\/html|application\/xhtml\+xml|text\/plain/i;
    if (!allowed.test(contentType)) {
      discard(res.body);
      throw new FetchError(`Không hỗ trợ loại nội dung: ${contentType.split(";")[0] || "không rõ"}`, 415);
    }
    const declared = Number(header(headers, "content-length"));
    if (declared > maxBytes) {
      discard(res.body);
      throw new FetchError(`Trang quá lớn (giới hạn ${Math.round(maxBytes / 1024 / 1024)} MB)`, 413);
    }
    const buf = await readLimited(res.body, maxBytes);
    return { ...meta, text: decode(buf, contentType) };
  }
  throw new FetchError("Quá nhiều lần chuyển hướng", 508);
}

/**
 * Trang co cho phep nhung iframe tu `origin` khong (X-Frame-Options / CSP frame-ancestors).
 */
export function frameable(meta, origin) {
  const xfo = meta.xFrameOptions.toLowerCase();
  if (xfo.includes("deny") || xfo.includes("sameorigin")) return { ok: false, reason: `X-Frame-Options: ${meta.xFrameOptions}` };
  const fa = /(?:^|;)\s*frame-ancestors\s+([^;]*)/i.exec(meta.csp)?.[1]?.trim();
  if (fa) {
    const sources = fa.split(/\s+/);
    const host = new URL(origin).host;
    const allowed = sources.some((s) => s === "*" || s === "https:" || s.includes(host));
    if (!allowed) return { ok: false, reason: `CSP frame-ancestors ${fa}` };
  }
  if (meta.status >= 400) return { ok: false, reason: `HTTP ${meta.status}` };
  return { ok: true, reason: "" };
}
