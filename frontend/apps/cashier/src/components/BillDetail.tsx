import { useState } from 'react';
import { useAuth, useRestaurant } from '@sombill/shared-hooks/AuthContext';
import { supabase, friendlyError } from '@sombill/api-client/supabase';
import {
  formatDateTime,
  formatMoney,
  ORDER_STATUS_LABEL,
  ORDER_TYPE_LABEL,
  PAYMENT_METHOD_LABEL,
} from '@sombill/shared-utils/format';
import { cn } from '@sombill/shared-utils/cn';
import { Badge } from '@sombill/shared-ui/ui/Feedback';
import { Button } from '@sombill/shared-ui/ui/Button';
import { useToast } from '@sombill/shared-ui/ui/Toast';
import type { OrderBundle } from '../services/data';
import { balances, cashierErrorMessage, parseMoney, VERIFICATION_LABEL } from '../features/payment';

/** Bill breakdown. All balances are computed from recorded payments. */
export function BillDetail({
  bundle,
  waiterName,
  onChanged,
}: {
  bundle: OrderBundle;
  waiterName?: string;
  onChanged?: () => void;
}) {
  const r = useRestaurant();
  const money = (n: number) => formatMoney(n, r.currency);
  const { order: o, items, payments, table, customer } = bundle;
  const b = balances(o, payments);
  return (
    <div className="space-y-5" data-testid="bill-detail">
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/75 px-3 py-2.5 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03]">
          <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
            {table ? 'Table' : 'Type'}
          </dt>
          <dd className="mt-0.5 font-bold text-slate-900 [[data-sb-theme='obsidian']_&]:text-white">
            {table ? table.table_number : ORDER_TYPE_LABEL[o.order_type]}
          </dd>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/75 px-3 py-2.5 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03]">
          <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
            Waiter
          </dt>
          <dd className="mt-0.5 truncate font-bold text-slate-900 [[data-sb-theme='obsidian']_&]:text-white">
            {waiterName ?? '—'}
          </dd>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/75 px-3 py-2.5 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03]">
          <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
            Customer
          </dt>
          <dd className="mt-0.5 truncate font-bold text-slate-900 [[data-sb-theme='obsidian']_&]:text-white">
            {customer?.name ?? 'Walk-in'}
          </dd>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/75 px-3 py-2.5 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03]">
          <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
            Preparation
          </dt>
          <dd className="mt-0.5 font-bold text-slate-900 [[data-sb-theme='obsidian']_&]:text-white">
            {ORDER_STATUS_LABEL[o.status]}
          </dd>
        </div>
      </dl>

      <div className="overflow-hidden rounded-2xl border border-slate-200/80 [[data-sb-theme='obsidian']_&]:border-white/10">
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/90 text-left text-xs uppercase tracking-wider text-slate-500 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.04] [[data-sb-theme='obsidian']_&]:text-slate-400">
                <th className="px-4 py-2.5 font-bold">Item</th>
                <th className="px-3 py-2.5 text-right font-bold">Qty</th>
                <th className="px-3 py-2.5 text-right font-bold">Unit</th>
                <th className="px-4 py-2.5 text-right font-bold">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 [[data-sb-theme='obsidian']_&]:divide-white/10">
              {items.map((i) => (
                <tr
                  key={i.id}
                  className={cn(
                    "transition-colors hover:bg-slate-50/70 [[data-sb-theme='obsidian']_&]:hover:bg-white/[0.03]",
                    i.is_voided && 'text-slate-400 line-through opacity-75',
                  )}
                >
                  <td className="px-4 py-3 font-medium text-slate-900 [[data-sb-theme='obsidian']_&]:text-slate-100">
                    {i.product_name}
                    {i.notes && <span className="block text-xs text-brand-orange no-underline">↳ {i.notes}</span>}
                  </td>
                  <td className="px-3 py-3 text-right font-semibold tabular-nums text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                    {Number(i.quantity)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                    {money(i.unit_price)}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900 [[data-sb-theme='obsidian']_&]:text-white">
                    {money(i.line_total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <dl
        className="space-y-2 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 text-sm [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03]"
        aria-label="Bill totals"
      >
        <Line l="Subtotal" r={money(o.subtotal)} testid="bill-subtotal" />
        {Number(o.discount_amount) > 0 && (
          <Line l="Discount" r={`−${money(o.discount_amount)}`} testid="bill-discount" />
        )}
        <Line
          l={`${r.tax_label} ${(Number(o.tax_rate) * 100).toFixed(0)}%${o.tax_inclusive ? ' (incl.)' : ''}`}
          r={money(o.tax_amount)}
          testid="bill-tax"
        />
        <div className="border-t border-slate-200/80 pt-2.5 [[data-sb-theme='obsidian']_&]:border-white/10">
          <Line l="Grand total" r={money(o.total)} bold testid="bill-total" />
        </div>
        <Line l="Amount paid" r={money(b.paid)} testid="bill-paid" />
        {b.pending > 0 && <Line l="Awaiting verification" r={money(b.pending)} />}
        <div className="rounded-xl border border-orange-200/80 bg-orange-50/70 px-3.5 py-2.5 [[data-sb-theme='obsidian']_&]:border-orange-500/30 [[data-sb-theme='obsidian']_&]:bg-orange-500/15">
          <Line l="Outstanding balance" r={money(b.balance)} bold testid="bill-balance" />
        </div>
      </dl>
      {payments.length > 0 && (
        <ul
          className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white/80 text-sm [[data-sb-theme='obsidian']_&]:divide-white/10 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.02]"
          aria-label="Payments"
        >
          {payments.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <span className="min-w-0 font-medium text-slate-800 [[data-sb-theme='obsidian']_&]:text-slate-200">
                #{p.transaction_number ?? '—'} · {p.kind === 'refund' ? 'Refund · ' : ''}
                {PAYMENT_METHOD_LABEL[p.method]}
                {p.reference ? ` · ${p.reference}` : ''}
                <span className="block text-xs text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
                  {formatDateTime(p.created_at, r.timezone)}
                </span>
              </span>
              <span className="flex items-center gap-2">
                {p.status !== 'succeeded' || p.verification_status === 'verified' ? (
                  <Badge tone={p.status === 'pending' ? 'yellow' : p.status === 'failed' ? 'red' : 'green'}>
                    {VERIFICATION_LABEL[p.verification_status ?? 'not_required']}
                  </Badge>
                ) : null}
                <b
                  className={cn(
                    'tabular-nums text-slate-900 [[data-sb-theme="obsidian"]_&]:text-white',
                    p.kind === 'refund' && 'text-brand-red',
                    p.status === 'failed' && 'line-through opacity-60',
                  )}
                >
                  {p.kind === 'refund' ? '−' : ''}
                  {money(p.amount)}
                </b>
              </span>
            </li>
          ))}
        </ul>
      )}
      {onChanged && <DiscountForm bundle={bundle} onChanged={onChanged} />}
    </div>
  );
}

function Line({ l, r: right, bold, testid }: { l: string; r: string; bold?: boolean; testid?: string }) {
  return (
    <div
      className={cn(
        'flex justify-between gap-2',
        bold && "text-base font-extrabold text-brand-navy [[data-sb-theme='obsidian']_&]:text-white",
      )}
    >
      <dt className={bold ? '' : "text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400"}>{l}</dt>
      <dd className="font-semibold tabular-nums" data-testid={testid}>
        {right}
      </dd>
    </div>
  );
}

/** Authorised discount (before any payment). Limits enforced by apply_discount(). */
function DiscountForm({ bundle, onChanged }: { bundle: OrderBundle; onChanged: () => void }) {
  const r = useRestaurant();
  const { role } = useAuth();
  const toast = useToast();
  const o = bundle.order;
  const [amount, setAmount] = useState(Number(o.discount_amount) > 0 ? String(o.discount_amount) : '');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const anyPayment = bundle.payments.some((p) => p.kind === 'payment' && p.status !== 'failed');
  if (anyPayment || o.status === 'completed' || o.status === 'cancelled') return null;
  const save = async () => {
    const v = parseMoney(amount || '0');
    if (v === null) {
      setErr('Enter a valid amount');
      return;
    }
    setBusy(true);
    setErr(null);
    const { error } = await supabase.rpc('apply_discount', {
      p_order: o.id,
      p_amount: v,
      p_reason: reason.trim(),
    });
    setBusy(false);
    if (error) {
      setErr(cashierErrorMessage(friendlyError(error)));
      return;
    }
    toast.success(v > 0 ? `Discount ${formatMoney(v, r.currency)} applied.` : 'Discount removed.');
    onChanged();
  };
  return (
    <details className="rounded-xl border border-slate-200 p-3">
      <summary className="cursor-pointer text-sm font-semibold text-brand-navy">
        Apply discount{' '}
        {role === 'cashier' && (
          <span className="font-normal text-slate-500">
            (up to {r.settings.permissions.cashier_max_discount_percent}%)
          </span>
        )}
      </summary>
      <div className="mt-3 grid grid-cols-[110px_1fr_auto] items-end gap-2">
        <label>
          <span className="label">Amount</span>
          <input
            className="input h-11"
            inputMode="decimal"
            aria-label="Bill discount amount"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
        <label>
          <span className="label">Reason</span>
          <input
            className="input h-11"
            aria-label="Bill discount reason"
            value={reason}
            maxLength={200}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        <Button className="h-11" variant="navy" loading={busy} onClick={() => void save()}>
          Apply
        </Button>
      </div>
      {err && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {err}
        </p>
      )}
    </details>
  );
}
