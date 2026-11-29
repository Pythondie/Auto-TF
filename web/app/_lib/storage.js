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
  const loaded = useRef(false);

  useEffect(() => {
    setValue(readStore(key, initial));
    loaded.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (loaded.current) writeStore(key, value);
  }, [key, value]);

  const update = useCallback((v) => setValue(v), []);
  return [value, update];
}
