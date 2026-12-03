import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  Brain,
  CheckCircle2,
  Flame,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { InventoryItem, Order, Payment, SalesSummary } from '@sombill/shared-types/types';

export interface AiDigestInsight {
  id: string;
  tone: 'red' | 'orange' | 'green' | 'navy';
  badge: string;
  title: string;
  detail: string;
  actionLabel: string;
  to: string;
  icon: 'alert' | 'wallet' | 'flame' | 'ok';
}

export function AiOperationsDigest({
  summary,
  orders,
  payments,
  lowStock,
  topDish,
  collectionPct,
  money,
}: {
  summary?: SalesSummary | null;
  orders: Order[];
  payments: Payment[];
  lowStock: InventoryItem[];
  topDish?: { name: string; qty: number; revenue: number } | null;
  collectionPct: number;
  money: (n: number) => string;
}) {
  const navigate = useNavigate();

  const pendingMobile = payments.filter((p) => p.status === 'pending');
  const pendingMobileTotal = pendingMobile.reduce((acc, p) => acc + Number(p.amount || 0), 0);
  const unpaidOrders = orders.filter((o) => o.status !== 'cancelled' && o.payment_status !== 'paid');

  const insights: AiDigestInsight[] = [];

  if (pendingMobile.length > 0) {
    insights.push({
      id: 'pending-mobile',
      tone: 'orange',
      badge: `${pendingMobile.length} Pending`,
      title: 'Mobile money awaiting verification',
      detail: `${money(pendingMobileTotal)} in ZAAD / e-Dahab / EVC references need cashier or manager confirmation.`,
      actionLabel: 'Review Orders',
      to: '/manager/orders',
      icon: 'wallet',
    });
  }

  if (lowStock.length > 0) {
    const names = lowStock
      .slice(0, 2)
      .map((i) => i.name)
      .join(', ');
    insights.push({
      id: 'low-stock',
      tone: 'red',
      badge: `${lowStock.length} Low Stock`,
      title: 'Kitchen ingredients below reorder par',
      detail: `${names}${lowStock.length > 2 ? ` +${lowStock.length - 2} more` : ''} should be restocked before rush hour.`,
      actionLabel: 'Open Inventory',
      to: '/manager/inventory',
      icon: 'alert',
    });
  } else {
    insights.push({
      id: 'stock-healthy',
      tone: 'green',
      badge: 'Stock Healthy',
      title: 'All tracked ingredients above par',
      detail: 'Zero low-stock alerts right now. Recipe deductions are syncing live with orders.',
      actionLabel: 'View Inventory',
      to: '/manager/inventory',
      icon: 'ok',
    });
  }

  if (unpaidOrders.length > 0 && (summary?.outstanding ?? 0) > 0) {
    insights.push({
      id: 'outstanding',
      tone: 'orange',
      badge: `${collectionPct}% Collected`,
      title: `${unpaidOrders.length} active open balance${unpaidOrders.length === 1 ? '' : 's'}`,
      detail: `${money(summary?.outstanding ?? 0)} currently open on active floor or counter orders.`,
      actionLabel: 'Inspect Balances',
      to: '/manager/orders',
      icon: 'wallet',
    });
  } else {
    insights.push({
      id: 'collection-clean',
      tone: 'green',
      badge: `${collectionPct}% Collected`,
      title: 'Clean drawer & settlement velocity',
      detail: `${money(summary?.collected ?? 0)} collected across ${summary?.completed_orders ?? 0} completed orders in this period.`,
      actionLabel: 'Open Reports',
      to: '/manager/reports',
      icon: 'ok',
    });
  }

  if (topDish) {
    insights.push({
      id: 'top-dish',
      tone: 'navy',
      badge: 'Top Seller',
      title: `${topDish.name} leads kitchen demand`,
      detail: `${topDish.qty} units sold generating ${money(topDish.revenue)} — keep prep stock ready.`,
      actionLabel: 'Menu Engineering',
      to: '/manager/menu',
      icon: 'flame',
    });
  }

  const visible = insights.slice(0, 3);

  const renderIcon = (kind: AiDigestInsight['icon']) => {
    switch (kind) {
      case 'alert':
        return <AlertTriangle className="h-4 w-4" />;
      case 'wallet':
        return <ShieldAlert className="h-4 w-4" />;
      case 'flame':
        return <Flame className="h-4 w-4" />;
      default:
        return <CheckCircle2 className="h-4 w-4" />;
    }
  };

  return (
    <section aria-label="AI Operations Digest" className="card relative overflow-hidden rounded-2xl p-5">
      <span className="sb-hero-top-beam" aria-hidden />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            data-tone="orange"
            className="sb-icon-cube-3d flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
          >
            <Brain className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-1.5 text-[10px] font-mono font-extrabold uppercase tracking-widest text-brand-orange">
              <Sparkles className="h-3 w-3" aria-hidden />
              <span>SomBill Manager AI · Live Operations Digest</span>
            </div>
            <h2 className="text-sm font-extrabold tracking-tight text-brand-navy">
              Actionable Branch Intelligence
            </h2>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 font-mono text-[10px] font-bold text-emerald-600 ring-1 ring-emerald-500/25">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          Live DB Telemetry
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
        {visible.map((item, idx) => (
          <motion.button
            key={item.id}
            type="button"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: idx * 0.05 }}
            whileHover={{ y: -3 }}
            onClick={() => navigate(item.to)}
            data-tone={item.tone}
            className="sb-stat-3d group relative flex flex-col justify-between gap-3 overflow-hidden rounded-2xl p-4 text-left cursor-pointer"
          >
            <span className="sb-stat-top-beam" aria-hidden />
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span
                  data-tone={item.tone}
                  className="sb-icon-cube-3d flex h-8 w-8 items-center justify-center rounded-lg"
                >
                  {renderIcon(item.icon)}
                </span>
                <span className="rounded-full bg-slate-500/10 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-600">
                  {item.badge}
                </span>
              </div>
              <p className="text-sm font-extrabold leading-snug text-brand-navy">{item.title}</p>
              <p className="text-xs leading-relaxed text-slate-500">{item.detail}</p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-extrabold text-brand-orange transition-all group-hover:gap-2">
              <span>{item.actionLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </motion.button>
        ))}
      </div>
    </section>
  );
}
