// Kiem tra 1 ma phim (movie-123 / tv-456) co ton tai khong - dung cho HTTP 404 cua /cinema/[id]. Chi server.
import "server-only";
import { dbConfigured, readPublic } from "./db";
import { TmdbError, titleDetail, tmdbConfigured } from "./tmdb";

const WAIT_MS = 2000; // khong de trang cho TMDB qua 2s (qua han -> coi nhu "chua ro", van hien trang)

const within = (promise, ms) => {
  let timer;
  return Promise.race([
    promise.finally(() => clearTimeout(timer)),
    new Promise((resolve) => { timer = setTimeout(() => resolve(undefined), ms); }),
  ]);
};

/** Thu vien dung chung co tap / phan nao gan voi ma nay khong (admin co the them link truoc khi TMDB co). */
async function inLibrary(id) {
  if (!dbConfigured()) return false;
  const data = await within(readPublic().catch(() => null), WAIT_MS);
  return Boolean(data?.media_items?.some((m) => m.kind === "episode" && m.meta?.tmdb === id));
}

/**
 * true = co, false = CHAC CHAN khong co (TMDB 404 + khong co trong thu vien), null = chua ro (TMDB loi / cham).
 * titleDetail co cache trong bo nho -> request /api/movies/[id] ngay sau do cua trinh duyet dung lai ket qua.
 */
export async function titleExists(id) {
  if (!tmdbConfigured()) return null;
  const result = await within(
    titleDetail(id).then(() => true, (err) => (err instanceof TmdbError && err.status === 404 ? false : null)),
    WAIT_MS,
  );
  if (result !== false) return result ?? null;
  return (await inLibrary(id)) ? true : false;
}
