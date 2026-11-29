// Gioi han tan suat theo khoa (IP, user...) trong bo nho instance - lop phu them sau rate limit
// 20 request/phut cua middleware, danh cho thao tac "dat" (tao ma QR, tao link dang nhap).
import "server-only";

const MAX_KEYS = 5000;
const buckets = new Map(); // key -> [timestamps]

/** true neu con luot; false neu da vuot `limit` lan trong `windowMs`. Tra { ok, retryAfter (giay) }. */
export function throttle(key, limit, windowMs) {
  const now = Date.now();
  const hits = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  const ok = hits.length < limit;
  if (ok) hits.push(now);
  buckets.delete(key);
  buckets.set(key, hits);
  if (buckets.size > MAX_KEYS) buckets.delete(buckets.keys().next().value);
  return { ok, retryAfter: ok ? 0 : Math.max(1, Math.ceil((hits[0] + windowMs - now) / 1000)) };
}
