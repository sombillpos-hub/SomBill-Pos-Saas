import { useCallback, useEffect, useRef, useState } from 'react';
import { friendlyError } from '@sombill/api-client/supabase';

export interface QueryState<T> {
  data: T | undefined;
  error: string | null;
  loading: boolean;
  reload: () => Promise<void>;
  setData: (updater: (prev: T | undefined) => T | undefined) => void;
}

export interface QueryOptions {
  /** Optional cache key enabling 0ms stale-while-revalidate across route switches. */
  cacheKey?: string;
  /** How long cached data is considered fresh (ms). Default 30_000ms. */
  staleMs?: number;
}

interface CacheEntry<T> {
  data: T;
  ts: number;
}

const queryCache = new Map<string, CacheEntry<unknown>>();
const isTestEnv =
  (typeof import.meta !== 'undefined' && (import.meta as { env?: { MODE?: string } }).env?.MODE === 'test') ||
  (typeof process !== 'undefined' && Boolean(process.env?.VITEST));

/** Clear in-memory SWR query cache (e.g. on logout or branch switch). */
export function clearQueryCache(prefix?: string): void {
  if (!prefix) {
    queryCache.clear();
    return;
  }
  for (const key of queryCache.keys()) {
    if (key.startsWith(prefix)) queryCache.delete(key);
  }
}

/**
 * Async data hook with race protection, silent background revalidation when
 * dependencies change, and optional cross-navigation SWR caching.
 */
export function useQuery<T>(fn: () => Promise<T>, deps: unknown[], opts?: QueryOptions): QueryState<T> {
  const cacheKey = !isTestEnv ? opts?.cacheKey : undefined;
  const staleMs = opts?.staleMs ?? 30_000;
  const cached = cacheKey ? (queryCache.get(cacheKey) as CacheEntry<T> | undefined) : undefined;

  const [data, setDataState] = useState<T | undefined>(() => cached?.data);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(() => cached === undefined);
  const seq = useRef(0);
  const fnRef = useRef(fn);
  const hasDataRef = useRef(cached !== undefined);
  fnRef.current = fn;
  hasDataRef.current = data !== undefined;

  const run = useCallback(async (silent = false) => {
    const id = ++seq.current;
    if (!silent && !hasDataRef.current) setLoading(true);
    setError(null);
    try {
      const result = await fnRef.current();
      if (id === seq.current) {
        setDataState(result);
        if (cacheKey) queryCache.set(cacheKey, { data: result, ts: Date.now() });
      }
    } catch (e) {
      if (id === seq.current) setError(friendlyError(e));
    } finally {
      if (id === seq.current) setLoading(false);
    }
  }, [cacheKey]);

  useEffect(() => {
    if (cacheKey) {
      const hit = queryCache.get(cacheKey) as CacheEntry<T> | undefined;
      if (hit !== undefined) {
        setDataState(hit.data);
        setLoading(false);
        if (Date.now() - hit.ts < staleMs) {
          // Fresh enough: revalidate silently in background without blocking UI
          void run(true);
          return;
        }
        void run(true);
        return;
      }
    }
    void run(hasDataRef.current);
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps

  const reload = useCallback(() => run(true), [run]);
  const setData = useCallback(
    (u: (prev: T | undefined) => T | undefined) =>
      setDataState((prev) => {
        const next = u(prev);
        if (cacheKey && next !== undefined) {
          queryCache.set(cacheKey, { data: next, ts: Date.now() });
        }
        return next;
      }),
    [cacheKey],
  );
  return { data, error, loading, reload, setData };
}
