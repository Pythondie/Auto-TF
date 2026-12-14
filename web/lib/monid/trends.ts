// /xu-huong (CHI server): video / bai noi bat theo chu de tu YouTube, TikTok, Reddit, Instagram qua Monid (mien phi).
// Chi phi luot: 3 chu de x 4 nguon = 12 luot / lan lam moi; Data Cache 8 gio (dung chung moi instance)
// -> toi da ~36 luot / ngay (han rieng cua tinh nang: 48).
// Instagram mien phi KHONG co tim theo tu khoa (chi theo tai khoan) -> moi chu de 1 tai khoan cong khai chon san. Loi -> giu ban tot gan nhat + nghi tam, khong goi lai lien tuc.
import "server-only";
import { unstable_cache } from "next/cache";
import { after } from "next/server";
import { MonidError, socialItems, type SocialItem, type Source } from "./core";
import { BACKGROUND_DEADLINE_MS, backingOff, lastFailure, markFailed, monidEnabled, monidRun } from "./server";

export const TREND_REVALIDATE_S = 8 * 3600;
/** Ban cu qua 3 ngay -> khong hien nua (tranh "xu huong" da cu). */
const LAST_GOOD_MAX_AGE_MS = 3 * 86_400_000;

export interface Topic {
  id: string;
  name: string;
  /** Tu khoa tim tren YouTube / TikTok; subreddit cho Reddit (bai "hot"); tai khoan Instagram cong khai (bai moi). */
  youtube: string;
  tiktok: string;
  subreddit: string;
  instagram: string;
}

export const TOPICS: Topic[] = [
  { id: "cong-nghe", name: "Công nghệ", youtube: "công nghệ mới nhất", tiktok: "công nghệ", subreddit: "technology", instagram: "techcrunch" },
  { id: "giai-tri", name: "Giải trí", youtube: "phim chiếu rạp mới", tiktok: "giải trí", subreddit: "movies", instagram: "netflix" },
  { id: "tai-chinh", name: "Tài chính", youtube: "giá vàng hôm nay", tiktok: "tài chính cá nhân", subreddit: "personalfinance", instagram: "cafef.vn" },
];

export const SOURCES: Source[] = ["youtube", "tiktok", "reddit", "instagram"];
export const SOURCE_NAME: Record<Source, string> = { youtube: "YouTube", tiktok: "TikTok", reddit: "Reddit", instagram: "Instagram" };
const PER_SOURCE = 6;

export interface TrendBlock {
  items: SocialItem[];
  fetchedAt: string;
  stale: boolean;
}

interface Snap {
  items: SocialItem[];
  fetchedAt: string;
}

function request(topic: Topic, source: Source): { endpoint: string; body: Record<string, unknown> } {
  if (source === "youtube") return { endpoint: "/free/youtube/search", body: { query: topic.youtube, limit: 10 } };
  if (source === "tiktok") return { endpoint: "/free/tiktok/search", body: { query: topic.tiktok, limit: 10 } };
  if (source === "instagram") return { endpoint: "/free/instagram/posts", body: { handle: topic.instagram, limit: 12 } };
  return { endpoint: "/free/reddit/subreddit-posts", body: { subreddit: topic.subreddit, sort: "hot", limit: 10 } };
}

async function live(topicId: string, source: Source): Promise<Snap> {
  const topic = TOPICS.find((t) => t.id === topicId);
  if (!topic) throw new MonidError("not_allowed");
  const { endpoint, body } = request(topic, source);
  try {
    const out = await monidRun(endpoint, body, "trend", BACKGROUND_DEADLINE_MS); // chay nen (after) -> cho duoc lau
    return { items: socialItems(source, out, PER_SOURCE), fetchedAt: new Date().toISOString() };
  } catch (err) {
    // Khong co ket qua la ket qua hop le (luu cache, khong goi lai toi luot sau)
    if (err instanceof MonidError && err.code === "empty") return { items: [], fetchedAt: new Date().toISOString() };
    throw err;
  }
}

// 1 muc Data Cache / (chu de, nguon): 1 nguon loi khong lam mat ca trang. Ham NEM loi -> unstable_cache khong luu ban loi.
const cached = unstable_cache(live, ["monid", "trend", "v1"], { revalidate: TREND_REVALIDATE_S, tags: ["monid:trend"] });

const lastGood = new Map<string, Snap>();
const inflight = new Map<string, Promise<Snap | null>>();

function fresh(snap: Snap | undefined, now: number): Snap | null {
  if (!snap) return null;
  return now - Date.parse(snap.fetchedAt) <= LAST_GOOD_MAX_AGE_MS ? snap : null;
}

function load(topicId: string, source: Source): Promise<Snap | null> {
  const k = `${topicId}:${source}`;
  const running = inflight.get(k);
  if (running) return running;
  const job = (async () => {
    if (backingOff(`trend:${k}`)) return null;
    try {
      const snap = await cached(topicId, source);
      lastGood.set(k, snap);
      return snap;
    } catch (err) {
      markFailed(`trend:${k}`, err);
      return null;
    } finally {
      inflight.delete(k);
    }
  })();
  inflight.set(k, job);
  return job;
}

/**
 * Du lieu 1 chu de cho trang render tu server: cho toi da `waitMs`; cham hon -> tra ban tot gan nhat (neu con)
 * va de viec lay tiep chay nen (after) -> luot xem sau co san trong Data Cache.
 */
export interface TrendTopic {
  blocks: Record<Source, TrendBlock | null>;
  /** Con dang lay (cham hon waitMs) -> giao dien bao "dang lay, tai lai sau it giay" thay vi "chua co du lieu". */
  pending: boolean;
}

export async function trendTopic(topicId: string, waitMs = 4000): Promise<TrendTopic> {
  const now = Date.now();
  const out = { youtube: null, tiktok: null, reddit: null, instagram: null } as Record<Source, TrendBlock | null>;
  if (!monidEnabled()) return { blocks: out, pending: false };
  const jobs = SOURCES.map((s) => load(topicId, s));
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = Symbol("late");
  const all = Promise.all(jobs);
  const hit = await Promise.race([all, new Promise<typeof late>((r) => { timer = setTimeout(() => r(late), waitMs); })]);
  clearTimeout(timer);
  if (hit === late) {
    try {
      after(() => all.then(() => undefined));
    } catch {
      /* ngoai pham vi request (vd. dang trong after() cua cron) -> tac vu van chay trong tien trinh */
    }
  }
  SOURCES.forEach((s, i) => {
    const got = hit !== late ? hit[i] : null;
    const snap = got ?? fresh(lastGood.get(`${topicId}:${s}`), now);
    if (snap) out[s] = { items: snap.items, fetchedAt: snap.fetchedAt, stale: !got };
  });
  return { blocks: out, pending: hit === late };
}

export function topicById(id: string | undefined): Topic {
  return TOPICS.find((t) => t.id === id) ?? TOPICS[0];
}

/** Chan doan (cron ?wait=1): ma loi gan nhat cua tung (chu de, nguon) dang nghi tam tren instance nay. */
export function trendFailures(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const t of TOPICS) {
    for (const src of SOURCES) {
      const k = `trend:${t.id}:${src}`;
      if (backingOff(k)) out[`${t.id}:${src}`] = lastFailure(k) ?? "upstream";
    }
  }
  return out;
}
