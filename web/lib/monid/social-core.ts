// Tien ich TikTok + Instagram (/mang-xa-hoi) - LOI THUAN (test duoc, khong import server-only / next).
// Chuan hoa dau vao (tai khoan / link bai / tu khoa) thanh khoa on dinh (cache + ticket) va chuan hoa ket qua Monid
// (chi so lieu that: thieu -> null, khong doan / dien 0; link chi giu khi dung trang cua nen tang).
// Khong giu anh dai dien / anh bia: Monid tra link CDN co chu ky (het han sau vai gio) + CSP chan host la.
import { cleanText, comments as commentList, count, isoDate, siteUrl, tiktokUrl, type Comment } from "./core";

export type Platform = "tiktok" | "instagram";
export const PLATFORMS: readonly Platform[] = ["tiktok", "instagram"];
export const isPlatform = (v: unknown): v is Platform => v === "tiktok" || v === "instagram";

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

// TikTok: 2-24 ky tu [a-z0-9._]; Instagram: 1-30 ky tu [a-z0-9._] (khong bat dau / ket thuc bang dau cham).
const HANDLE: Record<Platform, RegExp> = {
  tiktok: /^[a-z0-9_][a-z0-9._]{0,22}[a-z0-9_]$/,
  instagram: /^(?!.*\.\.)[a-z0-9_](?:[a-z0-9._]{0,28}[a-z0-9_])?$/,
};
// Duong dan Instagram khong phai tai khoan
const IG_RESERVED = new Set(["p", "reel", "reels", "tv", "explore", "stories", "accounts", "direct", "about", "developer", "legal", "web"]);

/** "@nasa", "nasa", "https://www.tiktok.com/@nasa", "instagram.com/netflix/" -> "nasa" (chu thuong). null = khong hop le. */
export function parseHandle(platform: Platform, input: unknown): string | null {
  if (typeof input !== "string") return null;
  let s = input.trim();
  if (!s || s.length > 200) return null;
  if (/^(https?:\/\/)?([a-z0-9-]+\.)*(tiktok|instagram)\.com\//i.test(s)) {
    try {
      const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
      const host = u.hostname.toLowerCase().replace(/^(www|m)\./, "");
      if (host !== `${platform}.com`) return null;
      const first = decodeURIComponent(u.pathname.split("/")[1] ?? "");
      if (platform === "tiktok" && !first.startsWith("@")) return null;
      s = first;
    } catch {
      return null;
    }
  }
  const h = s.replace(/^@/, "").toLowerCase();
  if (platform === "instagram" && IG_RESERVED.has(h)) return null;
  return HANDLE[platform].test(h) ? h : null;
}

export type PostRef = { platform: "tiktok"; url: string } | { platform: "instagram"; url: string };

/** Link bai TikTok (video / anh / link rut gon) hoac Instagram (/p/, /reel/, /tv/) -> link chuan hoa. null = khong hop le. */
export function parsePost(input: unknown): PostRef | null {
  if (typeof input !== "string" || input.length > 500) return null;
  const tt = tiktokUrl(input);
  if (tt) return { platform: "tiktok", url: tt };
  try {
    const raw = input.trim();
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    const host = u.hostname.toLowerCase().replace(/^(www|m)\./, "");
    if (host !== "instagram.com") return null;
    // /p/<ma>/, /reel/<ma>/, /tv/<ma>/ hoac /<ten>/p/<ma>/ (link chia se tu trang ca nhan)
    const m = u.pathname.match(/^\/(?:[\w.]{1,30}\/)?(p|reels?|tv)\/([A-Za-z0-9_-]{5,40})(?:\/|$)/);
    if (!m) return null;
    const kind = m[1] === "p" ? "p" : m[1] === "tv" ? "tv" : "reel";
    return { platform: "instagram", url: `https://www.instagram.com/${kind}/${m[2]}/` };
  } catch {
    return null;
  }
}

export const SEARCH_SORTS = ["relevance", "most-liked", "date-posted"] as const;
export type SearchSort = (typeof SEARCH_SORTS)[number];
export const isSearchSort = (v: unknown): v is SearchSort => (SEARCH_SORTS as readonly unknown[]).includes(v);

/** Tu khoa tim TikTok: bo ky tu xau, gop khoang trang, 2-100 ky tu. null = khong hop le. */
export function parseQuery(input: unknown): string | null {
  const q = cleanText(input, 120);
  return q.length >= 2 && q.length <= 100 ? q : null;
}

// --------------------------------------------------------------------------------------------- ket qua

export interface SocialProfile {
  platform: Platform;
  handle: string;
  name: string;
  bio: string;
  followers: number | null;
  following: number | null;
  posts: number | null;
  /** TikTok: tong luot thich cua tai khoan. */
  likes: number | null;
  verified: boolean;
  private: boolean;
  url: string;
  /** Lien ket ngoai trong bio (chi http/https). */
  website: string | null;
}

function webLink(v: unknown): string | null {
  if (typeof v !== "string" || v.length > 500) return null;
  try {
    const u = new URL(v.trim());
    if ((u.protocol !== "https:" && u.protocol !== "http:") || u.username || u.password) return null;
    return u.toString();
  } catch {
    return null;
  }
}

const profileUrl = (platform: Platform, handle: string) =>
  platform === "tiktok" ? `https://www.tiktok.com/@${handle}` : `https://www.instagram.com/${handle}/`;

/** output cua /free/{tiktok|instagram}/profile -> SocialProfile (null neu thieu handle hop le). */
export function socialProfile(platform: Platform, output: unknown, fallbackHandle: string): SocialProfile | null {
  if (!isObj(output)) return null;
  const handle = parseHandle(platform, output.handle) ?? parseHandle(platform, fallbackHandle);
  if (!handle) return null;
  return {
    platform,
    handle,
    name: cleanText(output.displayName ?? output.name, 80),
    bio: cleanText(output.bio ?? output.biography, 400),
    followers: count(output.followers),
    following: count(output.following),
    posts: count(output.posts ?? output.videos),
    likes: platform === "tiktok" ? count(output.likes) : null,
    verified: output.verified === true,
    private: output.private === true,
    url: siteUrl(platform, output.url) ?? profileUrl(platform, handle),
    website: webLink(output.externalUrl ?? output.website),
  };
}

export interface SocialPost {
  id: string;
  platform: Platform;
  url: string;
  text: string;
  /** @tai khoan dang (TikTok co the la bai cong tac / dang lai cua tai khoan khac). */
  author: string;
  authorName: string;
  /** "video" | "image" | "carousel" | null */
  media: string | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  durationSeconds: number | null;
  postedAt: string | null;
  hashtags: string[];
}

function mediaOf(platform: Platform, it: Json): string | null {
  if (platform === "tiktok") return "video";
  const t = cleanText(it.mediaType ?? it.type, 20).toLowerCase();
  if (/video|reel|clip/.test(t)) return "video";
  if (/carousel|sidecar|album/.test(t)) return "carousel";
  if (/image|photo/.test(t)) return "image";
  return count(it.durationSeconds) !== null || count(it.views) !== null ? "video" : null;
}

/** 1 ban ghi bai / video -> SocialPost (null neu thieu link hop le). */
export function socialPost(platform: Platform, it: unknown, now: number = Date.now()): SocialPost | null {
  if (!isObj(it)) return null;
  const url = siteUrl(platform, it.url ?? it.permalink);
  if (!url) return null;
  const a = isObj(it.author) ? it.author : {};
  const author = cleanText(typeof it.author === "string" ? it.author : a.handle ?? a.username, 40).replace(/^@/, "");
  const tags = Array.isArray(it.hashtags) ? it.hashtags.map((t) => cleanText(t, 60).replace(/^#/, "")).filter(Boolean).slice(0, 15) : [];
  return {
    id: cleanText(it.id, 64) || url,
    platform,
    url,
    text: cleanText(it.text ?? it.caption ?? it.description, 600),
    author,
    authorName: cleanText(a.displayName ?? a.name, 80),
    media: mediaOf(platform, it),
    views: count(it.views ?? it.plays),
    likes: count(it.likes),
    comments: count(it.comments),
    shares: count(it.shares),
    durationSeconds: count(it.durationSeconds),
    postedAt: isoDate(it.postedAt ?? it.createdAt, now),
    hashtags: [...new Set(tags)],
  };
}

/** Danh sach bai trong output ({ videos | posts | reels | items } hoac mang), loc trung, giu thu tu cua nguon. */
export function socialPosts(platform: Platform, output: unknown, limit: number, now: number = Date.now()): SocialPost[] {
  const list = Array.isArray(output)
    ? output
    : isObj(output)
      ? ([output.videos, output.posts, output.reels, output.items, output.results].find(Array.isArray) ?? [])
      : [];
  const seen = new Set<string>();
  const out: SocialPost[] = [];
  for (const r of list as unknown[]) {
    const p = socialPost(platform, r, now);
    if (!p || seen.has(p.url)) continue;
    seen.add(p.url);
    out.push(p);
    if (out.length >= limit) break;
  }
  return out;
}

export interface SocialComment extends Comment {
  replies: number | null;
}

/** output cua /free/{tiktok|instagram}/comments -> binh luan (giu thu tu cua nguon, bo binh luan rong / da xoa). */
export function socialComments(output: unknown, limit: number, now: number = Date.now()): SocialComment[] {
  const raw = isObj(output) && Array.isArray(output.comments) ? output.comments.filter(isObj) : [];
  return commentList(output, limit, now).map((c) => {
    const src = raw.find((r) => cleanText(r.id, 64) === c.id);
    return { ...c, author: c.author.replace(/^@/, ""), replies: src ? count(src.replies) : null };
  });
}

// --------------------------------------------------------------------------------------------- khoa tac vu

export type SocialJob =
  | { action: "account"; platform: Platform; handle: string }
  | { action: "reels"; platform: "instagram"; handle: string }
  | { action: "post"; post: PostRef }
  | { action: "transcript"; post: { platform: "tiktok"; url: string } }
  | { action: "search"; query: string; sort: SearchSort };

/** Tac vu -> chuoi on dinh (khoa ticket / tac vu nen, gui lai khi hoi ket qua). */
export function jobId(job: SocialJob): string {
  switch (job.action) {
    case "account":
    case "reels":
      return `${job.action}|${job.platform}|${job.handle}`;
    case "post":
    case "transcript":
      return `${job.action}|${job.post.url}`;
    case "search":
      return `search|${job.sort}|${job.query}`;
  }
}

/**
 * Dau vao cua nguoi dung -> tac vu (null = khong hop le). Dung chung cho POST (dau vao tho) va parseJob.
 * action: account | reels | post | transcript | search.
 */
export function toJob(input: { action?: unknown; platform?: unknown; value?: unknown; sort?: unknown }): SocialJob | null {
  const { action, platform, value } = input;
  if (action === "account" || action === "reels") {
    if (!isPlatform(platform) || (action === "reels" && platform !== "instagram")) return null;
    const handle = parseHandle(platform, value);
    if (!handle) return null;
    return action === "reels" ? { action, platform: "instagram", handle } : { action, platform, handle };
  }
  if (action === "post" || action === "transcript") {
    const post = parsePost(value);
    if (!post) return null;
    if (action === "transcript") return post.platform === "tiktok" ? { action, post: { platform: "tiktok", url: post.url } } : null;
    return { action, post };
  }
  if (action === "search") {
    const query = parseQuery(value);
    const sort = input.sort === undefined ? "relevance" : input.sort;
    return query && isSearchSort(sort) ? { action, query, sort } : null;
  }
  return null;
}

/** Chuoi khoa tac vu do server tra ve -> tac vu (chi nhan dung dang chuan hoa; con lai null). */
export function parseJob(id: unknown): SocialJob | null {
  if (typeof id !== "string" || id.length > 700) return null;
  const parts = id.split("|");
  const action = parts[0];
  let job: SocialJob | null = null;
  if ((action === "account" || action === "reels") && parts.length === 3) job = toJob({ action, platform: parts[1], value: parts[2] });
  else if ((action === "post" || action === "transcript") && parts.length === 2) job = toJob({ action, value: parts[1] });
  else if (action === "search" && parts.length >= 3) job = toJob({ action, sort: parts[1], value: parts.slice(2).join("|") });
  return job && jobId(job) === id ? job : null;
}
