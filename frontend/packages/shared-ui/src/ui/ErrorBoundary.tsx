import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';
import { captureException, isSentryConfigured } from '@sombill/shared-utils/monitoring';

interface Props {
  children: ReactNode;
  /** When this key changes (e.g. route pathname), the boundary resets automatically. */
  resetKey?: string;
}

interface State {
  hasError: boolean;
  message: string;
}

const CHUNK_ERROR_RE =
  /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk .* failed|error loading dynamically imported module|Unable to preload CSS/i;
const RELOAD_KEY = 'sombill_chunk_reload_at';

function clearCachesAndReload() {
  if (typeof window === 'undefined') return;
  const finish = () => window.location.reload();
  if ('caches' in window) {
    void caches
      .keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .catch(() => undefined)
      .finally(finish);
  } else {
    finish();
  }
}

function tryAutoRecoverChunkError(error: Error): boolean {
  if (typeof window === 'undefined' || !CHUNK_ERROR_RE.test(error?.message ?? '')) return false;
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0);
    if (Date.now() - last < 30_000) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
    clearCachesAndReload();
    return true;
  } catch {
    return false;
  }
}

/**
 * Global runtime ErrorBoundary so an unexpected exception on any POS tablet or browser
 * renders a clean recovery screen instead of a blank page.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' };
  }

  componentDidUpdate(prevProps: Props) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, message: '' });
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[SomBill ErrorBoundary]', {
      message: error?.message,
      pathname: typeof window !== 'undefined' ? window.location.pathname : '',
      stack: error?.stack,
      componentStack: info.componentStack,
    });
    if (tryAutoRecoverChunkError(error)) return;
    captureException(error, { componentStack: info.componentStack });
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0c0407] p-6 text-slate-100">
        <div className="w-full max-w-md rounded-3xl border border-orange-500/30 bg-[#16070c] p-7 text-center shadow-2xl">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#dc2626] to-[#f97316] text-white shadow-lg">
            <AlertTriangle className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-black text-white">Something went wrong</h1>
          <p className="mt-2 text-sm text-slate-300">
            SomBill caught an unexpected screen error. Your saved orders and database records are safe.
          </p>
          {isSentryConfigured() && (
            <p className="mt-1.5 font-mono text-[11px] text-emerald-300">
              Automatically reported to SomBill error monitoring.
            </p>
          )}
          {this.state.message && (
            <p className="mt-3 rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-amber-300">
              {this.state.message}
            </p>
          )}
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={clearCachesAndReload}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#dc2626] to-[#f97316] px-4 py-2.5 text-sm font-bold text-white shadow-lg"
            >
              <RotateCcw className="h-4 w-4" /> Reload screen
            </button>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.assign('/');
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-sm font-bold text-white"
            >
              <Home className="h-4 w-4" /> Go home
            </button>
          </div>
        </div>
      </div>
    );
  }
}
