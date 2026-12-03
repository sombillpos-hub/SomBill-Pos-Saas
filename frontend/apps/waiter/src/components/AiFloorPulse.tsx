import { Link } from 'react-router-dom';
import { BellRing, CheckCircle2, ChefHat, Clock, Sparkles, Timer } from 'lucide-react';

type Props = {
  onShift: boolean;
  readyCount: number;
  kitchenCount: number;
  billRequestsCount: number;
  availableTables: number;
  occupiedTables: number;
};

export function AiFloorPulse({
  onShift,
  readyCount,
  kitchenCount,
  billRequestsCount,
  availableTables,
  occupiedTables,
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

  if (readyCount > 0) {
    items.push({
      id: 'ready-pickup',
      tone: 'amber',
      icon: ChefHat,
      title: `${readyCount} order${readyCount === 1 ? '' : 's'} ready at kitchen pass`,
      detail: 'Pick up and mark served right away so food arrives hot.',
      to: '/waiter/kitchen',
      cta: 'Kitchen board',
    });
  }

  if (billRequestsCount > 0) {
    items.push({
      id: 'bills-waiting',
      tone: 'red',
      icon: BellRing,
      title: `${billRequestsCount} bill request${billRequestsCount === 1 ? '' : 's'} waiting on cashier`,
      detail: 'Track checkout status and confirm payment before clearing the table.',
      to: '/waiter/bills',
      cta: 'View bills',
    });
  }

  if (!onShift) {
    items.push({
      id: 'off-shift',
      tone: 'amber',
      icon: Timer,
      title: 'Shift not started yet',
      detail: 'Start your floor shift in the banner above to log service hours.',
      to: '/waiter/tables',
      cta: 'Open floor',
    });
  }

  if (items.length === 0) {
    items.push({
      id: 'floor-clear',
      tone: 'green',
      icon: CheckCircle2,
      title: 'Dining floor running smoothly',
      detail: `${occupiedTables} occupied · ${availableTables} available · ${kitchenCount} preparing in kitchen.`,
      to: '/waiter/new-order',
      cta: 'New order',
    });
  } else if (kitchenCount > 0 && items.length < 3) {
    items.push({
      id: 'in-kitchen',
      tone: 'green',
      icon: Clock,
      title: `${kitchenCount} order${kitchenCount === 1 ? '' : 's'} actively cooking`,
      detail: `${occupiedTables} occupied · ${availableTables} available tables on the floor.`,
      to: '/waiter/kitchen',
      cta: 'Track live',
    });
  }

  return (
    <section aria-label="AI Floor Pulse" className="card relative mb-6 overflow-hidden p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-[#dc2626] to-[#f97316] text-white shadow-sm">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-extrabold tracking-tight text-brand-text">SomBill AI Floor Pulse</h2>
            <p className="text-[11px] text-slate-500">Live service telemetry · kitchen pickup, tables & checkouts</p>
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
