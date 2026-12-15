// Tien ich TikTok + Instagram (/mang-xa-hoi, ung dung "social" tren Sanh) - CHI server.
// Moi tac vu = 1-2 luot Monid mien phi (sft, maxCost 0, han tinh nang "social" 45 / ngay - lib/monid/core.ts).
// Data Cache 6 gio theo tai khoan / link / tu khoa (dung chung moi nguoi dung): tra lai cung 1 tai khoan trong 6 gio
// khong ton them luot. Loi tam thoi (het luot, nguon nghi, qua gio) KHONG duoc luu cache -> lan sau thu lai duoc.
import "server-only";
import { unstable_cache } from "next/cache";
import { MonidError } from "./core";
import { BACKGROUND_DEADLINE_MS, monidRun } from "./server";
import {
  socialComments, socialPost, socialPosts, socialProfile,
  type Platform, type PostRef, type SearchSort, type SocialComment, type SocialPost, type SocialProfile,
} from "./social-core";
import { videoTranscript, type VideoTranscript } from "./transcript";

const REVALIDATE_S = 6 * 3600;
const DEADLINE = BACKGROUND_DEADLINE_MS; // Instagram 11-37 s (do thuc te), chay nen sau khi tra "dang lay"
const ACCOUNT_POSTS = { tiktok: 10, instagram: 12 } as const; // tiktok/videos toi da 10; instagram/posts toi da 36
const COMMENTS = 20;

/** Loi tam thoi -> nem lai (khong cache). Loi "khong co ket qua" -> gia tri rong (duoc cache). */
const TRANSIENT = new Set(["quota", "cooldown", "rate_limited", "timeout", "upstream", "auth", "blocked", "disabled", "not_allowed", "not_free"]);
const transient = (err: unknown) => !(err instanceof MonidError) || TRANSIENT.has(err.code);

async function orEmpty<T>(p: Promise<T>, empty: T): Promise<T> {
  try {
    return await p;
  } catch (err) {
    if (err instanceof MonidError && err.code === "empty") return empty;
    throw err;
  }
}

export interface AccountResult {
  platform: Platform;
  profile: SocialProfile;
  posts: SocialPost[];
  fetchedAt: string;
}

async function liveAccount(platform: Platform, handle: string): Promise<AccountResult | null> {
  const listEp = platform === "tiktok" ? "/free/tiktok/videos" : "/free/instagram/posts";
  // Chay song song: 2 luot (Instagram gioi han ~3 / phut -> van du cho 1 lan tra)
  const [prof, list] = await Promise.allSettled([
    monidRun(`/free/${platform}/profile`, { handle }, "social", DEADLINE),
    monidRun(listEp, { handle, limit: ACCOUNT_POSTS[platform] }, "social", DEADLINE),
  ]);
  if (prof.status === "rejected") {
    // Tai khoan khong ton tai / rieng tu -> 404 -> null (cache: tra lai khong ton luot)
    if (prof.reason instanceof MonidError && prof.reason.code === "empty") return null;
    throw prof.reason;
  }
  const profile = socialProfile(platform, prof.value, handle);
  if (!profile) return null;
  let posts: SocialPost[] = [];
  if (list.status === "fulfilled") posts = socialPosts(platform, list.value, ACCOUNT_POSTS[platform]);
  else if (transient(list.reason)) throw list.reason; // ho so co nhung danh sach loi tam -> thu lai (luot ho so phat lai mien phi)
  return { platform, profile, posts, fetchedAt: new Date().toISOString() };
}

export interface ReelsResult {
  handle: string;
  posts: SocialPost[];
  fetchedAt: string;
}

async function liveReels(handle: string): Promise<ReelsResult> {
  const out = await orEmpty(monidRun("/free/instagram/reels", { handle, limit: 12 }, "social", DEADLINE), null);
  return { handle, posts: out ? socialPosts("instagram", out, 12) : [], fetchedAt: new Date().toISOString() };
}

export interface PostResult {
  platform: Platform;
  url: string;
  /** So lieu bai (chi TikTok - Instagram chua co nguon mien phi cho 1 bai le). null = khong lay duoc. */
  post: SocialPost | null;
  comments: SocialComment[];
  fetchedAt: string;
}

async function livePost(platform: Platform, url: string): Promise<PostResult> {
  const commentsRun = platform === "tiktok"
    ? monidRun("/free/tiktok/comments", { video: url, limit: COMMENTS }, "social", DEADLINE)
    : monidRun("/free/instagram/comments", { post: url, limit: COMMENTS }, "social", DEADLINE);
  const [stats, cmts] = await Promise.allSettled([
    platform === "tiktok" ? monidRun("/free/tiktok/video", { video: url }, "social", DEADLINE) : Promise.resolve(null),
    commentsRun,
  ]);
  for (const r of [stats, cmts]) if (r.status === "rejected" && transient(r.reason)) throw r.reason;
  const post = stats.status === "fulfilled" && stats.value ? socialPost(platform, stats.value) : null;
  const comments = cmts.status === "fulfilled" ? socialComments(cmts.value, COMMENTS) : [];
  return { platform, url: post?.url ?? url, post, comments, fetchedAt: new Date().toISOString() };
}

export interface SearchResult {
  query: string;
  sort: SearchSort;
  posts: SocialPost[];
  fetchedAt: string;
}

async function liveSearch(query: string, sort: SearchSort): Promise<SearchResult> {
  const out = await orEmpty(monidRun("/free/tiktok/search", { query, limit: 12, sortBy: sort }, "social", DEADLINE), null);
  return { query, sort, posts: out ? socialPosts("tiktok", out, 12) : [], fetchedAt: new Date().toISOString() };
}

const TAGS = { revalidate: REVALIDATE_S, tags: ["monid:social"] };
const cachedAccount = unstable_cache(liveAccount, ["monid", "social-account", "v1"], TAGS);
const cachedReels = unstable_cache(liveReels, ["monid", "social-reels", "v1"], TAGS);
const cachedPost = unstable_cache(livePost, ["monid", "social-post", "v1"], TAGS);
const cachedSearch = unstable_cache(liveSearch, ["monid", "social-search", "v1"], TAGS);

export const socialAccount = (platform: Platform, handle: string) => cachedAccount(platform, handle);
export const instagramReels = (handle: string) => cachedReels(handle);
export const socialPostInfo = (post: PostRef) => cachedPost(post.platform, post.url);
export const tiktokSearch = (query: string, sort: SearchSort) => cachedSearch(query, sort);
/** Loi thoai video TikTok - dung chung cache 7 ngay voi AI Viet (lib/monid/transcript.ts). */
export const tiktokTranscript = (url: string): Promise<VideoTranscript | null> => videoTranscript({ source: "tiktok", video: url });
