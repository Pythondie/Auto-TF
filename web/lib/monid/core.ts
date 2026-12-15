// Monid "Simple Free Tools" (provider `sft`) - LOI THUAN (test duoc, khong import server-only / next).
// Nguyen tac 0 dong (spec v5):
//   1. Chi goi endpoint trong FREE_ENDPOINTS (/free/youtube|tiktok|reddit|instagram/...), provider "sft".
//   2. Moi lan chay gui maxCost: 0 -> Monid TU CHOI moi luot co uoc tinh > 0 (400 MAX_COST_EXCEEDED, khong tru tien).
//   3. Ket qua co price > 0 (khong the xay ra neu 1+2 dung) -> bo ket qua, bao "not_free".
//   4. Han muc rieng: tong / ngay, tong / gio, tung tinh nang / ngay (duoi han free 50/gio, 200/ngay cua Monid).
//      Ket qua rong (404) KHONG tinh (Monid cung khong tinh) -> hoan luot.
// Khong bao gio ghi key / than ket qua vao log.

export const MONID_API = "https://api.monid.ai";
export const MONID_PROVIDER = "sft";

export const FREE_ENDPOINTS = [
  "/free/youtube/search",
  "/free/youtube/video",
  "/free/youtube/transcript",
  "/free/youtube/comments",
  "/free/tiktok/search",
  "/free/tiktok/video",
  "/free/tiktok/transcript",
  "/free/reddit/search",
  "/free/reddit/subreddit-posts",
  "/free/instagram/posts",
  // Tien ich TikTok + Instagram (/mang-xa-hoi) - catalog sft, gia 0 (da kiem bang /v1/inspect + chay thu 2026-11-28)
  "/free/tiktok/profile",
  "/free/tiktok/videos",
  "/free/tiktok/comments",
  "/free/instagram/profile",
  "/free/instagram/reels",
  "/free/instagram/comments",
] as const;
export type FreeEndpoint = (typeof FREE_ENDPOINTS)[number];

export type MonidFeature = "trend" | "aiviet" | "cinema" | "social";

/**
 * Han muc rieng cua web (Monid free: 50/gio, 200/ngay chung cho mang xa hoi; reset 00:00 UTC).
 * De du phong cho thu cong / thu nghiem: web dung toi da 150/ngay, 40/gio.
 */
export const MONID_LIMITS = {
  day: 150,
  hour: 40,
  // social = tien ich TikTok + Instagram (nguoi dung tra tai khoan / link / tu khoa; moi lan 1-2 luot, cache 6 gio)
  feature: { trend: 48, aiviet: 60, cinema: 50, social: 45 } satisfies Record<MonidFeature, number>,
};

export type MonidCode =
  | "disabled" // chua cau hinh MONID_API_KEY (hoac MONID_ENABLED=0)
  | "not_allowed" // endpoint ngoai danh sach mien phi
  | "quota" // het han muc rieng cua web
  | "cooldown" // Monid vua bao 429 -> tam nghi
  | "empty" // khong co ket qua (404) - khong tinh luot
  | "blocked" // ngan sach / run cap cua workspace chan
  | "rate_limited" // Monid 429
  | "timeout"
  | "not_free" // Monid bao co phi -> bo
  | "bad_input" // input sai schema (400)
  | "auth" // key sai / thieu quyen
  | "upstream"; // loi khac

export class MonidError extends Error {
  readonly code: MonidCode;
  constructor(code: MonidCode, message?: string) {
    super(message ?? code);
    this.name = "MonidError";
    this.code = code;
  }
}

export function isFreeEndpoint(endpoint: string): endpoint is FreeEndpoint {
  return (FREE_ENDPOINTS as readonly string[]).includes(endpoint);
}

/** Cat khoang trang / dau nhay / "Bearer " thua khi dan secret. Rong -> "". */
export function cleanKey(raw: string | undefined | null): string {
  const v = String(raw ?? "").trim().replace(/^["']|["']$/g, "").replace(/^Bearer\s+/i, "").trim();
  return /^[\x21-\x7e]{16,256}$/.test(v) ? v : "";
}

// --------------------------------------------------------------------------------------------- han muc

/** Kho dem: Upstash (dung chung moi instance) hoac bo nho. incr tra gia tri SAU khi tang. */
export interface CounterStore {
  incr(key: string, ttlSec: number): Promise<number>;
  decr(key: string): Promise<void>;
  get(key: string): Promise<number>;
  setFlag(key: string, ttlSec: number): Promise<void>;
  hasFlag(key: string): Promise<boolean>;
}

export function memoryStore(now: () => number = Date.now): CounterStore {
  const counts = new Map<string, { n: number; exp: number }>();
  const live = (key: string) => {
    const e = counts.get(key);
    if (e && e.exp <= now()) counts.delete(key);
    return counts.get(key);
  };
  return {
    async incr(key, ttlSec) {
      const e = live(key) ?? { n: 0, exp: now() + ttlSec * 1000 };
      e.n += 1;
      counts.set(key, e);
      return e.n;
    },
    async decr(key) {
      const e = live(key);
      if (e) e.n = Math.max(0, e.n - 1);
    },
    async get(key) {
      return live(key)?.n ?? 0;
    },
    async setFlag(key, ttlSec) {
      counts.set(key, { n: 1, exp: now() + ttlSec * 1000 });
    },
    async hasFlag(key) {
      return (live(key)?.n ?? 0) > 0;
    },
  };
}

const PREFIX = "atf:monid";
/** Khoa dem theo ngay / gio UTC (Monid reset 00:00 UTC). */
export function quotaKeys(feature: MonidFeature, at: number): { day: string; hour: string; feature: string } {
  const iso = new Date(at).toISOString();
  const day = iso.slice(0, 10);
  const hour = iso.slice(0, 13);
  return { day: `${PREFIX}:d:${day}`, hour: `${PREFIX}:h:${hour}`, feature: `${PREFIX}:d:${day}:${feature}` };
}
export const COOLDOWN_KEY = `${PREFIX}:cooldown`;
/**
 * Instagram (sft) co gioi han tan suat RIENG (~3 luot / phut, da thay 429 o luot thu 4 trong 1 phut) -> 429 cua no chi
 * nghi tam Instagram, khong chan Rap phim / AI Viet. 429 cua nguon khac (thuong la han gio / ngay chung) -> nghi tat ca.
 */
export const platformCooldownKey = (endpoint: string): string | null =>
  endpoint.startsWith("/free/instagram/") ? `${COOLDOWN_KEY}:instagram` : null;

/** Giu 1 luot. Vuot bat ky han nao -> hoan ca 3 va nem "quota". Tra ham hoan luot (dung khi ket qua rong). */
export async function reserve(store: CounterStore, feature: MonidFeature, at: number, endpoint = ""): Promise<() => Promise<void>> {
  if (await store.hasFlag(COOLDOWN_KEY)) throw new MonidError("cooldown");
  const own = platformCooldownKey(endpoint);
  if (own && (await store.hasFlag(own))) throw new MonidError("cooldown");
  const k = quotaKeys(feature, at);
  const [d, h, f] = await Promise.all([store.incr(k.day, 2 * 86400), store.incr(k.hour, 2 * 3600), store.incr(k.feature, 2 * 86400)]);
  const refund = async () => {
    await Promise.all([store.decr(k.day), store.decr(k.hour), store.decr(k.feature)]);
  };
  if (d > MONID_LIMITS.day || h > MONID_LIMITS.hour || f > MONID_LIMITS.feature[feature]) {
    await refund();
    throw new MonidError("quota");
  }
  return refund;
}

/** So luot da dung hom nay (UTC) - cho trang trang thai / health. */
export async function usage(store: CounterStore, at: number): Promise<{ day: number; hour: number; byFeature: Record<MonidFeature, number> }> {
  const keys = (Object.keys(MONID_LIMITS.feature) as MonidFeature[]).map((f) => [f, quotaKeys(f, at)] as const);
  const [day, hour, ...feats] = await Promise.all([store.get(keys[0][1].day), store.get(keys[0][1].hour), ...keys.map(([, k]) => store.get(k.feature))]);
  return { day, hour, byFeature: Object.fromEntries(keys.map(([f], i) => [f, feats[i]])) as Record<MonidFeature, number> };
}

// --------------------------------------------------------------------------------------------- goi Monid

export interface RunDeps {
  key: string;
  store: CounterStore;
  fetch: typeof fetch;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  /** Tong thoi gian toi da cho 1 luot (gom ca hoi lai khi 202). */
  deadlineMs?: number;
  pollMs?: number;
}

const IN_PROGRESS = new Set(["READY", "RUNNING", "PENDING", "QUEUED", "STOPPING"]);
const RUN_ID = /^[A-Za-z0-9_-]{1,128}$/;
const MAX_BYTES = 2_000_000; // 1 transcript dai co moc thoi gian van vua

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

async function readJson(res: Response): Promise<Json | null> {
  const len = Number(res.headers.get("content-length") ?? 0);
  if (len > MAX_BYTES) return null;
  const text = await res.text();
  if (text.length > MAX_BYTES) return null;
  try {
    const v: unknown = JSON.parse(text);
    return isObj(v) ? v : null;
  } catch {
    return null;
  }
}

const amount = (v: unknown): number => {
  const n = isObj(v) ? Number(v.value) : 0;
  return Number.isFinite(n) ? n : 0;
};
/** Chi phi bao ve lop 2 (lop 1 = maxCost 0): price.amount hoac billing.actualCost / reportedCost (MICRO_DOLLAR). */
function priceValue(d: Json): number {
  const price = isObj(d.price) ? amount(d.price.amount) : 0;
  const b = isObj(d.billing) ? d.billing : {};
  return Math.max(price, amount(b.actualCost), amount(b.reportedCost));
}

function retryAfterSec(res: Response): number {
  const v = Number(res.headers.get("retry-after"));
  return Number.isFinite(v) && v > 0 ? Math.min(Math.ceil(v), 6 * 3600) : 15 * 60;
}

function codeOfStatus(status: number, errorCode: string): MonidCode {
  if (errorCode === "MAX_COST_EXCEEDED" || errorCode === "WALLET_INSUFFICIENT_FUNDS" || status === 402) return "not_free";
  if (status === 404) return "empty";
  if (status === 408) return "timeout";
  if (status === 401 || status === 403) return "auth";
  if (status === 429) return "rate_limited";
  if (status === 400) return "bad_input";
  return "upstream";
}

const IDEM_WINDOW_MS = 30 * 60_000;

/** FNV-1a 32 bit (hex) - chi de rut gon khoa, khong dung cho bao mat. */
function fnv(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/** Khoa idempotency: tinh nang + bam(endpoint, input) + khung 30 phut. */
export function idempotencyKey(feature: MonidFeature, endpoint: string, body: Json, now: number): string {
  const text = `${endpoint}|${JSON.stringify(body)}`;
  return `atf-${feature}-${fnv(text)}${fnv(`${text}#`)}-${Math.floor(now / IDEM_WINDOW_MS).toString(36)}`;
}

/**
 * Chay 1 endpoint mien phi. Tra `output` cua Monid. Nem MonidError (khong bao gio nem loi khac).
 * Ket qua rong (404 / output khong co gi) -> hoan luot + nem "empty".
 */
export async function runFree(endpoint: string, body: Json, feature: MonidFeature, deps: RunDeps): Promise<unknown> {
  if (!deps.key) throw new MonidError("disabled");
  if (!isFreeEndpoint(endpoint)) throw new MonidError("not_allowed");
  const now = deps.now ?? Date.now;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const deadline = now() + (deps.deadlineMs ?? 25_000);
  const startedAt = now();
  const reserved = await reserve(deps.store, feature, startedAt, endpoint);
  let refunded = false;
  const refund = async () => {
    if (refunded) return;
    refunded = true;
    await reserved();
  };
  // Cung (endpoint, input) trong cung 30 phut -> cung 1 luot chay phia Monid: lan truoc het gio cho (Monid van chay xong
  // va van tinh luot) thi lan sau nhan lai dung ket qua do ngay, khong chay / tinh them luot.
  const headers = {
    Authorization: `Bearer ${deps.key}`, "Content-Type": "application/json", Accept: "application/json",
    "Idempotency-Key": idempotencyKey(feature, endpoint, body, startedAt),
  };
  const left = () => Math.max(1000, deadline - now());

  const own = platformCooldownKey(endpoint);
  const coolDown = async (res: Response) => {
    // Gioi han theo phut cua rieng nen tang -> nghi ngan (Retry-After neu co, mac dinh 5 phut), chi nen tang do
    if (own) await deps.store.setFlag(own, res.headers.get("retry-after") ? retryAfterSec(res) : 5 * 60);
    else await deps.store.setFlag(COOLDOWN_KEY, retryAfterSec(res));
  };

  try {
    let res: Response;
    try {
      res = await deps.fetch(`${MONID_API}/v1/run`, {
        method: "POST",
        headers,
        body: JSON.stringify({ provider: MONID_PROVIDER, endpoint, maxCost: 0, input: { body }, tag: `atf-${feature}` }),
        signal: AbortSignal.timeout(left()),
        redirect: "error",
        cache: "no-store",
      });
    } catch (err) {
      throw new MonidError(err instanceof Error && err.name === "TimeoutError" ? "timeout" : "upstream");
    }
    let d = await readJson(res);
    if (!res.ok && res.status !== 202) {
      const code = codeOfStatus(res.status, String(d?.errorCode ?? ""));
      if (code === "rate_limited") await coolDown(res);
      // 4xx/5xx truoc khi chay: Monid khong tinh luot free (408 / 502 / 404 cung khong tinh)
      await refund();
      throw new MonidError(code);
    }
    if (!d) throw new MonidError("upstream");

    while (IN_PROGRESS.has(String(d.status ?? ""))) {
      const runId = String(d.runId ?? "");
      if (!RUN_ID.test(runId)) throw new MonidError("upstream");
      if (now() + (deps.pollMs ?? 1500) >= deadline) throw new MonidError("timeout");
      await sleep(deps.pollMs ?? 1500);
      try {
        res = await deps.fetch(`${MONID_API}/v1/runs/${runId}`, { headers, signal: AbortSignal.timeout(left()), redirect: "error", cache: "no-store" });
      } catch (err) {
        throw new MonidError(err instanceof Error && err.name === "TimeoutError" ? "timeout" : "upstream");
      }
      if (!res.ok) throw new MonidError(codeOfStatus(res.status, ""));
      d = await readJson(res);
      if (!d) throw new MonidError("upstream");
    }

    // Lan goi lap lai (Idempotency-Key) cua luot BAT DONG BO da xong: Monid tra 202 + status COMPLETED nhung KHONG kem
    // output (da thay voi /free/instagram/*) -> lay ket qua day du qua GET /v1/runs/{id}, khong coi la "rong".
    if (res.status === 202 && String(d.status ?? "") === "COMPLETED" && (d.output === null || d.output === undefined) && RUN_ID.test(String(d.runId ?? ""))) {
      try {
        res = await deps.fetch(`${MONID_API}/v1/runs/${String(d.runId)}`, { headers, signal: AbortSignal.timeout(left()), redirect: "error", cache: "no-store" });
      } catch (err) {
        throw new MonidError(err instanceof Error && err.name === "TimeoutError" ? "timeout" : "upstream");
      }
      if (res.ok) d = (await readJson(res)) ?? d;
    }

    if (priceValue(d) > 0) throw new MonidError("not_free");
    // Ket qua phat lai (luot chay tao truoc lan goi nay) -> Monid khong tinh them -> tra lai luot vua giu o bo dem
    const created = Date.parse(String(d.createdAt ?? ""));
    if (Number.isFinite(created) && created < startedAt - 2000) await refund();
    const status = String(d.status ?? "");
    if (status === "BLOCKED") throw new MonidError("blocked");
    if (status === "TIMED_OUT") throw new MonidError("timeout");
    if (status !== "COMPLETED") throw new MonidError("upstream");
    const pr = isObj(d.providerResponse) ? d.providerResponse : {};
    const http = Number(pr.httpStatus);
    if (http === 404) {
      await refund();
      throw new MonidError("empty");
    }
    if (http === 429) {
      await deps.store.setFlag(own ?? COOLDOWN_KEY, own ? 5 * 60 : 15 * 60);
      throw new MonidError("rate_limited");
    }
    if (Number.isFinite(http) && http >= 400) throw new MonidError(http === 400 || http === 422 ? "bad_input" : "upstream");
    const out = d.output;
    if (out === null || out === undefined || (Array.isArray(out) && out.length === 0)) {
      await refund();
      throw new MonidError("empty");
    }
    return out;
  } catch (err) {
    if (err instanceof MonidError) throw err;
    throw new MonidError("upstream");
  }
}

// --------------------------------------------------------------------------------------------- chuan hoa ket qua

// Ky tu dieu khien, bidi, zero-width -> bo (noi dung ben thu ba; React van escape khi hien).
const BAD_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g;

export function cleanText(v: unknown, max: number): string {
  if (typeof v !== "string" && typeof v !== "number") return "";
  return String(v).replace(BAD_CHARS, "").replace(/\s+/g, " ").trim().slice(0, max);
}

/** Giu xuong dong (transcript), bo ky tu xau, cat do dai. */
export function cleanLines(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  return v.replace(/\r\n?/g, "\n").replace(BAD_CHARS, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
}

/** So nguyen khong am hoac null (khong bao gio doan / dien 0). */
export function count(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v) && v >= 0) return Math.floor(v);
  if (typeof v === "string" && /^\d{1,15}$/.test(v.trim())) return Number(v.trim());
  return null;
}

/** ISO hop le, khong o tuong lai qua 1 ngay, sau 2005 -> ISO; con lai null. */
export function isoDate(v: unknown, now: number = Date.now()): string | null {
  if (typeof v !== "string" && typeof v !== "number") return null;
  const t = typeof v === "number" ? (v < 1e12 ? v * 1000 : v) : Date.parse(v);
  if (!Number.isFinite(t) || t > now + 86_400_000 || t < Date.UTC(2005, 0, 1)) return null;
  return new Date(t).toISOString();
}

export type Source = "youtube" | "tiktok" | "reddit" | "instagram";
const HOSTS: Record<Source, string[]> = {
  youtube: ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"],
  tiktok: ["tiktok.com", "www.tiktok.com", "m.tiktok.com", "vm.tiktok.com", "vt.tiktok.com"],
  reddit: ["reddit.com", "www.reddit.com", "old.reddit.com", "new.reddit.com", "redd.it"],
  instagram: ["instagram.com", "www.instagram.com"],
};

/** Link chi giu khi la https tren dung trang cua nguon (khong javascript:, data:, host gia). */
export function siteUrl(source: Source, v: unknown): string | null {
  if (typeof v !== "string" || v.length > 1000) return null;
  let raw = v.trim();
  if (source === "reddit" && raw.startsWith("/r/")) raw = `https://www.reddit.com${raw}`;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")) return null;
    return HOSTS[source].includes(u.hostname.toLowerCase()) ? u.toString() : null;
  } catch {
    return null;
  }
}

const YT_ID = /^[A-Za-z0-9_-]{11}$/;

/** Lay ma video YouTube (11 ky tu) tu link / ma. null neu khong phai. */
export function youtubeId(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const s = input.trim();
  if (YT_ID.test(s)) return s;
  try {
    const u = new URL(s);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    const host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
    if (host === "youtu.be") {
      const id = u.pathname.split("/")[1] ?? "";
      return YT_ID.test(id) ? id : null;
    }
    if (host !== "youtube.com" && host !== "youtube-nocookie.com") return null;
    const v = u.searchParams.get("v");
    if (v && YT_ID.test(v)) return v;
    const m = u.pathname.match(/^\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{11})(?:\/|$)/);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

/** Link video TikTok chuan (https://www.tiktok.com/@user/video/<so>) hoac link rut gon vm./vt. ; null neu khong phai. */
export function tiktokUrl(input: unknown): string | null {
  if (typeof input !== "string" || input.length > 500) return null;
  try {
    const u = new URL(input.trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    const host = u.hostname.toLowerCase();
    if (host === "vm.tiktok.com" || host === "vt.tiktok.com") {
      const code = u.pathname.split("/")[1] ?? "";
      return /^[A-Za-z0-9]{5,20}$/.test(code) ? `https://${host}/${code}/` : null;
    }
    if (host !== "tiktok.com" && host !== "www.tiktok.com" && host !== "m.tiktok.com") return null;
    const m = u.pathname.match(/^\/@([\w.-]{1,40})\/(?:video|photo)\/(\d{8,25})(?:\/|$)/);
    return m ? `https://www.tiktok.com/@${m[1]}/video/${m[2]}` : null;
  } catch {
    return null;
  }
}

/** Mang ban ghi trong output (Monid tra mang hoac { items | videos | posts | results | comments | data }). */
export function records(output: unknown): Json[] {
  const list = Array.isArray(output)
    ? output
    : isObj(output)
      ? ([output.items, output.videos, output.posts, output.results, output.comments, output.data].find(Array.isArray) ?? [])
      : [];
  return (list as unknown[]).filter(isObj);
}

function authorName(it: Json): string {
  for (const k of ["channel", "author", "creator", "user"]) {
    const a = it[k];
    if (typeof a === "string" && a.trim()) return cleanText(a, 80);
    if (isObj(a)) {
      const n = a.name ?? a.title ?? a.displayName ?? a.nickname ?? a.handle ?? a.username ?? a.uniqueId;
      if (typeof n === "string" && n.trim()) return cleanText(n, 80);
    }
  }
  return "";
}

export interface SocialItem {
  id: string;
  source: Source;
  title: string;
  author: string;
  url: string;
  views: number | null;
  likes: number | null;
  comments: number | null;
  postedAt: string | null;
  durationSeconds: number | null;
  /** Anh nho on dinh (chi YouTube: i.ytimg.com) - TikTok / Reddit / Instagram tra link co chu ky, het han nen khong hien. */
  thumb: string | null;
  /** Reddit: ten subreddit (khong co "r/"). */
  community: string | null;
}

/** 1 ban ghi search / subreddit-posts -> SocialItem (null neu thieu link hop le / tieu de). */
export function socialItem(source: Source, it: Json, now: number = Date.now()): SocialItem | null {
  const text = cleanText(it.text ?? it.description ?? it.caption ?? it.selftext, 500);
  let url = siteUrl(source, it.url ?? it.permalink ?? it.link);
  let id = cleanText(it.id, 64);
  let thumb: string | null = null;
  if (source === "youtube") {
    const vid = youtubeId(id) ?? youtubeId(url);
    if (!vid) return null;
    id = vid;
    url = `https://www.youtube.com/watch?v=${vid}`;
    thumb = `https://i.ytimg.com/vi/${vid}/mqdefault.jpg`;
  }
  if (!url) return null;
  const title = cleanText(it.title, 200) || cleanText(text.split(/[.!?\n]/)[0], 160) || text.slice(0, 160);
  if (!title) return null;
  const sub = source === "reddit" ? cleanText(isObj(it.subreddit) ? it.subreddit.name : it.subreddit, 60).replace(/^r\//i, "") : "";
  return {
    id: id || url,
    source,
    title,
    author: authorName(it),
    url,
    views: count(it.views ?? it.viewCount ?? it.plays),
    likes: count(it.likes ?? it.score ?? it.likeCount),
    comments: count(it.comments ?? it.commentCount ?? it.num_comments),
    postedAt: isoDate(it.postedAt ?? it.publishedAt ?? it.createdAt ?? it.created_utc, now),
    durationSeconds: count(it.durationSeconds ?? it.duration),
    thumb,
    community: sub || null,
  };
}

const INSTAGRAM_MAX_AGE_MS = 45 * 86_400_000;

/** Danh sach item da loc trung, sap theo luot xem (Reddit: diem) giam dan; thieu so lieu xep cuoi (khong doan). */
export function socialItems(source: Source, output: unknown, limit: number, now: number = Date.now()): SocialItem[] {
  const seen = new Set<string>();
  const out: SocialItem[] = [];
  for (const r of records(output)) {
    const it = socialItem(source, r, now);
    if (!it || seen.has(it.url)) continue;
    seen.add(it.url);
    out.push(it);
  }
  // Reddit: diem; Instagram: luot thich (anh khong co luot xem -> so luot xem video voi thich cua anh la sai lech)
  const score = (i: SocialItem) => (source === "reddit" || source === "instagram" ? i.likes : (i.views ?? i.likes)) ?? -1;
  let list = out;
  if (source === "instagram") {
    // Trang ca nhan Instagram co bai GHIM (co the tu vai nam truoc, nhieu luot thich) -> chi giu bai <= 45 ngay;
    // khong con bai nao -> lay cac bai moi nhat (van ghi ro "x thang truoc"), khong de khoi trong.
    const recent = out.filter((i) => i.postedAt && now - Date.parse(i.postedAt) <= INSTAGRAM_MAX_AGE_MS);
    list = recent.length ? recent : [...out].sort((a, b) => Date.parse(b.postedAt ?? "") - Date.parse(a.postedAt ?? "") || 0).slice(0, 3);
  }
  return list.sort((a, b) => score(b) - score(a)).slice(0, limit);
}

export interface Comment {
  id: string;
  author: string;
  text: string;
  likes: number | null;
  postedAt: string | null;
}

export function comments(output: unknown, limit: number, now: number = Date.now()): Comment[] {
  const out: Comment[] = [];
  for (const r of records(output)) {
    const text = cleanText(r.text ?? r.body ?? r.content, 600);
    if (!text || text === "[deleted]" || text === "[removed]") continue;
    out.push({ id: cleanText(r.id, 64) || String(out.length), author: authorName(r), text, likes: count(r.likes ?? r.score), postedAt: isoDate(r.postedAt ?? r.createdAt, now) });
    if (out.length >= limit) break;
  }
  return out;
}

export interface Transcript {
  text: string;
  language: string | null;
  /** Cac doan dau (<= 30 giay) - "cau mo dau" (hook). */
  opening: string;
  durationMs: number | null;
}

export function transcript(output: unknown, maxChars: number): Transcript | null {
  if (!isObj(output)) return null;
  const segs = Array.isArray(output.segments) ? output.segments.filter(isObj) : [];
  const segText = segs.map((s) => cleanText(s.text, 1000)).filter(Boolean).join(" ");
  const text = cleanLines(output.text, maxChars) || cleanLines(segText, maxChars);
  if (text.length < 3) return null;
  const opening = segs.length
    ? segs.filter((s) => Number(s.startMs) < 30_000).map((s) => cleanText(s.text, 500)).filter(Boolean).join(" ").slice(0, 600)
    : text.split(/(?<=[.!?])\s+/).slice(0, 2).join(" ").slice(0, 600);
  const last = segs.at(-1);
  const end = last ? Number(last.startMs) + Number(last.durationMs) : NaN;
  const lang = cleanText(output.language, 12);
  return { text, language: lang || null, opening, durationMs: Number.isFinite(end) && end > 0 ? end : null };
}

// --------------------------------------------------------------------------------------------- rap phim

/** Bo dau / ky tu dac biet, chu thuong -> so khop ten phim trong tieu de bai Reddit. */
export function normTitle(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** Chi giu bai co nhac dung ten phim (Reddit search khop tung tu -> ten ngan / pho bien de lan bai khong lien quan). */
export function relevantPosts(items: SocialItem[], title: string): SocialItem[] {
  const want = normTitle(title);
  if (want.length < 2) return [];
  const re = new RegExp(`(^| )${want}( |$)`); // want chi gom [a-z0-9 ] -> an toan trong RegExp
  return items.filter((p) => re.test(normTitle(p.title)));
}

const FILM_SUB = /movie|film|cinema|boxoffice|letterboxd|television|^tv|tvdetails|trailer|hbo|netflix|marvel|starwars|horror|anime/i;

/** Uu tien bai o subreddit ve phim / truyen hinh (giu thu tu lien quan cua Reddit trong tung nhom). */
export function rankFilmPosts(items: SocialItem[]): SocialItem[] {
  const film = (p: SocialItem) => (FILM_SUB.test(p.community ?? "") ? 0 : 1);
  return items.map((p, i) => ({ p, i })).sort((a, b) => film(a.p) - film(b.p) || a.i - b.i).map((x) => x.p);
}

// --------------------------------------------------------------------------------------------- AI Viet

export type VideoRef = { source: "youtube"; video: string } | { source: "tiktok"; video: string };

/** Link / ma video -> nguon + ma chuan hoa (khoa cache on dinh). null = khong phai link YouTube / TikTok hop le. */
export function parseVideo(input: unknown): VideoRef | null {
  const yt = youtubeId(input);
  if (yt) return { source: "youtube", video: yt };
  const tt = tiktokUrl(input);
  return tt ? { source: "tiktok", video: tt } : null;
}
