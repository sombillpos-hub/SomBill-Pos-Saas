import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeftRight,
  Banknote,
  CheckCircle2,
  CreditCard,
  Eye,
  Printer,
  Smartphone,
  Sparkles,
  Tag,
  Trash2,
  Users,
} from 'lucide-react';
import { useRestaurant } from '@sombill/shared-hooks/AuthContext';
import { supabase, friendlyError } from '@sombill/api-client/supabase';
import { formatMoney, ORDER_TYPE_LABEL } from '@sombill/shared-utils/format';
import { enqueueOfflineOrder, isNetworkFailure } from '@sombill/shared-utils/offlineQueue';
import { evaluatePromo, incrementPromoUsage, loadPromos, type PromoRule } from '@sombill/shared-utils/loyaltyAndPromos';
import { cn } from '@sombill/shared-utils/cn';
import { Button } from '@sombill/shared-ui/ui/Button';
import { useToast } from '@sombill/shared-ui/ui/Toast';
import type { OrderBundle } from '../services/data';
import { DualCurrencyCalculator } from './DualCurrencyCalculator';
import { SplitBySeatModal } from './SplitBySeatModal';
import {
  balances,
  cashierErrorMessage,
  cashSuggestions,
  checkLines,
  POS_METHODS,
  r2,
  type PayLine,
  type PosMethod,
} from '../features/payment';

export interface PaymentResult {
  payment_status: string;
  order_status: string;
  balance: number;
  change: number;
  paid: number;
  pending_verification: number;
  transaction_numbers: number[];
  awaiting_verification: boolean;
  duplicate: boolean;
  close: string | null;
}

const ICON = { cash: Banknote, card: CreditCard, mobile: Smartphone };

const QUICK_METHODS: Array<{ id: PosMethod; label: string; badge: string; tone: string }> = [
  {
    id: 'zaad',
    label: 'Zaad',
    badge: 'Mobile Money',
    tone: 'border-red-300 bg-red-50/70 text-red-900 hover:border-red-500',
  },
  {
    id: 'somtel_money',
    label: 'e-Dahab',
    badge: 'Somtel Money',
    tone: 'border-emerald-300 bg-emerald-50/70 text-emerald-900 hover:border-emerald-500',
  },
  {
    id: 'cash',
    label: 'Cash',
    badge: 'Exact Amount',
    tone: 'border-slate-300 bg-white text-brand-navy hover:border-brand-orange',
  },
  {
    id: 'evc_plus',
    label: 'EVC Plus',
    badge: 'Mobile Money',
    tone: 'border-orange-300 bg-orange-50/70 text-orange-950 hover:border-orange-500',
  },
];

export function PaymentPanel({
  bundle,
  blocked,
  onRecorded,
  onPrintReceipt,
  onPreviewReceipt,
  onShiftOpened,
}: {
  bundle: OrderBundle;
  blocked: boolean;
  onRecorded: (r: PaymentResult) => void;
  onPrintReceipt: () => void;
  onPreviewReceipt?: () => void;
  onShiftOpened?: () => void;
}) {
  const r = useRestaurant();
  const toast = useToast();
  const money = (n: number) => formatMoney(n, r.currency);
  const { order: o, payments, table, customer } = bundle;
  const b = balances(o, payments);
  const [lines, setLines] = useState<PayLine[]>([]);
  const [key, setKey] = useState(() => crypto.randomUUID()); // one key per payment attempt; retries reuse it
  const [busy, setBusy] = useState(false);
  const [openingShift, setOpeningShift] = useState(false);
  const [quickFloat, setQuickFloat] = useState('0');
  const [quickMethod, setQuickMethod] = useState<PosMethod>('zaad');
  const [quickRef, setQuickRef] = useState('');
  const [showSlshCalc, setShowSlshCalc] = useState(false);
  const [showSplitModal, setShowSplitModal] = useState(false);
  const [showPromoBox, setShowPromoBox] = useState(false);
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [promoBusy, setPromoBusy] = useState(false);
  const activePromos = useMemo(() => loadPromos(r.id).filter((p) => p.active), [r.id]);

  const applyPromoRule = async (promo: PromoRule) => {
    const res = evaluatePromo(promo, b.payable);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setPromoBusy(true);
    try {
      const { error: rpcErr } = await supabase.rpc('apply_discount', {
        p_order: o.id,
        p_amount: res.discountAmount,
        p_reason: res.reason,
      });
      if (rpcErr) throw rpcErr;
      incrementPromoUsage(r.id, promo.id);
      toast.success(`Applied ${promo.code} (-${money(res.discountAmount)}).`);
      setPromoCodeInput('');
      setShowPromoBox(false);
      onRecorded({
        payment_status: o.payment_status,
        order_status: o.status,
        balance: Math.max(0, b.payable - res.discountAmount),
        change: 0,
        paid: b.paid,
        pending_verification: b.pending,
        awaiting_verification: false,
        duplicate: false,
        close: '',
        transaction_numbers: [],
      });
    } catch (e) {
      toast.error(cashierErrorMessage(friendlyError(e)));
    } finally {
      setPromoBusy(false);
    }
  };
  const inFlight = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<PaymentResult | null>(null);
  const [offlineReceipt, setOfflineReceipt] = useState<{
    orderNumber: number;
    amount: number;
    change: number;
    queuedAt: string;
  } | null>(null);
  const check = useMemo(() => checkLines(lines, b.payable), [lines, b.payable]);

  const addLine = (method: PosMethod) => {
    setDone(null);
    setError(null);
    const remaining = r2(Math.max(b.payable - lines.reduce((s, l) => s + (Number(l.amount) || 0), 0), 0));
    setLines((ls) => [
      ...ls,
      {
        key: crypto.randomUUID(),
        method,
        amount: remaining > 0 ? remaining.toFixed(2) : '',
        reference: '',
        received: '',
        terminalConfirmed: false,
      },
    ]);
  };
  const patch = (k: string, p: Partial<PayLine>) => setLines((ls) => ls.map((l) => (l.key === k ? { ...l, ...p } : l)));

  const splitBill = (ways: 2 | 3 | 4) => {
    if (b.payable <= 0) return;
    setDone(null);
    setError(null);
    const base = r2(b.payable / ways);
    const created: PayLine[] = Array.from({ length: ways }, (_, idx) => {
      const isLast = idx === ways - 1;
      const amt = isLast ? r2(b.payable - base * (ways - 1)) : base;
      return {
        key: crypto.randomUUID(),
        method: idx === 0 ? 'cash' : 'zaad',
        amount: amt.toFixed(2),
        reference: '',
        received: '',
        terminalConfirmed: false,
      };
    });
    setLines(created);
  };

  const confirm = async () => {
    if (inFlight.current || !check.ok || blocked) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    setOfflineReceipt(null);
    const isAllCash = check.payload.every((p) => p.method === 'cash');
    const rpcPayload = {
      p_order: o.id,
      p_payments: check.payload,
      p_idempotency_key: key,
      p_close_order: true,
    };

    const queueCashOffline = async () => {
      const cashAmt = check.payload.reduce((s, p) => s + Number(p.amount || 0), 0);
      const received = check.payload.reduce((s, p) => s + Number(p.amount_received ?? p.amount ?? 0), 0);
      await enqueueOfflineOrder({
        id: key,
        restaurantId: r.id,
        rpcName: 'record_payments',
        payload: rpcPayload,
        label: `Cash payment #${o.order_number}`,
        itemCount: 1,
        createdAt: new Date().toISOString(),
      });
      setOfflineReceipt({
        orderNumber: o.order_number,
        amount: cashAmt,
        change: Math.max(0, r2(received - cashAmt)),
        queuedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });
      setLines([]);
      setKey(crypto.randomUUID());
      toast.info('Offline: Cash payment queued and will auto-sync when Wi-Fi returns.');
    };

    if (isAllCash && typeof navigator !== 'undefined' && !navigator.onLine) {
      await queueCashOffline();
      inFlight.current = false;
      setBusy(false);
      return;
    }

    const { data, error: e } = await supabase.rpc('record_payments', rpcPayload);
    inFlight.current = false;
    setBusy(false);
    if (e) {
      if (isAllCash && isNetworkFailure(e.message || '')) {
        await queueCashOffline();
        return;
      }
      setError(cashierErrorMessage(friendlyError(e)));
      return;
    }
    const res = data as unknown as PaymentResult;
    setDone(res);
    setLines([]);
    setKey(crypto.randomUUID());
    toast.success(
      res.payment_status === 'paid'
        ? `Order #${o.order_number} fully paid.`
        : res.awaiting_verification
          ? 'Payment recorded – mobile money awaiting verification.'
          : 'Partial payment recorded.',
    );
    onRecorded(res);
  };

  const quickConfirm = async () => {
    if (inFlight.current || blocked || b.payable <= 0) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    const autoRef =
      quickMethod === 'cash'
        ? null
        : quickRef.trim() ||
          `${quickMethod.toUpperCase().slice(0, 4)}-${o.order_number}-${Date.now().toString().slice(-4)}`;
    const payload = [
      {
        method: quickMethod,
        amount: b.payable,
        reference: autoRef,
        amount_received: quickMethod === 'cash' ? b.payable : null,
      },
    ];
    const rpcPayload = {
      p_order: o.id,
      p_payments: payload,
      p_idempotency_key: key,
      p_close_order: true,
    };

    const queueQuickCashOffline = async () => {
      await enqueueOfflineOrder({
        id: key,
        restaurantId: r.id,
        rpcName: 'record_payments',
        payload: rpcPayload,
        label: `Cash payment #${o.order_number}`,
        itemCount: 1,
        createdAt: new Date().toISOString(),
      });
      setOfflineReceipt({
        orderNumber: o.order_number,
        amount: b.payable,
        change: 0,
        queuedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });
      setLines([]);
      setQuickRef('');
      setKey(crypto.randomUUID());
      toast.info('Offline: Cash payment queued and will auto-sync when Wi-Fi returns.');
    };

    if (quickMethod === 'cash' && typeof navigator !== 'undefined' && !navigator.onLine) {
      await queueQuickCashOffline();
      inFlight.current = false;
      setBusy(false);
      return;
    }

    const { data, error: e } = await supabase.rpc('record_payments', rpcPayload);
    inFlight.current = false;
    setBusy(false);
    if (e) {
      if (quickMethod === 'cash' && isNetworkFailure(e.message || '')) {
        await queueQuickCashOffline();
        return;
      }
      setError(cashierErrorMessage(friendlyError(e)));
      return;
    }
    const res = data as unknown as PaymentResult;
    setDone(res);
    setLines([]);
    setQuickRef('');
    setKey(crypto.randomUUID());
    toast.success(
      res.payment_status === 'paid'
        ? `Order #${o.order_number} paid via ${quickMethod === 'somtel_money' ? 'e-Dahab' : quickMethod.toUpperCase()}.`
        : 'Payment recorded.',
    );
    onRecorded(res);
  };

  return (
    <div className="space-y-4" data-testid="payment-panel">
      <dl
        data-sb="pay-summary"
        className="grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-3"
      >
        <div>
          <dt className="text-xs text-slate-500">Order</dt>
          <dd className="font-bold">#{o.order_number}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">{table ? 'Table' : 'Type'}</dt>
          <dd className="font-semibold">{table ? table.table_number : ORDER_TYPE_LABEL[o.order_type]}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Customer</dt>
          <dd className="truncate font-semibold">{customer?.name ?? 'Walk-in'}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Total bill</dt>
          <dd className="font-semibold tabular-nums" data-testid="pp-total">
            {money(o.total)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Previously paid</dt>
          <dd className="font-semibold tabular-nums text-emerald-700" data-testid="pp-paid">
            {money(b.paid)}
          </dd>
        </div>
        {b.pending > 0 && (
          <div>
            <dt className="text-xs text-slate-500">Awaiting verification</dt>
            <dd className="font-semibold tabular-nums text-amber-700">{money(b.pending)}</dd>
          </div>
        )}
        <div className="col-span-2 flex flex-wrap items-center justify-between gap-2 sm:col-span-3">
          <div>
            <dt className="text-xs text-slate-500">Outstanding</dt>
            <dd className="text-2xl font-bold tabular-nums text-brand-red" data-testid="pp-outstanding">
              {money(b.payable)}
            </dd>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {b.payable > 0 && (
              <>
                <Button
                  variant={showSlshCalc ? 'orange' : 'secondary'}
                  size="sm"
                  className="h-10"
                  icon={<ArrowLeftRight className="h-4 w-4" />}
                  onClick={() => setShowSlshCalc((s) => !s)}
                >
                  USD ↔ SLSH
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  className="h-10"
                  icon={<Users className="h-4 w-4" />}
                  onClick={() => setShowSplitModal(true)}
                >
                  Split by Seat
                </Button>
                {b.paid === 0 && (
                  <Button
                    variant={showPromoBox ? 'orange' : 'secondary'}
                    size="sm"
                    className="h-10"
                    icon={<Tag className="h-4 w-4" />}
                    onClick={() => setShowPromoBox((s) => !s)}
                  >
                    Promo
                  </Button>
                )}
              </>
            )}
            {onPreviewReceipt && (
              <Button
                variant="secondary"
                size="sm"
                className="h-10"
                icon={<Eye className="h-4 w-4" />}
                onClick={onPreviewReceipt}
              >
                Preview Receipt
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              className="h-10"
              icon={<Printer className="h-4 w-4" />}
              onClick={onPrintReceipt}
            >
              Print Receipt
            </Button>
          </div>
        </div>
      </dl>

      {showPromoBox && b.payable > 0 && b.paid === 0 && (
        <div className="rounded-2xl border border-orange-500/25 bg-orange-50/50 p-3.5 text-xs [[data-sb-theme='obsidian']_&]:bg-orange-500/[0.06]">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={promoCodeInput}
              onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
              placeholder="Enter promo code (e.g. WELCOME10)…"
              className="input h-9 flex-1 font-mono text-xs font-bold uppercase"
              aria-label="Promo code"
            />
            <Button
              size="sm"
              variant="orange"
              loading={promoBusy}
              disabled={!promoCodeInput.trim()}
              onClick={() => {
                const found = activePromos.find((p) => p.code.toUpperCase() === promoCodeInput.trim().toUpperCase());
                if (!found) {
                  toast.error(`Promo code "${promoCodeInput.trim()}" not found or inactive.`);
                  return;
                }
                void applyPromoRule(found);
              }}
            >
              Apply Code
            </Button>
          </div>
          {activePromos.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {activePromos.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  disabled={promoBusy}
                  onClick={() => void applyPromoRule(p)}
                  className="rounded-lg border border-orange-300/70 bg-white px-2.5 py-1 text-[11px] font-bold text-brand-navy hover:bg-orange-100 [[data-sb-theme='obsidian']_&]:border-orange-500/30 [[data-sb-theme='obsidian']_&]:bg-white/[0.05] [[data-sb-theme='obsidian']_&]:text-orange-200"
                >
                  {p.code} · {p.discountType === 'percent' ? `${p.value}%` : money(p.value)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <SplitBySeatModal
        open={showSplitModal}
        orderNumber={o.order_number}
        items={bundle.items}
        payable={b.payable}
        currency={r.currency}
        onClose={() => setShowSplitModal(false)}
        onSelectAmount={(amt, label) => {
          setLines([
            {
              key: '1',
              method: 'cash',
              amount: String(amt),
              received: String(amt),
              reference: '',
              terminalConfirmed: false,
            },
          ]);
          toast.success(`Loaded ${label} (${money(amt)}) into payment form.`);
        }}
      />

      {showSlshCalc && b.payable > 0 && (
        <DualCurrencyCalculator
          restaurantId={r.id}
          currency={r.currency}
          dueUsd={b.payable}
          onApplyUsd={(usd) => {
            setLines([
              {
                key: '1',
                method: 'cash',
                amount: String(b.payable),
                received: String(usd),
                reference: '',
                terminalConfirmed: false,
              },
            ]);
            setShowSlshCalc(false);
            toast.success(`Applied ${money(usd)} cash tender.`);
          }}
        />
      )}

      {blocked && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/80 bg-amber-50 p-3.5 text-sm text-amber-950 [[data-sb-theme='obsidian']_&]:border-amber-500/30 [[data-sb-theme='obsidian']_&]:bg-amber-500/10 [[data-sb-theme='obsidian']_&]:text-amber-100"
        >
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              Open your cash shift before taking payments.{' '}
              <Link to="/cashier/shift" className="underline hover:text-brand-orange">
                Shift Management
              </Link>
            </p>
            <p className="mt-0.5 text-xs opacity-80">
              Tap Open Shift Now to unlock Zaad, e-Dahab, Cash, EVC Plus, and Card immediately.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              inputMode="decimal"
              aria-label="Opening float"
              value={quickFloat}
              onChange={(e) => setQuickFloat(e.target.value)}
              placeholder="Float 0"
              className="input h-9 w-24 bg-white text-xs font-mono font-bold tabular-nums [[data-sb-theme='obsidian']_&]:bg-white/10"
            />
            <Button
              size="sm"
              variant="orange"
              loading={openingShift}
              onClick={async () => {
                const floatVal = Number(quickFloat.replace(/[^0-9.]/g, '')) || 0;
                setOpeningShift(true);
                const { error: shiftErr } = await supabase.rpc('open_cashier_shift', {
                  p_restaurant: r.id,
                  p_opening_cash: floatVal,
                  p_notes: 'Opened from Payment Processing',
                });
                setOpeningShift(false);
                if (shiftErr) {
                  toast.error(friendlyError(shiftErr));
                  return;
                }
                toast.success(`Cash shift opened (${money(floatVal)} float). Payments unlocked!`);
                onShiftOpened?.();
              }}
            >
              Open Shift Now
            </Button>
          </div>
        </div>
      )}

      {offlineReceipt && (
        <div
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-slate-900"
          role="status"
          data-testid="offline-cash-receipt"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-bold text-amber-900">Provisional Cash Receipt · Order #{offlineReceipt.orderNumber}</p>
              <p className="text-xs text-amber-800">
                {money(offlineReceipt.amount)} queued offline at {offlineReceipt.queuedAt} · auto-syncs when Wi-Fi
                returns
              </p>
              {offlineReceipt.change > 0 && (
                <p className="mt-1 font-mono text-sm font-extrabold text-brand-navy">
                  Change due: {money(offlineReceipt.change)}
                </p>
              )}
            </div>
            <Button
              size="sm"
              variant="secondary"
              icon={<Printer className="h-4 w-4" />}
              onClick={() => (onPrintReceipt ? onPrintReceipt() : window.print())}
            >
              Print Provisional Receipt
            </Button>
          </div>
        </div>
      )}

      {done && (
        <div
          className="rounded-xl border border-emerald-200 bg-emerald-50 p-4"
          data-sb="paid-banner"
          role="status"
          data-testid="payment-done"
        >
          <p className="flex items-center gap-2 font-bold text-emerald-800">
            <CheckCircle2 className="h-5 w-5" />
            {done.payment_status === 'paid'
              ? 'Fully paid'
              : done.awaiting_verification
                ? 'Recorded – awaiting mobile money verification'
                : 'Partial payment recorded'}
          </p>
          {done.change > 0 && (
            <p
              className="mt-2 text-3xl font-bold tabular-nums text-brand-navy"
              data-testid="change-due"
              data-sb="change-due"
            >
              Change: {money(done.change)}
            </p>
          )}
          <p className="mt-1 text-sm text-slate-700">
            Transactions #{(done.transaction_numbers ?? []).join(', #')} · Balance {money(done.balance)}
            {done.pending_verification > 0 ? ` · ${money(done.pending_verification)} unverified` : ''}
          </p>
          {done.order_status === 'completed' && (
            <p className="text-sm text-slate-700">
              Order closed{table ? ` – Table ${table.table_number} is now available` : ''}.
            </p>
          )}
          {done.close?.startsWith('close_failed') && (
            <p className="text-sm text-amber-800">
              Paid, but the order could not be closed automatically: {done.close.replace('close_failed: ', '')}
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {onPreviewReceipt && (
              <Button
                variant="secondary"
                className="h-11"
                icon={<Eye className="h-4 w-4" />}
                onClick={onPreviewReceipt}
              >
                Preview receipt
              </Button>
            )}
            <Button
              variant="secondary"
              className="h-11"
              icon={<Printer className="h-4 w-4" />}
              onClick={onPrintReceipt}
            >
              Print receipt
            </Button>
          </div>
        </div>
      )}

      {b.payable > 0 && (
        <>
          {/* Fast 1-Step Payment Box: Zaad / e-Dahab / Cash / EVC Plus -> Confirm */}
          <div className="rounded-xl border border-orange-200 bg-orange-50/40 p-3.5" data-sb="quick-pay">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-brand-navy">
                <Sparkles className="h-4 w-4 text-brand-orange" /> Quick Pay &amp; Confirm ({money(b.payable)})
              </p>
              <span className="text-[11px] font-medium text-slate-500">Select method &amp; confirm in 1 click</span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {QUICK_METHODS.map((qm) => {
                const active = quickMethod === qm.id;
                return (
                  <button
                    key={qm.id}
                    type="button"
                    disabled={blocked || busy}
                    onClick={() => setQuickMethod(qm.id)}
                    data-sb="quick-method"
                    data-method={qm.id}
                    aria-pressed={active}
                    className={cn(
                      'flex flex-col items-start rounded-xl border px-3 py-2 text-left transition',
                      active ? 'border-brand-orange bg-white ring-2 ring-brand-orange/30' : qm.tone,
                    )}
                  >
                    <span className="text-sm font-extrabold">{qm.label}</span>
                    <span className="text-[10px] opacity-75">{qm.badge}</span>
                  </button>
                );
              })}
            </div>
            <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
              {quickMethod !== 'cash' && (
                <input
                  className="input h-11 flex-1 bg-white text-sm"
                  placeholder="Optional reference (auto-filled if left blank)"
                  value={quickRef}
                  onChange={(e) => setQuickRef(e.target.value)}
                />
              )}
              <Button
                variant="orange"
                className="h-11 flex-1 text-sm font-bold"
                loading={busy}
                disabled={blocked || busy}
                onClick={() => void quickConfirm()}
              >
                Confirm {QUICK_METHODS.find((x) => x.id === quickMethod)?.label} ({money(b.payable)})
              </Button>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <p className="label mb-0">Add payment method (split or custom)</p>
              {b.payable > 0 && (
                <div className="flex items-center gap-1.5" role="group" aria-label="Quick split bill">
                  <span className="text-[11px] font-semibold text-slate-500">Split bill:</span>
                  {([2, 3, 4] as const).map((ways) => (
                    <button
                      key={ways}
                      type="button"
                      disabled={blocked}
                      onClick={() => splitBill(ways)}
                      className="rounded-lg border border-orange-300 bg-orange-50/70 px-2.5 py-1 text-xs font-bold text-brand-orange transition hover:bg-orange-100 disabled:opacity-50"
                    >
                      ÷ {ways} ({money(r2(b.payable / ways))})
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {POS_METHODS.map((m) => {
                const I = ICON[m.kind];
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => addLine(m.id)}
                    data-sb="pay-method"
                    data-method={m.id}
                    disabled={blocked}
                    className="flex h-14 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold hover:border-brand-orange disabled:opacity-50"
                  >
                    <I className="h-5 w-5 text-brand-navy" />
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          {lines.map((l) => {
            const meta = POS_METHODS.find((m) => m.id === l.method)!;
            const amt = Number(l.amount) || 0;
            return (
              <div
                key={l.key}
                className={cn(
                  'rounded-xl border p-3',
                  check.errors[l.key] ? 'border-red-300 bg-red-50/40' : 'border-slate-200',
                )}
                data-testid={`line-${l.method}`}
                data-sb="pay-line"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold">{meta.id === 'somtel_money' ? 'Somtel Money (e-Dahab)' : meta.label}</p>
                  <button
                    type="button"
                    aria-label={`Remove ${meta.label} line`}
                    className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                    onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                  >
                    <Trash2 className="h-5 w-5" />
                  </button>
                </div>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <label>
                    <span className="label">Amount</span>
                    <input
                      className="input h-12 text-lg tabular-nums"
                      inputMode="decimal"
                      aria-label={`${meta.label} amount`}
                      value={l.amount}
                      onChange={(e) => patch(l.key, { amount: e.target.value })}
                    />
                  </label>
                  {meta.kind === 'cash' && (
                    <label>
                      <span className="label">Amount received</span>
                      <input
                        className="input h-12 text-lg tabular-nums"
                        inputMode="decimal"
                        aria-label="Cash received"
                        value={l.received}
                        onChange={(e) => patch(l.key, { received: e.target.value })}
                        placeholder="Optional"
                      />
                    </label>
                  )}
                  {meta.kind !== 'cash' && (
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="label">
                          {meta.kind === 'card' ? 'Terminal transaction ID' : 'Transaction reference'}
                        </span>
                        {meta.kind === 'mobile' && (
                          <button
                            type="button"
                            className="text-xs font-semibold text-brand-orange hover:underline"
                            onClick={() =>
                              patch(l.key, {
                                reference: `${l.method.toUpperCase().slice(0, 4)}-${o.order_number}`,
                              })
                            }
                          >
                            Auto-fill Ref
                          </button>
                        )}
                      </div>
                      <input
                        className="input h-12"
                        aria-label={`${meta.label} reference`}
                        value={l.reference}
                        maxLength={60}
                        onChange={(e) => patch(l.key, { reference: e.target.value })}
                      />
                    </div>
                  )}
                </div>
                {meta.kind === 'cash' && amt > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {cashSuggestions(amt).map((v) => (
                      <button
                        key={v}
                        type="button"
                        className="h-10 rounded-lg border border-slate-300 px-3 text-sm font-semibold tabular-nums hover:border-brand-orange"
                        data-sb="quick-bill"
                        onClick={() => patch(l.key, { received: v.toFixed(2) })}
                      >
                        {money(v)}
                      </button>
                    ))}
                    {Number(l.received) >= amt && (
                      <span className="ml-auto text-sm font-bold text-brand-navy" data-testid="change-preview">
                        Change {money(r2(Number(l.received) - amt))}
                      </span>
                    )}
                  </div>
                )}
                {meta.kind === 'card' && (
                  <label className="mt-2 flex min-h-[44px] items-center gap-3 text-sm">
                    <input
                      type="checkbox"
                      className="h-5 w-5 accent-brand-red"
                      checked={l.terminalConfirmed}
                      onChange={(e) => patch(l.key, { terminalConfirmed: e.target.checked })}
                    />
                    The card terminal shows <b>APPROVED</b> for this amount
                  </label>
                )}
                {meta.kind === 'mobile' && (
                  <p className="mt-2 text-xs text-amber-800">
                    A typed reference is not proof of payment. This is recorded as <b>awaiting verification</b> and
                    counts as paid only after it is confirmed in the {meta.label} merchant app or statement.
                  </p>
                )}
                {check.errors[l.key] && (
                  <p role="alert" className="mt-2 text-sm text-red-700">
                    {check.errors[l.key]}
                  </p>
                )}
              </div>
            );
          })}

          {lines.length > 0 && (
            <div className="space-y-2 rounded-xl bg-slate-50 p-4" data-sb="pay-totals">
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">Entered</span>
                <span className="font-semibold tabular-nums" data-testid="pp-entered">
                  {money(check.total)}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">Remaining after this</span>
                <span className="font-semibold tabular-nums" data-testid="pp-remaining">
                  {money(check.remainingAfter)}
                </span>
              </div>
              {check.awaitingVerification > 0 && (
                <div className="flex justify-between text-sm text-amber-800">
                  <span>Of which awaiting verification</span>
                  <span className="tabular-nums">{money(check.awaitingVerification)}</span>
                </div>
              )}
              {check.change > 0 && (
                <div className="flex justify-between text-base font-bold text-brand-navy">
                  <span>Change to give</span>
                  <span className="tabular-nums">{money(check.change)}</span>
                </div>
              )}
              {check.errors.form && (
                <p role="alert" className="text-sm text-red-700">
                  {check.errors.form}
                </p>
              )}
              {error && (
                <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </p>
              )}
              <Button
                variant="orange"
                className="h-14 w-full text-base"
                loading={busy}
                disabled={!check.ok || busy || blocked}
                onClick={() => void confirm()}
              >
                Confirm payment {check.total > 0 ? money(check.total) : ''}
              </Button>
            </div>
          )}
        </>
      )}
      {b.payable <= 0 && !done && (
        <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800" data-sb="pay-note">
          {b.pending > 0
            ? 'The remaining balance is covered by mobile money awaiting verification.'
            : 'Nothing is outstanding on this order.'}
        </p>
      )}
    </div>
  );
}
