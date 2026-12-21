import { useCallback, useMemo, useState } from 'react';
import {
  Ban,
  Boxes,
  CheckSquare,
  ClipboardList,
  Contact,
  LayoutGrid,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Square,
  Tags,
  Trash2,
  Truck,
  UtensilsCrossed,
} from 'lucide-react';
import { useAuth } from '@sombill/shared-hooks/AuthContext';
import { useQuery } from '@sombill/shared-hooks/useQuery';
import { useRealtime } from '@sombill/shared-hooks/useRealtime';
import { friendlyError, supabase } from '@sombill/api-client/supabase';
import { formatDateTime, formatMoney } from '@sombill/shared-utils/format';
import { cn } from '@sombill/shared-utils/cn';
import { Badge, Card, EmptyState, ErrorState, PageHeader, StatCard, TableSkeleton, type Tone } from '../ui/Feedback';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ExportMenu } from '../ui/ExportMenu';
import { useToast } from '../ui/Toast';

export interface RecycleBinBranchInfo {
  id: string;
  name: string;
  currency: string;
  timezone: string;
}

export interface RecycleBinPageProps {
  /** When provided (e.g. from Super Admin HQ), loads deleted records across these branches. */
  branches?: RecycleBinBranchInfo[];
  hqMode?: boolean;
}

type ArchiveTable =
  | 'products'
  | 'categories'
  | 'restaurant_tables'
  | 'inventory_items'
  | 'suppliers'
  | 'customers'
  | 'expenses';

type BinKind = ArchiveTable | 'cancelled_order' | 'voided_item';

interface BinRecord {
  key: string;
  id: string;
  kind: BinKind;
  table: ArchiveTable | 'orders' | 'order_items';
  restaurantId: string;
  branchName: string;
  currency: string;
  timezone: string;
  title: string;
  subtitle: string;
  meta: string | null;
  reason: string | null;
  deletedAt: string;
  canRestore: boolean;
  restoreLabel: string;
  restoreBlockedReason?: string;
  // Extra payload for restoring a voided item back onto an active order
  voidedPayload?: {
    orderId: string;
    productId: string;
    quantity: number;
    notes: string | null;
  };
}

const KIND_META: Record<
  BinKind,
  { label: string; shortLabel: string; tone: Tone; icon: typeof Trash2 }
> = {
  products: { label: 'Menu Items', shortLabel: 'Menu', tone: 'orange', icon: UtensilsCrossed },
  categories: { label: 'Categories', shortLabel: 'Categories', tone: 'blue', icon: Tags },
  restaurant_tables: { label: 'Tables', shortLabel: 'Tables', tone: 'navy', icon: LayoutGrid },
  inventory_items: { label: 'Inventory', shortLabel: 'Inventory', tone: 'yellow', icon: Boxes },
  suppliers: { label: 'Suppliers', shortLabel: 'Suppliers', tone: 'purple', icon: Truck },
  customers: { label: 'Customers', shortLabel: 'Customers', tone: 'green', icon: Contact },
  expenses: { label: 'Expenses', shortLabel: 'Expenses', tone: 'red', icon: Receipt },
  cancelled_order: { label: 'Cancelled Orders', shortLabel: 'Orders', tone: 'red', icon: ClipboardList },
  voided_item: { label: 'Voided Items', shortLabel: 'Voided', tone: 'red', icon: Ban },
};

const ALL_KINDS: BinKind[] = [
  'products',
  'categories',
  'restaurant_tables',
  'inventory_items',
  'suppliers',
  'customers',
  'expenses',
  'cancelled_order',
  'voided_item',
];

export default function RecycleBinPage({ branches: propBranches, hqMode = false }: RecycleBinPageProps) {
  const { restaurant, role } = useAuth();
  const toast = useToast();

  const isManagerOrOwner = hqMode || role === 'manager' || role === 'owner';
  const canRestoreVoided = isManagerOrOwner || role === 'cashier' || role === 'waiter';

  const activeBranches = useMemo<RecycleBinBranchInfo[]>(() => {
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
  const branchKey = branchIds.join(',');

  const [kindFilter, setKindFilter] = useState<'all' | BinKind>('all');
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [confirmSingle, setConfirmSingle] = useState<BinRecord | null>(null);
  const [confirmBulk, setConfirmBulk] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const q = useQuery<BinRecord[]>(async () => {
    if (!branchIds.length) return [];
    const byBranch = new Map(activeBranches.map((b) => [b.id, b]));
    const branchOf = (rid: string): RecycleBinBranchInfo =>
      byBranch.get(rid) ?? { id: rid, name: 'Branch', currency: 'USD', timezone: 'Africa/Mogadishu' };

    const safe = async <T,>(promise: PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> => {
      try {
        const res = await promise;
        return res.error || !res.data ? [] : res.data;
      } catch {
        return [];
      }
    };

    const [
      products,
      categories,
      tables,
      inventory,
      suppliers,
      customers,
      expenses,
      cancelledOrders,
      voidedItems,
    ] = await Promise.all([
      safe(
        supabase
          .from('products')
          .select('id,restaurant_id,name,price,sku,archived_at')
          .in('restaurant_id', branchIds)
          .not('archived_at', 'is', null)
          .order('archived_at', { ascending: false })
          .limit(200),
      ),
      safe(
        supabase
          .from('categories')
          .select('id,restaurant_id,name,description,archived_at')
          .in('restaurant_id', branchIds)
          .not('archived_at', 'is', null)
          .order('archived_at', { ascending: false })
          .limit(200),
      ),
      safe(
        supabase
          .from('restaurant_tables')
          .select('id,restaurant_id,table_number,name,capacity,archived_at')
          .in('restaurant_id', branchIds)
          .not('archived_at', 'is', null)
          .order('archived_at', { ascending: false })
          .limit(200),
      ),
      safe(
        supabase
          .from('inventory_items')
          .select('id,restaurant_id,name,unit,quantity,unit_cost,archived_at')
          .in('restaurant_id', branchIds)
          .not('archived_at', 'is', null)
          .order('archived_at', { ascending: false })
          .limit(200),
      ),
      isManagerOrOwner
        ? safe(
            supabase
              .from('suppliers')
              .select('id,restaurant_id,name,phone,email,archived_at')
              .in('restaurant_id', branchIds)
              .not('archived_at', 'is', null)
              .order('archived_at', { ascending: false })
              .limit(200),
          )
        : Promise.resolve([]),
      safe(
        supabase
          .from('customers')
          .select('id,restaurant_id,name,phone,email,archived_at')
          .in('restaurant_id', branchIds)
          .not('archived_at', 'is', null)
          .order('archived_at', { ascending: false })
          .limit(200),
      ),
      isManagerOrOwner
        ? safe(
            supabase
              .from('expenses')
              .select('id,restaurant_id,category,description,amount,expense_date,archived_at')
              .in('restaurant_id', branchIds)
              .not('archived_at', 'is', null)
              .order('archived_at', { ascending: false })
              .limit(200),
          )
        : Promise.resolve([]),
      safe(
        supabase
          .from('orders')
          .select('id,restaurant_id,order_number,order_type,total,cancel_reason,cancelled_at,updated_at')
          .in('restaurant_id', branchIds)
          .eq('status', 'cancelled')
          .order('cancelled_at', { ascending: false })
          .limit(100),
      ),
      safe(
        supabase
          .from('order_items')
          .select('id,restaurant_id,order_id,product_id,product_name,quantity,line_total,notes,void_reason,updated_at')
          .in('restaurant_id', branchIds)
          .eq('is_voided', true)
          .order('updated_at', { ascending: false })
          .limit(100),
      ),
    ]);

    // Fetch parent order numbers & statuses for voided items so we know if the order is still open
    const voidedOrderIds = [...new Set(voidedItems.map((v) => v.order_id))];
    const parentOrders = voidedOrderIds.length
      ? await safe(
          supabase
            .from('orders')
            .select('id,order_number,status')
            .in('id', voidedOrderIds),
        )
      : [];
    const parentById = new Map(parentOrders.map((o) => [o.id, o]));

    const rows: BinRecord[] = [];

    for (const p of products) {
      const b = branchOf(p.restaurant_id);
      rows.push({
        key: `products:${p.id}`,
        id: p.id,
        kind: 'products',
        table: 'products',
        restaurantId: p.restaurant_id,
        branchName: b.name,
        currency: b.currency,
        timezone: b.timezone,
        title: p.name,
        subtitle: p.sku ? `SKU ${p.sku}` : 'Menu item',
        meta: formatMoney(p.price, b.currency),
        reason: null,
        deletedAt: p.archived_at ?? new Date().toISOString(),
        canRestore: isManagerOrOwner,
        restoreLabel: 'Restore item',
        restoreBlockedReason: isManagerOrOwner ? undefined : 'Manager permission required',
      });
    }

    for (const c of categories) {
      const b = branchOf(c.restaurant_id);
      rows.push({
        key: `categories:${c.id}`,
        id: c.id,
        kind: 'categories',
        table: 'categories',
        restaurantId: c.restaurant_id,
        branchName: b.name,
        currency: b.currency,
        timezone: b.timezone,
        title: c.name,
        subtitle: c.description || 'Menu category',
        meta: null,
        reason: null,
        deletedAt: c.archived_at ?? new Date().toISOString(),
        canRestore: isManagerOrOwner,
        restoreLabel: 'Restore category',
        restoreBlockedReason: isManagerOrOwner ? undefined : 'Manager permission required',
      });
    }

    for (const t of tables) {
      const b = branchOf(t.restaurant_id);
      rows.push({
        key: `restaurant_tables:${t.id}`,
        id: t.id,
        kind: 'restaurant_tables',
        table: 'restaurant_tables',
        restaurantId: t.restaurant_id,
        branchName: b.name,
        currency: b.currency,
        timezone: b.timezone,
        title: `Table #${t.table_number}${t.name ? ` · ${t.name}` : ''}`,
        subtitle: `${t.capacity} seats`,
        meta: null,
        reason: null,
        deletedAt: t.archived_at ?? new Date().toISOString(),
        canRestore: isManagerOrOwner,
        restoreLabel: 'Restore table',
        restoreBlockedReason: isManagerOrOwner ? undefined : 'Manager permission required',
      });
    }

    for (const inv of inventory) {
      const b = branchOf(inv.restaurant_id);
      rows.push({
        key: `inventory_items:${inv.id}`,
        id: inv.id,
        kind: 'inventory_items',
        table: 'inventory_items',
        restaurantId: inv.restaurant_id,
        branchName: b.name,
        currency: b.currency,
        timezone: b.timezone,
        title: inv.name,
        subtitle: `Stock: ${inv.quantity} ${inv.unit}`,
        meta: formatMoney(inv.unit_cost, b.currency),
        reason: null,
        deletedAt: inv.archived_at ?? new Date().toISOString(),
        canRestore: isManagerOrOwner,
        restoreLabel: 'Restore stock item',
        restoreBlockedReason: isManagerOrOwner ? undefined : 'Manager permission required',
      });
    }

    for (const s of suppliers) {
      const b = branchOf(s.restaurant_id);
      rows.push({
        key: `suppliers:${s.id}`,
        id: s.id,
        kind: 'suppliers',
        table: 'suppliers',
        restaurantId: s.restaurant_id,
        branchName: b.name,
        currency: b.currency,
        timezone: b.timezone,
        title: s.name,
        subtitle: s.phone || s.email || 'Supplier',
        meta: null,
        reason: null,
        deletedAt: s.archived_at ?? new Date().toISOString(),
        canRestore: isManagerOrOwner,
        restoreLabel: 'Restore supplier',
      });
    }

    for (const cu of customers) {
      const b = branchOf(cu.restaurant_id);
      rows.push({
        key: `customers:${cu.id}`,
        id: cu.id,
        kind: 'customers',
        table: 'customers',
        restaurantId: cu.restaurant_id,
        branchName: b.name,
        currency: b.currency,
        timezone: b.timezone,
        title: cu.name,
        subtitle: cu.phone || cu.email || 'Customer profile',
        meta: null,
        reason: null,
        deletedAt: cu.archived_at ?? new Date().toISOString(),
        canRestore: isManagerOrOwner,
        restoreLabel: 'Restore customer',
        restoreBlockedReason: isManagerOrOwner ? undefined : 'Manager permission required',
      });
    }

    for (const ex of expenses) {
      const b = branchOf(ex.restaurant_id);
      rows.push({
        key: `expenses:${ex.id}`,
        id: ex.id,
        kind: 'expenses',
        table: 'expenses',
        restaurantId: ex.restaurant_id,
        branchName: b.name,
        currency: b.currency,
        timezone: b.timezone,
        title: `${ex.category} Expense`,
        subtitle: ex.description || ex.expense_date,
        meta: formatMoney(ex.amount, b.currency),
        reason: null,
        deletedAt: ex.archived_at ?? new Date().toISOString(),
        canRestore: isManagerOrOwner,
        restoreLabel: 'Restore expense',
      });
    }

    for (const o of cancelledOrders) {
      const b = branchOf(o.restaurant_id);
      rows.push({
        key: `orders:${o.id}`,
        id: o.id,
        kind: 'cancelled_order',
        table: 'orders',
        restaurantId: o.restaurant_id,
        branchName: b.name,
        currency: b.currency,
        timezone: b.timezone,
        title: `Order #${o.order_number}`,
        subtitle: `${o.order_type.replace('_', ' ')} · Cancelled order`,
        meta: formatMoney(o.total, b.currency),
        reason: o.cancel_reason || 'Cancelled',
        deletedAt: o.cancelled_at ?? o.updated_at,
        canRestore: false,
        restoreLabel: 'Audit locked',
        restoreBlockedReason: 'Cancelled orders are locked for financial audit',
      });
    }

    for (const vi of voidedItems) {
      const b = branchOf(vi.restaurant_id);
      const parent = parentById.get(vi.order_id);
      const orderOpen = parent ? parent.status !== 'completed' && parent.status !== 'cancelled' : false;
      rows.push({
        key: `order_items:${vi.id}`,
        id: vi.id,
        kind: 'voided_item',
        table: 'order_items',
        restaurantId: vi.restaurant_id,
        branchName: b.name,
        currency: b.currency,
        timezone: b.timezone,
        title: `${vi.quantity}× ${vi.product_name}`,
        subtitle: parent ? `Order #${parent.order_number} (${parent.status})` : 'Voided order line',
        meta: formatMoney(vi.line_total, b.currency),
        reason: vi.void_reason || 'Voided',
        deletedAt: vi.updated_at,
        canRestore: canRestoreVoided && orderOpen,
        restoreLabel: 'Re-add to order',
        restoreBlockedReason: orderOpen
          ? 'Role cannot add items to orders'
          : 'Parent order is already closed',
        voidedPayload: {
          orderId: vi.order_id,
          productId: vi.product_id,
          quantity: Number(vi.quantity),
          notes: vi.notes,
        },
      });
    }

    rows.sort((a, b) => new Date(b.deletedAt).getTime() - new Date(a.deletedAt).getTime());
    return rows;
  }, [branchKey, isManagerOrOwner, canRestoreVoided]);

  const reload = useCallback(() => void q.reload(), [q]);

  useRealtime(
    [
      'products',
      'categories',
      'restaurant_tables',
      'inventory_items',
      'orders',
      'order_items',
    ],
    hqMode ? (branchIds[0] ?? 'hq') : (restaurant?.id ?? undefined),
    reload,
    { filter: hqMode ? null : undefined, debounceMs: 500 },
  );

  const items = useMemo(() => q.data ?? [], [q.data]);

  const countsByKind = useMemo(() => {
    const map = new Map<BinKind, number>();
    for (const k of ALL_KINDS) map.set(k, 0);
    for (const it of items) {
      if (branchFilter !== 'all' && it.restaurantId !== branchFilter) continue;
      map.set(it.kind, (map.get(it.kind) ?? 0) + 1);
    }
    return map;
  }, [items, branchFilter]);

  const filtered = useMemo(() => {
    const qStr = search.trim().toLowerCase();
    return items.filter((it) => {
      if (branchFilter !== 'all' && it.restaurantId !== branchFilter) return false;
      if (kindFilter !== 'all' && it.kind !== kindFilter) return false;
      if (!qStr) return true;
      return (
        it.title.toLowerCase().includes(qStr) ||
        it.subtitle.toLowerCase().includes(qStr) ||
        (it.reason?.toLowerCase().includes(qStr) ?? false) ||
        it.branchName.toLowerCase().includes(qStr) ||
        KIND_META[it.kind].label.toLowerCase().includes(qStr)
      );
    });
  }, [items, branchFilter, kindFilter, search]);

  const restorableFiltered = useMemo(
    () => filtered.filter((it) => it.canRestore && it.table !== 'orders' && it.table !== 'order_items'),
    [filtered],
  );

  const selectedRecords = useMemo(
    () => restorableFiltered.filter((it) => selected.has(it.key)),
    [restorableFiltered, selected],
  );

  const toggleSelect = (key: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedRecords.length === restorableFiltered.length && restorableFiltered.length > 0) {
      setSelected(new Set());
    } else {
      setSelected(new Set(restorableFiltered.map((r) => r.key)));
    }
  };

  const restoreRecord = async (rec: BinRecord) => {
    if (rec.table === 'order_items' && rec.voidedPayload) {
      const key =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `restore-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const { error } = await supabase.rpc('add_order_items', {
        p_order: rec.voidedPayload.orderId,
        p_idempotency_key: key,
        p_items: [
          {
            product_id: rec.voidedPayload.productId,
            quantity: rec.voidedPayload.quantity,
            notes: rec.voidedPayload.notes,
          },
        ],
      });
      if (error) throw error;
      return;
    }

    if (rec.table === 'orders' || rec.table === 'order_items') {
      throw new Error('This audit record cannot be restored directly.');
    }

    const { error } = await supabase
      .from(rec.table)
      .update({ archived_at: null })
      .eq('id', rec.id);
    if (error) throw error;
  };

  const handleConfirmSingle = async () => {
    if (!confirmSingle) return;
    const target = confirmSingle;
    setBusyKey(target.key);
    try {
      await restoreRecord(target);
      toast.success(
        target.kind === 'voided_item'
          ? `Re-added "${target.title}" to the active order.`
          : `Restored "${target.title}" successfully.`,
      );
      setSelected((prev) => {
        const next = new Set(prev);
        next.delete(target.key);
        return next;
      });
      setConfirmSingle(null);
      await q.reload();
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmBulk = async () => {
    if (!selectedRecords.length) return;
    let ok = 0;
    let failed = 0;
    const results = await Promise.allSettled(selectedRecords.map((rec) => restoreRecord(rec)));
    for (const r of results) {
      if (r.status === 'fulfilled') ok++;
      else failed++;
    }
    if (ok > 0) toast.success(`Restored ${ok} item${ok === 1 ? '' : 's'} from Recycle Bin.`);
    if (failed > 0) toast.error(`${failed} item${failed === 1 ? '' : 's'} could not be restored.`);
    setSelected(new Set());
    setConfirmBulk(false);
    await q.reload();
  };

  const totalCount = items.length;
  const restorableCount = items.filter((i) => i.canRestore).length;
  const opsCount =
    (countsByKind.get('products') ?? 0) +
    (countsByKind.get('categories') ?? 0) +
    (countsByKind.get('restaurant_tables') ?? 0) +
    (countsByKind.get('inventory_items') ?? 0);
  const cancelledVoidedCount =
    (countsByKind.get('cancelled_order') ?? 0) + (countsByKind.get('voided_item') ?? 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={hqMode ? 'Group HQ · Recovery Vault' : 'Data Protection · Recovery Vault'}
        title="Recycle Bin"
        description={
          hqMode
            ? 'Recover archived menu items, tables, inventory, suppliers, customers, and expenses across all branches with full audit safety.'
            : 'Every deleted or archived record is safely held here. Restore items back to active operations with one click.'
        }
        icon={<Trash2 className="h-6 w-6" />}
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              icon={<RefreshCw className="h-4 w-4" />}
              onClick={async () => {
                await reload();
                toast.success('Recycle Bin refreshed.');
              }}
              loading={q.loading}
            >
              Refresh
            </Button>
            <ExportMenu
              label="Export"
              filename="sombill_recycle_bin"
              title="Recycle Bin Audit Log"
              subtitle={`${filtered.length} archived / cancelled records`}
              branchName={hqMode ? 'All Branches (HQ)' : (restaurant?.name ?? 'SomBill POS')}
              roleBadge={hqMode ? 'SUPER ADMIN HQ' : 'RECOVERY AUDIT'}
              headers={['Type', 'Item', 'Details', 'Branch', 'Amount / Meta', 'Reason', 'Deleted At']}
              rows={filtered.map((it) => [
                KIND_META[it.kind].label,
                it.title,
                it.subtitle,
                it.branchName,
                it.meta ?? '—',
                it.reason ?? '—',
                formatDateTime(it.deletedAt, it.timezone),
              ])}
            />
          </>
        }
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard
          label="Total in Recycle Bin"
          value={totalCount}
          sub="Safely retained for recovery"
          icon={<Trash2 className="h-5 w-5" />}
          tone="navy"
        />
        <StatCard
          label="Ready to Restore"
          value={restorableCount}
          sub="1-click instant recovery"
          icon={<RotateCcw className="h-5 w-5" />}
          tone="green"
        />
        <StatCard
          label="Menu, Tables & Stock"
          value={opsCount}
          sub="Archived operational records"
          icon={<Boxes className="h-5 w-5" />}
          tone="orange"
        />
        <StatCard
          label="Cancelled & Voided"
          value={cancelledVoidedCount}
          sub="Orders & voided line items"
          icon={<ClipboardList className="h-5 w-5" />}
          tone="red"
        />
      </div>

      {/* Audit protection notice */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] px-4 py-3 text-xs font-medium text-emerald-800 [[data-sb-theme='obsidian']_&]:border-emerald-400/20 [[data-sb-theme='obsidian']_&]:bg-emerald-500/10 [[data-sb-theme='obsidian']_&]:text-emerald-200">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 [[data-sb-theme='obsidian']_&]:text-emerald-400" />
          <span>
            <b>Zero Data Loss Protection:</b> Deleted records are soft-archived to preserve financial &amp; tax audit
            trails and can be restored instantly without breaking past receipts.
          </span>
        </div>
        {selectedRecords.length > 0 && (
          <div className="flex items-center gap-2">
            <Badge tone="orange">{selectedRecords.length} selected</Badge>
            <Button
              size="sm"
              variant="orange"
              icon={<RotateCcw className="h-3.5 w-3.5" />}
              onClick={() => setConfirmBulk(true)}
            >
              Restore Selected
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              Clear
            </Button>
          </div>
        )}
      </div>

      <Card
        title={`Deleted & Archived Records (${filtered.length})`}
        action={
          restorableFiltered.length > 0 ? (
            <Button
              size="sm"
              variant="secondary"
              icon={
                selectedRecords.length === restorableFiltered.length ? (
                  <CheckSquare className="h-4 w-4 text-brand-orange" />
                ) : (
                  <Square className="h-4 w-4" />
                )
              }
              onClick={toggleSelectAll}
            >
              {selectedRecords.length === restorableFiltered.length ? 'Deselect all' : 'Select restorable'}
            </Button>
          ) : undefined
        }
      >
        {/* Search + Branch Filter */}
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search deleted items, order #, reason, or category…"
              className="input w-full pl-10"
              aria-label="Search recycle bin"
            />
          </div>
          {hqMode && activeBranches.length > 1 && (
            <select
              className="input w-full sm:w-56"
              aria-label="Filter by branch"
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
            >
              <option value="all">All branches ({activeBranches.length})</option>
              {activeBranches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Category Filter Pills */}
        <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="Filter by record type">
          <button
            type="button"
            role="tab"
            aria-selected={kindFilter === 'all'}
            onClick={() => setKindFilter('all')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all',
              kindFilter === 'all'
                ? 'border-brand-orange bg-brand-orange text-white shadow-sm'
                : 'border-slate-200/80 bg-white/80 text-slate-600 hover:border-orange-300 hover:text-brand-navy [[data-sb-theme="obsidian"]_&]:border-white/10 [[data-sb-theme="obsidian"]_&]:bg-white/[0.04] [[data-sb-theme="obsidian"]_&]:text-slate-300',
            )}
          >
            All
            <span
              className={cn(
                'rounded-full px-1.5 py-0.5 text-[10px]',
                kindFilter === 'all' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500 [[data-sb-theme="obsidian"]_&]:bg-white/10 [[data-sb-theme="obsidian"]_&]:text-slate-300',
              )}
            >
              {items.filter((i) => branchFilter === 'all' || i.restaurantId === branchFilter).length}
            </span>
          </button>

          {ALL_KINDS.map((k) => {
            const meta = KIND_META[k];
            const count = countsByKind.get(k) ?? 0;
            if (!isManagerOrOwner && (k === 'suppliers' || k === 'expenses')) return null;
            const Icon = meta.icon;
            const active = kindFilter === k;
            return (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setKindFilter(k)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all',
                  active
                    ? 'border-brand-orange bg-brand-orange text-white shadow-sm'
                    : 'border-slate-200/80 bg-white/80 text-slate-600 hover:border-orange-300 hover:text-brand-navy [[data-sb-theme="obsidian"]_&]:border-white/10 [[data-sb-theme="obsidian"]_&]:bg-white/[0.04] [[data-sb-theme="obsidian"]_&]:text-slate-300',
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden />
                {meta.shortLabel}
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 text-[10px]',
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500 [[data-sb-theme="obsidian"]_&]:bg-white/10 [[data-sb-theme="obsidian"]_&]:text-slate-300',
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {q.loading ? (
          <TableSkeleton rows={6} cols={5} />
        ) : q.error ? (
          <ErrorState message={q.error} onRetry={reload} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Trash2 className="h-6 w-6" />}
            title="Recycle Bin is empty"
            message={
              search || kindFilter !== 'all'
                ? 'No deleted items match your current filter. Try clearing the search or choosing "All".'
                : 'Any menu items, categories, tables, inventory, suppliers, customers, expenses, or cancelled orders will appear here safely.'
            }
          />
        ) : (
          <div className="divide-y divide-slate-200/70 [[data-sb-theme='obsidian']_&]:divide-white/10">
            {filtered.map((rec) => {
              const meta = KIND_META[rec.kind];
              const Icon = meta.icon;
              const isBulkEligible = rec.canRestore && rec.table !== 'orders' && rec.table !== 'order_items';
              const isChecked = selected.has(rec.key);
              return (
                <div
                  key={rec.key}
                  className={cn(
                    'flex flex-col gap-3 py-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between',
                    isChecked && 'rounded-xl bg-orange-50/70 px-3 [[data-sb-theme="obsidian"]_&]:bg-orange-500/10',
                  )}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    {isBulkEligible ? (
                      <button
                        type="button"
                        onClick={() => toggleSelect(rec.key)}
                        aria-label={`Select ${rec.title}`}
                        className="mt-1 shrink-0 text-slate-400 hover:text-brand-orange"
                      >
                        {isChecked ? (
                          <CheckSquare className="h-5 w-5 text-brand-orange" />
                        ) : (
                          <Square className="h-5 w-5" />
                        )}
                      </button>
                    ) : (
                      <span className="mt-1 inline-block h-5 w-5 shrink-0" aria-hidden />
                    )}

                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-slate-50 text-brand-orange [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.04]">
                      <Icon className="h-5 w-5" aria-hidden />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-bold text-brand-navy [[data-sb-theme='obsidian']_&]:text-white">
                          {rec.title}
                        </span>
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                        {hqMode && <Badge tone="gray">{rec.branchName}</Badge>}
                        {rec.meta && (
                          <span className="font-mono text-xs font-bold text-slate-700 [[data-sb-theme='obsidian']_&]:text-slate-200">
                            {rec.meta}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
                        {rec.subtitle}
                        {rec.reason && (
                          <span className="ml-2 font-semibold text-red-600 [[data-sb-theme='obsidian']_&]:text-red-400">
                            · Reason: {rec.reason}
                          </span>
                        )}
                      </p>
                      <p className="mt-1 text-[11px] font-medium text-slate-400">
                        Deleted {formatDateTime(rec.deletedAt, rec.timezone)}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center justify-end gap-2 pl-8 sm:pl-0">
                    {rec.canRestore ? (
                      <Button
                        size="sm"
                        variant="orange"
                        loading={busyKey === rec.key}
                        icon={<RotateCcw className="h-4 w-4" />}
                        onClick={() => setConfirmSingle(rec)}
                      >
                        {rec.restoreLabel}
                      </Button>
                    ) : (
                      <span
                        title={rec.restoreBlockedReason}
                        className="inline-flex items-center rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-500 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03] [[data-sb-theme='obsidian']_&]:text-slate-400"
                      >
                        {rec.restoreBlockedReason || rec.restoreLabel}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={confirmSingle !== null}
        title={
          confirmSingle?.kind === 'voided_item'
            ? `Re-add "${confirmSingle.title}"?`
            : `Restore "${confirmSingle?.title ?? ''}"?`
        }
        message={
          confirmSingle?.kind === 'voided_item'
            ? 'This will add the item back to the active order and recalculate the order total.'
            : 'This record will immediately become active again across all dashboards.'
        }
        confirmLabel={confirmSingle?.restoreLabel ?? 'Restore'}
        onClose={() => setConfirmSingle(null)}
        onConfirm={handleConfirmSingle}
      />

      <ConfirmDialog
        open={confirmBulk}
        title={`Restore ${selectedRecords.length} selected item${selectedRecords.length === 1 ? '' : 's'}?`}
        message="All selected archived records will immediately become active again across all dashboards."
        confirmLabel={`Restore ${selectedRecords.length} items`}
        onClose={() => setConfirmBulk(false)}
        onConfirm={handleConfirmBulk}
      />
    </div>
  );
}
