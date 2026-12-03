import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';
import { captureException, isSentryConfigured } from '@sombill/shared-utils/monitoring';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

const CHUNK_ERROR_RE =
  /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk .* failed|error loading dynamically imported module/i;
const RELOAD_KEY = 'sombill_chunk_reload_at';

function tryAutoRecoverChunkError(error: Error): boolean {
  if (typeof window === 'undefined' || !CHUNK_ERROR_RE.test(error?.message ?? '')) return false;
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0);
    if (Date.now() - last < 15_000) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
    window.location.reload();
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

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (tryAutoRecoverChunkError(error)) return;
    captureException(error, { componentStack: info.componentStack });
    if (import.meta.env.DEV) {
      console.error('SomBill ErrorBoundary caught:', error, info);
    }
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
              onClick={() => window.location.reload()}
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
