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
        <div className="min-w-[260px] space-y-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-md">
          <div className="flex items-center gap-3.5">
            <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
              <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90" aria-hidden>
                <circle cx="32" cy="32" r="26" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="6" />
                <circle
                  cx="32"
                  cy="32"
                  r="26"
                  fill="none"
                  stroke="url(#saOccGrad)"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={`${Math.round((occ / 100) * 163.36)} 163.36`}
                  className="transition-all duration-700"
                />
                <defs>
                  <linearGradient id="saOccGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#ef4444" />
                    <stop offset="55%" stopColor="#f97316" />
                    <stop offset="100%" stopColor="#fbbf24" />
                  </linearGradient>
                </defs>
              </svg>
              <span className="absolute font-mono text-sm font-extrabold tabular-nums text-white">
                {occupancyPct === null ? '—' : `${occ}%`}
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-orange-300/80">
                Gross revenue today
              </p>
              <p className="mt-0.5 truncate font-mono text-xl font-extrabold tabular-nums text-white">
                {loading ? '—' : formatMoney(revenue, fx.reporting)}
              </p>
              {sec && !loading && <p className="truncate font-mono text-[11px] text-amber-300/90">{sec}</p>}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
            <div className="rounded-xl border border-white/10 bg-black/25 px-2.5 py-2">
              <p className="text-[10px] text-white/60">Branches</p>
              <p className="mt-0.5 font-mono text-sm font-bold text-white">{branches}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/25 px-2.5 py-2">
              <p className="text-[10px] text-white/60">Registers</p>
              <p className="mt-0.5 font-mono text-sm font-bold text-emerald-300">{registers}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/25 px-2.5 py-2">
              <p className="text-[10px] text-white/60">On duty</p>
              <p className="mt-0.5 font-mono text-sm font-bold text-amber-300">{onDuty}</p>
            </div>
          </div>
        </div>
      }
    />
  );
}
