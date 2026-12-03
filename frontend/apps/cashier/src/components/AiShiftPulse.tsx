import { Link } from 'react-router-dom';
import { CheckCircle2, CreditCard, Hourglass, Sparkles, Timer } from 'lucide-react';
import { formatMoney } from '@sombill/shared-utils/format';

type Props = {
  currency: string;
  shiftOpen: boolean;
  shiftRequired: boolean;
  pendingVerification: number;
  unpaidOrders: number;
  partialOrders: number;
  collectPct: number;
  activeOrders: number;
};

export function AiShiftPulse({
  currency,
  shiftOpen,
  shiftRequired,
  pendingVerification,
  unpaidOrders,
  partialOrders,
  collectPct,
  activeOrders,
}: Props) {
  const money = (n: number) => formatMoney(n, currency);

  const items: {
    id: string;
    tone: 'red' | 'amber' | 'green';
    icon: typeof Sparkles;
    title: string;
    detail: string;
    to: string;
    cta: string;
  }[] = [];

  if (!shiftOpen && shiftRequired) {
    items.push({
      id: 'shift-closed',
      tone: 'red',
      icon: Timer,
      title: 'Cash drawer shift is closed',
      detail: 'Open your register shift before recording payments or issuing refunds.',
      to: '/cashier/shift',
      cta: 'Open shift',
    });
  }

  if (pendingVerification > 0) {
    items.push({
      id: 'mobile-verify',
      tone: 'amber',
      icon: Hourglass,
      title: `${money(pendingVerification)} awaiting mobile money verification`,
      detail: 'Confirm EVC Plus, Zaad, or Somtel merchant SMS to count as collected.',
      to: '/cashier/payments',
      cta: 'Verify now',
    });
  }

  if (unpaidOrders + partialOrders > 0) {
    items.push({
      id: 'open-bills',
      tone: 'amber',
      icon: CreditCard,
      title: `${unpaidOrders + partialOrders} unpaid or partial bill${unpaidOrders + partialOrders === 1 ? '' : 's'}`,
      detail: `${unpaidOrders} unpaid · ${partialOrders} partial · ${activeOrders} active on floor.`,
      to: '/cashier/bills',
      cta: 'Open bills',
    });
  }

  if (items.length === 0) {
    items.push({
      id: 'healthy',
      tone: 'green',
      icon: CheckCircle2,
      title: 'Counter operations running smoothly',
      detail: `${collectPct}% collection rate · ${activeOrders} active order${activeOrders === 1 ? '' : 's'} · zero pending verifications.`,
      to: '/cashier/new-sale',
      cta: 'New sale',
    });
  }

  return (
    <section
      aria-label="AI Shift Pulse"
      className="card relative overflow-hidden p-4 sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-[#dc2626] to-[#f97316] text-white shadow-sm">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-extrabold tracking-tight text-brand-text">SomBill AI Shift Pulse</h2>
            <p className="text-[11px] text-slate-500">Live counter telemetry · drawer, mobile money & open bills</p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          Live Sync
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {items.map((item) => {
          const Icon = item.icon;
          const toneStyle =
            item.tone === 'red'
              ? 'border-red-200/80 bg-red-50/70 dark:border-red-500/25 dark:bg-red-500/10'
              : item.tone === 'amber'
                ? 'border-amber-200/80 bg-amber-50/70 dark:border-amber-500/25 dark:bg-amber-500/10'
                : 'border-emerald-200/80 bg-emerald-50/70 dark:border-emerald-500/25 dark:bg-emerald-500/10';
          const iconTone =
            item.tone === 'red'
              ? 'text-red-600 dark:text-red-400'
              : item.tone === 'amber'
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-emerald-600 dark:text-emerald-400';

          return (
            <div
              key={item.id}
              className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 transition-all hover:shadow-sm ${toneStyle}`}
            >
              <div className="flex min-w-0 items-start gap-2.5">
                <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconTone}`} />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-brand-text">{item.title}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-600 dark:text-slate-300">{item.detail}</p>
                </div>
              </div>
              <Link
                to={item.to}
                className="shrink-0 rounded-lg bg-white/90 px-2.5 py-1.5 text-[11px] font-bold text-slate-900 shadow-sm ring-1 ring-slate-200/80 transition hover:bg-white dark:bg-white/10 dark:text-white dark:ring-white/15 dark:hover:bg-white/20"
              >
                {item.cta}
              </Link>
            </div>
          );
        })}
      </div>
    </section>
  );
}
