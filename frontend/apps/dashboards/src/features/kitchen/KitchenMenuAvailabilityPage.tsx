import { useMemo, useState } from 'react';
import { Check, Lock, UtensilsCrossed, X } from 'lucide-react';
import { useRestaurant } from '@sombill/shared-hooks/AuthContext';
import { useDashboardLang } from '@sombill/shared-hooks/useDashboardLang';
import { useQuery } from '@sombill/shared-hooks/useQuery';
import { useRealtime } from '@sombill/shared-hooks/useRealtime';
import { fetchCategories, fetchProducts } from '@sombill/api-client/queries';
import { friendlyError, supabase, unwrap } from '@sombill/api-client/supabase';
import { formatMoney } from '@sombill/shared-utils/format';
import type { Product } from '@sombill/shared-types/types';
import { Card, EmptyState, ErrorState, PageHeader, Skeleton, StatCard } from '@sombill/shared-ui/ui/Feedback';
import { SearchInput } from '@sombill/shared-ui/ui/Filters';
import { useToast } from '@sombill/shared-ui/ui/Toast';
import { ProductPlate } from '@sombill/shared-ui/pos/PosComponents';
import { useSbSkin } from '@sombill/shared-ui/skin/SbSkin';

export default function KitchenMenuAvailabilityPage() {
  const r = useRestaurant();
  const { t } = useDashboardLang();
  const skin = useSbSkin();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [catId, setCatId] = useState<string>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const q = useQuery(async () => {
    const [products, categories] = await Promise.all([fetchProducts(r.id), fetchCategories(r.id)]);
    return {
      products: products.filter((p) => !p.archived_at),
      categories: categories.filter((c) => !c.archived_at),
    };
  }, [r.id]);

  useRealtime(['products', 'categories'], r.id, () => void q.reload());

  const toggleAvailability = async (p: Product) => {
    setBusyId(p.id);
    const next = !p.is_available;
    try {
      unwrap(
        await supabase.from('products').update({ is_available: next }).eq('id', p.id).select('id').single(),
      );
      toast.success(`${p.name} marked ${next ? 'In stock' : 'Sold out'}.`);
      await q.reload();
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setBusyId(null);
    }
  };

  const products = useMemo(() => q.data?.products ?? [], [q.data?.products]);
  const categories = q.data?.categories ?? [];
  const soldOutCount = products.filter((p) => !p.is_available).length;
  const inStockCount = products.length - soldOutCount;

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return products.filter((p) => {
      if (catId !== 'all' && p.category_id !== catId) return false;
      if (term && !p.name.toLowerCase().includes(term)) return false;
      return true;
    });
  }, [products, catId, search]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Menu · Kitchen Stock"
        title="Menu Availability"
        description="Switch an item off when it runs out. Waiters and QR guests stop seeing it right away."
        icon={<UtensilsCrossed className="h-6 w-6" />}
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <StatCard
          loading={q.loading && !q.data}
          tone="green"
          label="In stock"
          value={soldOutCount === 0 ? t('All items') : inStockCount}
          sub={`${inStockCount} / ${products.length}`}
          icon={<Check className="h-5 w-5" />}
        />
        <StatCard
          loading={q.loading && !q.data}
          tone="red"
          label="Sold out today"
          value={soldOutCount}
          icon={<X className="h-5 w-5" />}
        />
        <StatCard
          featured
          label="Prices"
          value="Set by manager"
          sub="The kitchen only changes availability"
          icon={<Lock className="h-5 w-5" />}
        />
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-3 pb-4">
          <div className="w-full max-w-xs">
            <SearchInput value={search} onChange={setSearch} placeholder="Search menu..." />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCatId('all')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                catId === 'all'
                  ? 'bg-gradient-to-r from-[#dc2626] to-[#f97316] text-white shadow'
                  : "border border-slate-200 bg-white text-slate-600 hover:border-orange-300 [[data-sb-theme='obsidian']_&]:border-white/15 [[data-sb-theme='obsidian']_&]:bg-white/[0.05] [[data-sb-theme='obsidian']_&]:text-slate-300"
              }`}
            >
              {t('All')}
            </button>
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCatId(c.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  catId === c.id
                    ? 'bg-gradient-to-r from-[#dc2626] to-[#f97316] text-white shadow'
                    : "border border-slate-200 bg-white text-slate-600 hover:border-orange-300 [[data-sb-theme='obsidian']_&]:border-white/15 [[data-sb-theme='obsidian']_&]:bg-white/[0.05] [[data-sb-theme='obsidian']_&]:text-slate-300"
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>

        {q.error ? (
          <ErrorState message={q.error} onRetry={q.reload} />
        ) : q.loading && !q.data ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-20 rounded-2xl" />
            ))}
          </div>
        ) : !filtered.length ? (
          <EmptyState title="No menu items found" message="Try clearing your search or category filter." />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filtered.map((p) => (
              <div
                key={p.id}
                className={`sb-3d-surface flex items-center justify-between gap-3 rounded-2xl p-3 ${
                  p.is_available ? '' : 'ring-1 ring-red-400/40 opacity-85'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  {p.image_url ? (
                    <img
                      src={p.image_url}
                      alt={p.name}
                      className="h-12 w-12 shrink-0 rounded-xl object-cover shadow-sm"
                    />
                  ) : skin === 'ember' ? (
                    <span className="h-12 w-12 shrink-0">
                      <ProductPlate name={p.name} />
                    </span>
                  ) : (
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600 [[data-sb-theme='obsidian']_&]:bg-orange-500/15 [[data-sb-theme='obsidian']_&]:text-orange-300">
                      <UtensilsCrossed className="h-5 w-5" />
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900 [[data-sb-theme='obsidian']_&]:text-white">
                      {p.name}
                    </p>
                    <p className="font-mono text-xs text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
                      {formatMoney(p.price, r.currency)}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={p.is_available}
                    aria-label={`Toggle ${p.name} availability`}
                    disabled={busyId === p.id}
                    onClick={() => void toggleAvailability(p)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                      p.is_available ? 'bg-emerald-500' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                        p.is_available ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                  <span
                    className={`text-[10px] font-bold ${p.is_available ? 'text-emerald-600' : 'text-red-600'}`}
                  >
                    {p.is_available ? t('In stock') : t('Sold out')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
