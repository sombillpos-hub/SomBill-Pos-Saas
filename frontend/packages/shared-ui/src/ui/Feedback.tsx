import type { MouseEvent, ReactNode } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeftRight,
  BarChart3,
  Bell,
  Boxes,
  Clock,
  CreditCard,
  Crown,
  Database,
  FileSpreadsheet,
  Flame,
  Inbox,
  LayoutGrid,
  Plus,
  Receipt,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Settings,
  Tags,
  Truck,
  UserCircle,
  Users,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';
import { cn } from '@sombill/shared-utils/cn';
import { AnimatedValue } from './AnimatedValue';
import { Button } from './Button';

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('sb-skeleton-shimmer rounded-md', className)} aria-hidden />;
}

export function TableSkeleton({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="space-y-3 p-4" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="sb-skeleton-row flex gap-4" style={{ animationDelay: `${i * 45}ms` }}>
          {Array.from({ length: cols }).map((__, j) => (
            <Skeleton key={j} className="h-5 flex-1" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  message,
  action,
  icon,
}: {
  title: string;
  message?: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="sb-empty-orbit" aria-hidden>
        <span className="sb-empty-orbit-ring" />
        <span className="sb-empty-orbit-ring sb-empty-orbit-ring--inner" />
        <span className="sb-empty-orbit-core">{icon ?? <Inbox className="h-6 w-6" />}</span>
      </div>
      <h3 className="text-base font-bold tracking-tight text-brand-navy">{title}</h3>
      {message && <p className="mt-1.5 max-w-sm text-sm text-slate-500">{message}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-brand-red">
        <AlertCircle className="h-6 w-6" />
      </div>
      <h3 className="text-base font-semibold text-brand-navy">Could not load data</h3>
      <p className="mt-1 max-w-md text-sm text-slate-500">{message}</p>
      {onRetry && (
        <Button variant="secondary" className="mt-4" onClick={onRetry} icon={<RefreshCw className="h-4 w-4" />}>
          Try again
        </Button>
      )}
    </div>
  );
}

const TONES = {
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  red: 'bg-red-50 text-red-700 ring-red-600/20',
  orange: 'bg-orange-50 text-orange-700 ring-orange-600/20',
  blue: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  navy: 'bg-slate-100 text-brand-navy ring-slate-500/20',
  gray: 'bg-slate-50 text-slate-600 ring-slate-500/20',
  purple: 'bg-violet-50 text-violet-700 ring-violet-600/20',
  yellow: 'bg-amber-50 text-amber-800 ring-amber-600/20',
} as const;
export type Tone = keyof typeof TONES;

export function Badge({
  tone = 'gray',
  children,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      data-tone={tone}
      className={cn(
        'inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset',
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Card({
  children,
  className,
  title,
  action,
  bodyClassName,
}: {
  children: ReactNode;
  className?: string;
  title?: string;
  action?: ReactNode;
  bodyClassName?: string;
}) {
  return (
    <section className={cn('card min-w-0 rounded-2xl', className)}>
      {(title || action) && (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
          {title && <h2 className="text-sm font-bold tracking-tight text-brand-navy">{title}</h2>}
          {action}
        </header>
      )}
      <div className={cn(bodyClassName ?? 'p-5')}>{children}</div>
    </section>
  );
}

export function StatCard({
  label,
  value,
  sub,
  icon,
  tone = 'navy',
  loading,
  featured,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  icon?: ReactNode;
  tone?: 'navy' | 'red' | 'orange' | 'green';
  loading?: boolean;
  /** Renders the signature Dark Obsidian featured KPI card with warm ember corner glow. */
  featured?: boolean;
}) {
  return (
    <motion.div
      whileHover={{ y: -4 }}
      transition={{ type: 'spring', stiffness: 320, damping: 24 }}
      data-tone={tone}
      className={cn(
        'card card-glass-archetype sb-stat-3d group relative flex min-w-0 items-start gap-3.5 overflow-hidden rounded-2xl p-4 sm:p-5',
        featured && 'sb-stat-featured',
      )}
    >
      <span className="sb-stat-top-beam" aria-hidden />
      <span className="sb-stat-corner-glow" aria-hidden />
      {icon && (
        <span className="sb-stat-watermark" aria-hidden>
          {icon}
        </span>
      )}
      {icon && (
        <div
          data-tone={tone}
          className="sb-icon-cube-3d relative z-10 flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px]"
        >
          {icon}
        </div>
      )}
      <div className="relative z-10 min-w-0 flex-1">
        <p className="sb-stat-label truncate text-[11px] font-bold uppercase tracking-wider text-slate-500">{label}</p>
        {loading ? (
          <Skeleton className="mt-2 h-7 w-24" />
        ) : (
          <p data-sb="stat-value" className="mt-1 truncate text-2xl font-extrabold tracking-tight text-brand-navy">
            <AnimatedValue value={value} />
          </p>
        )}
        {sub && !loading && <p className="sb-stat-sub mt-1 truncate text-xs text-slate-500">{sub}</p>}
      </div>
    </motion.div>
  );
}

const BANNER_PARTICLES = [
  { left: '6%', top: '22%', size: 5, delay: '0s', dur: '6.5s', kind: 'dot' },
  { left: '14%', top: '76%', size: 4, delay: '1.1s', dur: '8.2s', kind: 'ember' },
  { left: '23%', top: '36%', size: 6, delay: '2.2s', dur: '7.4s', kind: 'dot' },
  { left: '31%', top: '82%', size: 5, delay: '0.6s', dur: '9.1s', kind: 'ember' },
  { left: '40%', top: '16%', size: 7, delay: '1.8s', dur: '7.8s', kind: 'dot' },
  { left: '48%', top: '68%', size: 4, delay: '2.9s', dur: '8.6s', kind: 'ember' },
  { left: '56%', top: '28%', size: 5, delay: '0.4s', dur: '7.1s', kind: 'dot' },
  { left: '64%', top: '80%', size: 6, delay: '1.5s', dur: '8.9s', kind: 'ember' },
  { left: '72%', top: '19%', size: 5, delay: '2.6s', dur: '6.8s', kind: 'dot' },
  { left: '79%', top: '62%', size: 7, delay: '0.9s', dur: '8.1s', kind: 'dot' },
  { left: '86%', top: '30%', size: 4, delay: '2.0s', dur: '7.5s', kind: 'ember' },
  { left: '92%', top: '74%', size: 6, delay: '1.3s', dur: '7.0s', kind: 'dot' },
  { left: '96%', top: '24%', size: 4, delay: '3.0s', dur: '9.0s', kind: 'ember' },
  { left: '27%', top: '14%', size: 3, delay: '1.6s', dur: '6.2s', kind: 'dot' },
  { left: '68%', top: '44%', size: 3, delay: '2.4s', dur: '7.7s', kind: 'dot' },
  { left: '83%', top: '84%', size: 5, delay: '0.2s', dur: '8.4s', kind: 'ember' },
] as const;

function handleBannerMouseMove(e: MouseEvent<HTMLElement>) {
  const rect = e.currentTarget.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
  const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
  e.currentTarget.style.setProperty('--sb-mx', `${x.toFixed(1)}%`);
  e.currentTarget.style.setProperty('--sb-my', `${y.toFixed(1)}%`);
}

function BannerAtmosphere() {
  return (
    <>
      <span className="sb-hero-top-beam" aria-hidden />
      <span className="sb-banner-spotlight" aria-hidden />
      <span className="sb-banner-grid" aria-hidden />
      <span className="sb-banner-orb sb-banner-orb--a" aria-hidden />
      <span className="sb-banner-orb sb-banner-orb--b" aria-hidden />
      <span className="sb-banner-orb sb-banner-orb--c" aria-hidden />
      <span className="sb-banner-ring sb-banner-ring--a" aria-hidden />
      <span className="sb-banner-ring sb-banner-ring--b" aria-hidden />
      <div className="sb-banner-particles" aria-hidden>
        {BANNER_PARTICLES.map((p, i) => (
          <span
            key={i}
            className={p.kind === 'ember' ? 'sb-banner-dot sb-banner-ember' : 'sb-banner-dot'}
            style={{
              left: p.left,
              top: p.top,
              width: `${p.size}px`,
              height: `${p.size}px`,
              animationDelay: p.delay,
              animationDuration: p.dur,
            }}
          />
        ))}
      </div>
    </>
  );
}

function resolveHeaderIcon(title: string): ReactNode {
  const t = title.toLowerCase();
  if (t.includes('new sale') || t.includes('new order')) return <Plus className="h-6 w-6" />;
  if (t.includes('order') || t.includes('bill')) return <ReceiptText className="h-6 w-6" />;
  if (t.includes('menu') || t.includes('product')) return <UtensilsCrossed className="h-6 w-6" />;
  if (t.includes('categor')) return <Tags className="h-6 w-6" />;
  if (t.includes('table') || t.includes('floor')) return <LayoutGrid className="h-6 w-6" />;
  if (t.includes('staff') || t.includes('team')) return <Users className="h-6 w-6" />;
  if (t.includes('customer') || t.includes('profile')) return <UserCircle className="h-6 w-6" />;
  if (t.includes('inventor') || t.includes('stock')) return <Boxes className="h-6 w-6" />;
  if (t.includes('supplier')) return <Truck className="h-6 w-6" />;
  if (t.includes('purchase')) return <FileSpreadsheet className="h-6 w-6" />;
  if (t.includes('expense')) return <Wallet className="h-6 w-6" />;
  if (t.includes('report') || t.includes('analytic')) return <BarChart3 className="h-6 w-6" />;
  if (t.includes('import') || t.includes('migration')) return <Database className="h-6 w-6" />;
  if (t.includes('setting') || t.includes('config')) return <Settings className="h-6 w-6" />;
  if (t.includes('payment')) return <CreditCard className="h-6 w-6" />;
  if (t.includes('transaction')) return <ArrowLeftRight className="h-6 w-6" />;
  if (t.includes('receipt')) return <Receipt className="h-6 w-6" />;
  if (t.includes('refund')) return <RotateCcw className="h-6 w-6" />;
  if (t.includes('shift')) return <Clock className="h-6 w-6" />;
  if (t.includes('kitchen')) return <Flame className="h-6 w-6" />;
  if (t.includes('notification') || t.includes('alert')) return <Bell className="h-6 w-6" />;
  if (t.includes('hq') || t.includes('branch') || t.includes('group') || t.includes('admin')) {
    return <Crown className="h-6 w-6" />;
  }
  return <ReceiptText className="h-6 w-6" />;
}

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
  icon,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  eyebrow?: ReactNode;
  /** Optional 54×54 radiant crimson-orange squircle icon shown beside the title. */
  icon?: ReactNode;
}) {
  const resolvedIcon = icon ?? resolveHeaderIcon(title);
  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -3 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      onMouseMove={handleBannerMouseMove}
      data-banner-surface="obsidian-ruby"
      className="sb-page-banner sb-hero-3d group mb-6"
      aria-label={title}
    >
      <BannerAtmosphere />
      <div className="sb-hero-main relative z-10 flex items-center gap-4">
        <div className="sb-hero-squircle hidden sm:flex" aria-hidden>
          {resolvedIcon}
        </div>
        <div className="min-w-0 flex-1">
          <div className="sb-hero-eyebrow">
            <span className="sb-eyebrow-dot" aria-hidden />
            <span>{eyebrow ?? 'SomBill Hospitality OS'}</span>
          </div>
          <h1 className="sb-hero-title">{title}</h1>
          {description && <p className="sb-hero-desc">{description}</p>}
        </div>
      </div>
      {actions && <div className="no-print sb-banner-actions relative z-10">{actions}</div>}
    </motion.section>
  );
}

export function DashboardHero({
  eyebrow,
  title,
  description,
  aside,
  actions,
}: {
  eyebrow?: ReactNode;
  title: string;
  description?: string;
  aside?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -3 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      onMouseMove={handleBannerMouseMove}
      data-banner-surface="obsidian-ruby"
      className="sb-hero sb-hero-3d group mb-6"
      aria-label={title}
    >
      <BannerAtmosphere />
      <div className="sb-hero-main relative z-10">
        {eyebrow && (
          <div className="sb-hero-eyebrow">
            <span className="sb-eyebrow-dot" aria-hidden />
            <span>{eyebrow}</span>
          </div>
        )}
        <h1 className="sb-hero-title">{title}</h1>
        {description && <p className="sb-hero-desc">{description}</p>}
        {actions && <div className="no-print mt-4 flex flex-wrap items-center gap-2.5">{actions}</div>}
      </div>
      {aside && <div className="sb-hero-aside relative z-10">{aside}</div>}
    </motion.section>
  );
}
