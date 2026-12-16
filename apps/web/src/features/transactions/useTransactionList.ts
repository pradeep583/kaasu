import { useCallback, useEffect, useRef, useState } from "react";
import type { Transaction, TransactionPage } from "@fin/shared";
import { cache } from "../../lib/api";

const PAGE = 40;
const pagePath = (query: string, from: number, limit: number) => `/transactions?${query}${query ? "&" : ""}cursor=${from}&limit=${limit}`;

/**
 * Pages through GET /transactions. Changing the query starts over; `loadMore` appends the next page;
 * `reload` refetches everything already loaded in one request (so a scroll position survives an edit).
 * Out-of-date responses are ignored, so fast filter changes never show stale rows.
 */
export function useTransactionList(query: string) {
  // The first page as last seen, so coming back to this screen is instant.
  const [first] = useState(() => cache.peek<TransactionPage>(pagePath(query, 0, PAGE)));
  const [items, setItems] = useState<Transaction[]>(first?.items ?? []);
  const [cursor, setCursor] = useState<number | null>(first ? first.nextCursor : 0);
  const [total, setTotal] = useState(first?.total ?? 0);
  const [totals, setTotals] = useState(first?.totals ?? { inPaise: 0, outPaise: 0 });
  const [loading, setLoading] = useState(!first);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const token = useRef(0);
  const loaded = useRef(0);
  loaded.current = items.length;

  const fetchPage = useCallback((from: number, limit: number) => cache.read<TransactionPage>(pagePath(query, from, limit)), [query]);

  useEffect(() => {
    const mine = ++token.current;
    const show = (r: TransactionPage) => {
      setItems(r.items);
      setCursor(r.nextCursor);
      setTotal(r.total);
      setTotals(r.totals);
    };
    const saved = cache.peek<TransactionPage>(pagePath(query, 0, PAGE));
    if (saved) show(saved);
    else {
      setItems([]);
      setCursor(0);
    }
    setLoading(!saved);
    fetchPage(0, PAGE)
      .then((r) => {
        if (mine !== token.current) return;
        show(r);
        setError(null);
      })
      .catch((e: Error) => mine === token.current && setError(e.message))
      .finally(() => mine === token.current && setLoading(false));
  }, [fetchPage, query]);

  const loadMore = useCallback(() => {
    if (cursor === null || loading || loadingMore) return;
    const mine = token.current;
    setLoadingMore(true);
    fetchPage(cursor, PAGE)
      .then((r) => {
        if (mine !== token.current) return;
        setItems((prev) => {
          const seen = new Set(prev.map((t) => t.id));
          return [...prev, ...r.items.filter((t) => !seen.has(t.id))];
        });
        setCursor(r.nextCursor);
      })
      .catch((e: Error) => mine === token.current && setError(e.message))
      .finally(() => setLoadingMore(false));
  }, [cursor, loading, loadingMore, fetchPage]);

  const reload = useCallback(async () => {
    const mine = ++token.current;
    try {
      const r = await fetchPage(0, Math.min(200, Math.max(PAGE, loaded.current)));
      if (mine !== token.current) return;
      setItems(r.items);
      setCursor(r.nextCursor);
      setTotal(r.total);
      setTotals(r.totals);
      setError(null);
    } catch (e) {
      if (mine === token.current) setError((e as Error).message);
    }
  }, [fetchPage]);

  /** Show a change at once; the caller reloads afterwards to get the server's version. */
  const patch = useCallback((id: string, changes: Partial<Transaction>) => setItems((prev) => prev.map((t) => (t.id === id ? { ...t, ...changes } : t))), []);

  return { patch, items, total, totals, loading, loadingMore, error, hasMore: cursor !== null, loadMore, reload };
}
