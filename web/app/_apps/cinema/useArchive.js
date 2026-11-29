"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { searchArchive } from "../../_lib/archive";

/**
 * Tim kiem Internet Archive (client goi thang archive.org). Go phim -> doi 500ms moi tim,
 * huy request cu khi doi tu khoa, "Tai them" lay trang ke tiep.
 */
export function useArchive(active, query) {
  const [collection, setCollection] = useState("all");
  const [sort, setSort] = useState("downloads desc");
  const [state, setState] = useState({ items: [], total: 0, page: 0, loading: false, error: "", key: "" });
  const ctrl = useRef(null);

  const run = useCallback(async (page, key) => {
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setState((s) => ({ ...s, loading: true, error: "", ...(page === 1 ? { items: [], total: 0 } : {}) }));
    try {
      const res = await searchArchive({ query, collection, sort, page, signal: c.signal });
      if (c.signal.aborted) return;
      setState((s) => {
        const seen = new Set(page === 1 ? [] : s.items.map((i) => i.id));
        const items = [...(page === 1 ? [] : s.items), ...res.items.filter((i) => !seen.has(i.id))];
        return { items, total: res.total, page, loading: false, error: "", key, pageSize: res.pageSize };
      });
    } catch (err) {
      if (c.signal.aborted) return;
      setState((s) => ({ ...s, loading: false, error: err.name === "AbortError" ? "Internet Archive không phản hồi sau 8 giây" : `Không kết nối được Internet Archive (${err.message})` }));
    }
  }, [query, collection, sort]);

  const key = `${query.trim()}|${collection}|${sort}`;
  useEffect(() => {
    if (!active || state.key === key) return undefined;
    const t = setTimeout(() => run(1, key), query.trim() ? 500 : 0);
    return () => clearTimeout(t);
  }, [active, key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => ctrl.current?.abort(), []);

  return {
    ...state,
    collection, setCollection, sort, setSort,
    hasMore: state.items.length < state.total && state.page > 0,
    loadMore: () => run(state.page + 1, key),
    retry: () => run(1, key),
  };
}
