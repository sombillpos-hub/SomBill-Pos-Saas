import { useEffect, useState, type ReactNode } from 'react';
import { Search } from 'lucide-react';
import { cn } from '@sombill/shared-utils/cn';
import { presetRange, type DateRange, type RangePreset } from '@sombill/shared-utils/dates';

export function SearchInput({
  value,
  onChange,
  placeholder = 'Search…',
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const [local, setLocal] = useState(value);
  useEffect(() => setLocal(value), [value]);
  useEffect(() => {
    const t = setTimeout(() => {
      if (local !== value) onChange(local);
    }, 300);
    return () => clearTimeout(t);
  }, [local, value, onChange]);
  return (
    <div className={cn('group relative min-w-0', className)}>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-brand-orange" />
      <input
        type="search"
        className="input pl-10"
        placeholder={placeholder}
        value={local}
        aria-label={placeholder}
        onChange={(e) => setLocal(e.target.value)}
        maxLength={100}
      />
    </div>
  );
}

const PRESETS: Array<[Exclude<RangePreset, 'custom'>, string]> = [
  ['today', 'Today'],
  ['yesterday', 'Yesterday'],
  ['last7', 'Last 7 days'],
  ['thisWeek', 'This week'],
  ['thisMonth', 'This month'],
  ['last30', 'Last 30 days'],
];

export function DateRangeFilter({
  value,
  onChange,
  timeZone,
  maxDays = 366,
}: {
  value: DateRange;
  onChange: (r: DateRange) => void;
  timeZone: string;
  maxDays?: number;
}) {
  const active =
    PRESETS.find(([p]) => {
      const r = presetRange(p, timeZone);
      return r.from === value.from && r.to === value.to;
    })?.[0] ?? 'custom';
  const setCustom = (patch: Partial<DateRange>) => {
    const next = { ...value, ...patch };
    if (next.from > next.to) return;
    const span = (Date.parse(next.to) - Date.parse(next.from)) / 86400000;
    if (span > maxDays) return;
    onChange(next);
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        className="input w-auto"
        aria-label="Date range"
        value={active}
        onChange={(e) => {
          const v = e.target.value as RangePreset;
          if (v !== 'custom') onChange(presetRange(v, timeZone));
        }}
      >
        {PRESETS.map(([k, l]) => (
          <option key={k} value={k}>
            {l}
          </option>
        ))}
        <option value="custom">Custom range</option>
      </select>
      <input
        type="date"
        className="input w-auto"
        aria-label="From date"
        value={value.from}
        max={value.to}
        onChange={(e) => e.target.value && setCustom({ from: e.target.value })}
      />
      <span className="text-slate-400">–</span>
      <input
        type="date"
        className="input w-auto"
        aria-label="To date"
        value={value.to}
        min={value.from}
        onChange={(e) => e.target.value && setCustom({ to: e.target.value })}
      />
    </div>
  );
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: Array<{ id: T; label: string; count?: number; icon?: ReactNode }>;
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div
      role="tablist"
      className="no-print no-scrollbar flex flex-wrap items-center gap-1.5 border-b border-slate-100 py-2.5 dark:border-white/10"
    >
      {tabs.map((t) => {
        const active = value === t.id;
        return (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(t.id)}
            className={cn(
              'inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-bold transition-all duration-200',
              active
                ? 'bg-gradient-to-r from-[#dc2626] via-[#ea580c] to-[#f97316] text-white shadow-md shadow-orange-500/25'
                : 'border border-slate-200/90 bg-white text-slate-600 shadow-2xs hover:-translate-y-0.5 hover:border-orange-300 hover:text-slate-900 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:border-orange-500/40 dark:hover:text-white',
            )}
          >
            {t.icon}
            <span>{t.label}</span>
            {t.count !== undefined && (
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 font-mono text-[10.5px] font-extrabold tabular-nums',
                  active
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300',
                )}
              >
                {t.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
