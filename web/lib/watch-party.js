// Phong xem phim chung (Watch Party) - CHI chay phia server.
//  - Host (thanh vien dang nhap / admin) tao phong cho 1 nguon phim DUNG CHUNG (media_items kind "episode" do admin them),
//    roi 5 giay / lan day vi tri phat ("current_time") + is_playing len Turso.
//  - Nguoi xem (chi can dang nhap: thanh vien / admin) hoi trang thai 5 giay / lan va tu tua theo host.
//  - Video van tai THANG tu nguon ve trinh duyet tung nguoi (khong qua Vercel); Turso chi giu vai so.
import "server-only";
import { db, ensureSchema } from "./db";
import { MemberError, SHORT_ID_RE, ensureMemberSchema, shortId } from "./members";
import { TMDB_ID_RE } from "./vault-schema";

const HOUR_MS = 3_600_000;
export const ROOM_TTL_MS = 6 * HOUR_MS; // khong cap nhat 6 gio -> phong het han
const MAX_ROOMS_PER_HOST = 3; // phong dang mo / host
const GLOBAL_ROOMS_PER_HOUR = 200;
const MIN_WRITE_GAP_MS = 1500; // host gui day hon -> bo qua (tru khi doi play / pause / nguon)
const LINK_ID_RE = /^[A-Za-z0-9_-]{6,64}$/;

/** Khoa nhan dien host: "admin" hoac "u:<user id>" (khong dua ra ngoai). */
export const hostKeyOf = (access) => (access.role === "admin" ? "admin" : `u:${access.user.id}`);

const clampTime = (t) => {
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? Math.min(Math.round(n * 100) / 100, 60 * 60 * 24) : 0;
};

const rowToRoom = (r) => r && ({
  room: String(r.room_id),
  host: String(r.host),
  mediaId: String(r.media_id),
  linkId: String(r.link_id),
  title: String(r.title || ""),
  currentTime: Number(r.current_time || 0),
  isPlaying: Number(r.is_playing) === 1,
  createdAt: Number(r.created_at),
  updatedAt: Number(r.updated_at),
  expiresAt: Number(r.expires_at),
});

/** Ban gui ve trinh duyet: them `host: true/false` thay vi khoa host that. */
export function publicRoom(room, access) {
  if (!room) return null;
  const { host, ...rest } = room;
  return { ...rest, isHost: Boolean(access && (access.role === "admin" || access.user) && host === hostKeyOf(access)), serverNow: Date.now() };
}

export async function getRoom(roomId) {
  if (!SHORT_ID_RE.test(String(roomId || ""))) return null;
  await ensureMemberSchema();
  const r = await db().execute({
    sql: `SELECT room_id, host, media_id, link_id, title, "current_time", is_playing, created_at, updated_at, expires_at
          FROM watch_party WHERE room_id = ?`,
    args: [roomId],
  });
  const room = rowToRoom(r.rows[0]);
  return room && room.expiresAt > Date.now() ? room : null;
}

/** Tao phong (thanh vien / admin). Nguon phai la tap / phim dung chung cua dung tua TMDB do. */
export async function createRoom(access, { mediaId, linkId, title, currentTime, isPlaying }) {
  if (!TMDB_ID_RE.test(String(mediaId || ""))) throw new MemberError(400, "Mã phim không hợp lệ");
  if (!LINK_ID_RE.test(String(linkId || ""))) throw new MemberError(400, "Nguồn phát không hợp lệ");
  await Promise.all([ensureMemberSchema(), ensureSchema()]); // watch_party + media_items
  const now = Date.now();
  const host = hostKeyOf(access);

  const [link, mine, recent] = await db().batch([
    {
      sql: "SELECT id FROM media_items WHERE id = ? AND kind = 'episode' AND json_extract(meta, '$.tmdb') = ?",
      args: [linkId, mediaId],
    },
    { sql: "SELECT COUNT(*) AS n FROM watch_party WHERE host = ? AND expires_at > ?", args: [host, now] },
    { sql: "SELECT COUNT(*) AS n FROM watch_party WHERE created_at > ?", args: [now - HOUR_MS] },
  ], "read");
  if (!link.rows.length) throw new MemberError(400, "Chỉ tạo phòng được với nguồn phim trong danh sách chung.");
  if (Number(recent.rows[0]?.n || 0) >= GLOBAL_ROOMS_PER_HOUR) throw new MemberError(429, "Hệ thống đang bận – thử lại sau ít phút.");

  const statements = [];
  if (Number(mine.rows[0]?.n || 0) >= MAX_ROOMS_PER_HOST) {
    // Dong phong cu nhat cua host de nhuong cho phong moi
    statements.push({
      sql: "DELETE FROM watch_party WHERE room_id IN (SELECT room_id FROM watch_party WHERE host = ? ORDER BY created_at ASC LIMIT 1)",
      args: [host],
    });
  }
  const room = shortId();
  statements.push(
    {
      sql: `INSERT INTO watch_party (room_id, host, media_id, link_id, title, "current_time", is_playing, created_at, updated_at, expires_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [room, host, mediaId, linkId, String(title || "").slice(0, 120), clampTime(currentTime), isPlaying ? 1 : 0, now, now, now + ROOM_TTL_MS],
    },
    { sql: "DELETE FROM watch_party WHERE expires_at < ?", args: [now - HOUR_MS] },
  );
  await db().batch(statements, "write");
  return getRoom(room);
}

/** Host cap nhat vi tri / trang thai phat (hoac doi nguon cung tua). */
export async function updateRoom(access, roomId, { currentTime, isPlaying, linkId }) {
  const room = await getRoom(roomId);
  if (!room) throw new MemberError(404, "Phòng đã đóng hoặc hết hạn.");
  if (room.host !== hostKeyOf(access)) throw new MemberError(403, "Chỉ chủ phòng mới điều khiển được.");
  const now = Date.now();
  const playing = Boolean(isPlaying);
  const nextLink = linkId && linkId !== room.linkId ? String(linkId) : null;
  if (nextLink) {
    if (!LINK_ID_RE.test(nextLink)) throw new MemberError(400, "Nguồn phát không hợp lệ");
    const ok = await db().execute({
      sql: "SELECT id FROM media_items WHERE id = ? AND kind = 'episode' AND json_extract(meta, '$.tmdb') = ?",
      args: [nextLink, room.mediaId],
    });
    if (!ok.rows.length) throw new MemberError(400, "Nguồn mới phải thuộc cùng phim.");
  }
  // Chong spam ghi Turso: nhip 5 giay la du; play / pause / doi nguon thi ghi ngay
  if (!nextLink && playing === room.isPlaying && now - room.updatedAt < MIN_WRITE_GAP_MS) return { ...room, throttled: true };
  await db().execute({
    sql: `UPDATE watch_party SET "current_time" = ?, is_playing = ?, link_id = ?, updated_at = ?, expires_at = ? WHERE room_id = ? AND host = ?`,
    args: [clampTime(currentTime), playing ? 1 : 0, nextLink || room.linkId, now, now + ROOM_TTL_MS, room.room, room.host],
  });
  return { ...room, currentTime: clampTime(currentTime), isPlaying: playing, linkId: nextLink || room.linkId, updatedAt: now };
}

export async function closeRoom(access, roomId) {
  const room = await getRoom(roomId);
  if (!room) return false;
  if (room.host !== hostKeyOf(access)) throw new MemberError(403, "Chỉ chủ phòng mới đóng được phòng.");
  await db().execute({ sql: "DELETE FROM watch_party WHERE room_id = ? AND host = ?", args: [room.room, room.host] });
  return true;
}
