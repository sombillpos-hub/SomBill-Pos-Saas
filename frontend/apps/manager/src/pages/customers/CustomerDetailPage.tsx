import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Award, Banknote, Mail, MapPin, MessageCircle, Pencil, Phone } from 'lucide-react';
import { useRestaurant } from '@sombill/shared-hooks/AuthContext';
import { useQuery } from '@sombill/shared-hooks/useQuery';
import { fetchAll, friendlyError, supabase, unwrap } from '@sombill/api-client/supabase';
import { orderBalance } from '@sombill/shared-utils/reports';
import { formatDateTime, formatMoney, ORDER_TYPE_LABEL } from '@sombill/shared-utils/format';
import { formatWhatsAppCreditStatement, openWhatsApp } from '@sombill/shared-utils/whatsapp';
import { addRedeemedPoints, calculateLoyalty, getRedeemedPoints } from '@sombill/shared-utils/loyaltyAndPromos';
import type { Customer, Order, PaymentMethod } from '@sombill/shared-types/types';
import { Card, EmptyState, ErrorState, PageHeader, Skeleton, StatCard, Badge } from '@sombill/shared-ui/ui/Feedback';
import { DataTable, type Column } from '@sombill/shared-ui/ui/DataTable';
import { OrderStatusBadge, PaymentStatusBadge } from '@sombill/shared-ui/ui/StatusBadges';
import { Button } from '@sombill/shared-ui/ui/Button';
import { ExportMenu } from '@sombill/shared-ui/ui/ExportMenu';
import { Input, Select } from '@sombill/shared-ui/ui/Field';
import { Modal } from '@sombill/shared-ui/ui/Modal';
import { useToast } from '@sombill/shared-ui/ui/Toast';
import { CustomerModal } from './CustomersPage';

export default function CustomerDetailPage() {
  const { id = '' } = useParams();
  const r = useRestaurant();
  const navigate = useNavigate();
  const toast = useToast();
  const money = (n: number) => formatMoney(n, r.currency);
  const [editing, setEditing] = useState(false);
  const [settling, setSettling] = useState(false);
  const [settleAmount, setSettleAmount] = useState('');
  const [settleMethod, setSettleMethod] = useState<PaymentMethod>('cash');
  const [settleRef, setSettleRef] = useState('');
  const [settleBusy, setSettleBusy] = useState(false);
  const [redeemTick, setRedeemTick] = useState(0);
  const q = useQuery(async () => {
    const customer = unwrap(
      await supabase.from('customers').select('*').eq('id', id).eq('restaurant_id', r.id).maybeSingle(),
    ) as Customer | null;
    if (!customer) return null;
    const orders = await fetchAll<Order>((a, b) =>
      supabase.from('orders').select('*').eq('customer_id', id).order('created_at', { ascending: false }).range(a, b),
    );
    return { customer, orders };
  }, [id, r.id]);

  if (q.loading && !q.data) return <Skeleton className="h-64 w-full" />;
  if (q.error)
    return (
      <div className="card">
        <ErrorState message={q.error} onRetry={q.reload} />
      </div>
    );
  if (!q.data)
    return (
      <div className="card">
        <EmptyState
          title="Customer not found"
          action={
            <Link to="/customers">
              <Button variant="secondary">Back</Button>
            </Link>
          }
        />
      </div>
    );
  const { customer: c, orders } = q.data;
  const live = orders.filter((o) => o.status !== 'cancelled');
  const spent = live.reduce((s, o) => s + o.amount_paid - o.amount_refunded, 0);
  const outstanding = live.reduce((s, o) => s + orderBalance(o), 0);
  const unpaidOrders = [...live]
    .filter((o) => orderBalance(o) > 0.005)
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  const redeemedPts = redeemTick >= 0 ? getRedeemedPoints(r.id, c.id) : 0;
  const loyalty = calculateLoyalty(spent, redeemedPts);

  const openSettleModal = () => {
    setSettleAmount(outstanding.toFixed(2));
    setSettleMethod('cash');
    setSettleRef('');
    setSettling(true);
  };

  const handleSettleCredit = async () => {
    const requested = Number(settleAmount);
    if (!Number.isFinite(requested) || requested <= 0) {
      toast.error('Enter a valid settlement amount above 0.');
      return;
    }
    let remaining = Math.min(requested, outstanding);
    setSettleBusy(true);
    let settledCount = 0;
    try {
      for (const ord of unpaidOrders) {
        if (remaining <= 0.005) break;
        const due = orderBalance(ord);
        const apply = Number(Math.min(remaining, due).toFixed(2));
        if (apply <= 0) continue;
        const key =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `credit-${Date.now()}-${ord.id.slice(0, 8)}`;
        const { error } = await supabase.rpc('record_payments', {
          p_order: ord.id,
          p_idempotency_key: key,
          p_close_order: true,
          p_payments: [
            {
              method: settleMethod,
              amount: apply,
              reference: settleRef.trim() || null,
              notes: `Credit tab settlement (${c.name})`,
            },
          ],
        });
        if (error) throw error;
        remaining = Number((remaining - apply).toFixed(2));
        settledCount++;
      }
      toast.success(
        `Collected ${money(Math.min(requested, outstanding))} across ${settledCount} unpaid order${settledCount === 1 ? '' : 's'}.`,
      );
      setSettling(false);
      await q.reload();
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setSettleBusy(false);
    }
  };

  const columns: Column<Order>[] = [
    { key: 'no', header: 'Order', cell: (o) => <b>#{o.order_number}</b> },
    { key: 'date', header: 'Date', cell: (o) => formatDateTime(o.created_at, r.timezone) },
    { key: 'type', header: 'Type', cell: (o) => ORDER_TYPE_LABEL[o.order_type] },
    { key: 'status', header: 'Status', cell: (o) => <OrderStatusBadge s={o.status} /> },
    { key: 'pay', header: 'Payment', cell: (o) => <PaymentStatusBadge s={o.payment_status} /> },
    { key: 'total', header: 'Total', align: 'right', cell: (o) => money(o.total) },
    { key: 'bal', header: 'Balance', align: 'right', cell: (o) => money(orderBalance(o)) },
  ];

  return (
    <div>
      <div className="mb-2">
        <Link to="/customers" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-red">
          <ArrowLeft className="h-4 w-4" /> Customers
        </Link>
      </div>
      <PageHeader
        title={c.name}
        description={`Customer since ${formatDateTime(c.created_at, r.timezone)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {outstanding > 0.005 && (
              <Button variant="orange" icon={<Banknote className="h-4 w-4" />} onClick={openSettleModal}>
                Collect Credit ({money(outstanding)})
              </Button>
            )}
            <Button
              variant="secondary"
              icon={<MessageCircle className="h-4 w-4 text-emerald-600" />}
              onClick={() => {
                const msg = formatWhatsAppCreditStatement({
                  restaurantName: r.name,
                  currency: r.currency,
                  timezone: r.timezone,
                  customerName: c.name,
                  totalPurchases: spent,
                  outstandingBalance: outstanding,
                  unpaidOrders: unpaidOrders.map((o) => ({
                    orderNumber: o.order_number,
                    createdAt: o.created_at,
                    total: Number(o.total),
                    balance: orderBalance(o),
                  })),
                });
                openWhatsApp(c.phone, msg);
              }}
            >
              WhatsApp Statement
            </Button>
            <ExportMenu
              size="sm"
              label="Statement"
              filename={`customer_${c.name.replace(/\s+/g, '_').toLowerCase()}_statement`}
              title={`Customer Credit Statement · ${c.name}`}
              subtitle={c.phone || c.email || 'Account ledger'}
              branchName={r.name}
              roleBadge="CUSTOMER CREDIT LEDGER"
              kpis={[
                { label: 'Total Orders', value: String(live.length), tone: 'cyan' },
                { label: 'Total Purchases', value: money(spent), tone: 'emerald' },
                { label: 'Outstanding Deyn', value: money(outstanding), tone: outstanding > 0 ? 'crimson' : 'emerald' },
              ]}
              headers={['Order #', 'Date', 'Type', 'Status', 'Total', 'Balance Due']}
              rows={live.map((o) => [
                `#${o.order_number}`,
                formatDateTime(o.created_at, r.timezone),
                ORDER_TYPE_LABEL[o.order_type],
                o.payment_status,
                money(o.total),
                money(orderBalance(o)),
              ])}
              summaryRow={['TOTAL', '', '', '', money(live.reduce((s, o) => s + o.total, 0)), money(outstanding)]}
            />
            {!c.archived_at ? (
              <Button variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={() => setEditing(true)}>
                Edit
              </Button>
            ) : (
              <Badge tone="gray">Archived</Badge>
            )}
          </div>
        }
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Orders" value={live.length} />
        <StatCard label="Total purchases" value={money(spent)} tone="green" sub="Payments net of refunds" />
        <StatCard label="Outstanding balance" value={money(outstanding)} tone="red" />
        <StatCard
          label={`Loyalty · ${loyalty.tier}`}
          value={`${loyalty.availablePoints} pts`}
          tone="orange"
          icon={<Award className="h-5 w-5" />}
          sub={
            loyalty.redeemableUsd > 0
              ? `Worth ${money(loyalty.redeemableUsd)} reward`
              : loyalty.nextTier
                ? `${loyalty.pointsToNextTier} pts to ${loyalty.nextTier}`
                : 'Top VIP Tier'
          }
        />
      </div>
      {loyalty.availablePoints >= 20 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/25 bg-amber-500/[0.07] px-4 py-3 text-xs font-semibold text-amber-900 [[data-sb-theme='obsidian']_&]:text-amber-200">
          <span className="flex items-center gap-2">
            <Award className="h-4 w-4 text-brand-orange" />
            <b>{c.name}</b> ({loyalty.tier}) has <b>{loyalty.availablePoints} points</b> redeemable for{' '}
            <b>{money(loyalty.redeemableUsd)}</b> reward credit!
          </span>
          <Button
            size="sm"
            variant="orange"
            onClick={() => {
              const ptsToUse = Math.min(100, Math.floor(loyalty.availablePoints / 20) * 20);
              const val = ptsToUse / 20;
              addRedeemedPoints(r.id, c.id, ptsToUse);
              setRedeemTick((n) => n + 1);
              toast.success(`Redeemed ${ptsToUse} pts (${money(val)} reward) for ${c.name}.`);
            }}
          >
            Redeem {Math.min(100, Math.floor(loyalty.availablePoints / 20) * 20)} pts (
            {money(Math.min(100, Math.floor(loyalty.availablePoints / 20) * 20) / 20)})
          </Button>
        </div>
      )}
      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card title="Contact">
          <ul className="space-y-2 text-sm">
            <li className="flex items-center gap-2">
              <Phone className="h-4 w-4 text-slate-400" />
              {c.phone ?? '—'}
            </li>
            <li className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-slate-400" />
              {c.email ?? '—'}
            </li>
            <li className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-slate-400" />
              {c.address ?? '—'}
            </li>
          </ul>
          {c.notes && (
            <p className="mt-4 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm text-slate-600">{c.notes}</p>
          )}
        </Card>
        <Card title="Order history" bodyClassName="p-0" className="xl:col-span-2">
          <DataTable
            columns={columns}
            rows={orders}
            rowKey={(o) => o.id}
            onRowClick={(o) => navigate(`/orders/${o.id}`)}
            empty={<EmptyState title="No orders yet" />}
          />
        </Card>
      </div>
      {settling && (
        <Modal
          open
          size="sm"
          title={`Collect Credit · ${c.name}`}
          description={`Total unpaid balance across ${unpaidOrders.length} order${unpaidOrders.length === 1 ? '' : 's'}: ${money(outstanding)}. Payments are applied to oldest unpaid orders first.`}
          onClose={() => setSettling(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setSettling(false)}>
                Cancel
              </Button>
              <Button variant="orange" loading={settleBusy} icon={<Banknote className="h-4 w-4" />} onClick={() => void handleSettleCredit()}>
                Record Payment
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <Input
              label={`Amount received (${r.currency})`}
              type="number"
              min={0.01}
              max={outstanding}
              step="0.01"
              value={settleAmount}
              onChange={(e) => setSettleAmount(e.target.value)}
            />
            <Select
              label="Payment method"
              value={settleMethod}
              onChange={(e) => setSettleMethod(e.target.value as PaymentMethod)}
            >
              <option value="cash">Cash</option>
              <option value="zaad">ZAAD Mobile Money</option>
              <option value="edahab">eDahab Mobile Money</option>
              <option value="evc_plus">EVC Plus</option>
              <option value="card">Card</option>
              <option value="bank_transfer">Bank Transfer</option>
            </Select>
            <Input
              label="Reference / Transaction ID (optional)"
              placeholder="e.g. ZAAD-98412"
              value={settleRef}
              onChange={(e) => setSettleRef(e.target.value)}
            />
          </div>
        </Modal>
      )}
      {editing && (
        <CustomerModal
          customer={c}
          restaurantId={r.id}
          onClose={() => setEditing(false)}
          onSaved={async () => {
            setEditing(false);
            await q.reload();
          }}
        />
      )}
    </div>
  );
}
