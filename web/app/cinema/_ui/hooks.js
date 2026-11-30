"use client";

// Hook dung chung cho /cinema va /cinema/[id]: phien (admin / khach) + kho media + metadata TMDB.
import { useCallback, useEffect, useMemo, useState } from "react";
import { CLIENT_HEADER, CLIENT_HEADER_VALUE } from "@/lib/site";
import { api } from "../../_lib/api";
import { loadVault, setVaultAuth, useTable } from "../../_lib/vault";

// --------------------------------------------------------------------------- phien
let sessionPromise = null; // 1 request /api/session cho ca 2 trang (chuyen trang khong goi lai)

/** -> { ready, admin }. Dong thoi khoi dong kho local-first (admin: dong bo Turso; khach: danh sach dung chung). */
export function useCinemaSession() {
  const [state, setState] = useState({ ready: false, admin: false });
  useEffect(() => {
    let alive = true;
    loadVault();
    sessionPromise ||= api("/api/session").catch(() => ({ role: "guest" }));
    sessionPromise.then((s) => {
      const admin = s?.role === "admin";
      setVaultAuth(admin);
      if (alive) setState({ ready: true, admin });
    });
    return () => { alive = false; };
  }, []);
  return state;
}

/** Cac tap / nguon admin da them (media_items kind "episode"), co the loc theo 1 tua TMDB. */
export function useEpisodes(tmdbId) {
  const media = useTable("media_items");
  return useMemo(() => media
    .filter((m) => m.kind === "episode" && m.meta?.tmdb && (!tmdbId || m.meta.tmdb === tmdbId))
    .sort((a, b) => (a.meta.season ?? 0) - (b.meta.season ?? 0) || (a.meta.episode ?? 0) - (b.meta.episode ?? 0) || a.created_at - b.created_at),
  [media, tmdbId]);
}

// --------------------------------------------------------------------------- TMDB (qua /api/movies)
const cache = new Map(); // url -> Promise<data>

export class TmdbClientError extends Error {
  constructor(message, status, configured) {
    super(message);
    this.status = status;
    this.configured = configured;
  }
}

export function fetchTmdb(path) {
  if (!cache.has(path)) {
    const p = fetch(path, { credentials: "same-origin", headers: { [CLIENT_HEADER]: CLIENT_HEADER_VALUE } })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const msg = res.status === 429 ? "Quá nhiều yêu cầu – đợi một chút rồi thử lại." : data.error || `HTTP ${res.status}`;
          throw new TmdbClientError(msg, res.status, data.configured !== false);
        }
        return data;
      })
      .catch((err) => {
        cache.delete(path); // loi -> lan sau thu lai
        throw err instanceof TmdbClientError ? err : new TmdbClientError("Mất kết nối – kiểm tra mạng rồi thử lại.", 0, true);
      });
    cache.set(path, p);
    if (cache.size > 80) cache.delete(cache.keys().next().value);
  }
  return cache.get(path);
}

/** -> { data, error, loading } ; path null = khong tai. */
export function useTmdb(path) {
  const [tick, setTick] = useState(0); // retry() -> tang tick -> tai lai
  const [state, setState] = useState({ data: null, error: null, loading: Boolean(path), path });
  if (state.path !== path) setState({ data: null, error: null, loading: Boolean(path), path });
  useEffect(() => {
    if (!path) return undefined;
    let alive = true;
    fetchTmdb(path).then(
      (data) => alive && setState({ data, error: null, loading: false, path }),
      (error) => alive && setState({ data: null, error, loading: false, path }),
    );
    return () => { alive = false; };
  }, [path, tick]);
  const retry = useCallback(() => {
    setState((s) => ({ ...s, error: null, loading: true }));
    setTick((t) => t + 1);
  }, []);
  return { ...state, retry };
}

/** Ten hien thi cua 1 nguon: "S1 · T3 · Vietsub" / "Phần 2" / nhan admin dat. */
export function episodeLabel(item, type) {
  const m = item.meta || {};
  const parts = [];
  if (type === "tv") {
    if (m.season != null) parts.push(`Mùa ${m.season}`);
    if (m.episode != null) parts.push(`Tập ${m.episode}`);
  } else if (m.episode != null) parts.push(`Phần ${m.episode}`);
  if (m.label) parts.push(m.label);
  return parts.join(" · ") || item.title;
}
