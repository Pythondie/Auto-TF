// Gom cac tap / nguon admin da them (media_items kind "episode" co meta.tmdb) thanh danh sach tua cho hang
// "Thu vien" - ham thuan, dung chung server (render san /cinema) va client (kho local-first).
export function libraryTitles(media) {
  const map = new Map();
  for (const e of media || []) {
    if (e?.kind !== "episode" || !e.meta?.tmdb) continue;
    const id = String(e.meta.tmdb);
    const cur = map.get(id) || { id, type: id.startsWith("tv-") ? "tv" : "movie", title: e.meta.show || e.title, poster: e.meta.poster || null, overview: "", year: null, count: 0, updated: 0 };
    cur.count += 1;
    cur.updated = Math.max(cur.updated, Number(e.updated_at) || 0);
    if (!cur.poster && e.meta.poster) cur.poster = e.meta.poster;
    map.set(id, cur);
  }
  return [...map.values()].sort((a, b) => b.updated - a.updated);
}
