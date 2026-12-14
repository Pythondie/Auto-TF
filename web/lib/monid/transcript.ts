// AI Viet - lay loi thoai (transcript) tu link YouTube / TikTok qua Monid (mien phi) - CHI server.
// Data Cache 7 ngay / video: cung 1 video dan lai (moi nguoi) khong ton them luot Monid.
import "server-only";
import { unstable_cache } from "next/cache";
import { MonidError, transcript, type Transcript, type VideoRef } from "./core";
import { BACKGROUND_DEADLINE_MS, monidRun } from "./server";

export const TRANSCRIPT_MAX_CHARS = 8000; // = gioi han o "Tom tat" cua AI Viet

export { parseVideo, type VideoRef } from "./core";

export interface VideoTranscript extends Transcript {
  source: "youtube" | "tiktok";
  url: string;
  fetchedAt: string;
}

async function live(source: VideoRef["source"], video: string): Promise<VideoTranscript | null> {
  const endpoint = source === "youtube" ? "/free/youtube/transcript" : "/free/tiktok/transcript";
  try {
    const out = await monidRun(endpoint, { video }, "aiviet", BACKGROUND_DEADLINE_MS);
    const t = transcript(out, TRANSCRIPT_MAX_CHARS);
    if (!t) return null;
    const url = source === "youtube" ? `https://www.youtube.com/watch?v=${video}` : video;
    return { ...t, source, url, fetchedAt: new Date().toISOString() };
  } catch (err) {
    // Video khong co phu de / loi thoai: ket qua hop le -> luu cache (null) de khong goi lai
    if (err instanceof MonidError && err.code === "empty") return null;
    throw err;
  }
}

const cached = unstable_cache(live, ["monid", "transcript", "v1"], { revalidate: 7 * 86400, tags: ["monid:transcript"] });

/** Loi thoai cua video (null = video khong co phu de / loi thoai). Nem MonidError khi khong lay duoc. */
export function videoTranscript(ref: VideoRef): Promise<VideoTranscript | null> {
  return cached(ref.source, ref.video);
}
