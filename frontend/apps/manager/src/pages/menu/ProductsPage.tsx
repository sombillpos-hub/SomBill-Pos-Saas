import { useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ChefHat,
  CheckCircle2,
  Eye,
  Flame,
  History,
  ImageOff,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Sparkles,
  Tag,
  TrendingUp,
  UtensilsCrossed,
  Wine,
} from 'lucide-react';
import { useRestaurant } from '@sombill/shared-hooks/AuthContext';
import { useQuery } from '@sombill/shared-hooks/useQuery';
import { useRealtime } from '@sombill/shared-hooks/useRealtime';
import { useStaffDirectory } from '@sombill/shared-hooks/useStaffDirectory';
import { supabase, unwrap, friendlyError } from '@sombill/api-client/supabase';
import { fetchAudit, fetchCategories, fetchInventory, fetchProducts } from '@sombill/api-client/queries';
import { formatDateTime, formatMoney } from '@sombill/shared-utils/format';
import { ExportMenu } from '@sombill/shared-ui/ui/ExportMenu';
import type { Product } from '@sombill/shared-types/types';
import { Badge, Card, PageHeader, EmptyState, StatCard, Skeleton } from '@sombill/shared-ui/ui/Feedback';
import { DataTable, Pagination, type Column, type SortState } from '@sombill/shared-ui/ui/DataTable';
import { SearchInput } from '@sombill/shared-ui/ui/Filters';
import { Button } from '@sombill/shared-ui/ui/Button';
import { Modal } from '@sombill/shared-ui/ui/Modal';
import { ConfirmDialog } from '@sombill/shared-ui/ui/ConfirmDialog';
import { useToast } from '@sombill/shared-ui/ui/Toast';
import { ProductFormModal } from '../../components/ProductFormModal';
import { RecipeModal } from '../../components/RecipeModal';
import { StarterMenuModal } from '../../components/StarterMenuModal';
import { AiMenuScannerModal } from '@sombill/shared-ui/ai/AiMenuScannerModal';

const PAGE_GRID = 24;
const PAGE_TABLE = 20;

const STATION_META: Record<string, { label: string; tone: 'orange' | 'red' | 'blue' | 'purple' | 'gray' }> = {
  kitchen: { label: 'Kitchen', tone: 'orange' },
  grill: { label: 'Grill', tone: 'red' },
  bar: { label: 'Bar & Drinks', tone: 'blue' },
  bakery: { label: 'Bakery', tone: 'purple' },
  none: { label: 'Ready', tone: 'gray' },
};

export default function ProductsPage() {
  const r = useRestaurant();
  const toast = useToast();
  const money = (n: number | null) => (n === null ? '—' : formatMoney(n, r.currency));
  const [search, setSearch] = useState('');
  const [aiScanOpen, setAiScanOpen] = useState(false);
  const [starterOpen, setStarterOpen] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  const [view, setView] = useState<'active' | 'unavailable' | 'archived'>('active');
  const [displayMode, setDisplayMode] = useState<'grid' | 'table'>('grid');
  const [sort, setSort] = useState<SortState>({ key: 'name', dir: 'asc' });
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Product | 'new' | null>(null);
  const [preview, setPreview] = useState<Product | null>(null);
  const [recipeFor, setRecipeFor] = useState<Product | null>(null);
  const [historyFor, setHistoryFor] = useState<Product | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Product | null>(null);

  const q = useQuery(async () => {
    const [products, categories, inventory] = await Promise.all([
      fetchProducts(r.id),
      fetchCategories(r.id),
      fetchInventory(r.id),
    ]);
    return { products, categories, inventory };
  }, [r.id]);
  useRealtime(['products', 'categories'], r.id, () => void q.reload());

  const activeCategories = useMemo(
    () => (q.data?.categories ?? []).filter((c) => !c.archived_at),
    [q.data?.categories],
  );

  const catName = (id: string | null) => q.data?.categories.find((c) => c.id === id)?.name ?? 'Uncategorised';

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of q.data?.products ?? []) {
      const inView =
        view === 'archived'
          ? !!p.archived_at
          : !p.archived_at && (view === 'active' ? p.is_available : !p.is_available);
      if (!inView) continue;
      const key = p.category_id ?? '__none__';
      map[key] = (map[key] ?? 0) + 1;
    }
    return map;
  }, [q.data?.products, view]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    let list = (q.data?.products ?? []).filter((p) =>
      view === 'archived' ? !!p.archived_at : !p.archived_at && (view === 'active' ? p.is_available : !p.is_available),
    );
    if (categoryId) list = list.filter((p) => p.category_id === categoryId);
    if (term)
      list = list.filter((p) => [p.name, p.sku, p.barcode, p.description].some((v) => v?.toLowerCase().includes(term)));
    const dir = sort.dir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      const av =
        sort.key === 'price'
          ? a.price
          : sort.key === 'category'
            ? catName(a.category_id)
            : sort.key === 'updated_at'
              ? a.updated_at
              : a.name.toLowerCase();
      const bv =
        sort.key === 'price'
          ? b.price
          : sort.key === 'category'
            ? catName(b.category_id)
            : sort.key === 'updated_at'
              ? b.updated_at
              : b.name.toLowerCase();
      return av < bv ? -dir : av > bv ? dir : 0;
    });
  }, [q.data, search, categoryId, view, sort]); // eslint-disable-line react-hooks/exhaustive-deps

  const pageSize = displayMode === 'grid' ? PAGE_GRID : PAGE_TABLE;
  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);

  const setArchived = async (p: Product, archived: boolean) => {
    unwrap(
      await supabase
        .from('products')
        .update({ archived_at: archived ? new Date().toISOString() : null })
        .eq('id', p.id)
        .select('id')
        .single(),
    );
    toast.success(`${p.name} ${archived ? 'archived — removed from POS' : 'restored'}.`);
    setArchiveTarget(null);
    await q.reload();
  };
  const toggleAvailable = async (p: Product) => {
    try {
      unwrap(
        await supabase.from('products').update({ is_available: !p.is_available }).eq('id', p.id).select('id').single(),
      );
      toast.success(`${p.name} is now ${p.is_available ? 'unavailable' : 'available'} on POS.`);
      await q.reload();
    } catch (e) {
      toast.error(friendlyError(e));
    }
  };

  const columns: Column<Product>[] = [
    {
      key: 'name',
      header: 'Product',
      sortable: true,
      cell: (p) => (
        <div className="flex items-center gap-3.5">
          <div className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200/80 bg-slate-100 shadow-sm">
            {p.image_url ? (
              <img src={p.image_url} alt={p.name} className="h-full w-full object-cover" loading="lazy" />
            ) : (
              <ImageOff className="h-4 w-4 text-slate-300" />
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate font-bold text-slate-900">{p.name}</p>
            <p className="truncate text-xs text-slate-500">
              {p.sku ?? 'No SKU'}
              {p.barcode ? ` · ${p.barcode}` : ''}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      sortable: true,
      cell: (p) => (
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100/90 px-2.5 py-1 text-xs font-semibold text-slate-700">
          <Tag className="h-3 w-3 text-orange-500" />
          {catName(p.category_id)}
        </span>
      ),
    },
    {
      key: 'price',
      header: 'Price',
      sortable: true,
      align: 'right',
      cell: (p) => (
        <span className="font-bold text-slate-900">{p.price === 0 ? 'FREE' : money(p.price)}</span>
      ),
    },
    { key: 'cost', header: 'Cost', align: 'right', cell: (p) => money(p.cost_price) },
    {
      key: 'margin',
      header: 'Margin',
      align: 'right',
      cell: (p) =>
        p.cost_price !== null && p.price > 0 ? (
          <span className="inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">
            {(((p.price - p.cost_price) / p.price) * 100).toFixed(0)}%
          </span>
        ) : (
          '—'
        ),
    },
    {
      key: 'flags',
      header: 'Status',
      cell: (p) => (
        <div className="flex flex-wrap items-center gap-1.5">
          {p.archived_at ? (
            <Badge tone="gray">Archived</Badge>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void toggleAvailable(p);
              }}
              title="Toggle availability"
            >
              <Badge tone={p.is_available ? 'green' : 'red'}>{p.is_available ? 'Available' : 'Unavailable'}</Badge>
            </button>
          )}
          {p.preparation_station && STATION_META[p.preparation_station] && (
            <Badge tone={STATION_META[p.preparation_station]!.tone}>
              {STATION_META[p.preparation_station]!.label}
            </Badge>
          )}
          {p.track_stock && <Badge tone="blue">Stock</Badge>}
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (p) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <IconBtn label="Preview" onClick={() => setPreview(p)}>
            <Eye className="h-4 w-4" />
          </IconBtn>
          {!p.archived_at && (
            <IconBtn label="Edit" onClick={() => setEditing(p)}>
              <Pencil className="h-4 w-4" />
            </IconBtn>
          )}
          {!p.archived_at && (
            <IconBtn label="Recipe" onClick={() => setRecipeFor(p)}>
              <ChefHat className="h-4 w-4" />
            </IconBtn>
          )}
          <IconBtn label="Price history" onClick={() => setHistoryFor(p)}>
            <History className="h-4 w-4" />
          </IconBtn>
          {p.archived_at ? (
            <IconBtn
              label="Restore"
              onClick={() => void setArchived(p, false).catch((e) => toast.error(friendlyError(e)))}
            >
              <ArchiveRestore className="h-4 w-4" />
            </IconBtn>
          ) : (
            <IconBtn label="Archive" onClick={() => setArchiveTarget(p)}>
              <Archive className="h-4 w-4" />
            </IconBtn>
          )}
        </div>
      ),
    },
  ];

  const counts = {
    active: q.data?.products.filter((p) => !p.archived_at && p.is_available).length ?? 0,
    unavailable: q.data?.products.filter((p) => !p.archived_at && !p.is_available).length ?? 0,
    archived: q.data?.products.filter((p) => p.archived_at).length ?? 0,
  };

  const stats = useMemo(() => {
    const activeList = (q.data?.products ?? []).filter((p) => !p.archived_at);
    const paidList = activeList.filter((p) => p.price > 0);
    const avgPrice = paidList.length ? paidList.reduce((acc, p) => acc + Number(p.price), 0) / paidList.length : 0;
    const withMargin = paidList.filter((p) => p.cost_price !== null && p.price > 0);
    const avgMargin = withMargin.length
      ? withMargin.reduce((acc, p) => acc + ((p.price - (p.cost_price ?? 0)) / p.price) * 100, 0) / withMargin.length
      : 0;
    return {
      totalCatalog: activeList.length,
      categoriesCount: activeCategories.length,
      avgPrice,
      avgMargin,
    };
  }, [q.data?.products, activeCategories.length]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Operations · Menu Catalog"
        title="Menu Management"
        description="Products here appear instantly on Waiter and Cashier POS when available."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ExportMenu
              filename="menu-products"
              title="Menu Catalog"
              subtitle={`${filtered.length} products`}
              branchName={r.name}
              headers={['Name', 'SKU', 'Category', 'Price', 'Cost', 'Available', 'Station']}
              rows={() =>
                filtered.map((p) => [
                  p.name,
                  p.sku ?? '',
                  catName(p.category_id),
                  formatMoney(p.price, r.currency),
                  p.cost_price !== null ? formatMoney(p.cost_price, r.currency) : '',
                  p.is_available ? 'Yes' : 'No',
                  p.preparation_station,
                ])
              }
            />
            <Button
              variant="secondary"
              icon={<UtensilsCrossed className="h-4 w-4" />}
              onClick={() => setStarterOpen(true)}
            >
              Starter Templates
            </Button>
            <Button
              variant="orange"
              icon={<Sparkles className="h-4 w-4" />}
              onClick={() => setAiScanOpen(true)}
            >
              SomBill AI · Scan Menu
            </Button>
            <Button icon={<Plus className="h-4 w-4" />} onClick={() => setEditing('new')}>
              New product
            </Button>
          </div>
        }
      />

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          featured
          label="Active Menu Items"
          value={counts.active}
          sub={`${stats.totalCatalog} total unarchived products`}
          icon={<CheckCircle2 className="h-5 w-5" />}
          tone="green"
          loading={q.loading && !q.data}
        />
        <StatCard
          label="Menu Categories"
          value={stats.categoriesCount}
          sub="Organized for fast POS checkout"
          icon={<UtensilsCrossed className="h-5 w-5" />}
          tone="orange"
          loading={q.loading && !q.data}
        />
        <StatCard
          label="Average Selling Price"
          value={money(stats.avgPrice)}
          sub="Across all priced menu items"
          icon={<Sparkles className="h-5 w-5" />}
          tone="red"
          loading={q.loading && !q.data}
        />
        <StatCard
          label="Estimated Gross Margin"
          value={stats.avgMargin > 0 ? `${stats.avgMargin.toFixed(0)}%` : '60%'}
          sub="Profitability benchmark"
          icon={<TrendingUp className="h-5 w-5" />}
          tone="navy"
          loading={q.loading && !q.data}
        />
      </div>

      <Card bodyClassName="p-0 overflow-hidden">
        {/* Category Horizontal Pills */}
        {activeCategories.length > 0 && (
          <div className="border-b border-slate-100 bg-gradient-to-r from-slate-50/90 via-orange-50/30 to-slate-50/90 px-4 py-3">
            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              <button
                type="button"
                onClick={() => {
                  setCategoryId('');
                  setPage(1);
                }}
                className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                  categoryId === ''
                    ? 'bg-gradient-to-r from-[#dc2626] to-[#f97316] text-white shadow-md shadow-orange-500/20'
                    : 'bg-white text-slate-600 ring-1 ring-slate-200/80 hover:bg-orange-50/60 hover:text-slate-900'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>All Menu</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                    categoryId === '' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {counts[view]}
                </span>
              </button>
              {activeCategories.map((c) => {
                const active = categoryId === c.id;
                const count = categoryCounts[c.id] ?? 0;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setCategoryId(active ? '' : c.id);
                      setPage(1);
                    }}
                    className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                      active
                        ? 'bg-gradient-to-r from-[#dc2626] to-[#f97316] text-white shadow-md shadow-orange-500/20'
                        : 'bg-white text-slate-700 ring-1 ring-slate-200/80 hover:bg-orange-50/60 hover:text-slate-900'
                    }`}
                  >
                    {c.image_url && (
                      <img
                        src={c.image_url}
                        alt=""
                        className="h-4 w-4 rounded-full object-cover ring-1 ring-white/50"
                      />
                    )}
                    <span>{c.name}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                        active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Filter & View Controls Bar */}
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center">
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search name, SKU or barcode"
            className="lg:w-80"
          />
          <select
            className="input lg:w-56"
            aria-label="Category"
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All categories</option>
            {activeCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({categoryCounts[c.id] ?? 0})
              </option>
            ))}
          </select>

          <select
            className="input lg:w-44"
            aria-label="Sort products"
            value={`${sort.key}:${sort.dir}`}
            onChange={(e) => {
              const [key, dir] = e.target.value.split(':') as [ string, 'asc' | 'desc' ];
              setSort({ key, dir });
              setPage(1);
            }}
          >
            <option value="name:asc">Name (A → Z)</option>
            <option value="name:desc">Name (Z → A)</option>
            <option value="price:asc">Price (Low → High)</option>
            <option value="price:desc">Price (High → Low)</option>
            <option value="category:asc">Category</option>
          </select>

          <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
            {/* Status segmented toggle */}
            <div className="flex rounded-xl border border-slate-200 bg-slate-50/70 p-0.5">
              {(['active', 'unavailable', 'archived'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => {
                    setView(v);
                    setPage(1);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                    view === v ? 'bg-brand-navy text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {v === 'active' ? 'Available' : v} ({counts[v]})
                </button>
              ))}
            </div>

            {/* Grid / Table View Mode Toggle */}
            <div
              className="inline-flex rounded-xl border border-slate-200 bg-slate-50/70 p-0.5"
              role="group"
              aria-label="Display mode"
            >
              <button
                type="button"
                onClick={() => {
                  setDisplayMode('grid');
                  setPage(1);
                }}
                title="Visual gallery view"
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  displayMode === 'grid'
                    ? 'bg-gradient-to-r from-[#dc2626] to-[#f97316] text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Gallery</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDisplayMode('table');
                  setPage(1);
                }}
                title="Compact table view"
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  displayMode === 'table'
                    ? 'bg-gradient-to-r from-[#dc2626] to-[#f97316] text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <List className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Table</span>
              </button>
            </div>
          </div>
        </div>

        {/* Content Area: Gallery Grid OR DataTable */}
        {displayMode === 'grid' && !q.error ? (
          q.loading && !q.data ? (
            <div className="grid grid-cols-1 gap-5 p-5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="overflow-hidden rounded-2xl border border-slate-100 bg-white p-3 shadow-sm">
                  <Skeleton className="h-44 w-full rounded-xl" />
                  <Skeleton className="mt-3 h-5 w-3/4" />
                  <Skeleton className="mt-2 h-4 w-1/2" />
                </div>
              ))}
            </div>
          ) : pageRows.length === 0 ? (
            <EmptyState
              title={search || categoryId ? 'No products match' : 'No products yet'}
              message={
                search || categoryId
                  ? 'Try another search or category.'
                  : 'Create your first product to start selling on POS.'
              }
              action={
                !search && !categoryId && view === 'active' ? (
                  <Button icon={<Plus className="h-4 w-4" />} onClick={() => setEditing('new')}>
                    New product
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-5 bg-slate-50/40 p-5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
              {pageRows.map((p) => {
                const margin =
                  p.cost_price !== null && p.price > 0
                    ? Math.round(((p.price - p.cost_price) / p.price) * 100)
                    : null;
                const station = STATION_META[p.preparation_station] ?? { label: 'Kitchen', tone: 'orange' as const };
                return (
                  <article
                    key={p.id}
                    onClick={() => setPreview(p)}
                    className="group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-orange-300 hover:shadow-xl hover:shadow-orange-950/5"
                  >
                    {/* Product Image Header */}
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-900">
                      {p.image_url ? (
                        <img
                          src={p.image_url}
                          alt={p.name}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-slate-100 text-slate-300">
                          <ImageOff className="h-10 w-10" />
                        </div>
                      )}
                      {/* Subtle bottom gradient for readability */}
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/75 via-black/30 to-transparent" />

                      {/* Top-Left Category Badge */}
                      <div className="absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-md">
                          <Tag className="h-3 w-3 text-orange-400" />
                          {catName(p.category_id)}
                        </span>
                      </div>

                      {/* Top-Right Availability Toggle Pill */}
                      <div className="absolute right-3 top-3" onClick={(e) => e.stopPropagation()}>
                        {p.archived_at ? (
                          <span className="rounded-full bg-slate-800/80 px-2.5 py-1 text-[11px] font-bold text-slate-200 backdrop-blur-md">
                            Archived
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void toggleAvailable(p)}
                            title="Toggle availability"
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold shadow-sm backdrop-blur-md transition ${
                              p.is_available
                                ? 'bg-emerald-500/90 text-white hover:bg-emerald-600'
                                : 'bg-red-500/90 text-white hover:bg-red-600'
                            }`}
                          >
                            <span className="h-1.5 w-1.5 rounded-full bg-white" />
                            {p.is_available ? 'Available' : 'Sold Out'}
                          </button>
                        )}
                      </div>

                      {/* Bottom-Left SKU & Station */}
                      <div className="absolute bottom-2.5 left-3 flex items-center gap-1.5 text-[11px] font-semibold text-white/90">
                        {p.preparation_station === 'bar' ? (
                          <Wine className="h-3.5 w-3.5 text-sky-300" />
                        ) : (
                          <Flame className="h-3.5 w-3.5 text-orange-300" />
                        )}
                        <span>{station.label}</span>
                        {p.sku && (
                          <>
                            <span className="opacity-50">·</span>
                            <span className="font-mono text-[10px] text-white/80">{p.sku}</span>
                          </>
                        )}
                      </div>

                      {/* Bottom-Right Price Badge */}
                      <div className="absolute bottom-2.5 right-3">
                        <span className="inline-flex items-center rounded-xl bg-gradient-to-r from-[#dc2626] to-[#f97316] px-3 py-1 text-sm font-extrabold text-white shadow-lg shadow-black/30">
                          {p.price === 0 ? 'FREE' : money(p.price)}
                        </span>
                      </div>
                    </div>

                    {/* Card Body */}
                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div>
                        <h3 className="line-clamp-1 text-base font-bold tracking-tight text-slate-900 group-hover:text-orange-600">
                          {p.name}
                        </h3>
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500">
                          {p.description || `Freshly prepared ${p.name.toLowerCase()} served at ${r.name}.`}
                        </p>
                      </div>

                      {/* Card Footer Metadata & Actions */}
                      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                        <div className="flex items-center gap-2 text-xs">
                          {margin !== null ? (
                            <span
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-bold ${
                                margin >= 60
                                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20'
                                  : margin >= 35
                                    ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-600/20'
                                    : 'bg-red-50 text-red-700 ring-1 ring-red-600/20'
                              }`}
                            >
                              {margin}% margin
                            </span>
                          ) : (
                            <span className="text-slate-400">Standard tax</span>
                          )}
                        </div>

                        <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
                          <IconBtn label="Preview" onClick={() => setPreview(p)}>
                            <Eye className="h-4 w-4" />
                          </IconBtn>
                          {!p.archived_at && (
                            <IconBtn label="Edit" onClick={() => setEditing(p)}>
                              <Pencil className="h-4 w-4" />
                            </IconBtn>
                          )}
                          {!p.archived_at && (
                            <IconBtn label="Recipe" onClick={() => setRecipeFor(p)}>
                              <ChefHat className="h-4 w-4" />
                            </IconBtn>
                          )}
                          <IconBtn label="Price history" onClick={() => setHistoryFor(p)}>
                            <History className="h-4 w-4" />
                          </IconBtn>
                          {p.archived_at ? (
                            <IconBtn
                              label="Restore"
                              onClick={() => void setArchived(p, false).catch((e) => toast.error(friendlyError(e)))}
                            >
                              <ArchiveRestore className="h-4 w-4" />
                            </IconBtn>
                          ) : (
                            <IconBtn label="Archive" onClick={() => setArchiveTarget(p)}>
                              <Archive className="h-4 w-4" />
                            </IconBtn>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )
        ) : (
          <DataTable
            columns={columns}
            rows={pageRows}
            rowKey={(p) => p.id}
            loading={q.loading && !q.data}
            error={q.error}
            onRetry={q.reload}
            sort={sort}
            onSort={setSort}
            onRowClick={(p) => setPreview(p)}
            empty={
              <EmptyState
                title={search || categoryId ? 'No products match' : 'No products yet'}
                message={
                  search || categoryId
                    ? 'Try another search or category.'
                    : 'Create your first product to start selling on POS.'
                }
                action={
                  !search && !categoryId && view === 'active' ? (
                    <Button icon={<Plus className="h-4 w-4" />} onClick={() => setEditing('new')}>
                      New product
                    </Button>
                  ) : undefined
                }
              />
            }
          />
        )}

        <Pagination page={page} pageSize={pageSize} total={filtered.length} onPage={setPage} />
      </Card>

      <AiMenuScannerModal
        open={aiScanOpen}
        onClose={() => setAiScanOpen(false)}
        restaurantId={r.id}
        existingCategories={(q.data?.categories ?? []).map((c) => ({ id: c.id, name: c.name }))}
        onImported={q.reload}
      />
      {editing && q.data && (
        <ProductFormModal
          product={editing === 'new' ? null : editing}
          categories={q.data.categories}
          inventory={q.data.inventory}
          existing={q.data.products}
          restaurantId={r.id}
          currency={r.currency}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await q.reload();
          }}
        />
      )}
      {recipeFor && q.data && (
        <RecipeModal
          product={recipeFor}
          inventory={q.data.inventory}
          currency={r.currency}
          onClose={() => setRecipeFor(null)}
          onSaved={q.reload}
        />
      )}
      {preview && (
        <PreviewModal
          product={preview}
          category={catName(preview.category_id)}
          currency={r.currency}
          onClose={() => setPreview(null)}
          onEdit={
            !preview.archived_at
              ? () => {
                  setEditing(preview);
                  setPreview(null);
                }
              : undefined
          }
        />
      )}
      {starterOpen && q.data && (
        <StarterMenuModal
          open={starterOpen}
          onClose={() => setStarterOpen(false)}
          restaurantId={r.id}
          existingCategories={q.data.categories}
          existingProducts={q.data.products}
          onImported={q.reload}
        />
      )}
      {historyFor && <PriceHistoryModal product={historyFor} onClose={() => setHistoryFor(null)} />}
      <ConfirmDialog
        open={!!archiveTarget}
        title={`Archive ${archiveTarget?.name}?`}
        confirmLabel="Archive"
        danger
        message="Archived products disappear from POS but stay in historical orders and reports. You can restore them any time."
        onConfirm={async () => {
          if (archiveTarget) await setArchived(archiveTarget, true);
        }}
        onClose={() => setArchiveTarget(null)}
      />
    </div>
  );
}

export function IconBtn({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className="rounded-lg p-1.5 text-slate-500 transition hover:bg-orange-50 hover:text-orange-600"
    >
      {children}
    </button>
  );
}

function PreviewModal({
  product: p,
  category,
  currency,
  onClose,
  onEdit,
}: {
  product: Product;
  category: string;
  currency: string;
  onClose: () => void;
  onEdit?: () => void;
}) {
  return (
    <Modal
      open
      onClose={onClose}
      title={p.name}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          {onEdit && (
            <Button onClick={onEdit} icon={<Pencil className="h-4 w-4" />}>
              Edit
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-5 sm:flex-row">
        <div className="flex h-48 w-full shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-sm sm:w-48">
          {p.image_url ? (
            <img src={p.image_url} alt={p.name} className="h-full w-full object-cover" />
          ) : (
            <ImageOff className="h-8 w-8 text-slate-300" />
          )}
        </div>
        <dl className="grid flex-1 grid-cols-2 gap-x-4 gap-y-2.5 text-sm">
          <dt className="text-slate-500">Category</dt>
          <dd className="font-medium text-slate-900">{category}</dd>
          <dt className="text-slate-500">Price</dt>
          <dd className="font-bold text-orange-600">{p.price === 0 ? 'FREE' : formatMoney(p.price, currency)}</dd>
          <dt className="text-slate-500">Cost</dt>
          <dd>{p.cost_price === null ? '—' : formatMoney(p.cost_price, currency)}</dd>
          <dt className="text-slate-500">SKU</dt>
          <dd className="font-mono text-xs">{p.sku ?? '—'}</dd>
          <dt className="text-slate-500">Barcode</dt>
          <dd>{p.barcode ?? '—'}</dd>
          <dt className="text-slate-500">Tax</dt>
          <dd className="capitalize">{p.tax_category}</dd>
          <dt className="text-slate-500">Station</dt>
          <dd className="capitalize">{p.preparation_station}</dd>
          <dt className="text-slate-500">Stock tracking</dt>
          <dd>{p.track_stock ? 'Yes' : 'No'}</dd>
        </dl>
      </div>
      {p.description && (
        <p className="mt-4 rounded-xl bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-600">{p.description}</p>
      )}
    </Modal>
  );
}

function PriceHistoryModal({ product, onClose }: { product: Product; onClose: () => void }) {
  const r = useRestaurant();
  const staff = useStaffDirectory(r.id);
  const q = useQuery(
    async () =>
      (await fetchAudit(r.id, { entityType: 'products', entityIds: [product.id], limit: 200 })).filter(
        (a) => a.action === 'price_change' || a.action === 'create',
      ),
    [product.id],
  );
  const money = (v: unknown) => (v === null || v === undefined ? '—' : formatMoney(Number(v), r.currency));
  return (
    <Modal open onClose={onClose} title={`Price history · ${product.name}`} size="lg">
      {q.loading ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : !q.data?.length ? (
        <EmptyState title="No price changes recorded" />
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100 text-sm">
            <thead>
              <tr>
                <th className="th">When</th>
                <th className="th">By</th>
                <th className="th text-right">Price</th>
                <th className="th text-right">Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {q.data.map((a) => (
                <tr key={a.id}>
                  <td className="td whitespace-nowrap">{formatDateTime(a.created_at, r.timezone)}</td>
                  <td className="td">{staff.nameOf(a.actor_id)}</td>
                  <td className="td text-right">
                    {a.action === 'create'
                      ? money(a.new_data?.price)
                      : a.new_data && 'price' in a.new_data
                        ? `${money(a.old_data?.price)} → ${money(a.new_data.price)}`
                        : '—'}
                  </td>
                  <td className="td text-right">
                    {a.action === 'create'
                      ? money(a.new_data?.cost_price)
                      : a.new_data && 'cost_price' in a.new_data
                        ? `${money(a.old_data?.cost_price)} → ${money(a.new_data.cost_price)}`
                        : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}
