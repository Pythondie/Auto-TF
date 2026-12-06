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

export function writeStore(key, value) {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch { /* het dung luong / bi chan */ }
}

/** useState dong bo localStorage. Doc sau khi mount (khong lech hydrate). */
export function useStoredState(key, initial) {
  const [value, setValue] = useState(initial);
  // Khoa vua doc tu localStorage o commit nay -> bo qua 1 lan ghi (gia tri trong state luc do van la gia tri
  // mac dinh / cua khoa cu; ghi vao se de len du lieu that, mat han neu tab dong ngay luc do)
  const skipWrite = useRef(null);

  useEffect(() => {
    setValue(readStore(key, initial));
    skipWrite.current = key;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (skipWrite.current === key) {
      skipWrite.current = false;
      return;
    }
    if (skipWrite.current !== null) writeStore(key, value);
  }, [key, value]);

  const update = useCallback((v) => setValue(v), []);
  return [value, update];
}
