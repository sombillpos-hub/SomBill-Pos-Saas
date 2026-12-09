import type { ReactNode } from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { motion } from 'framer-motion';
import { Skeleton } from '@sombill/shared-ui/ui/Feedback';
import { AnimatedValue } from '@sombill/shared-ui/ui/AnimatedValue';
import { cn } from '@sombill/shared-utils/cn';

export interface KpiProps {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  icon: ReactNode;
  tone?: 'red' | 'orange' | 'amber' | 'purple' | 'green' | 'sky';
  /** Percentage vs the previous window. Undefined = no baseline to compare with. */
  trend?: number | null;
  loading?: boolean;
  index?: number;
  featured?: boolean;
}

const CUBE_TONE: Record<NonNullable<KpiProps['tone']>, 'red' | 'orange' | 'green' | 'navy'> = {
  red: 'red',
  orange: 'orange',
  amber: 'orange',
  green: 'green',
  purple: 'navy',
  sky: 'navy',
};

export function Kpi({ label, value, sub, icon, tone = 'orange', trend, loading, index = 0, featured }: KpiProps) {
  const cubeTone = CUBE_TONE[tone];
  const isFeatured = featured ?? index === 0;
  return (
    <motion.div
      className={cn(
        'sa-kpi sb-stat-3d card card-glass-archetype relative overflow-hidden',
        isFeatured && 'sb-stat-featured',
      )}
      data-tone={cubeTone}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -3 }}
      transition={{ delay: index * 0.04, duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
    >
      <span className="sb-stat-top-beam" aria-hidden />
      <span className="sb-stat-corner-glow" aria-hidden />
      <span className="sb-stat-watermark" aria-hidden>
        {icon}
      </span>
      <div
        className="sb-icon-cube-3d relative z-10 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
        data-tone={cubeTone}
        aria-hidden
      >
        {icon}
      </div>
      <div className="relative z-10 min-w-0 flex-1">
        <p className="sa-kpi-label sb-stat-label">{label}</p>
        {loading ? (
          <Skeleton className="mt-2 h-7 w-28" />
        ) : (
          <p className="sa-kpi-value" data-sb="stat-value">
            <AnimatedValue value={value} />
          </p>
        )}
        <div className="sa-kpi-sub sb-stat-sub">
          {trend !== undefined && trend !== null && !loading && (
            <span className={cn('sa-trend', trend >= 0 ? 'up' : 'down')}>
              {trend >= 0 ? (
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
              ) : (
                <ArrowDownRight className="h-3.5 w-3.5" aria-hidden />
              )}
              {Math.abs(trend).toFixed(1)}%
            </span>
          )}
          {sub && !loading && <span className="truncate">{sub}</span>}
        </div>
      </div>
    </motion.div>
  );
}
