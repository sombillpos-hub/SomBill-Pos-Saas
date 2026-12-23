import { useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Banknote,
  Coins,
  Eye,
  EyeOff,
  Lock,
  MessageCircle,
  RotateCcw,
  ShieldCheck,
  Unlock,
  Wallet,
} from 'lucide-react';
import { useAuth, useRestaurant } from '@sombill/shared-hooks/AuthContext';
import { useQuery } from '@sombill/shared-hooks/useQuery';
import { useRealtime } from '@sombill/shared-hooks/useRealtime';
import { useStaffDirectory } from '@sombill/shared-hooks/useStaffDirectory';
import { supabase, unwrap, friendlyError } from '@sombill/api-client/supabase';
import { formatDateTime, formatDuration, formatMoney, PAYMENT_METHOD_LABEL } from '@sombill/shared-utils/format';
import { formatWhatsAppZReport, openWhatsApp, readBranchWhatsAppPhone } from '@sombill/shared-utils/whatsapp';
import { ExportMenu } from '@sombill/shared-ui/ui/ExportMenu';
import { cn } from '@sombill/shared-utils/cn';
import type { CashMovement, CashierShift, PaymentMethod, ShiftSummary } from '@sombill/shared-types/types';
import { Card, EmptyState, ErrorState, PageHeader, Skeleton, StatCard } from '@sombill/shared-ui/ui/Feedback';
import { Button } from '@sombill/shared-ui/ui/Button';
import { Input, Select, Textarea } from '@sombill/shared-ui/ui/Field';
import { ConfirmDialog } from '@sombill/shared-ui/ui/ConfirmDialog';
import { useToast } from '@sombill/shared-ui/ui/Toast';
import { parseMoney, r2 } from '../features/payment';

export default function ShiftPage() {
  const r = useRestaurant();
  const { session } = useAuth();
  const uid = session?.user.id ?? '';
  const staff = useStaffDirectory(r.id);
  const toast = useToast();
  const money = (n: number) => formatMoney(n, r.currency);
  const q = useQuery(async () => {
    const [shifts, branchClosed] = await Promise.all([
      supabase
        .from('cashier_shifts')
        .select('*')
        .eq('restaurant_id', r.id)
        .eq('cashier_id', uid)
        .order('opened_at', { ascending: false })
        .limit(20)
        .then((x) => unwrap(x) as CashierShift[]),
      supabase
        .from('cashier_shifts')
        .select('*')
        .eq('restaurant_id', r.id)
        .eq('status', 'closed')
        .order('closed_at', { ascending: false })
        .limit(1)
        .then((x) => unwrap(x) as CashierShift[]),
    ]);
    const open = shifts.find((s) => s.status === 'open') ?? null;
    const [summary, movements] = open
      ? await Promise.all([
          supabase.rpc('cashier_shift_summary', { p_shift: open.id }).then((x) => unwrap<ShiftSummary>(x)),
          supabase
            .from('cash_movements')
            .select('*')
            .eq('shift_id', open.id)
            .order('created_at')
            .then((x) => unwrap(x) as CashMovement[]),
        ])
      : [null, [] as CashMovement[]];
    return { shifts, open, summary, movements, lastBranchClosed: branchClosed[0] ?? null };
  }, [r.id, uid]);
  useRealtime(['payments', 'cashier_shifts', 'cash_movements'], r.id, () => void q.reload());

  const [opening, setOpening] = useState('');
  const [openNotes, setOpenNotes] = useState('');
  const [shiftLabel, setShiftLabel] = useState<string>('');
  const [mvType, setMvType] = useState<'pay_in' | 'pay_out' | 'drop'>('pay_out');
  const [mvAmount, setMvAmount] = useState('');
  const [mvReason, setMvReason] = useState('');
  const [counted, setCounted] = useState('');
  const [closeNotes, setCloseNotes] = useState('');
  const [blindClose, setBlindClose] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => PromiseLike<{ error: { message: string } | null }>, ok: string) => {
    setBusy(true);
    setErr(null);
    const { error } = await fn();
    setBusy(false);
    if (error) {
      setErr(friendlyError(error));
      return false;
    }
    toast.success(ok);
    await q.reload();
    return true;
  };

  if (q.loading && !q.data) return <Skeleton className="h-80 w-full" />;
  if (q.error)
    return (
      <div className="card">
        <ErrorState message={q.error} onRetry={q.reload} />
      </div>
    );
  const { open, summary: s, movements, shifts, lastBranchClosed } = q.data!;
  const lastClosed = lastBranchClosed ?? shifts.find((x) => x.status === 'closed') ?? null;
  const countedN = parseMoney(counted || '');
  const diff = s && countedN !== null ? r2(countedN - s.expected_cash) : null;

  return (
    <div>
      <PageHeader
        eyebrow="Ledger & Cash · Cash Drawer"
        title="Shift Management"
        description="Your cash drawer session: opening float, cash in and out, and reconciliation at close."
      />
      {!open ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="xl:col-span-7">
            <Card title="Open shift">
              <div className="space-y-4">
                <div>
                  <span className="label">Shift session (optional)</span>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {(['Full Day', 'Morning Shift', 'Evening Shift', 'Night Shift'] as const).map((lbl) => {
                      const active = shiftLabel === lbl;
                      return (
                        <button
                          key={lbl}
                          type="button"
                          onClick={() => setShiftLabel(active ? '' : lbl)}
                          className={cn(
                            'rounded-xl border px-3 py-1.5 text-xs font-semibold transition',
                            active
                              ? 'border-orange-500 bg-orange-500 text-white shadow-sm'
                              : "border-slate-200 bg-slate-50 text-slate-700 hover:border-orange-300 [[data-sb-theme='obsidian']_&]:border-white/15 [[data-sb-theme='obsidian']_&]:bg-white/[0.04] [[data-sb-theme='obsidian']_&]:text-slate-200",
                          )}
                        >
                          {lbl}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <Input
                  label={`Opening cash in drawer (${r.currency})`}
                  name="opening-cash"
                  inputMode="decimal"
                  value={opening}
                  onChange={(e) => setOpening(e.target.value)}
                />
                {lastClosed?.counted_cash != null && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-orange-200/80 bg-orange-50/70 px-3 py-2 text-xs [[data-sb-theme='obsidian']_&]:border-orange-500/25 [[data-sb-theme='obsidian']_&]:bg-orange-500/10">
                    <span className="text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                      Handover from{' '}
                      <b>{lastClosed.cashier_id === uid ? 'your previous shift' : staff.nameOf(lastClosed.cashier_id)}</b>
                      {lastClosed.shift_label ? ` (${lastClosed.shift_label})` : ''}:{' '}
                      <b>{money(lastClosed.counted_cash)}</b> counted
                    </span>
                    <button
                      type="button"
                      onClick={() => setOpening(Number(lastClosed.counted_cash).toFixed(2))}
                      className="rounded-lg bg-orange-500/15 px-2.5 py-1 font-bold text-orange-700 transition hover:bg-orange-500/25 [[data-sb-theme='obsidian']_&]:text-orange-300"
                    >
                      Use {money(lastClosed.counted_cash)}
                    </button>
                  </div>
                )}
                {r.currency === 'USD' && parseMoney(opening || '') !== null && (
                  <p className="font-mono text-xs text-slate-500">
                    ≈ {Math.round((parseMoney(opening || '') ?? 0) * 11800).toLocaleString('en-US')} SLSH opening float
                  </p>
                )}
                <Textarea
                  label="Notes (optional)"
                  name="opening-notes"
                  value={openNotes}
                  maxLength={300}
                  onChange={(e) => setOpenNotes(e.target.value)}
                />
                {err && (
                  <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                    {err}
                  </p>
                )}
                <Button
                  variant="orange"
                  className="h-12"
                  icon={<Unlock className="h-5 w-5" />}
                  loading={busy}
                  onClick={() => {
                    const v = parseMoney(opening || '');
                    if (v === null) {
                      setErr('Enter the opening cash (e.g. 50 or 50.00).');
                      return;
                    }
                    void run(
                      () =>
                        supabase.rpc(
                          'open_cashier_shift',
                          shiftLabel
                            ? {
                                p_restaurant: r.id,
                                p_opening_cash: v,
                                p_notes: openNotes.trim() || null,
                                p_shift_label: shiftLabel,
                              }
                            : {
                                p_restaurant: r.id,
                                p_opening_cash: v,
                                p_notes: openNotes.trim() || null,
                              },
                        ),
                      'Shift opened.',
                    ).then((ok) => {
                      if (ok) {
                        setOpening('');
                        setOpenNotes('');
                        setShiftLabel('');
                      }
                    });
                  }}
                >
                  Open shift
                </Button>
              </div>
            </Card>
          </div>
          <div className="xl:col-span-5">
            <Card title="Cash Drawer & Shift Readiness" action={<ShieldCheck className="h-4 w-4 text-emerald-500" />}>
              <div className="space-y-3 text-xs text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/80 px-3.5 py-2.5 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03]">
                  <span className="text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">Branch currency</span>
                  <span className="font-mono font-bold text-slate-900 [[data-sb-theme='obsidian']_&]:text-white">
                    {r.currency}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/80 px-3.5 py-2.5 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03]">
                  <span className="text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">Shift policy</span>
                  <span className="font-semibold text-slate-900 [[data-sb-theme='obsidian']_&]:text-white">
                    {r.settings.permissions.require_open_shift ? 'Required before payment' : 'Optional'}
                  </span>
                </div>
                {shifts[0] && (
                  <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/80 px-3.5 py-2.5 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03]">
                    <span className="text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
                      Last shift closed
                    </span>
                    <span className="font-mono font-medium text-slate-900 [[data-sb-theme='obsidian']_&]:text-white">
                      {shifts[0].closed_at ? formatDateTime(shifts[0].closed_at, r.timezone) : '—'}
                    </span>
                  </div>
                )}
                <ul className="space-y-1.5 pt-1 text-slate-500">
                  <li>• Count physical bills & coins before opening your drawer.</li>
                  <li>• Record any mid-shift cash drops or float top-ups as Cash Out / Cash In.</li>
                  <li>• Print an X-Report mid-shift or Z-Report at close for manager reconciliation.</li>
                </ul>
              </div>
            </Card>
          </div>
        </div>
      ) : (
        s && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                {open.shift_label && (
                  <span className="mr-2 inline-flex items-center rounded-md bg-orange-500/15 px-2 py-0.5 text-xs font-bold text-orange-700 [[data-sb-theme='obsidian']_&]:text-orange-300">
                    {open.shift_label}
                  </span>
                )}
                Open since <b>{formatDateTime(open.opened_at, r.timezone)}</b> ({formatDuration(open.opened_at)})
                {open.opening_notes ? ` · ${open.opening_notes}` : ''}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<MessageCircle className="h-4 w-4 text-emerald-600" />}
                  onClick={() => {
                    const mobile = Object.entries(s.by_method ?? {})
                      .filter(([k]) => ['zaad', 'edahab', 'evc_plus', 'sahal', 'mobile_money'].includes(k))
                      .reduce((acc, [, v]) => acc + Number(v || 0), 0);
                    const card = Number((s.by_method as Record<string, number> | undefined)?.card ?? 0);
                    const msg = formatWhatsAppZReport({
                      restaurantName: r.name,
                      currency: r.currency,
                      timezone: r.timezone,
                      cashierName: staff.nameOf(open.cashier_id) || 'Cashier',
                      shiftLabel: open.shift_label,
                      openedAt: open.opened_at,
                      openingCash: Number(s.opening_cash),
                      cashSales: Number(s.cash_sales),
                      mobileSales: mobile,
                      cardSales: card,
                      refunds: Number(s.refunds_total),
                      expectedCash: Number(s.expected_cash),
                    });
                    openWhatsApp(readBranchWhatsAppPhone(r.id), msg);
                  }}
                >
                  WhatsApp Z-Report
                </Button>
                <ExportMenu
                size="sm"
                label="Export X-Report"
                filename={`cashier_x_report_${open.id.slice(0, 8)}`}
                title="Cashier Mid-Shift X-Report"
                subtitle={`Opened ${formatDateTime(open.opened_at, r.timezone)} (${formatDuration(open.opened_at)})`}
                branchName={r.name}
                roleBadge="CASHIER POS LEDGER"
                kpis={[
                  { label: 'Opening Cash', value: money(s.opening_cash), tone: 'cyan' },
                  { label: 'Cash Sales', value: money(s.cash_sales), tone: 'emerald' },
                  { label: 'Cash Refunds', value: `-${money(s.cash_refunds)}`, tone: 'crimson' },
                  {
                    label: 'Expected Cash',
                    value: money(s.expected_cash),
                    sub: `+${money(s.pay_in)} in / -${money(s.pay_out)} out`,
                    tone: 'ember',
                  },
                ]}
                headers={['Drawer Line Item', 'Amount']}
                rows={[
                  ['Opening Drawer Float', money(s.opening_cash)],
                  ['Cash Sales Recorded', money(s.cash_sales)],
                  ['Cash Refunds Issued', `-${money(s.cash_refunds)}`],
                  ['Mid-Shift Cash In (Pay In)', `+${money(s.pay_in)}`],
                  ['Mid-Shift Cash Out (Pay Out)', `-${money(s.pay_out)}`],
                ]}
                summaryRow={['Expected Cash in Drawer', money(s.expected_cash)]}
                note={open.opening_notes ? `Opening Note: ${open.opening_notes}` : 'Mid-shift snapshot (shift still open).'}
              />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
              <StatCard label="Opening cash" value={money(s.opening_cash)} icon={<Wallet className="h-5 w-5" />} />
              <StatCard
                label="Cash sales"
                value={money(s.cash_sales)}
                tone="green"
                icon={<Banknote className="h-5 w-5" />}
              />
              <StatCard
                label="Cash refunds"
                value={money(s.cash_refunds)}
                tone="red"
                icon={<RotateCcw className="h-5 w-5" />}
              />
              <StatCard
                featured
                label="Expected cash"
                value={<span data-testid="expected-cash">{money(s.expected_cash)}</span>}
                tone="orange"
                icon={<Coins className="h-5 w-5" />}
                sub={`+${money(s.pay_in)} in · −${money(s.pay_out)} out`}
              />
            </div>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Card title="Other payment totals">
                <dl className="space-y-1 text-sm">
                  {(['card', 'evc_plus', 'zaad', 'somtel_money'] as PaymentMethod[]).map((m) => (
                    <div key={m} className="flex justify-between">
                      <dt className="text-slate-500">{PAYMENT_METHOD_LABEL[m]}</dt>
                      <dd className="tabular-nums">{money(s.by_method[m] ?? 0)}</dd>
                    </div>
                  ))}
                  <div className="flex justify-between text-amber-800">
                    <dt>Mobile money awaiting verification</dt>
                    <dd className="tabular-nums">{money(s.pending_verification)}</dd>
                  </div>
                  <div className="flex justify-between font-semibold">
                    <dt>All refunds</dt>
                    <dd className="tabular-nums">{money(s.refunds_total)}</dd>
                  </div>
                  <div className="flex justify-between font-semibold">
                    <dt>Transactions</dt>
                    <dd>{s.transactions}</dd>
                  </div>
                </dl>
              </Card>
              <Card title="Cash movements">
                <div className="grid grid-cols-[130px_100px_1fr] items-end gap-2">
                  <Select
                    label="Type"
                    name="mv-type"
                    value={mvType}
                    onChange={(e) => setMvType(e.target.value as typeof mvType)}
                  >
                    <option value="pay_out">Pay out</option>
                    <option value="drop">Safe drop</option>
                    <option value="pay_in">Pay in</option>
                  </Select>
                  <Input
                    label="Amount"
                    name="mv-amount"
                    inputMode="decimal"
                    value={mvAmount}
                    onChange={(e) => setMvAmount(e.target.value)}
                  />
                  <Input
                    label="Reason"
                    name="mv-reason"
                    value={mvReason}
                    maxLength={200}
                    onChange={(e) => setMvReason(e.target.value)}
                  />
                </div>
                <Button
                  className="mt-2 h-11"
                  variant="navy"
                  loading={busy}
                  icon={
                    mvType === 'pay_in' ? (
                      <ArrowDownToLine className="h-4 w-4" />
                    ) : (
                      <ArrowUpFromLine className="h-4 w-4" />
                    )
                  }
                  onClick={() => {
                    const v = parseMoney(mvAmount || '');
                    if (v === null || v <= 0) {
                      setErr('Enter a valid movement amount.');
                      return;
                    }
                    if (mvReason.trim().length < 3) {
                      setErr('Give a reason for the cash movement.');
                      return;
                    }
                    void run(
                      () =>
                        supabase.rpc('add_cash_movement', {
                          p_shift: open.id,
                          p_type: mvType,
                          p_amount: v,
                          p_reason: mvReason.trim(),
                        }),
                      'Cash movement recorded.',
                    ).then((ok) => {
                      if (ok) {
                        setMvAmount('');
                        setMvReason('');
                      }
                    });
                  }}
                >
                  Record movement
                </Button>
                <ul
                  className="mt-3 divide-y divide-slate-100 text-sm [[data-sb-theme='obsidian']_&]:divide-white/[0.07]"
                  aria-label="Cash movements"
                >
                  {movements.map((m) => (
                    <li
                      key={m.id}
                      className="flex items-center justify-between gap-2 py-2.5 text-slate-700 [[data-sb-theme='obsidian']_&]:text-slate-200"
                    >
                      <span className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            'rounded-md px-2 py-0.5 text-[11px] font-bold',
                            m.movement_type === 'pay_in'
                              ? 'bg-emerald-500/15 text-emerald-700 [[data-sb-theme="obsidian"]_&]:text-emerald-300'
                              : m.movement_type === 'drop'
                                ? 'bg-amber-500/15 text-amber-700 [[data-sb-theme="obsidian"]_&]:text-amber-300'
                                : 'bg-red-500/15 text-red-700 [[data-sb-theme="obsidian"]_&]:text-red-300',
                          )}
                        >
                          {m.movement_type === 'pay_in' ? 'Pay in' : m.movement_type === 'drop' ? 'Safe drop' : 'Pay out'}
                        </span>
                        <span>{m.reason}</span>
                      </span>
                      <span
                        className={cn(
                          'font-mono font-bold tabular-nums',
                          m.movement_type === 'pay_in' ? 'text-emerald-600' : 'text-red-600',
                        )}
                      >
                        {m.movement_type === 'pay_in' ? '+' : '−'}
                        {money(m.amount)}
                      </span>
                    </li>
                  ))}
                  {!movements.length && (
                    <li className="py-2 text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
                      No cash movements yet.
                    </li>
                  )}
                </ul>
              </Card>
            </div>
            <Card
              title="Close shift"
              action={
                <button
                  type="button"
                  onClick={() => setBlindClose((b) => !b)}
                  aria-pressed={blindClose}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 transition hover:border-orange-400/60 hover:text-slate-900 [[data-sb-theme='obsidian']_&]:border-white/15 [[data-sb-theme='obsidian']_&]:text-slate-300 [[data-sb-theme='obsidian']_&]:hover:text-white"
                >
                  {blindClose ? <EyeOff className="h-3.5 w-3.5 text-orange-500" /> : <Eye className="h-3.5 w-3.5" />}
                  {blindClose ? 'Blind count: ON' : 'Blind count: OFF'}
                </button>
              }
            >
              {s.pending_verification > 0 && (
                <div
                  role="status"
                  className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 [[data-sb-theme='obsidian']_&]:border-amber-500/30 [[data-sb-theme='obsidian']_&]:bg-amber-500/10 [[data-sb-theme='obsidian']_&]:text-amber-200"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>
                    <b>{money(s.pending_verification)}</b> in mobile money payments is still awaiting verification.
                    Verify or reject pending payments before closing if possible.
                  </span>
                </div>
              )}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div>
                  <span className="label">Expected cash</span>
                  <p className="input flex h-12 items-center bg-slate-50 font-semibold tabular-nums [[data-sb-theme='obsidian']_&]:bg-white/[0.04]">
                    {blindClose && countedN === null ? '•••••• (enter counted cash)' : money(s.expected_cash)}
                  </p>
                </div>
                <Input
                  label="Actual cash counted"
                  name="counted-cash"
                  inputMode="decimal"
                  className="h-12"
                  value={counted}
                  onChange={(e) => setCounted(e.target.value)}
                />
                <div>
                  <span className="label">Difference</span>
                  <p
                    className={cn(
                      'input flex h-12 items-center font-bold tabular-nums',
                      diff === null ? 'text-slate-400' : diff === 0 ? 'text-emerald-700' : 'text-brand-red',
                    )}
                    data-testid="cash-difference"
                  >
                    {diff === null
                      ? '—'
                      : `${diff > 0 ? '+' : ''}${money(diff)}${diff === 0 ? ' (balanced)' : diff > 0 ? ' over' : ' short'}`}
                  </p>
                </div>
              </div>
              <Textarea
                wrapClassName="mt-4"
                label={diff ? 'Closing notes (required – explain the difference)' : 'Closing notes'}
                name="closing-notes"
                value={closeNotes}
                maxLength={500}
                onChange={(e) => setCloseNotes(e.target.value)}
              />
              {err && (
                <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                  {err}
                </p>
              )}
              <Button
                className="mt-4 h-12"
                variant="primary"
                icon={<Lock className="h-5 w-5" />}
                onClick={() => {
                  if (countedN === null) {
                    setErr('Enter the cash you counted.');
                    return;
                  }
                  if (diff && closeNotes.trim().length < 3) {
                    setErr('Explain the cash difference in the closing notes.');
                    return;
                  }
                  setErr(null);
                  setConfirmClose(true);
                }}
              >
                Close shift
              </Button>
            </Card>
          </div>
        )
      )}
      <Card title="Shift history" className="mt-6" bodyClassName="p-0">
        {!shifts.filter((x) => x.status === 'closed').length ? (
          <EmptyState title="No closed shifts yet" />
        ) : (
          <ul
            className="divide-y divide-slate-100 [[data-sb-theme='obsidian']_&]:divide-white/[0.07]"
            aria-label="Shift history"
          >
            {shifts
              .filter((x) => x.status === 'closed')
              .map((x) => (
                <li
                  key={x.id}
                  className="flex flex-wrap items-center justify-between gap-3 border-l-[3px] border-l-transparent px-5 py-3.5 text-sm transition-colors hover:border-l-orange-500 hover:bg-orange-50/40 [[data-sb-theme='obsidian']_&]:hover:bg-white/[0.03]"
                >
                  <span className="flex flex-wrap items-center gap-2">
                    {x.shift_label && (
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 [[data-sb-theme='obsidian']_&]:bg-white/10 [[data-sb-theme='obsidian']_&]:text-slate-200">
                        {x.shift_label}
                      </span>
                    )}
                    <span>
                      {formatDateTime(x.opened_at, r.timezone)} → {formatDateTime(x.closed_at, r.timezone)}
                    </span>
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-[11px] font-bold',
                        x.manager_verified_at
                          ? 'bg-emerald-500/15 text-emerald-700 [[data-sb-theme="obsidian"]_&]:text-emerald-300'
                          : 'bg-amber-500/15 text-amber-700 [[data-sb-theme="obsidian"]_&]:text-amber-300',
                      )}
                    >
                      {x.manager_verified_at ? 'Verified by Manager' : 'Pending Manager Review'}
                    </span>
                  </span>
                  <span className="tabular-nums">
                    Expected {money(x.expected_cash ?? 0)} · Counted {money(x.counted_cash ?? 0)} ·{' '}
                    <b className={Number(x.cash_difference) === 0 ? 'text-emerald-700' : 'text-brand-red'}>
                      {Number(x.cash_difference) > 0 ? '+' : ''}
                      {money(x.cash_difference ?? 0)}
                    </b>
                  </span>
                  {(() => {
                    const variance = Number(x.cash_difference ?? 0);
                    return (
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={<MessageCircle className="h-3.5 w-3.5 text-emerald-600" />}
                          onClick={() => {
                            const msg = formatWhatsAppZReport({
                              restaurantName: r.name,
                              currency: r.currency,
                              timezone: r.timezone,
                              cashierName: staff.nameOf(x.cashier_id) || 'Cashier',
                              shiftLabel: x.shift_label,
                              openedAt: x.opened_at,
                              openingCash: Number(x.opening_cash ?? 0),
                              cashSales: Math.max(0, Number(x.expected_cash ?? 0) - Number(x.opening_cash ?? 0)),
                              mobileSales: 0,
                              cardSales: 0,
                              refunds: 0,
                              expectedCash: Number(x.expected_cash ?? 0),
                            });
                            openWhatsApp(readBranchWhatsAppPhone(r.id), msg);
                          }}
                        >
                          WhatsApp
                        </Button>
                        <ExportMenu
                          size="sm"
                          label="Z-Report"
                          filename={`cashier_shift_${x.id.slice(0, 8)}`}
                          title="Closed Shift Z-Report"
                          subtitle={`${formatDateTime(x.opened_at, r.timezone)} -> ${formatDateTime(x.closed_at, r.timezone)}`}
                          branchName={r.name}
                          roleBadge="CASHIER POS LEDGER"
                          kpis={[
                            { label: 'Opening Cash', value: money(x.opening_cash ?? 0), tone: 'cyan' },
                            { label: 'Expected Cash', value: money(x.expected_cash ?? 0), tone: 'ember' },
                            { label: 'Counted Cash', value: money(x.counted_cash ?? 0), tone: 'emerald' },
                            {
                              label: 'Variance',
                              value: `${variance > 0 ? '+' : ''}${money(variance)}`,
                              tone: variance === 0 ? 'emerald' : 'crimson',
                            },
                          ]}
                          headers={['Reconciliation Field', 'Value']}
                          rows={[
                            ['Shift Opened', formatDateTime(x.opened_at, r.timezone)],
                            ['Shift Closed', formatDateTime(x.closed_at, r.timezone)],
                            ['Opening Cash', money(x.opening_cash ?? 0)],
                            ['Expected Cash', money(x.expected_cash ?? 0)],
                            ['Counted Cash', money(x.counted_cash ?? 0)],
                            ['Cash Difference', `${variance > 0 ? '+' : ''}${money(variance)}`],
                            ['Status', variance === 0 ? 'Balanced' : 'Variance'],
                          ]}
                        />
                      </div>
                    );
                  })()}
                </li>
              ))}
          </ul>
        )}
      </Card>
      <ConfirmDialog
        open={confirmClose}
        title="Close your shift?"
        danger={!!diff || (s?.pending_verification ?? 0) > 0}
        message={`Expected ${money(s?.expected_cash ?? 0)}, counted ${money(countedN ?? 0)}${diff ? `, difference ${money(diff)}` : ' — balanced'}.${s && s.pending_verification > 0 ? ` Warning: ${money(s.pending_verification)} mobile money is still awaiting verification.` : ''} A closed shift cannot be changed.`}
        confirmLabel="Close shift"
        onClose={() => setConfirmClose(false)}
        onConfirm={async () => {
          if (countedN === null || !open) return;
          const ok = await run(
            () =>
              supabase.rpc('close_cashier_shift', {
                p_shift: open.id,
                p_counted_cash: countedN,
                p_notes: closeNotes.trim() || null,
              }),
            'Shift closed.',
          );
          setConfirmClose(false);
          if (ok) {
            setCounted('');
            setCloseNotes('');
          }
        }}
      />
    </div>
  );
}
