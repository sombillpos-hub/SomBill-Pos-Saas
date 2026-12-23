import { useState } from 'react';
import { CheckCircle2, Coffee, Flame, UtensilsCrossed } from 'lucide-react';
import { supabase, unwrap, friendlyError } from '@sombill/api-client/supabase';
import { Modal } from '@sombill/shared-ui/ui/Modal';
import { Button } from '@sombill/shared-ui/ui/Button';
import { useToast } from '@sombill/shared-ui/ui/Toast';
import type { Category, PreparationStation, Product } from '@sombill/shared-types/types';

interface StarterItem {
  name: string;
  category: string;
  price: number;
  cost: number;
  station: PreparationStation;
}

interface StarterTemplate {
  id: string;
  title: string;
  subtitle: string;
  icon: typeof UtensilsCrossed;
  items: StarterItem[];
}

const TEMPLATES: StarterTemplate[] = [
  {
    id: 'somali_restaurant',
    title: 'Somaliland Restaurant',
    subtitle: 'Traditional rice, suqaar, pasta, fresh juices & spiced tea (12 items)',
    icon: UtensilsCrossed,
    items: [
      { name: 'Bariis & Hilib Adhi', category: 'Main Dishes', price: 6.5, cost: 3.2, station: 'kitchen' },
      { name: 'Bariis & Digaag (Chicken)', category: 'Main Dishes', price: 5.5, cost: 2.6, station: 'kitchen' },
      { name: 'Suqaar & Laxoox / Rooti', category: 'Main Dishes', price: 5.0, cost: 2.3, station: 'kitchen' },
      { name: 'Baasto & Suugo', category: 'Main Dishes', price: 4.5, cost: 1.9, station: 'kitchen' },
      { name: 'Kalluun Duban (Grilled Fish)', category: 'Grill & BBQ', price: 7.5, cost: 3.8, station: 'grill' },
      { name: 'Beer & Canjeero (Breakfast)', category: 'Breakfast', price: 4.0, cost: 1.8, station: 'kitchen' },
      { name: 'Oodkac & Malawax', category: 'Breakfast', price: 4.5, cost: 2.1, station: 'kitchen' },
      { name: 'Shaah Cadays', category: 'Hot Drinks', price: 0.75, cost: 0.2, station: 'bar' },
      { name: 'Shaah Xawaash (Bigiri)', category: 'Hot Drinks', price: 0.5, cost: 0.15, station: 'bar' },
      { name: 'Fresh Mango Juice', category: 'Cold Drinks', price: 2.0, cost: 0.7, station: 'bar' },
      { name: 'Fresh Lemon Mint', category: 'Cold Drinks', price: 1.5, cost: 0.45, station: 'bar' },
      { name: 'Bottled Water (500ml)', category: 'Cold Drinks', price: 0.5, cost: 0.2, station: 'none' },
    ],
  },
  {
    id: 'coffee_cafe',
    title: 'Coffee House & Bakery',
    subtitle: 'Specialty espresso, lattes, Somali spiced tea & pastries (10 items)',
    icon: Coffee,
    items: [
      { name: 'Single Espresso', category: 'Coffee', price: 1.5, cost: 0.35, station: 'bar' },
      { name: 'Cappuccino', category: 'Coffee', price: 2.5, cost: 0.65, station: 'bar' },
      { name: 'Caffe Latte', category: 'Coffee', price: 2.75, cost: 0.7, station: 'bar' },
      { name: 'Iced Caramel Latte', category: 'Cold Coffee', price: 3.5, cost: 0.9, station: 'bar' },
      { name: 'Qaxwo Somali', category: 'Hot Drinks', price: 1.0, cost: 0.25, station: 'bar' },
      { name: 'Shaah Xawaash', category: 'Hot Drinks', price: 0.75, cost: 0.2, station: 'bar' },
      { name: 'Butter Croissant', category: 'Bakery', price: 2.0, cost: 0.75, station: 'bakery' },
      { name: 'Chocolate Cake Slice', category: 'Bakery', price: 3.0, cost: 1.1, station: 'bakery' },
      { name: 'Chicken Club Sandwich', category: 'Light Bites', price: 4.5, cost: 1.8, station: 'kitchen' },
      { name: 'Fresh Orange Juice', category: 'Cold Drinks', price: 2.5, cost: 0.8, station: 'bar' },
    ],
  },
  {
    id: 'fast_food_grill',
    title: 'Fast Food & Grill',
    subtitle: 'Burgers, shawarma, crispy fries, grilled chicken & sodas (10 items)',
    icon: Flame,
    items: [
      { name: 'Classic Beef Burger', category: 'Burgers', price: 4.5, cost: 1.9, station: 'grill' },
      { name: 'Double Cheese Burger', category: 'Burgers', price: 6.0, cost: 2.6, station: 'grill' },
      { name: 'Chicken Shawarma Wrap', category: 'Shawarma & Wraps', price: 3.0, cost: 1.2, station: 'grill' },
      { name: 'Beef Shawarma Plate', category: 'Shawarma & Wraps', price: 5.5, cost: 2.4, station: 'grill' },
      { name: 'Half Grilled Chicken', category: 'Grill & BBQ', price: 6.5, cost: 2.9, station: 'grill' },
      { name: 'Crispy Chicken Tenders (5pc)', category: 'Sides & Fried', price: 4.0, cost: 1.6, station: 'kitchen' },
      { name: 'Large French Fries', category: 'Sides & Fried', price: 2.0, cost: 0.6, station: 'kitchen' },
      { name: 'Chicken Pizza (Medium)', category: 'Pizza', price: 8.0, cost: 3.1, station: 'bakery' },
      { name: 'Soft Drink (330ml Can)', category: 'Cold Drinks', price: 1.0, cost: 0.45, station: 'none' },
      { name: 'Vanilla Milkshake', category: 'Cold Drinks', price: 3.0, cost: 0.95, station: 'bar' },
    ],
  },
];

export function StarterMenuModal({
  open,
  onClose,
  restaurantId,
  existingCategories,
  existingProducts,
  onImported,
}: {
  open: boolean;
  onClose: () => void;
  restaurantId: string;
  existingCategories: Category[];
  existingProducts: Product[];
  onImported: () => void | Promise<void>;
}) {
  const toast = useToast();
  const [selectedId, setSelectedId] = useState<string>(TEMPLATES[0]!.id);
  const [busy, setBusy] = useState(false);

  const selected = TEMPLATES.find((t) => t.id === selectedId) ?? TEMPLATES[0]!;

  const applyTemplate = async () => {
    setBusy(true);
    try {
      const catByName = new Map<string, string>(
        existingCategories.filter((c) => !c.archived_at).map((c) => [c.name.trim().toLowerCase(), c.id]),
      );
      const existingNames = new Set(
        existingProducts.filter((p) => !p.archived_at).map((p) => p.name.trim().toLowerCase()),
      );

      // 1. Create missing categories
      const neededCats = [...new Set(selected.items.map((i) => i.category))].filter(
        (name) => !catByName.has(name.trim().toLowerCase()),
      );
      if (neededCats.length > 0) {
        const insertedCats = unwrap(
          await supabase
            .from('categories')
            .insert(
              neededCats.map((name, idx) => ({
                restaurant_id: restaurantId,
                name,
                display_order: existingCategories.length + idx,
              })),
            )
            .select('id, name'),
        ) as Array<{ id: string; name: string }>;
        for (const c of insertedCats) {
          catByName.set(c.name.trim().toLowerCase(), c.id);
        }
      }

      // 2. Insert missing products
      const toInsert = selected.items.filter((i) => !existingNames.has(i.name.trim().toLowerCase()));
      if (toInsert.length === 0) {
        toast.info('All items from this template are already in your menu.');
        onClose();
        return;
      }

      unwrap(
        await supabase.from('products').insert(
          toInsert.map((item) => ({
            restaurant_id: restaurantId,
            category_id: catByName.get(item.category.trim().toLowerCase()) ?? null,
            name: item.name,
            price: item.price,
            cost_price: item.cost,
            preparation_station: item.station,
            is_available: true,
            track_stock: false,
          })),
        ),
      );

      toast.success(`Added ${toInsert.length} starter menu items from "${selected.title}"!`);
      await onImported();
      onClose();
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="1-Click Starter Menu Templates"
      description="Instantly populate a new branch with ready-to-sell categories, prices, and kitchen stations. Existing items are never duplicated."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant="orange"
            loading={busy}
            icon={<CheckCircle2 className="h-4 w-4" />}
            onClick={() => void applyTemplate()}
          >
            Load {selected.items.length} Items
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          {TEMPLATES.map((tpl) => {
            const Icon = tpl.icon;
            const active = tpl.id === selectedId;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => setSelectedId(tpl.id)}
                className={`rounded-2xl border p-3.5 text-left transition ${
                  active
                    ? 'border-orange-500 bg-orange-500/10 shadow-sm'
                    : 'border-slate-200 bg-slate-50/70 hover:border-orange-300 [[data-sb-theme="obsidian"]_&]:border-white/10 [[data-sb-theme="obsidian"]_&]:bg-white/[0.03]'
                }`}
              >
                <div className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#dc2626] to-[#f97316] text-white">
                  <Icon className="h-4 w-4" />
                </div>
                <p className="text-sm font-bold text-slate-900 [[data-sb-theme='obsidian']_&]:text-white">
                  {tpl.title}
                </p>
                <p className="mt-1 text-xs text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
                  {tpl.subtitle}
                </p>
              </button>
            );
          })}
        </div>

        <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 [[data-sb-theme='obsidian']_&]:border-white/10">
          <table className="min-w-full text-xs">
            <thead className="bg-slate-50 text-left text-[11px] uppercase text-slate-500 [[data-sb-theme='obsidian']_&]:bg-white/[0.04]">
              <tr>
                <th className="px-3 py-2">Item</th>
                <th className="px-3 py-2">Category</th>
                <th className="px-3 py-2">Station</th>
                <th className="px-3 py-2 text-right">Price</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 [[data-sb-theme='obsidian']_&]:divide-white/[0.06]">
              {selected.items.map((it) => (
                <tr key={it.name}>
                  <td className="px-3 py-1.5 font-semibold text-slate-900 [[data-sb-theme='obsidian']_&]:text-white">
                    {it.name}
                  </td>
                  <td className="px-3 py-1.5 text-slate-500">{it.category}</td>
                  <td className="px-3 py-1.5 capitalize text-slate-500">{it.station}</td>
                  <td className="px-3 py-1.5 text-right font-mono font-bold">${it.price.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Modal>
  );
}
