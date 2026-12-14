// Rap phim - "Mọi người nói gì": binh luan noi bat duoi trailer YouTube + thao luan Reddit cho 1 tua (CHI server).
// Toi da 2 luot Monid / tua / 3 ngay (Data Cache theo trailer + theo ten phim, dung chung moi nguoi xem). Han tinh nang
// 50 luot / ngay (lib/monid/core.ts) -> co ai do quet nhieu tua cung chi anh huong khoi nay, khong anh huong tinh nang khac.
import "server-only";
import { unstable_cache } from "next/cache";
import { comments, MonidError, normTitle, rankFilmPosts, relevantPosts, socialItems, type Comment, type SocialItem } from "./core";
import { backingOff, lastFailure, markFailed, monidRun } from "./server";

const REVALIDATE_S = 3 * 86400;
const FILM_DEADLINE_MS = 34_000; // Reddit search co luc > 25 s (p95 Monid ~19 s); route maxDuration 45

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
const cachedReddit = unstable_cache(liveReddit, ["monid", "film-reddit", "v1"], { revalidate: REVALIDATE_S, tags: ["monid:film"] });

type Got<T> = { section: Section<T> | null; error: string | null };

async function guarded<T>(key: string, work: () => Promise<Section<T>>): Promise<Got<T>> {
  if (backingOff(key)) return { section: null, error: lastFailure(key) ?? "upstream" };
  try {
    return { section: await work(), error: null };
  } catch (err) {
    return { section: null, error: markFailed(key, err) };
  }
}

export interface FilmBuzz {
  comments: Section<Comment> | null;
  reddit: Section<SocialItem> | null;
  /** Ma loi (khong nhay cam) cua muc chua lay duoc: quota / rate_limited / timeout / upstream … */
  errors: { comments?: string; reddit?: string };
}

/** trailerKey: ma YouTube 11 ky tu (TMDB) hoac null; title: ten goc (tieng Anh) cua phim. null section = chua lay duoc. */
export async function filmBuzz(trailerKey: string | null, title: string): Promise<FilmBuzz> {
  const q = title.replace(/\s+/g, " ").trim().slice(0, 80);
  const none: Got<never> = { section: null, error: null };
  const [c, r] = await Promise.all([
    trailerKey && /^[\w-]{11}$/.test(trailerKey) ? guarded(`film-c:${trailerKey}`, () => cachedComments(trailerKey)) : Promise.resolve(none),
    normTitle(q).length >= 2 ? guarded(`film-r:${normTitle(q)}`, () => cachedReddit(q)) : Promise.resolve(none),
  ]);
  const errors: FilmBuzz["errors"] = {};
  if (c.error) errors.comments = c.error;
  if (r.error) errors.reddit = r.error;
  return { comments: c.section, reddit: r.section, errors };
}
