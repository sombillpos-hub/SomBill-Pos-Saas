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
        'sa-kpi sb-stat-3d sb-bento-stat card card-glass-archetype group relative flex flex-col justify-between overflow-hidden rounded-2xl p-4 sm:p-5',
        isFeatured && 'sb-stat-featured',
      )}
      data-tone={cubeTone}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04, duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
    >
      <span className="sb-stat-corner-glow" aria-hidden />
      <span className="sb-stat-watermark" aria-hidden>
        {icon}
      </span>

      <div className="relative z-10 flex items-start justify-between gap-2">
        <div className="sb-bento-ico" aria-hidden>
          {icon}
        </div>
        <div className="flex items-center gap-1.5">
          <span className="sb-bento-pill">
            <span className="sb-bento-pill-dot" aria-hidden />
            <span>HQ Live</span>
          </span>
          <span className="sb-bento-arrow" aria-hidden>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </span>
        </div>
      </div>

      <div className="relative z-10 mt-3.5 min-w-0">
        {loading ? (
          <Skeleton className="h-8 w-28" />
        ) : (
          <p className="sa-kpi-value text-2xl font-extrabold tracking-tight" data-sb="stat-value">
            <AnimatedValue value={value} />
          </p>
        )}
        <p className="sa-kpi-label sb-stat-label mt-1 truncate text-[11px] font-bold uppercase tracking-wider">
          {label}
        </p>
      </div>

      <div className="relative z-10 mt-2.5 min-w-0">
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
        <div className="sb-stat-spark" aria-hidden>
          <span className="sb-stat-spark-fill" />
        </div>
      </div>
    </motion.div>
  );
}
