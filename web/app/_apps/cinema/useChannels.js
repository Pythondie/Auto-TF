"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_SOURCES, SOURCES, customSource, dropLegacyCache, loadSources, mergeChannels } from "../../_lib/iptv";
import { readStore, writeStore } from "../../_lib/storage";

const ENABLED_KEY = "cinema.sources.v2";
const PLAYLISTS_KEY = "cinema.playlists";
const MAX_PLAYLISTS = 12;

/**
 * Quan ly bo gom playlist: nguon dang bat (luu localStorage), playlist ca nhan, tai song song + tien do,
 * gop / khu trung. Moi thu chay tren trinh duyet.
 */
export function useChannels(active) {
  const [enabled, setEnabledState] = useState(null); // null = chua doc localStorage
  const [playlists, setPlaylistsState] = useState([]);
  const [reports, setReports] = useState({}); // id -> ket qua loadSource (khong gom entries)
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(false);
  const results = useRef(new Map()); // id -> entries
  const ctrl = useRef(null);

  useEffect(() => {
    dropLegacyCache();
    const saved = readStore(ENABLED_KEY, null);
    const known = new Set(SOURCES.map((s) => s.id));
    const pls = (readStore(PLAYLISTS_KEY, []) || []).filter((p) => p && typeof p.id === "string" && typeof p.url === "string").slice(0, MAX_PLAYLISTS);
    for (const p of pls) known.add(p.id);
    setPlaylistsState(pls);
    setEnabledState(Array.isArray(saved) ? saved.filter((id) => known.has(id)) : [...DEFAULT_SOURCES, ...pls.map((p) => p.id)]);
    return () => ctrl.current?.abort();
  }, []);

  const allSources = useMemo(() => [...SOURCES, ...playlists.map(customSource)], [playlists]);

  const setEnabled = useCallback((next) => {
    setEnabledState((prev) => {
      const value = typeof next === "function" ? next(prev || []) : next;
      writeStore(ENABLED_KEY, value);
      return value;
    });
  }, []);

  const load = useCallback(async (ids, { force = false } = {}) => {
    const todo = allSources.filter((s) => ids.includes(s.id) && (force || !results.current.has(s.id)));
    if (!todo.length) return;
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setLoading(true);
    setReports((r) => {
      const next = { ...r };
      for (const s of todo) next[s.id] = { ...next[s.id], id: s.id, label: s.label, pending: true };
      return next;
    });
    await loadSources(todo, {
      force,
      signal: c.signal,
      onSource: (res) => {
        if (c.signal.aborted) return;
        if (res.ok) results.current.set(res.id, res.entries);
        const { entries, ...meta } = res; // eslint-disable-line no-unused-vars
        setReports((r) => ({ ...r, [res.id]: { ...meta, pending: false } }));
        setVersion((v) => v + 1); // hien dan tung nguon, khong cho ca 22 nguon
      },
    });
    if (!c.signal.aborted) setLoading(false);
  }, [allSources]);

  // Tab TV mo -> tai cac nguon dang bat chua co (cache IndexedDB 12h nen thuong rat nhanh)
  const enabledKey = enabled ? enabled.join(",") : "";
  useEffect(() => {
    if (active && enabled) load(enabled);
  }, [active, enabledKey, load]); // eslint-disable-line react-hooks/exhaustive-deps

  const merged = useMemo(() => {
    if (!enabled) return { channels: [], duplicates: 0 };
    const order = allSources.filter((s) => enabled.includes(s.id) && results.current.has(s.id));
    return mergeChannels(order.map((s) => ({ id: s.id, entries: results.current.get(s.id) })));
  }, [enabledKey, version, allSources]); // eslint-disable-line react-hooks/exhaustive-deps

  const addPlaylist = useCallback((label, url) => {
    let u;
    try {
      u = new URL(url.trim());
    } catch {
      throw new Error("Link playlist không hợp lệ");
    }
    if (u.protocol !== "https:") throw new Error("Chỉ nhận playlist https:// (CSP chặn http)");
    if (playlists.some((p) => p.url === u.href)) throw new Error("Playlist này đã có");
    if (playlists.length >= MAX_PLAYLISTS) throw new Error(`Tối đa ${MAX_PLAYLISTS} playlist cá nhân`);
    const p = { id: `pl-${Date.now().toString(36)}`, label: (label.trim() || u.pathname.split("/").pop() || u.hostname).slice(0, 40), url: u.href };
    const next = [...playlists, p];
    setPlaylistsState(next);
    writeStore(PLAYLISTS_KEY, next);
    setEnabled((prev) => [...prev, p.id]);
  }, [playlists, setEnabled]);

  const removePlaylist = useCallback((id) => {
    const next = playlists.filter((p) => p.id !== id);
    setPlaylistsState(next);
    writeStore(PLAYLISTS_KEY, next);
    results.current.delete(id);
    setEnabled((prev) => prev.filter((x) => x !== id));
    setReports((r) => {
      const { [id]: _drop, ...rest } = r; // eslint-disable-line no-unused-vars
      return rest;
    });
  }, [playlists, setEnabled]);

  const enabledSet = useMemo(() => new Set(enabled || []), [enabled]);
  const progress = useMemo(() => {
    const ids = enabled || [];
    const done = ids.filter((id) => reports[id] && !reports[id].pending).length;
    const failed = ids.filter((id) => reports[id] && !reports[id].pending && !reports[id].ok).length;
    return { done, total: ids.length, failed };
  }, [enabled, reports]);

  return {
    ready: enabled !== null,
    sources: allSources,
    enabled: enabledSet,
    setEnabled,
    playlists,
    addPlaylist,
    removePlaylist,
    reports,
    loading,
    progress,
    channels: merged.channels,
    duplicates: merged.duplicates,
    reload: () => enabled && load(enabled, { force: true }),
  };
}
