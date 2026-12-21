import { useMemo, useState } from 'react';
import { Plus, Sparkles } from 'lucide-react';
import { fetchAiUpsell } from './aiService';

export interface UpsellProduct {
  id: string;
  name: string;
  price: number;
  category?: string;
}

const DRINK_OR_SIDE_RE = /juice|shake|smoothie|mojito|tea|shaah|coffee|latte|matcha|soda|water|drink|cake|dessert|fries|salad|soup|chapati/i;

/**
 * Ultra-fast, non-blocking AI Smart Upsell strip for Cashier New Sale & Waiter New Order.
 * Shows instant smart add-on pairings (drinks/sides/desserts not yet in the cart) with a
 * 1-click "AI" refresh button powered by Gemini.
 */
export function AiUpsellStrip({
  restaurantId,
  cartProductIds,
  cartNames,
  allProducts,
  formatPrice,
  onAdd,
}: {
  restaurantId: string;
  cartProductIds: string[];
  cartNames: string[];
  allProducts: UpsellProduct[];
  formatPrice: (price: number) => string;
  onAdd: (productId: string) => void;
}) {
  const [aiPicks, setAiPicks] = useState<Array<{ id: string; reason: string }>>([]);
  const [busy, setBusy] = useState(false);

  const inCart = useMemo(() => new Set(cartProductIds), [cartProductIds]);

  const candidates = useMemo(
    () => allProducts.filter((p) => !inCart.has(p.id) && p.price > 0),
    [allProducts, inCart],
  );

  // Instant zero-latency smart picks (prefer drinks/juices/desserts when food is in cart)
  const fallbackPicks = useMemo(() => {
    const drinksAndSides = candidates.filter(
      (p) => DRINK_OR_SIDE_RE.test(p.name) || (p.category && DRINK_OR_SIDE_RE.test(p.category)),
    );
    const pool = drinksAndSides.length >= 2 ? drinksAndSides : candidates;
    return pool.slice(0, 3).map((p) => ({ id: p.id, reason: 'Pairs well' }));
  }, [candidates]);

  const shown = useMemo(() => {
    const validAi = aiPicks.filter((s) => !inCart.has(s.id) && candidates.some((c) => c.id === s.id));
    const list = validAi.length ? validAi : fallbackPicks;
    return list
      .map((s) => {
        const prod = candidates.find((c) => c.id === s.id);
        return prod ? { ...prod, reason: s.reason } : null;
      })
      .filter((x): x is UpsellProduct & { reason: string } => x !== null)
      .slice(0, 3);
  }, [aiPicks, fallbackPicks, inCart, candidates]);

  if (!cartProductIds.length || !shown.length) return null;

  const askGemini = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetchAiUpsell({
        restaurantId,
        cartNames,
        candidates: candidates.slice(0, 35),
      });
      if (res.length) setAiPicks(res);
    } catch {
      // Keep instant local suggestions seamlessly
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-orange-500/25 bg-orange-500/[0.06] px-2 py-1.5">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-brand-orange">
          <Sparkles className={`h-3 w-3 ${busy ? 'animate-spin' : ''}`} /> SomBill AI · Smart Upsell
        </span>
        <button
          type="button"
          disabled={busy}
          onClick={() => void askGemini()}
          className="text-[10px] font-bold text-orange-500 hover:underline disabled:opacity-50"
        >
          {busy ? 'Thinking…' : 'Refresh AI'}
        </button>
      </div>
      <div className="flex flex-nowrap gap-1 overflow-x-auto pb-0.5">
        {shown.map((item) => (
          <button
            key={item.id}
            type="button"
            title={item.reason}
            onClick={() => onAdd(item.id)}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-orange-400/35 bg-white px-2 py-1 text-[11px] font-bold text-slate-800 transition hover:border-brand-orange hover:bg-orange-50 [[data-sb-theme='obsidian']_&]:bg-white/[0.06] [[data-sb-theme='obsidian']_&]:text-slate-100 [[data-sb-theme='obsidian']_&]:hover:bg-orange-500/20"
          >
            <Plus className="h-3 w-3 text-brand-orange" />
            <span className="max-w-[110px] truncate">{item.name}</span>
            <span className="font-mono text-[10px] text-brand-orange">{formatPrice(item.price)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
