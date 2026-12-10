import { isSlowNetwork } from './network';

/**
 * Lightweight route-chunk prefetcher for instant 0ms sidebar navigation.
 * Apps register route -> dynamic import preloader functions at startup, and
 * ShellSidebar / idle schedulers trigger them on hover, focus, or idle time.
 */
const registry = new Map<string, () => Promise<unknown>>();
const prefetched = new Set<string>();

function normalizePath(path: string): string {
  const clean = path.split('?')[0]?.split('#')[0] ?? path;
  return clean.length > 1 && clean.endsWith('/') ? clean.slice(0, -1) : clean;
}

export function registerRoutePrefetchMap(entries: Record<string, () => Promise<unknown>>): void {
  for (const [path, loader] of Object.entries(entries)) {
    registry.set(normalizePath(path), loader);
  }
}

export function prefetchRoute(to: string): void {
  if (typeof window === 'undefined') return;
  const key = normalizePath(to);
  if (prefetched.has(key)) return;
  const loader = registry.get(key);
  if (!loader) return;
  prefetched.add(key);
  void loader().catch(() => {
    prefetched.delete(key);
  });
}

/** Preload a batch of routes for the current dashboard during browser idle time (skipped on 1G/2G/Save-Data). */
export function scheduleIdlePrefetch(prefix: string): void {
  if (typeof window === 'undefined' || isSlowNetwork()) return;
  const normPrefix = normalizePath(prefix);
  const run = () => {
    for (const key of registry.keys()) {
      if (key === normPrefix || key.startsWith(`${normPrefix}/`)) {
        prefetchRoute(key);
      }
    }
  };
  const win = window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number };
  if (typeof win.requestIdleCallback === 'function') {
    win.requestIdleCallback(run, { timeout: 1200 });
  } else {
    window.setTimeout(run, 350);
  }
}
