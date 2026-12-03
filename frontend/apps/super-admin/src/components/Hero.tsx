import { Moon, Sun, Sunrise } from 'lucide-react';
import { useAuth } from '@sombill/shared-hooks/AuthContext';
import { formatMoney } from '@sombill/shared-utils/format';
import { DashboardHero } from '@sombill/shared-ui/ui/Feedback';
import { secondary, type Fx } from '../features/lib/money';

interface Props {
  orgName: string;
  branches: number;
  registers: number;
  onDuty: number;
  revenue: number;
  revenueNote: string | null;
  occupancyPct: number | null;
  fx: Fx;
  loading: boolean;
}

function greeting(h: number) {
  return h < 12
    ? { text: 'Subax wanaagsan', Icon: Sunrise }
    : h < 18
      ? { text: 'Galab wanaagsan', Icon: Sun }
      : { text: 'Habeen wanaagsan', Icon: Moon };
}

/** Top banner: 2026 Obsidian Ruby 3D executive hero with time-aware Somali greeting and live multi-branch telemetry. */
export function Hero({ orgName, branches, registers, onDuty, revenue, revenueNote, occupancyPct, fx, loading }: Props) {
  const { profile } = useAuth();
  const g = greeting(new Date().getHours());
  const first = (profile?.full_name || '').split(' ')[0];
  const sec = secondary(revenue, fx);
  const occ = occupancyPct === null ? 0 : Math.min(100, Math.max(0, occupancyPct));

  return (
    <DashboardHero
      eyebrow={
        <span className="inline-flex items-center gap-1.5">
          <g.Icon className="h-3.5 w-3.5" aria-hidden />
          {g.text}, {first || 'Super Admin'}
        </span>
      }
      title={`${orgName} — Command HQ`}
      description={
        loading
          ? 'Loading today’s numbers…'
          : `Managing ${branches} branch${branches === 1 ? '' : 'es'}, ${registers} open register${registers === 1 ? '' : 's'}, ${onDuty} staff on duty, and ${formatMoney(revenue, fx.reporting)}${revenueNote ?? ''} in sales today.`
      }
      aside={
        <div className="min-w-[240px] space-y-2.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-white/70">Gross revenue today</p>
          <p className="font-mono text-2xl font-extrabold tabular-nums text-white">
            {loading ? '—' : formatMoney(revenue, fx.reporting)}
          </p>
          {sec && !loading && <p className="font-mono text-xs text-amber-300/90">{sec}</p>}
          <div className="border-t border-white/15 pt-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-white/75">Table occupancy now</span>
              <b className="font-mono text-amber-300 tabular-nums">
                {occupancyPct === null ? '—' : `${occupancyPct}%`}
              </b>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#dc2626] via-[#f97316] to-[#fbbf24] transition-all duration-500"
                style={{ width: `${occ}%` }}
              />
            </div>
          </div>
        </div>
      }
    />
  );
}
