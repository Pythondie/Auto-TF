// Rap phim - "Mọi người nói gì": binh luan noi bat duoi trailer YouTube + thao luan Reddit cho 1 tua (CHI server).
// Toi da 2 luot Monid / tua / 3 ngay (Data Cache theo trailer + theo ten phim, dung chung moi nguoi xem). Han tinh nang
// 50 luot / ngay (lib/monid/core.ts) -> co ai do quet nhieu tua cung chi anh huong khoi nay, khong anh huong tinh nang khac.
import "server-only";
import { unstable_cache } from "next/cache";
import { comments, MonidError, normTitle, rankFilmPosts, relevantPosts, socialItems, type Comment, type SocialItem } from "./core";
import { BACKGROUND_DEADLINE_MS, backingOff, lastFailure, markFailed, monidRun, startOrJoin } from "./server";

const REVALIDATE_S = 3 * 86400;
const FILM_DEADLINE_MS = BACKGROUND_DEADLINE_MS; // chay nen: Reddit search co luc ~60 s (do thuc te)
const WAIT_MS = 2500; // cho toi da truoc khi tra "dang lay" (pending) cho trinh duyet hoi lai

export interface Section<T> {
  items: T[];
  fetchedAt: string;
}

async function liveComments(videoKey: string): Promise<Section<Comment>> {
  try {
    const out = await monidRun("/free/youtube/comments", { video: videoKey, limit: 20 }, "cinema", FILM_DEADLINE_MS);
    return { items: comments(out, 8), fetchedAt: new Date().toISOString() };
  } catch (err) {
    if (err instanceof MonidError && err.code === "empty") return { items: [], fetchedAt: new Date().toISOString() };
    throw err;
  }
}

async function liveReddit(query: string): Promise<Section<SocialItem>> {
  try {
    const out = await monidRun("/free/reddit/search", { query, limit: 10 }, "cinema", FILM_DEADLINE_MS);
    return { items: rankFilmPosts(relevantPosts(socialItems("reddit", out, 10), query)).slice(0, 6), fetchedAt: new Date().toISOString() };
  } catch (err) {
    if (err instanceof MonidError && err.code === "empty") return { items: [], fetchedAt: new Date().toISOString() };
    throw err;
  }
}

const cachedComments = unstable_cache(liveComments, ["monid", "film-comments", "v1"], { revalidate: REVALIDATE_S, tags: ["monid:film"] });
const cachedReddit = unstable_cache(liveReddit, ["monid", "film-reddit", "v2"], { revalidate: REVALIDATE_S, tags: ["monid:film"] });

type Part = "comments" | "reddit";
type Got<T> = { section: Section<T> | null; error: string | null; pending: boolean };

async function part<T>(key: string, work: () => Promise<Section<T>>, waitMs: number): Promise<Got<T>> {
  if (backingOff(key)) return { section: null, error: lastFailure(key) ?? "upstream", pending: false };
  try {
    const got = await startOrJoin(key, async () => {
      try {
        return await work();
      } catch (err) {
        markFailed(key, err); // ca khi dang chay nen -> lan hoi sau bao dung ly do
        throw err;
      }
    }, waitMs);
    return got.done ? { section: got.value, error: null, pending: false } : { section: null, error: null, pending: true };
  } catch (err) {
    return { section: null, error: err instanceof MonidError ? err.code : "upstream", pending: false };
  }
}

export interface FilmBuzz {
  comments: Section<Comment> | null;
  reddit: Section<SocialItem> | null;
  /** Ma loi (khong nhay cam) cua muc chua lay duoc: quota / rate_limited / timeout / upstream … */
  errors: { comments?: string; reddit?: string };
  /** Muc dang lay nen (nguon cham) -> trinh duyet hoi lai sau vai giay. */
  pending: Part[];
}

/**
 * trailerKey: ma YouTube 11 ky tu (TMDB) hoac null; title: ten goc (tieng Anh) cua phim. null section = chua lay duoc.
 * waitMs: cho toi da bao lau truoc khi tra pending (route: 2,5 s; cron lam nong: lau hon de cho xong).
 */
export async function filmBuzz(trailerKey: string | null, title: string, waitMs: number = WAIT_MS): Promise<FilmBuzz> {
  const q = title.replace(/\s+/g, " ").trim().slice(0, 80);
  const none: Got<never> = { section: null, error: null, pending: false };
  const [c, r] = await Promise.all([
    trailerKey && /^[\w-]{11}$/.test(trailerKey) ? part(`film-c:${trailerKey}`, () => cachedComments(trailerKey), waitMs) : Promise.resolve(none),
    normTitle(q).length >= 2 ? part(`film-r:${normTitle(q)}`, () => cachedReddit(q), waitMs) : Promise.resolve(none),
  ]);
  const errors: FilmBuzz["errors"] = {};
  if (c.error) errors.comments = c.error;
  if (r.error) errors.reddit = r.error;
  const pending: Part[] = [];
  if (c.pending) pending.push("comments");
  if (r.pending) pending.push("reddit");
  return { comments: c.section, reddit: r.section, errors, pending };
}
