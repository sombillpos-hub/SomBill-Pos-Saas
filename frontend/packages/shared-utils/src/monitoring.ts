type ErrorContext = Record<string, unknown>;

interface ParsedDsn {
  endpoint: string;
  key: string;
}

function parseSentryDsn(dsn: string): ParsedDsn | null {
  try {
    const u = new URL(dsn.trim());
    const key = u.username;
    const projectId = u.pathname.replace(/^\/+/, '').split('/')[0];
    if (!key || !projectId) return null;
    return {
      endpoint: `${u.protocol}//${u.host}/api/${projectId}/envelope/`,
      key,
    };
  } catch {
    return null;
  }
}

export function isSentryConfigured(): boolean {
  const dsn = import.meta.env?.VITE_SENTRY_DSN as string | undefined;
  return Boolean(dsn && parseSentryDsn(dsn));
}

function normalizeError(err: unknown): { type: string; value: string; stack?: string } {
  if (err instanceof Error) {
    return { type: err.name || 'Error', value: err.message || 'Unknown error', stack: err.stack };
  }
  return { type: 'Error', value: typeof err === 'string' ? err : JSON.stringify(err) };
}

/**
 * Lightweight zero-dependency Sentry Envelope reporter.
 * Active whenever VITE_SENTRY_DSN is configured in the environment.
 */
export function captureException(error: unknown, context?: ErrorContext): void {
  const dsn = import.meta.env?.VITE_SENTRY_DSN as string | undefined;
  if (!dsn || typeof fetch === 'undefined') return;
  const parsed = parseSentryDsn(dsn);
  if (!parsed) return;

  const norm = normalizeError(error);
  const eventId =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(16)}${Math.random().toString(16).slice(2, 18)}`.padEnd(32, '0').slice(0, 32);

  const header = JSON.stringify({
    event_id: eventId,
    sent_at: new Date().toISOString(),
    dsn: dsn.trim(),
  });
  const itemHeader = JSON.stringify({ type: 'event' });
  const payload = JSON.stringify({
    event_id: eventId,
    timestamp: Date.now() / 1000,
    platform: 'javascript',
    level: 'error',
    environment: import.meta.env?.MODE || 'production',
    tags: {
      app: 'sombill-dashboards',
      online: typeof navigator !== 'undefined' ? String(navigator.onLine) : 'unknown',
    },
    extra: {
      url: typeof window !== 'undefined' ? window.location.href : undefined,
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : undefined,
      stack: norm.stack,
      ...context,
    },
    exception: {
      values: [{ type: norm.type, value: norm.value }],
    },
  });

  const body = `${header}\n${itemHeader}\n${payload}`;
  void fetch(`${parsed.endpoint}?sentry_key=${encodeURIComponent(parsed.key)}&sentry_version=7`, {
    method: 'POST',
    body,
    keepalive: true,
    mode: 'cors',
  }).catch(() => undefined);
}

let initialized = false;

/** Installs global window error & unhandled promise rejection listeners once on startup. */
export function initErrorMonitoring(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  window.addEventListener('error', (event) => {
    captureException(event.error ?? event.message, {
      source: 'window.onerror',
      filename: event.filename,
      lineno: event.lineno,
      colno: event.colno,
    });
  });
  window.addEventListener('unhandledrejection', (event) => {
    captureException(event.reason, { source: 'unhandledrejection' });
  });
}
