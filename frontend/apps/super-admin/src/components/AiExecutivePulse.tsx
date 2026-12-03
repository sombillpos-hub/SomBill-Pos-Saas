import { Link } from 'react-router-dom';
import { Building2, CheckCircle2, Coins, ShieldAlert, Sparkles } from 'lucide-react';
import { HQ } from '../layouts/navigation';

type Props = {
  branchCount: number;
  openRegisters: number;
  openAlertsCount: number;
  unconvertedCount: number;
  occupancyPct: number | null;
};

export function AiExecutivePulse({
  branchCount,
  openRegisters,
  openAlertsCount,
  unconvertedCount,
  occupancyPct,
}: Props) {
  const items: {
    id: string;
    tone: 'red' | 'amber' | 'green';
    icon: typeof Sparkles;
    title: string;
    detail: string;
    to: string;
    cta: string;
  }[] = [];

  if (openAlertsCount > 0) {
    items.push({
      id: 'risk-alerts',
      tone: 'red',
      icon: ShieldAlert,
      title: `${openAlertsCount} active risk & audit alert${openAlertsCount === 1 ? '' : 's'}`,
      detail: 'High-value voids, refunds, or branch anomalies flagged for HQ review.',
      to: `${HQ}/audit`,
      cta: 'Review audit',
    });
  }

  if (branchCount > 0 && openRegisters === 0) {
    items.push({
      id: 'no-registers',
      tone: 'amber',
      icon: Building2,
      title: 'No open cashier registers right now',
      detail: `0 active terminals across ${branchCount} branch${branchCount === 1 ? '' : 'es'}. Check shift openings.`,
      to: `${HQ}/terminals`,
      cta: 'View terminals',
    });
  }

  if (unconvertedCount > 0) {
    items.push({
      id: 'fx-missing',
      tone: 'amber',
      icon: Coins,
      title: `${unconvertedCount} currency without exchange rate`,
      detail: 'Add an FX rate in Platform Controls to consolidate every branch into HQ totals.',
      to: `${HQ}/settings`,
      cta: 'Set FX rates',
    });
  }

  if (items.length === 0) {
    items.push({
      id: 'hq-healthy',
      tone: 'green',
      icon: CheckCircle2,
      title: 'All branches operating cleanly',
      detail: `${branchCount} branch${branchCount === 1 ? '' : 'es'} · ${openRegisters} open register${openRegisters === 1 ? '' : 's'} · ${occupancyPct ?? 0}% floor occupancy · zero active risk alerts.`,
      to: `${HQ}/revenue`,
      cta: 'Revenue HQ',
    });
  }

  return (
    <section aria-label="AI Executive Pulse" className="card relative overflow-hidden p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-[#dc2626] to-[#f97316] text-white shadow-sm">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-extrabold tracking-tight text-brand-text">SomBill AI Executive HQ Pulse</h2>
            <p className="text-[11px] text-slate-500">Multi-branch command telemetry · risk, registers & FX health</p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          Multi-Branch Live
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
