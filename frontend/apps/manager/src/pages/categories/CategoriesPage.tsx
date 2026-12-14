import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Archive,
  ArchiveRestore,
  CheckCircle2,
  ImageOff,
  Layers,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  UtensilsCrossed,
} from 'lucide-react';
import { useRestaurant } from '@sombill/shared-hooks/AuthContext';
import { useQuery } from '@sombill/shared-hooks/useQuery';
import { useRealtime } from '@sombill/shared-hooks/useRealtime';
import { supabase, unwrap, friendlyError } from '@sombill/api-client/supabase';
import { categorySchema, nullIfEmpty, type CategoryForm } from '@sombill/shared-types/schemas';
import { fetchCategories, fetchProducts } from '@sombill/api-client/queries';
import { ExportMenu } from '@sombill/shared-ui/ui/ExportMenu';
import { cn } from '@sombill/shared-utils/cn';
import type { Category } from '@sombill/shared-types/types';
import { Badge, Card, EmptyState, ErrorState, PageHeader, Skeleton, StatCard } from '@sombill/shared-ui/ui/Feedback';
import { DataTable, type Column } from '@sombill/shared-ui/ui/DataTable';
import { SearchInput } from '@sombill/shared-ui/ui/Filters';
import { Button } from '@sombill/shared-ui/ui/Button';
import { Checkbox, Input, Textarea } from '@sombill/shared-ui/ui/Field';
import { Modal } from '@sombill/shared-ui/ui/Modal';
import { ImageUpload } from '@sombill/manager/components/ImageUpload';
import { ConfirmDialog } from '@sombill/shared-ui/ui/ConfirmDialog';
import { useToast } from '@sombill/shared-ui/ui/Toast';
import { IconBtn } from '@sombill/manager/pages/menu/ProductsPage';

export default function CategoriesPage() {
  const r = useRestaurant();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [view, setView] = useState<'cards' | 'list'>(() => {
    try {
      return localStorage.getItem('sombill.manager.categories.view') === 'list' ? 'list' : 'cards';
    } catch {
      return 'cards';
    }
  });
  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Category | null>(null);

  const changeView = (next: 'cards' | 'list') => {
    setView(next);
    try {
      localStorage.setItem('sombill.manager.categories.view', next);
    } catch {
      /* ignore */
    }
  };

  const q = useQuery(async () => {
    const [categories, products] = await Promise.all([fetchCategories(r.id), fetchProducts(r.id)]);
    const counts = new Map<string, { total: number; active: number }>();
    for (const p of products) {
      if (!p.category_id || p.archived_at) continue;
      const c = counts.get(p.category_id) ?? { total: 0, active: 0 };
      c.total += 1;
      if (p.is_available) c.active += 1;
      counts.set(p.category_id, c);
    }
    return { categories, counts };
  }, [r.id]);
  useRealtime(['categories', 'products'], r.id, () => void q.reload());

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (q.data?.categories ?? [])
      .filter((c) => (showArchived ? !!c.archived_at : !c.archived_at))
      .filter((c) => !term || c.name.toLowerCase().includes(term) || c.description?.toLowerCase().includes(term));
  }, [q.data, search, showArchived]);

  const setArchived = async (c: Category, archived: boolean) => {
    unwrap(
      await supabase
        .from('categories')
        .update({ archived_at: archived ? new Date().toISOString() : null })
        .eq('id', c.id)
        .select('id')
        .single(),
    );
    toast.success(`${c.name} ${archived ? 'archived' : 'restored'}.`);
    setArchiveTarget(null);
    await q.reload();
  };
  const toggleActive = async (c: Category) => {
    try {
      unwrap(
        await supabase.from('categories').update({ is_active: !c.is_active }).eq('id', c.id).select('id').single(),
      );
      await q.reload();
    } catch (e) {
      toast.error(friendlyError(e));
    }
  };

  const columns: Column<Category>[] = [
    { key: 'order', header: '#', cell: (c) => <span className="tabular-nums text-slate-500">{c.display_order}</span> },
    {
      key: 'name',
      header: 'Category',
      cell: (c) => (
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100">
            {c.image_url ? (
              <img src={c.image_url} alt="" className="h-full w-full object-cover" loading="lazy" />
            ) : (
              <ImageOff className="h-4 w-4 text-slate-300" />
            )}
          </div>
          <div className="min-w-0">
            <p className="font-semibold">{c.name}</p>
            {c.description && <p className="max-w-md truncate text-xs text-slate-500">{c.description}</p>}
          </div>
        </div>
      ),
    },
    {
      key: 'products',
      header: 'Products',
      align: 'right',
      cell: (c) => {
        const n = q.data?.counts.get(c.id);
        return n ? `${n.active} / ${n.total}` : '0';
      },
    },
    {
      key: 'status',
      header: 'Status',
      cell: (c) =>
        c.archived_at ? (
          <Badge tone="gray">Archived</Badge>
        ) : (
          <button type="button" onClick={() => void toggleActive(c)} title="Toggle visibility on POS">
            <Badge tone={c.is_active ? 'green' : 'red'}>{c.is_active ? 'Active' : 'Inactive'}</Badge>
          </button>
        ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (c) => (
        <div className="flex justify-end gap-1">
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

  const nextOrder = Math.max(0, ...(q.data?.categories ?? []).map((c) => c.display_order)) + 1;
  const archiveCount = archiveTarget ? (q.data?.counts.get(archiveTarget.id)?.total ?? 0) : 0;

  const allCats = q.data?.categories ?? [];
  const activeCatsCount = allCats.filter((c) => !c.archived_at && c.is_active).length;
  const archivedCatsCount = allCats.filter((c) => !!c.archived_at).length;
  const totalLinkedItems = [...(q.data?.counts.values() ?? [])].reduce((s, n) => s + n.total, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Operations · Menu Structure"
        title="Categories"
        description="Organise the menu. Display order controls how categories appear on POS."
        icon={<Layers className="h-6 w-6" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ExportMenu
              filename="categories"
              title="Menu Categories Structure"
              subtitle={`${rows.length} categories`}
              branchName={r.name}
              roleBadge="MANAGER ANALYTICS"
              headers={['Order', 'Name', 'Description', 'Status', 'Products']}
              rows={rows.map((c) => [
                String(c.display_order),
                c.name,
                c.description ?? '-',
                c.is_active ? 'Active' : 'Inactive',
                q.data?.counts.get(c.id)?.total ?? 0,
              ])}
              kpis={[
                { label: 'Total Categories', value: String(allCats.filter((c) => !c.archived_at).length), tone: 'ember' },
                { label: 'Active Sections', value: String(allCats.filter((c) => !c.archived_at && c.is_active).length), tone: 'emerald' },
              ]}
              disabled={q.loading && !q.data}
            />
            <Button icon={<Plus className="h-4 w-4" />} onClick={() => setEditing('new')}>
              New category
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard
          featured
          loading={q.loading && !q.data}
          tone="orange"
          icon={<Layers className="h-5 w-5" />}
          label="Total categories"
          value={allCats.filter((c) => !c.archived_at).length}
          sub="Live menu sections"
        />
        <StatCard
          loading={q.loading && !q.data}
          tone="green"
          icon={<CheckCircle2 className="h-5 w-5" />}
          label="Active on POS"
          value={activeCatsCount}
          sub="Visible to waiters & QR"
        />
        <StatCard
          loading={q.loading && !q.data}
          tone="navy"
          icon={<UtensilsCrossed className="h-5 w-5" />}
          label="Linked menu items"
          value={totalLinkedItems}
          sub="Across all categories"
        />
        <StatCard
          loading={q.loading && !q.data}
          tone="red"
          icon={<Archive className="h-5 w-5" />}
          label="Archived"
          value={archivedCatsCount}
          sub="Hidden from active menu"
        />
      </div>

      <Card bodyClassName="p-0">
        <div className="flex flex-col gap-3 border-b border-slate-200/80 p-4 sm:flex-row sm:items-center sm:justify-between [[data-sb-theme='obsidian']_&]:border-white/10">
          <SearchInput value={search} onChange={setSearch} placeholder="Search categories" className="sm:w-80" />
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700 [[data-sb-theme='obsidian']_&]:text-slate-300">
              <input
                type="checkbox"
                className="accent-brand-red"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
              />
              Show archived
            </label>
            <div
              className="inline-flex rounded-xl border border-slate-200 bg-slate-100/90 p-1 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/5"
              role="group"
              aria-label="Categories view mode"
            >
              <button
                type="button"
                onClick={() => changeView('cards')}
                aria-pressed={view === 'cards'}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition',
                  view === 'cards'
                    ? "bg-white text-slate-900 shadow-xs [[data-sb-theme='obsidian']_&]:bg-orange-500 [[data-sb-theme='obsidian']_&]:text-white"
                    : "text-slate-600 hover:text-slate-900 [[data-sb-theme='obsidian']_&]:text-slate-300 [[data-sb-theme='obsidian']_&]:hover:text-white",
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Cards
              </button>
              <button
                type="button"
                onClick={() => changeView('list')}
                aria-pressed={view === 'list'}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition',
                  view === 'list'
                    ? "bg-white text-slate-900 shadow-xs [[data-sb-theme='obsidian']_&]:bg-orange-500 [[data-sb-theme='obsidian']_&]:text-white"
                    : "text-slate-600 hover:text-slate-900 [[data-sb-theme='obsidian']_&]:text-slate-300 [[data-sb-theme='obsidian']_&]:hover:text-white",
                )}
              >
                <List className="h-3.5 w-3.5" />
                List
              </button>
            </div>
          </div>
        </div>

        {view === 'list' ? (
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(c) => c.id}
            loading={q.loading && !q.data}
            error={q.error}
            onRetry={q.reload}
            empty={
              <EmptyState
                title={showArchived ? 'No archived categories' : 'No categories yet'}
                message={showArchived ? undefined : 'Create categories like Breakfast, Mains or Drinks.'}
                action={
                  !showArchived ? (
                    <Button icon={<Plus className="h-4 w-4" />} onClick={() => setEditing('new')}>
                      New category
                    </Button>
                  ) : undefined
                }
              />
            }
          />
        ) : (
          <div className="p-4 sm:p-5">
            {q.error ? (
              <ErrorState message={q.error} onRetry={q.reload} />
            ) : q.loading && !q.data ? (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <Skeleton key={i} className="h-64 w-full rounded-2xl" />
                ))}
              </div>
            ) : !rows.length ? (
              <EmptyState
                title={showArchived ? 'No archived categories' : 'No categories yet'}
                message={showArchived ? undefined : 'Create categories like Breakfast, Mains or Drinks.'}
                action={
                  !showArchived ? (
                    <Button icon={<Plus className="h-4 w-4" />} onClick={() => setEditing('new')}>
                      New category
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {rows.map((c) => {
                  const counts = q.data?.counts.get(c.id) ?? { total: 0, active: 0 };
                  const pct = counts.total > 0 ? Math.round((counts.active / counts.total) * 100) : 0;
                  return (
                    <article
                      key={c.id}
                      className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-orange-300 hover:shadow-lg [[data-sb-theme='obsidian']_&]:border-white/15 [[data-sb-theme='obsidian']_&]:bg-white/[0.04] [[data-sb-theme='obsidian']_&]:hover:border-orange-500/40"
                    >
                      <div className="relative h-40 w-full overflow-hidden bg-slate-100 [[data-sb-theme='obsidian']_&]:bg-white/5">
                        {c.image_url ? (
                          <img
                            src={c.image_url}
                            alt={c.name}
                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                            loading="lazy"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 [[data-sb-theme='obsidian']_&]:from-white/5 [[data-sb-theme='obsidian']_&]:to-white/10">
                            <ImageOff className="h-8 w-8 text-slate-300 [[data-sb-theme='obsidian']_&]:text-slate-600" />
                          </div>
                        )}
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />

                        <span className="absolute top-3 left-3 inline-flex items-center rounded-lg bg-black/65 px-2.5 py-1 font-mono text-[11px] font-extrabold text-white backdrop-blur-sm">
                          #{c.display_order}
                        </span>

                        <div className="absolute top-3 right-3">
                          {c.archived_at ? (
                            <Badge tone="gray">Archived</Badge>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void toggleActive(c)}
                              title="Toggle visibility on POS"
                              className="transition-transform hover:scale-105"
                            >
                              <Badge tone={c.is_active ? 'green' : 'red'}>{c.is_active ? 'Active' : 'Inactive'}</Badge>
                            </button>
                          )}
                        </div>

                        <div className="absolute right-3 bottom-3 left-3 flex items-end justify-between gap-2 text-white">
                          <h3 className="truncate text-base font-extrabold tracking-tight drop-shadow-sm">
                            {c.name}
                          </h3>
                          <span className="shrink-0 rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold tabular-nums backdrop-blur-sm">
                            {counts.active}/{counts.total} items
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-1 flex-col justify-between p-4">
                        <p className="line-clamp-2 min-h-[2.25rem] text-xs leading-relaxed text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                          {c.description || 'No description provided for this menu category.'}
                        </p>

                        <div className="mt-4 space-y-3">
                          <div>
                            <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
                              <span>POS availability</span>
                              <span className="tabular-nums">{pct}%</span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 [[data-sb-theme='obsidian']_&]:bg-white/10">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-[#dc2626] to-[#f97316] transition-all duration-500"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>

                          <div className="flex items-center justify-end gap-1.5 border-t border-slate-100 pt-3 [[data-sb-theme='obsidian']_&]:border-white/10">
                            {!c.archived_at && (
                              <Button
                                size="sm"
                                variant="secondary"
                                icon={<Pencil className="h-3.5 w-3.5" />}
                                onClick={() => setEditing(c)}
                              >
                                Edit
                              </Button>
                            )}
                            {c.archived_at ? (
                              <Button
                                size="sm"
                                variant="secondary"
                                icon={<ArchiveRestore className="h-3.5 w-3.5" />}
                                onClick={() => void setArchived(c, false).catch((e) => toast.error(friendlyError(e)))}
                              >
                                Restore
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="ghost"
                                icon={<Archive className="h-3.5 w-3.5" />}
                                onClick={() => setArchiveTarget(c)}
                              >
                                Archive
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </Card>
      {editing && q.data && (
        <CategoryModal
          category={editing === 'new' ? null : editing}
          all={q.data.categories}
          restaurantId={r.id}
          nextOrder={nextOrder}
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
        message={
          archiveCount
            ? `${archiveCount} product(s) are in this category. They stay on the menu but will show as uncategorised on POS until moved.`
            : 'The category will be hidden from POS. You can restore it later.'
        }
        onConfirm={async () => {
          if (archiveTarget) await setArchived(archiveTarget, true);
        }}
        onClose={() => setArchiveTarget(null)}
      />
    </div>
  );
}

function CategoryModal({
  category,
  all,
  restaurantId,
  nextOrder,
  onClose,
  onSaved,
}: {
  category: Category | null;
  all: Category[];
  restaurantId: string;
  nextOrder: number;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const toast = useToast();
  const [image, setImage] = useState<string | null>(category?.image_url ?? null);
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CategoryForm>({
    resolver: zodResolver(categorySchema),
    defaultValues: {
      name: category?.name ?? '',
      description: category?.description ?? '',
      display_order: category?.display_order ?? nextOrder,
      is_active: category?.is_active ?? true,
    },
  });
  const submit = async (raw: CategoryForm) => {
    const v = categorySchema.parse(raw);
    setServerError(null);
    if (
      all.some((c) => c.id !== category?.id && !c.archived_at && c.name.trim().toLowerCase() === v.name.toLowerCase())
    ) {
      setError('name', { message: 'A category with this name already exists' });
      return;
    }
    const row = {
      name: v.name,
      description: nullIfEmpty(v.description),
      display_order: v.display_order,
      is_active: v.is_active,
      image_url: image,
    };
    try {
      if (category) unwrap(await supabase.from('categories').update(row).eq('id', category.id).select('id').single());
      else
        unwrap(
          await supabase
            .from('categories')
            .insert({ ...row, restaurant_id: restaurantId })
            .select('id')
            .single(),
        );
      toast.success(`Category ${v.name} saved.`);
      await onSaved();
    } catch (e) {
      const m = friendlyError(e);
      if (/already exists/.test(m)) setError('name', { message: m });
      else setServerError(m);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={category ? `Edit ${category.name}` : 'New category'}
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
      <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Input
            label="Name"
            {...register('name')}
            error={errors.name?.message}
            required
            wrapClassName="sm:col-span-2"
          />
          <Input
            label="Display order"
            type="number"
            min="0"
            step="1"
            {...register('display_order')}
            error={errors.display_order?.message}
          />
        </div>
        <Textarea label="Description" {...register('description')} error={errors.description?.message} />
        <ImageUpload
          value={image}
          onChange={setImage}
          restaurantId={restaurantId}
          bucket="menu-images"
          folder="categories"
          label="Category image"
        />
        <Checkbox label="Active" description="Inactive categories are hidden on POS" {...register('is_active')} />
        {serverError && (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {serverError}
          </p>
        )}
      </form>
    </Modal>
  );
}
