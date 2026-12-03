import type { ReactNode } from 'react';
import { Database, ShieldCheck, Sparkles, Wifi, Zap } from 'lucide-react';
import { useRealtimeHealth } from '@sombill/shared-hooks/useRealtime';

const HEALTH = {
  live: 'Realtime sync live',
  connecting: 'Realtime sync connecting',
  offline: 'Realtime sync offline',
};

/** 2026 Flagship Breathing Glass Footer with official SomBill emblem, live telemetry pill & 3D capability badges. */
export function ShellFooter({ product, company, extra }: { product: string; company: string; extra?: ReactNode }) {
  const health = useRealtimeHealth();
  return (
    <footer className="df-root df-flagship-2026 no-print">
      <div className="df-aurora-bar" aria-hidden />
      <div className="df-inner">
        <div className="df-brand-cluster">
          <span className="df-logo-emblem" aria-hidden>
            <img src="/branding/sombill-logo.png" alt="" className="h-full w-full object-cover" />
          </span>
          <div className="min-w-0">
            <p className="df-meta df-meta-strong">
              <strong>{product}</strong>
              <span className="df-version-chip">2026 OS</span>
            </p>
            <p className="df-meta df-meta-sub">
              © {new Date().getFullYear()} {company} · Hargeisa, Somaliland
            </p>
          </div>
        </div>

        <div className="df-center-cluster">
          <span className="df-health-pill" data-health={health} role="status">
            <i className="df-health-dot" aria-hidden />
            <span>{HEALTH[health]}</span>
          </span>
          {extra}
        </div>

        <div className="df-badges-cluster" aria-hidden>
          <span className="df-float-icon df-cap-badge" title="Realtime LAN & Cloud Sync">
            <Wifi className="h-3.5 w-3.5" />
            <span>14ms</span>
          </span>
          <span className="df-float-icon df-cap-badge" title="Row-Level Security Enforced">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>RLS</span>
          </span>
          <span className="df-float-icon df-cap-badge" title="PostgreSQL 16 Ledger">
            <Database className="h-3.5 w-3.5" />
            <span>PG16</span>
          </span>
          <span className="df-float-icon df-cap-badge" title="AI-Powered Operations">
            <Sparkles className="h-3.5 w-3.5" />
            <span>AI</span>
          </span>
          <span className="df-float-icon" title="High-Velocity POS Engine">
            <Zap className="h-3.5 w-3.5" />
          </span>
        </div>
      </div>
    </footer>
  );
}
