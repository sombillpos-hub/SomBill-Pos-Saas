import { useEffect, useState, type ReactNode } from 'react';
import { Search } from 'lucide-react';
import { cn } from '@sombill/shared-utils/cn';
import { presetRange, type DateRange, type RangePreset } from '@sombill/shared-utils/dates';
import { useDashboardLang } from '@sombill/shared-hooks/useDashboardLang';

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
  const { t } = useDashboardLang();
  const [local, setLocal] = useState(value);
  useEffect(() => setLocal(value), [value]);
  useEffect(() => {
    const tmr = setTimeout(() => {
      if (local !== value) onChange(local);
    }, 300);
    return () => clearTimeout(tmr);
  }, [local, value, onChange]);
  const translatedPlaceholder = t(placeholder);
  return (
    <div className={cn('group relative min-w-0', className)}>
      <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-brand-orange" />
      <input
        type="search"
        className="input ps-10"
        placeholder={translatedPlaceholder}
        value={local}
        aria-label={translatedPlaceholder}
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
  const { t } = useDashboardLang();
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
            {t(l)}
          </option>
        ))}
        <option value="custom">{t('Custom range')}</option>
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
  const { t: tr } = useDashboardLang();
  return (
    <div
      role="tablist"
      className="sb-tab-list no-print no-scrollbar flex flex-wrap items-center gap-2 border-b border-slate-100 py-3 [[data-sb-theme='obsidian']_&]:border-white/10"
    >
      {tabs.map((t) => {
        const active = value === t.id;
        return (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={active}
            data-active={active}
            onClick={() => onChange(t.id)}
            className="sb-tab inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-bold transition-all duration-200"
          >
            {t.icon}
            <span>{tr(t.label)}</span>
            {t.count !== undefined && (
              <span className="sb-tab-count rounded-full px-2 py-0.5 font-mono text-[10.5px] font-extrabold tabular-nums">
                {t.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
