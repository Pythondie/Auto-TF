// Single-flight (spec v5 1.1): trong 1 instance, N request cung luc cung key -> chi 1 lan goi that, moi request
// dung chung 1 Promise. Loi -> xoa key ngay (lan sau goi lai, circuit dem loi). Thanh cong -> giu ket qua them
// `graceMs` roi moi xoa: "duoi" cua dot request dong thoi (den sau khi nguon tra ve nhung truoc khi Data Cache ghi
// xong) dung chung ket qua thay vi kich them 1 luot goi nguon (do thuc te: khong co grace -> 100 request = 2 luot).

const inflight = new Map<string, Promise<unknown>>();

export function singleFlight<T>(key: string, fn: () => Promise<T>, graceMs = 0): Promise<T> {
  const running = inflight.get(key) as Promise<T> | undefined;
  if (running) return running;
  const p = (async () => fn())();
  inflight.set(key, p);
  p.then(
    () => {
      if (graceMs <= 0) {
        if (inflight.get(key) === p) inflight.delete(key);
        return;
      }
      const t = setTimeout(() => {
        if (inflight.get(key) === p) inflight.delete(key);
      }, graceMs);
      t.unref?.();
    },
    () => {
      if (inflight.get(key) === p) inflight.delete(key);
    },
  );
  return p;
}

/** So key dang bay / dang trong thoi gian grace (kiem thu). */
export function inflightCount(): number {
  return inflight.size;
}

/** Kiem thu. */
export function resetSingleFlight(): void {
  inflight.clear();
}
