"use client";

// Hoi lai ket qua cua tac vu chay nen tren server (vd. luot Monid cham ~60 s) thay vi giu 1 request dai:
//  - gian cach tang dan (2,5 s -> 8 s), dung han sau maxMs;
//  - tam dung khi tab bi an (Page Visibility API) -> khong ton luot goi khi nguoi dung khong xem;
//  - huy duoc bang AbortSignal (component unmount / doi trang).

const DEFAULT_DELAYS = [2500, 3000, 4000, 5000, 6000, 8000];

const aborted = () => new DOMException("Aborted", "AbortError");

function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(aborted());
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => { clearTimeout(t); reject(aborted()); }, { once: true });
  });
}

function whenVisible(signal) {
  if (typeof document === "undefined" || document.visibilityState === "visible") return Promise.resolve();
  return new Promise((resolve, reject) => {
    const on = () => {
      if (document.visibilityState !== "visible") return;
      document.removeEventListener("visibilitychange", on);
      resolve();
    };
    document.addEventListener("visibilitychange", on);
    signal?.addEventListener("abort", () => { document.removeEventListener("visibilitychange", on); reject(aborted()); }, { once: true });
  });
}

/**
 * Goi `fetcher(signal)` toi khi `isPending(data)` = false hoac het `maxMs`. Moi ket qua trung gian -> onUpdate(data)
 * (hien tung phan ngay khi co). Tra ve { data, timedOut }.
 */
export async function pollUntil(fetcher, { isPending, onUpdate, signal, maxMs = 150_000, delays = DEFAULT_DELAYS }) {
  const started = Date.now();
  for (let i = 0; ; i++) {
    const data = await fetcher(signal);
    onUpdate?.(data);
    if (!isPending(data)) return { data, timedOut: false };
    if (Date.now() - started >= maxMs) return { data, timedOut: true };
    await wait(delays[Math.min(i, delays.length - 1)], signal);
    await whenVisible(signal);
  }
}
