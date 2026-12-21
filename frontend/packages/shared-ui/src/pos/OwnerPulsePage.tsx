import { useCallback, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Banknote,
  ClipboardList,
  MessageCircle,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Timer,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '@sombill/shared-hooks/AuthContext';
import { useQuery } from '@sombill/shared-hooks/useQuery';
import { useRealtime } from '@sombill/shared-hooks/useRealtime';
import { supabase } from '@sombill/api-client/supabase';
import { formatDateTime, formatMoney } from '@sombill/shared-utils/format';
import { openWhatsApp, readBranchWhatsAppPhone } from '@sombill/shared-utils/whatsapp';
import { Badge, Card, EmptyState, ErrorState, PageHeader, StatCard, TableSkeleton } from '../ui/Feedback';
import { Button } from '../ui/Button';
import { useToast } from '../ui/Toast';
import { runAiFraudBrief, SOMBILL_AI_PLAN, type FraudBriefResult } from '../ai/aiService';

export interface PulseBranchInfo {
  id: string;
  name: string;
  currency: string;
  timezone: string;
}

function readSlshRate(restaurantId?: string): number {
  if (!restaurantId) return 11800;
  try {
    const raw = localStorage.getItem(`sombill.branch_prefs.${restaurantId}`);
    if (raw) {
      const p = JSON.parse(raw) as { slshRate?: number };
      if (typeof p.slshRate === 'number' && p.slshRate > 0) return p.slshRate;
    }
  } catch {
    /* ignore */
  }
  return 11800;
}

interface PulseData {
  todaySales: number;
  cashSales: number;
  mobileSales: number;
  cardSales: number;
  refundsTotal: number;
  openOrdersCount: number;
  todayOrdersCount: number;
  openShiftsCount: number;
  alerts: Array<{
    id: string;
    kind: 'refund' | 'cancelled' | 'void';
    title: string;
    detail: string;
    amount: number;
    createdAt: string;
  }>;
}

export default function OwnerPulsePage({
  branches: propBranches,
  hqMode = false,
}: {
  branches?: PulseBranchInfo[];
  hqMode?: boolean;
}) {
  const { restaurant, organization } = useAuth();
  const [aiBrief, setAiBrief] = useState<FraudBriefResult | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiLang, setAiLang] = useState<'so' | 'en'>('so');
  const activeBranches = useMemo<PulseBranchInfo[]>(() => {
    if (propBranches && propBranches.length > 0) return propBranches;
    if (restaurant) {
      return [
        {
          id: restaurant.id,
          name: restaurant.name,
          currency: restaurant.currency,
          timezone: restaurant.timezone,
        },
      ];
    }
    return [];
  }, [propBranches, restaurant]);

  const branchIds = useMemo(() => activeBranches.map((b) => b.id), [activeBranches]);
  const toast = useToast();
  const branchKey = branchIds.join(',');
  const primary = activeBranches[0] ?? { id: '', name: 'SomBill POS', currency: 'USD', timezone: 'Africa/Mogadishu' };
  const slshRate = readSlshRate(primary.id);
  const money = (v: number) => formatMoney(v, primary.currency);

  const q = useQuery<PulseData>(async () => {
    if (!branchIds.length) {
      return {
        todaySales: 0,
        cashSales: 0,
        mobileSales: 0,
        cardSales: 0,
        refundsTotal: 0,
        openOrdersCount: 0,
        todayOrdersCount: 0,
        openShiftsCount: 0,
        alerts: [],
      };
    }

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const sinceIso = startOfToday.toISOString();

    const safe = async <T,>(promise: PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> => {
      try {
        const res = await promise;
        return res.error || !res.data ? [] : res.data;
      } catch {
        return [];
      }
    };

    const [todayPayments, todayOrders, openOrders, openShifts, voidedToday] = await Promise.all([
      safe(
        supabase
          .from('payments')
          .select('id,kind,method,amount,status,notes,created_at')
          .in('restaurant_id', branchIds)
          .gte('created_at', sinceIso)
          .eq('status', 'succeeded'),
      ),
      safe(
        supabase
          .from('orders')
          .select('id,order_number,status,total,cancel_reason,cancelled_at,created_at')
          .in('restaurant_id', branchIds)
          .gte('created_at', sinceIso),
      ),
      safe(
        supabase
          .from('orders')
          .select('id')
          .in('restaurant_id', branchIds)
          .not('status', 'in', '("completed","cancelled")'),
      ),
      safe(
        supabase
          .from('cashier_shifts')
          .select('id')
          .in('restaurant_id', branchIds)
          .is('closed_at', null),
      ),
      safe(
        supabase
          .from('order_items')
          .select('id,product_name,quantity,line_total,void_reason,updated_at')
          .in('restaurant_id', branchIds)
          .eq('is_voided', true)
          .gte('updated_at', sinceIso),
      ),
    ]);

    let cashSales = 0;
    let mobileSales = 0;
    let cardSales = 0;
    let refundsTotal = 0;
    const alerts: PulseData['alerts'] = [];

    for (const p of todayPayments) {
      const amt = Number(p.amount) || 0;
      if (p.kind === 'refund') {
        refundsTotal += amt;
        alerts.push({
          id: `ref:${p.id}`,
          kind: 'refund',
          title: `Refund issued (${p.method.toUpperCase()})`,
          detail: p.notes || 'Cashier/Manager refund',
          amount: amt,
          createdAt: p.created_at,
        });
      } else {
        if (p.method === 'cash') cashSales += amt;
        else if (p.method === 'card') cardSales += amt;
        else mobileSales += amt;
      }
    }

    for (const o of todayOrders) {
      if (o.status === 'cancelled') {
        alerts.push({
          id: `can:${o.id}`,
          kind: 'cancelled',
          title: `Order #${o.order_number} cancelled`,
          detail: o.cancel_reason || 'No reason provided',
          amount: Number(o.total) || 0,
          createdAt: o.cancelled_at || o.created_at,
        });
      }
    }

    for (const v of voidedToday) {
      alerts.push({
        id: `void:${v.id}`,
        kind: 'void',
        title: `Voided ${v.quantity}× ${v.product_name}`,
        detail: v.void_reason || 'Voided item',
        amount: Number(v.line_total) || 0,
        createdAt: v.updated_at,
      });
    }

    alerts.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return {
      todaySales: Math.max(0, cashSales + mobileSales + cardSales - refundsTotal),
      cashSales,
      mobileSales,
      cardSales,
      refundsTotal,
      openOrdersCount: openOrders.length,
      todayOrdersCount: todayOrders.filter((o) => o.status !== 'cancelled').length,
      openShiftsCount: openShifts.length,
      alerts,
    };
  }, [branchKey]);

  const reload = useCallback(() => void q.reload(), [q]);
  useRealtime(['orders', 'payments', 'order_items', 'cashier_shifts'], hqMode ? (branchIds[0] ?? 'hq') : primary.id, reload, {
    filter: hqMode ? null : undefined,
    debounceMs: 400,
  });

  const d = q.data;

  const sendWhatsAppDigest = () => {
    if (!d) return;
    const slshTotal = Math.round(d.todaySales * slshRate).toLocaleString();
    const msg = [
      `*${hqMode ? 'SomBill Group HQ' : primary.name} — LIVE OWNER PULSE*`,
      `Date: ${new Date().toLocaleDateString()}`,
      '------------------------------',
      `*Today's Net Revenue: ${money(d.todaySales)}*`,
      `≈ ${slshTotal} SLSH (@ ${slshRate.toLocaleString()})`,
      `• Cash: ${money(d.cashSales)}`,
      `• ZAAD / eDahab: ${money(d.mobileSales)}`,
      `• Card: ${money(d.cardSales)}`,
      `• Refunds: -${money(d.refundsTotal)}`,
      '------------------------------',
      `Active Orders Open: ${d.openOrdersCount}`,
      `Total Orders Today: ${d.todayOrdersCount}`,
      `Open Cashier Shifts: ${d.openShiftsCount}`,
      `Risk Alerts (Voids/Cancels/Refunds): ${d.alerts.length}`,
      '------------------------------',
      'Live Digest by SomBill POS',
    ].join('\n');
    openWhatsApp(readBranchWhatsAppPhone(primary.id), msg);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={hqMode ? 'Group HQ · Live Mobile Executive' : 'Owner Mobile Command · Real-Time'}
        title="Owner Live Pulse"
        description="Real-time USD & SLSH revenue, active floor orders, open cashier shifts, and instant anti-fraud alerts designed for phone & desktop."
        icon={<Activity className="h-6 w-6" />}
        actions={
          <>
            <Button
              size="sm"
              variant="secondary"
              icon={<RefreshCw className="h-4 w-4" />}
              loading={q.loading}
              onClick={async () => {
                await reload();
                toast.success('Live pulse refreshed.');
              }}
            >
              Refresh
            </Button>
            <Button
              size="sm"
              variant="orange"
              icon={<MessageCircle className="h-4 w-4" />}
              disabled={!d}
              onClick={sendWhatsAppDigest}
            >
              WhatsApp Digest
            </Button>
          </>
        }
      />

      {q.error ? (
        <ErrorState message={q.error} onRetry={reload} />
      ) : !d ? (
        <TableSkeleton rows={5} cols={4} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <StatCard
              label="Today's Net Sales"
              value={money(d.todaySales)}
              sub={`≈ ${Math.round(d.todaySales * slshRate).toLocaleString()} SLSH`}
              icon={<TrendingUp className="h-5 w-5" />}
              tone="green"
            />
            <StatCard
              label="Cash Collected"
              value={money(d.cashSales)}
              sub={`Card: ${money(d.cardSales)}`}
              icon={<Banknote className="h-5 w-5" />}
              tone="navy"
            />
            <StatCard
              label="ZAAD / eDahab"
              value={money(d.mobileSales)}
              sub="Verified mobile money"
              icon={<Smartphone className="h-5 w-5" />}
              tone="orange"
            />
            <StatCard
              label="Active Floor & Shifts"
              value={`${d.openOrdersCount} open`}
              sub={`${d.openShiftsCount} shift${d.openShiftsCount === 1 ? '' : 's'} active · ${d.todayOrdersCount} orders today`}
              icon={<ClipboardList className="h-5 w-5" />}
              tone="navy"
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Card
              title={`Live Anti-Fraud & Risk Feed Today (${d.alerts.length})`}
              action={
                d.alerts.length > 0 ? (
                  <Badge tone="red">{d.alerts.length} flagged</Badge>
                ) : (
                  <Badge tone="green">All clear</Badge>
                )
              }
              className="lg:col-span-8"
            >
              {d.alerts.length === 0 ? (
                <EmptyState
                  icon={<ShieldAlert className="h-6 w-6" />}
                  title="Zero refunds, voids, or cancellations today"
                  message="Any refund, voided item, or cancelled order will appear here in real time."
                />
              ) : (
                <div className="divide-y divide-slate-200/70 [[data-sb-theme='obsidian']_&]:divide-white/10">
                  {d.alerts.slice(0, 25).map((a) => (
                    <div key={a.id} className="flex items-start justify-between gap-3 py-3">
                      <div className="flex items-start gap-3">
                        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-red-500/10 text-red-600 [[data-sb-theme='obsidian']_&]:text-red-400">
                          <AlertTriangle className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="text-sm font-bold text-brand-navy [[data-sb-theme='obsidian']_&]:text-white">
                            {a.title}
                          </p>
                          <p className="text-xs text-slate-500">{a.detail}</p>
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            {formatDateTime(a.createdAt, primary.timezone)}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-sm font-extrabold text-red-600 [[data-sb-theme='obsidian']_&]:text-red-400">
                        {money(a.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card title="Shift & Cash Snapshot" action={<Timer className="h-4 w-4 text-brand-orange" />} className="lg:col-span-4">
              <dl className="space-y-3 text-sm">
                <div className="flex items-center justify-between">
                  <dt className="text-slate-500">Gross Collected</dt>
                  <dd className="font-mono font-bold">{money(d.cashSales + d.mobileSales + d.cardSales)}</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-500">Refunds Today</dt>
                  <dd className="font-mono font-bold text-red-600">-{money(d.refundsTotal)}</dd>
                </div>
                <div className="flex items-center justify-between border-t border-slate-200/70 pt-3 [[data-sb-theme='obsidian']_&]:border-white/10">
                  <dt className="font-bold text-brand-navy [[data-sb-theme='obsidian']_&]:text-white">Net Today ({primary.currency})</dt>
                  <dd className="font-mono text-base font-extrabold text-emerald-600">{money(d.todaySales)}</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-xs font-semibold text-slate-500">Net Today (SLSH)</dt>
                  <dd className="font-mono text-sm font-extrabold text-brand-orange">
                    {Math.round(d.todaySales * slshRate).toLocaleString()} SLSH
                  </dd>
                </div>
              </dl>
              <div className="mt-5">
                <Button
                  className="w-full"
                  variant="orange"
                  icon={<MessageCircle className="h-4 w-4" />}
                  onClick={sendWhatsAppDigest}
                >
                  Send Live Digest to WhatsApp
                </Button>
              </div>
            </Card>
          </div>

          {/* SomBill AI Anti-Fraud Guardian & Executive Daily Brief */}
          <Card
            title="SomBill AI Anti-Fraud Guardian & Daily Brief"
            action={
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-orange-500/35 bg-orange-500/10 px-2.5 py-0.5 text-[10px] font-extrabold text-orange-500">
                  {SOMBILL_AI_PLAN.badge}
                </span>
                <div className="inline-flex rounded-lg border border-slate-200 p-0.5 text-[11px] font-bold [[data-sb-theme='obsidian']_&]:border-white/10">
                  <button
                    type="button"
                    onClick={() => setAiLang('so')}
                    className={`rounded-md px-2 py-0.5 ${aiLang === 'so' ? 'bg-brand-orange text-white' : 'text-slate-500'}`}
                  >
                    SO
                  </button>
                  <button
                    type="button"
                    onClick={() => setAiLang('en')}
                    className={`rounded-md px-2 py-0.5 ${aiLang === 'en' ? 'bg-brand-orange text-white' : 'text-slate-500'}`}
                  >
                    EN
                  </button>
                </div>
                <Button
                  size="sm"
                  variant="orange"
                  loading={aiBusy}
                  icon={<Sparkles className="h-3.5 w-3.5" />}
                  onClick={async () => {
                    setAiBusy(true);
                    try {
                      const res = await runAiFraudBrief({
                        organizationId: hqMode ? organization?.id : undefined,
                        restaurantId: hqMode ? undefined : primary.id,
                        lang: aiLang,
                      });
                      setAiBrief(res);
                      toast.success('SomBill AI Audit & Executive Brief generated!');
                    } catch (e) {
                      toast.error(e instanceof Error ? e.message : String(e));
                    } finally {
                      setAiBusy(false);
                    }
                  }}
                >
                  {aiBrief ? 'Re-run AI Audit' : 'Run AI Audit & Brief'}
                </Button>
              </div>
            }
          >
            {!aiBrief ? (
              <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-dashed border-orange-500/30 bg-orange-500/[0.04] p-4 sm:flex-row sm:items-center">
                <div>
                  <p className="text-sm font-bold text-brand-navy [[data-sb-theme='obsidian']_&]:text-white">
                    AI Fraud Detection + Somali/English Owner Brief
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Scans the last 7 days of voids, refunds, discounts, cash variances &amp; sales to compute a live Risk Score and write a WhatsApp-ready brief.
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="space-y-3 lg:col-span-5">
                  <div className="flex items-center gap-4 rounded-xl border border-slate-200 p-3.5 [[data-sb-theme='obsidian']_&]:border-white/10">
                    <div
                      className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-2xl font-mono font-extrabold text-white"
                      style={{
                        background:
                          aiBrief.riskLevel === 'high'
                            ? 'linear-gradient(135deg,#dc2626,#991b1b)'
                            : aiBrief.riskLevel === 'medium'
                              ? 'linear-gradient(135deg,#f59e0b,#d97706)'
                              : 'linear-gradient(135deg,#10b981,#047857)',
                      }}
                    >
                      <span className="text-xl leading-none">{aiBrief.riskScore}</span>
                      <span className="text-[9px] uppercase tracking-wider opacity-90">Risk</span>
                    </div>
                    <div className="min-w-0">
                      <Badge
                        tone={
                          aiBrief.riskLevel === 'high'
                            ? 'red'
                            : aiBrief.riskLevel === 'medium'
                              ? 'orange'
                              : 'green'
                        }
                      >
                        {aiBrief.riskLevel.toUpperCase()} RISK
                      </Badge>
                      <p className="mt-1 text-xs font-semibold">{aiBrief.headline}</p>
                    </div>
                  </div>
                  {aiBrief.anomalies.length > 0 ? (
                    <ul className="space-y-2">
                      {aiBrief.anomalies.map((an, i) => (
                        <li
                          key={i}
                          className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] p-2.5 text-xs"
                        >
                          <p className="font-bold text-amber-700 [[data-sb-theme='obsidian']_&]:text-amber-300">
                            {an.title}
                          </p>
                          <p className="mt-0.5 text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                            {an.detail}
                          </p>
                          <p className="mt-1 font-semibold text-brand-orange">→ {an.action}</p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-700 [[data-sb-theme='obsidian']_&]:text-emerald-300">
                      Zero suspicious voids, refunds, or cash drawer anomalies detected in the last 7 days.
                    </p>
                  )}
                </div>

                <div className="flex flex-col justify-between rounded-xl border border-orange-500/25 bg-orange-500/[0.05] p-4 lg:col-span-7">
                  <div>
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-brand-orange">
                      Executive Daily Brief ({aiLang === 'so' ? 'Af-Soomaali' : 'English'})
                    </p>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">
                      {aiBrief.executiveBrief}
                    </p>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="orange"
                      icon={<MessageCircle className="h-4 w-4" />}
                      onClick={() => openWhatsApp(readBranchWhatsAppPhone(primary.id), aiBrief.executiveBrief)}
                    >
                      Send AI Brief on WhatsApp
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
