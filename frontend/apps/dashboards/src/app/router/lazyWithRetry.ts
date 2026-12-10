import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import { captureException } from '@sombill/shared-utils/monitoring';

export const CHUNK_RELOAD_KEY = 'sombill_chunk_reload_at';
const RELOAD_COOLDOWN_MS = 30_000;

export const CHUNK_ERROR_RE =
  /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk .* failed|error loading dynamically imported module|Unable to preload CSS/i;

export function isChunkLoadError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return CHUNK_ERROR_RE.test(msg);
}

/**
 * Clears stale Service Worker shell caches and performs a single guarded reload
 * so a browser tab left open across a new Vercel deployment fetches fresh HTML + chunks.
 * Returns true if a reload was triggered, false if blocked by the anti-loop cooldown.
 */
export function triggerGuardedChunkReload(reason: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) ?? 0);
    if (Date.now() - last < RELOAD_COOLDOWN_MS) {
      console.warn('[SomBill] Chunk reload suppressed (cooldown active):', reason);
      return false;
    }
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
    console.warn('[SomBill] Stale deployment chunk detected; clearing caches and reloading:', reason);
    const finishReload = () => window.location.reload();
    if ('caches' in window) {
      void caches
        .keys()
        .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
        .catch(() => undefined)
        .finally(finishReload);
    } else {
      finishReload();
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Drop-in replacement for React.lazy() that:
 * 1. Retries once after a brief delay for transient mobile/2G/3G network blips.
 * 2. On stale-deployment chunk errors, safely reloads the app (with loop protection)
 *    instead of crashing the entire dashboard into an ErrorBoundary.
 * 3. Logs structured diagnostics for any genuine import failure.
 */
export type PreloadableLazy<T extends ComponentType<any>> = LazyExoticComponent<T> & { // eslint-disable-line @typescript-eslint/no-explicit-any
  preload: () => Promise<{ default: T }>;
};

export function lazyWithRetry<T extends ComponentType<any>>( // eslint-disable-line @typescript-eslint/no-explicit-any
  factory: () => Promise<{ default: T }>,
  chunkName: string,
): PreloadableLazy<T> {
  const load = async () => {
    try {
      return await factory();
    } catch (firstErr) {
      if (!isChunkLoadError(firstErr)) {
        console.error(`[SomBill] Dynamic import failed for ${chunkName}:`, firstErr);
        throw firstErr;
      }

      // Retry once after 400ms in case of a brief network drop
      await new Promise((r) => setTimeout(r, 400));
      try {
        return await factory();
      } catch (secondErr) {
        console.error(`[SomBill] Dynamic import retry failed for ${chunkName}:`, secondErr);
        captureException(secondErr instanceof Error ? secondErr : new Error(String(secondErr)), {
          chunkName,
          pathname: typeof window !== 'undefined' ? window.location.pathname : '',
        });

        if (isChunkLoadError(secondErr) && triggerGuardedChunkReload(chunkName)) {
          // Hold Suspense loader while the browser reloads fresh HTML & assets
          return new Promise<{ default: T }>(() => undefined);
        }
        throw secondErr;
      }
    }
  };
  const Component = lazy(load) as PreloadableLazy<T>;
  Component.preload = load;
  return Component;
}
