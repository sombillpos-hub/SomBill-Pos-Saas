type NetConnection = {
  effectiveType?: 'slow-2g' | '2g' | '3g' | '4g';
  saveData?: boolean;
  addEventListener?: (type: string, fn: () => void) => void;
  removeEventListener?: (type: string, fn: () => void) => void;
};

function getConn(): NetConnection | undefined {
  if (typeof navigator === 'undefined') return undefined;
  return (navigator as unknown as { connection?: NetConnection }).connection;
}

export function isSlowNetwork(): boolean {
  const c = getConn();
  if (!c) return false;
  return Boolean(c.saveData || c.effectiveType === 'slow-2g' || c.effectiveType === '2g');
}

export function getAdaptiveDebounce(defaultMs = 400): number {
  return isSlowNetwork() ? Math.max(defaultMs, 1400) : defaultMs;
}

let netInit = false;

/**
 * Keeps `<html data-sb-net="slow|normal">` in sync with the device's live connection
 * (1G/2G/Save-Data vs 3G/4G/5G) so heavy GPU blurs & burst animations automatically pause on slow links.
 */
export function initAdaptiveNetwork(): void {
  if (netInit || typeof document === 'undefined') return;
  netInit = true;
  const apply = () => {
    document.documentElement.setAttribute('data-sb-net', isSlowNetwork() ? 'slow' : 'normal');
  };
  apply();
  const c = getConn();
  c?.addEventListener?.('change', apply);
  if (typeof window !== 'undefined') {
    window.addEventListener('online', apply);
  }
}
