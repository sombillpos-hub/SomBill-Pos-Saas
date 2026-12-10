/**
 * Returns true ONLY when the app is running in a deployed production build on the internet
 * (never on localhost / 127.0.0.1 / dev server / Vitest).
 */
export function isProductionRuntime(): boolean {
  if (typeof import.meta !== 'undefined') {
    const env = (import.meta as { env?: { PROD?: boolean; MODE?: string } }).env;
    if (env?.MODE === 'test' || !env?.PROD) return false;
  }
  if (typeof process !== 'undefined' && process.env?.VITEST) return false;
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.endsWith('.local')) {
    return false;
  }
  return true;
}
