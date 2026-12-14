// GET /api/cron/monid-warm (Bearer CRON_SECRET) - lam nong du lieu Monid de nguoi xem KHONG phai cho nguon cham:
//  - "Mọi người nói gì" cua TOP_FILMS phim dang thinh hanh (TMDB) - cache 3 ngay / phim -> phim da co chi la cache hit;
//  - 3 chu de /xu-huong - cache 8 gio (het han -> lam moi nen, nguoi xem van thay ban cu ngay).
// Goi tu .github/workflows/snapshot.yml moi 3 gio: tra 202 ngay, viec lam nong chay NEN (after, toi 300 s) -> curl ~1 s,
// khong ton phut Actions. ?wait=1 -> cho xong va tra ket qua chi tiet (kiem tra tay).
// Ton luot Monid chi khi co phim moi vao top / chu de het han: uoc tinh <= 15 luot / ngay (han tinh nang van ap dung).
import { after, NextResponse } from "next/server";
import { requireCron } from "@/lib/cron";
import { monidEnabled, monidUsage } from "@/lib/monid/server";
import { filmBuzz } from "@/lib/monid/film";
import { SOURCES, TOPICS, trendFailures, trendTopic } from "@/lib/monid/trends";
import { titleDetail, trendingTitles } from "@/lib/tmdb";

export const dynamic = "force-dynamic";
// KHONG dat maxDuration rieng: moi gia tri moi = 1 nhom function moi tren Vercel (Hobby toi da 12 / deployment).
// Mac dinh du an = 300 s (fluid compute) -> du cho luot Monid chay nen (after) toi ~110 s.

const NO_STORE = { "Cache-Control": "no-store" };
const TOP_FILMS = 8;
const FILM_WAIT_MS = 55_000; // cho tung phim xong (Monid co luc ~60 s); chua xong -> chay tiep nen
const PARALLEL = 2; // 2 phim cung luc = toi da 4 luot Monid dong thoi

async function pool(items, size, fn) {
  const out = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  }));
  return out;
}

async function warm() {
  const started = Date.now();
  const trends = await Promise.all(TOPICS.map(async (t) => {
    const r = await trendTopic(t.id, 60_000);
    return `${t.id}:${Object.values(r.blocks).filter(Boolean).length}/${SOURCES.length}${r.pending ? "+pending" : ""}`;
  }));

  let films = [];
  try {
    const top = (await trendingTitles({ type: "all" })).results.slice(0, TOP_FILMS);
    films = await pool(top, PARALLEL, async (card) => {
      try {
        const d = await titleDetail(card.id);
        const b = await filmBuzz(d.trailer?.key ?? null, d.originalTitle || d.title || "", FILM_WAIT_MS);
        const state = b.pending.length ? "pending" : Object.keys(b.errors).length ? `err:${Object.values(b.errors).join("/")}` : "ok";
        return `${card.id}:${state}`;
      } catch {
        return `${card.id}:tmdb-error`;
      }
    });
  } catch {
    films = ["tmdb-unavailable"];
  }
  const failed = films.filter((f) => !/:(ok|pending)$/.test(f));
  if (failed.length) console.warn(`[monid-warm] ${failed.join(" ")}`);
  return { ms: Date.now() - started, trends, films };
}

export async function GET(request) {
  const denied = requireCron(request);
  if (denied) return denied;
  if (!monidEnabled()) return NextResponse.json({ ok: true, skipped: "monid-disabled" }, { headers: NO_STORE });
  if (new URL(request.url).searchParams.get("wait") === "1") {
    const result = await warm();
    // Chan doan: luot da dung (ngay / gio / tinh nang) + nguon dang nghi tam kem ma loi (khong chua du lieu nhay cam)
    const usage = await monidUsage().catch(() => null);
    return NextResponse.json({ ok: true, ...result, usage, failures: trendFailures() }, { headers: NO_STORE });
  }
  after(() => warm().then(() => undefined, (err) => console.warn(`[monid-warm] ${err?.message || err}`)));
  return NextResponse.json({ ok: true, started: true }, { status: 202, headers: NO_STORE });
}
