"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// localStorage an toan: khong vo khi bi chan (private mode) hoac du lieu hong.
const PREFIX = "tocvinhuni:";

export function readStore(key, fallback) {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

const SYNC_EVENT = "tocvinhuni:store";

export function writeStore(key, value) {
  try {
    const raw = JSON.stringify(value);
    window.localStorage.setItem(PREFIX + key, raw);
    window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: { key, raw } }));
  } catch { /* het dung luong / bi chan */ }
}

/**
 * useState dong bo localStorage. Doc sau khi mount (khong lech hydrate).
 * Nhieu component (hoac nhieu tab) cung 1 khoa luon thay cung du lieu: ghi -> phat su kien -> noi khac cap nhat
 * (so sanh chuoi JSON -> khong ghi vong lai).
 */
export function useStoredState(key, initial) {
  const [value, setValue] = useState(initial);
  // Khoa vua doc tu localStorage o commit nay -> bo qua 1 lan ghi (gia tri trong state luc do van la gia tri
  // mac dinh / cua khoa cu; ghi vao se de len du lieu that, mat han neu tab dong ngay luc do)
  const skipWrite = useRef(null);
  const lastRaw = useRef(null); // chuoi JSON da dong bo gan nhat (doc / ghi / nhan)

  useEffect(() => {
    const stored = readStore(key, initial);
    lastRaw.current = JSON.stringify(stored);
    setValue(stored);
    skipWrite.current = key;
    const apply = (raw) => {
      if (raw === null || raw === lastRaw.current) return;
      try {
        const next = JSON.parse(raw);
        lastRaw.current = raw;
        setValue(next);
      } catch { /* hong -> bo qua */ }
    };
    const onLocal = (e) => { if (e.detail?.key === key) apply(e.detail.raw); };
    const onOther = (e) => { if (e.key === PREFIX + key) apply(e.newValue); };
    window.addEventListener(SYNC_EVENT, onLocal);
    window.addEventListener("storage", onOther);
    return () => {
      window.removeEventListener(SYNC_EVENT, onLocal);
      window.removeEventListener("storage", onOther);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (skipWrite.current === key) {
      skipWrite.current = false;
      return;
    }
    if (skipWrite.current === null) return;
    const raw = JSON.stringify(value);
    if (raw === lastRaw.current) return;
    lastRaw.current = raw;
    writeStore(key, value);
  }, [key, value]);

  const update = useCallback((v) => setValue(v), []);
  return [value, update];
}
