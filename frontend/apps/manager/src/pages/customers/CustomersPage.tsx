import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Archive, ArchiveRestore, Award, Pencil, Plus, Users, Wallet } from 'lucide-react';
import { useRestaurant } from '@sombill/shared-hooks/AuthContext';
import { useQuery } from '@sombill/shared-hooks/useQuery';
import { fetchAll, supabase, unwrap, friendlyError } from '@sombill/api-client/supabase';
import { customerSchema, nullIfEmpty, type CustomerForm } from '@sombill/shared-types/schemas';
import { orderBalance } from '@sombill/shared-utils/reports';
import { ExportMenu } from '@sombill/shared-ui/ui/ExportMenu';
import { formatDate, formatMoney } from '@sombill/shared-utils/format';
import { cn } from '@sombill/shared-utils/cn';
import type { Customer, Order } from '@sombill/shared-types/types';
import { Badge, Card, PageHeader, EmptyState, StatCard } from '@sombill/shared-ui/ui/Feedback';
import { DataTable, Pagination, type Column, type SortState } from '@sombill/shared-ui/ui/DataTable';
import { SearchInput } from '@sombill/shared-ui/ui/Filters';
import { Button } from '@sombill/shared-ui/ui/Button';
import { Input, Textarea } from '@sombill/shared-ui/ui/Field';
import { Modal } from '@sombill/shared-ui/ui/Modal';
import { ConfirmDialog } from '@sombill/shared-ui/ui/ConfirmDialog';
import { useToast } from '@sombill/shared-ui/ui/Toast';
import { IconBtn } from '@sombill/manager/pages/menu/ProductsPage';

const PAGE = 20;
interface Row extends Customer {
  orders: number;
  spent: number;
  outstanding: number;
  last: string | null;
}

export default function CustomersPage() {
  const r = useRestaurant();
  const toast = useToast();
  const navigate = useNavigate();
  const money = (n: number) => formatMoney(n, r.currency);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'active' | 'balance' | 'archived'>('active');
  const [sort, setSort] = useState<SortState>({ key: 'name', dir: 'asc' });
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Customer | 'new' | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Customer | null>(null);

  const q = useQuery(async () => {
    const [customers, orders] = await Promise.all([
      fetchAll<Customer>((a, b) =>
        supabase.from('customers').select('*').eq('restaurant_id', r.id).order('name').range(a, b),
      ),
      fetchAll<Pick<Order, 'customer_id' | 'status' | 'total' | 'amount_paid' | 'amount_refunded' | 'created_at'>>(
        (a, b) =>
          supabase
            .from('orders')
            .select('customer_id,status,total,amount_paid,amount_refunded,created_at')
            .eq('restaurant_id', r.id)
            .not('customer_id', 'is', null)
            .order('id')
            .range(a, b),
      ),
    ]);
    const agg = new Map<string, { orders: number; spent: number; outstanding: number; last: string | null }>();
    for (const o of orders) {
      if (!o.customer_id || o.status === 'cancelled') continue;
      const a = agg.get(o.customer_id) ?? { orders: 0, spent: 0, outstanding: 0, last: null };
      a.orders += 1;
      a.spent += Number(o.amount_paid) - Number(o.amount_refunded);
      a.outstanding += orderBalance(o);
      if (!a.last || o.created_at > a.last) a.last = o.created_at;
      agg.set(o.customer_id, a);
    }
    return customers.map((c) => ({
      ...c,
      ...(agg.get(c.id) ?? { orders: 0, spent: 0, outstanding: 0, last: null }),
    })) as Row[];
  }, [r.id]);

  const rows = useMemo(() => {
    const t = search.trim().toLowerCase();
    const dir = sort.dir === 'asc' ? 1 : -1;
    return (q.data ?? [])
      .filter((c) =>
        filter === 'archived' ? !!c.archived_at : !c.archived_at && (filter !== 'balance' || c.outstanding > 0),
      )
      .filter((c) => !t || [c.name, c.phone, c.email, c.address].some((v) => v?.toLowerCase().includes(t)))
      .sort((a, b) => {
        const k = sort.key as keyof Row;
        const av = a[k] ?? '';
        const bv = b[k] ?? '';
        return (typeof av === 'string' ? av.toLowerCase() : av) < (typeof bv === 'string' ? bv.toLowerCase() : bv)
          ? -dir
          : av === bv
            ? 0
            : dir;
      });
  }, [q.data, search, filter, sort]);

  const setArchived = async (c: Customer, archived: boolean) => {
    unwrap(
      await supabase
        .from('customers')
        .update({ archived_at: archived ? new Date().toISOString() : null })
        .eq('id', c.id)
        .select('id')
        .single(),
    );
    toast.success(`${c.name} ${archived ? 'archived' : 'restored'}.`);
    setArchiveTarget(null);
    await q.reload();
  };

  const columns: Column<Row>[] = [
    {
      key: 'name',
      header: 'Customer',
      sortable: true,
      cell: (c) => {
        const tier =
          c.spent >= 500
            ? { label: 'VIP Gold', tone: 'orange' as const }
            : c.spent >= 200
              ? { label: 'VIP Silver', tone: 'purple' as const }
              : c.orders >= 3
                ? { label: 'Regular', tone: 'green' as const }
                : null;
        return (
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#dc2626] to-[#f97316] text-xs font-extrabold text-white shadow-xs">
              {c.name.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-bold text-slate-900 [[data-sb-theme='obsidian']_&]:text-white">{c.name}</p>
                {tier && <Badge tone={tier.tone}>{tier.label}</Badge>}
              </div>
              <p className="truncate text-xs text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
                {c.phone ?? 'No phone'}
                {c.email ? ` · ${c.email}` : ''}
              </p>
            </div>
          </div>
        );
      },
    },
    { key: 'orders', header: 'Orders', sortable: true, align: 'right', cell: (c) => c.orders },
    { key: 'spent', header: 'Total purchases', sortable: true, align: 'right', cell: (c) => money(c.spent) },
    {
      key: 'outstanding',
      header: 'Outstanding',
      sortable: true,
      align: 'right',
      cell: (c) => (c.outstanding > 0 ? <Badge tone="red">{money(c.outstanding)}</Badge> : money(0)),
    },
    { key: 'last', header: 'Last order', sortable: true, cell: (c) => formatDate(c.last, r.timezone) },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (c) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {!c.archived_at && (
            <IconBtn label="Edit" onClick={() => setEditing(c)}>
              <Pencil className="h-4 w-4" />
            </IconBtn>
          )}
          {c.archived_at ? (
            <IconBtn
              label="Restore"
              onClick={() => void setArchived(c, false).catch((e) => toast.error(friendlyError(e)))}
            >
              <ArchiveRestore className="h-4 w-4" />
            </IconBtn>
          ) : (
            <IconBtn label="Archive" onClick={() => setArchiveTarget(c)}>
              <Archive className="h-4 w-4" />
            </IconBtn>
          )}
        </div>
      ),
    },
  ];

  const allCustomers = q.data ?? [];
  const activeCustomers = allCustomers.filter((c) => !c.archived_at);
  const vipRegularCount = activeCustomers.filter((c) => c.spent >= 200 || c.orders >= 3).length;
  const totalPurchases = activeCustomers.reduce((s, c) => s + c.spent, 0);
  const totalOutstanding = activeCustomers.reduce((s, c) => s + c.outstanding, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="People · Guest CRM"
        title="Customers"
        description="Customer profiles, purchase history and unpaid balances."
        icon={<Users className="h-6 w-6" />}
        actions={
          <>
            <ExportMenu
              filename="customers"
              title="Customer Directory & CRM Report"
              subtitle={`${rows.length} customers in current view`}
              branchName={r.name}
              roleBadge="MANAGER ANALYTICS"
              headers={['Name', 'Phone', 'Email', 'Orders', 'Total Purchases', 'Outstanding', 'Last Order']}
              rows={rows.map((c) => [
                c.name,
                c.phone ?? '-',
                c.email ?? '-',
                c.orders,
                money(c.spent),
                money(c.outstanding),
                formatDate(c.last, r.timezone),
              ])}
              kpis={[
                { label: 'Active Customers', value: String(activeCustomers.length), tone: 'ember' },
                { label: 'VIP & Regulars', value: String(vipRegularCount), tone: 'gold' },
                { label: 'Total Purchases', value: money(totalPurchases), tone: 'emerald' },
                { label: 'Outstanding', value: money(totalOutstanding), tone: 'crimson' },
              ]}
              summaryRow={['TOTAL', '', '', activeCustomers.reduce((s, c) => s + c.orders, 0), money(totalPurchases), money(totalOutstanding), '']}
              disabled={q.loading && !q.data}
            />
            <Button icon={<Plus className="h-4 w-4" />} onClick={() => setEditing('new')}>
              New customer
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard
          featured
          loading={q.loading && !q.data}
          tone="orange"
          icon={<Users className="h-5 w-5" />}
          label="Active customers"
          value={activeCustomers.length}
          sub={`${allCustomers.length - activeCustomers.length} archived`}
        />
        <StatCard
          loading={q.loading && !q.data}
          tone="green"
          icon={<Award className="h-5 w-5" />}
          label="VIP & regulars"
          value={vipRegularCount}
          sub="Repeat & high-spend guests"
        />
        <StatCard
          loading={q.loading && !q.data}
          tone="navy"
          icon={<Wallet className="h-5 w-5" />}
          label="Total purchases"
          value={money(totalPurchases)}
          sub="Lifetime guest spend"
        />
        <StatCard
          loading={q.loading && !q.data}
          tone="red"
          icon={<AlertCircle className="h-5 w-5" />}
          label="Outstanding balance"
          value={money(totalOutstanding)}
          sub={`${activeCustomers.filter((c) => c.outstanding > 0).length} guests with balance`}
        />
      </div>

      <Card bodyClassName="p-0">
        <div className="flex flex-col gap-3 border-b border-slate-200/80 p-4 sm:flex-row sm:items-center sm:justify-between [[data-sb-theme='obsidian']_&]:border-white/10">
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search name, phone, email"
            className="sm:w-80"
          />
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['active', 'Active customers'],
                ['balance', 'With outstanding balance'],
                ['archived', 'Archived'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setFilter(id);
                  setPage(1);
                }}
                className={cn(
                  'rounded-full px-3.5 py-1.5 text-xs font-bold transition',
                  filter === id
                    ? 'bg-gradient-to-r from-[#dc2626] to-[#f97316] text-white shadow-sm'
                    : "border border-slate-200 bg-white text-slate-700 hover:border-orange-300 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/5 [[data-sb-theme='obsidian']_&]:text-slate-300",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <DataTable
          columns={columns}
          rows={rows.slice((page - 1) * PAGE, page * PAGE)}
          rowKey={(c) => c.id}
          loading={q.loading && !q.data}
          error={q.error}
          onRetry={q.reload}
          sort={sort}
          onSort={setSort}
          onRowClick={(c) => navigate(`/customers/${c.id}`)}
          empty={
            <EmptyState
              title="No customers found"
              action={
                filter === 'active' && !search ? (
                  <Button icon={<Plus className="h-4 w-4" />} onClick={() => setEditing('new')}>
                    New customer
                  </Button>
                ) : undefined
              }
            />
          }
        />
        <Pagination page={page} pageSize={PAGE} total={rows.length} onPage={setPage} />
      </Card>
      {editing && (
        <CustomerModal
          customer={editing === 'new' ? null : editing}
          restaurantId={r.id}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await q.reload();
          }}
        />
      )}
      <ConfirmDialog
        open={!!archiveTarget}
        danger
        confirmLabel="Archive"
        title={`Archive ${archiveTarget?.name}?`}
        message="The customer is hidden from POS lookups. Their order history is preserved."
        onConfirm={async () => {
          if (archiveTarget) await setArchived(archiveTarget, true);
        }}
        onClose={() => setArchiveTarget(null)}
      />
    </div>
  );
}

export function CustomerModal({
  customer,
  restaurantId,
  onClose,
  onSaved,
}: {
  customer: Customer | null;
  restaurantId: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const toast = useToast();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CustomerForm>({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      name: customer?.name ?? '',
      phone: customer?.phone ?? '',
      email: customer?.email ?? '',
      address: customer?.address ?? '',
      notes: customer?.notes ?? '',
    },
  });
  const submit = async (raw: CustomerForm) => {
    const v = customerSchema.parse(raw);
    setServerError(null);
    const row = {
      name: v.name,
      phone: nullIfEmpty(v.phone),
      email: nullIfEmpty(v.email)?.toLowerCase() ?? null,
      address: nullIfEmpty(v.address),
      notes: nullIfEmpty(v.notes),
    };
    try {
      if (customer) unwrap(await supabase.from('customers').update(row).eq('id', customer.id).select('id').single());
      else
        unwrap(
          await supabase
            .from('customers')
            .insert({ ...row, restaurant_id: restaurantId })
            .select('id')
            .single(),
        );
      toast.success(`${v.name} saved.`);
      await onSaved();
    } catch (e) {
      const m = friendlyError(e);
      if (/phone/.test(m)) setError('phone', { message: m });
      else setServerError(m);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={customer ? `Edit ${customer.name}` : 'New customer'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSubmit(submit)} loading={isSubmitting}>
            Save
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit(submit)} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
        <Input label="Name" {...register('name')} error={errors.name?.message} required wrapClassName="sm:col-span-2" />
        <Input
          label="Phone"
          type="tel"
          {...register('phone')}
          error={errors.phone?.message}
          placeholder="+252 63 4123456"
        />
        <Input label="Email" type="email" {...register('email')} error={errors.email?.message} />
        <Input label="Address" {...register('address')} error={errors.address?.message} wrapClassName="sm:col-span-2" />
        <Textarea
          label="Notes"
          {...register('notes')}
          error={errors.notes?.message}
          wrapClassName="sm:col-span-2"
          hint="Allergies, preferences, account terms…"
        />
        {serverError && (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 sm:col-span-2">
            {serverError}
          </p>
        )}
      </form>
    </Modal>
  );
}
