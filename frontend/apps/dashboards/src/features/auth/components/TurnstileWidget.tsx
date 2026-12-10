import { useEffect, useRef } from 'react';
import { isProductionRuntime } from '@sombill/shared-utils/env';

interface TurnstileApi {
  render: (
    container: HTMLElement,
    opts: {
      sitekey: string;
      theme?: 'light' | 'dark' | 'auto';
      callback?: (token: string) => void;
      'expired-callback'?: () => void;
      'error-callback'?: () => void;
    },
  ) => string;
  remove: (widgetId: string) => void;
}

const SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim() || '';
export const turnstileEnabled = Boolean(SITE_KEY) && isProductionRuntime();

let scriptPromise: Promise<void> | null = null;
function loadTurnstileScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if ((window as unknown as { turnstile?: TurnstileApi }).turnstile) return Promise.resolve();
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Failed to load Turnstile'));
    document.head.appendChild(s);
  });
  return scriptPromise;
}

/**
 * Cloudflare Turnstile bot-protection widget.
 * Active automatically when `VITE_TURNSTILE_SITE_KEY` is configured in the environment.
 */
export function TurnstileWidget({
  onToken,
  resetKey,
}: {
  onToken: (token: string | null) => void;
  resetKey?: number;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const onTokenRef = useRef(onToken);
  onTokenRef.current = onToken;

  useEffect(() => {
    if (!turnstileEnabled || !hostRef.current) return;
    let active = true;
    let widgetId: string | null = null;
    onTokenRef.current(null);

    void loadTurnstileScript()
      .then(() => {
        const api = (window as unknown as { turnstile?: TurnstileApi }).turnstile;
        if (!active || !api || !hostRef.current) return;
        widgetId = api.render(hostRef.current, {
          sitekey: SITE_KEY,
          theme: 'dark',
          callback: (token) => onTokenRef.current(token),
          'expired-callback': () => onTokenRef.current(null),
          'error-callback': () => onTokenRef.current(null),
        });
      })
      .catch(() => onTokenRef.current(null));

    return () => {
      active = false;
      const api = (window as unknown as { turnstile?: TurnstileApi }).turnstile;
      if (widgetId && api) {
        try {
          api.remove(widgetId);
        } catch {
          /* ignore */
        }
      }
    };
  }, [resetKey]);

  if (!turnstileEnabled) return null;
  return <div ref={hostRef} className="my-2 flex min-h-[65px] items-center justify-center" />;
}
