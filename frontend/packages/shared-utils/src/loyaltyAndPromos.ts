export type LoyaltyTier = 'Bronze' | 'Silver' | 'Gold VIP';

export interface LoyaltySummary {
  earnedPoints: number;
  redeemedPoints: number;
  availablePoints: number;
  tier: LoyaltyTier;
  nextTier: LoyaltyTier | null;
  pointsToNextTier: number;
  redeemableUsd: number;
}

/** 1 point per $1 spent; 100 points = $5 reward value. */
export function calculateLoyalty(totalSpent: number, redeemedPoints = 0): LoyaltySummary {
  const earnedPoints = Math.max(0, Math.floor(totalSpent));
  const safeRedeemed = Math.max(0, Math.min(earnedPoints, Math.floor(redeemedPoints)));
  const availablePoints = Math.max(0, earnedPoints - safeRedeemed);
  const tier: LoyaltyTier = earnedPoints >= 500 ? 'Gold VIP' : earnedPoints >= 100 ? 'Silver' : 'Bronze';
  const nextTier: LoyaltyTier | null = tier === 'Bronze' ? 'Silver' : tier === 'Silver' ? 'Gold VIP' : null;
  const pointsToNextTier =
    tier === 'Bronze' ? Math.max(0, 100 - earnedPoints) : tier === 'Silver' ? Math.max(0, 500 - earnedPoints) : 0;
  const redeemableUsd = Number(((Math.floor(availablePoints / 20) * 1)).toFixed(2)); // 20 pts = $1, 100 pts = $5
  return {
    earnedPoints,
    redeemedPoints: safeRedeemed,
    availablePoints,
    tier,
    nextTier,
    pointsToNextTier,
    redeemableUsd,
  };
}

function loyaltyKey(restaurantId: string) {
  return `sombill.loyalty_redeemed.${restaurantId}`;
}

export function getRedeemedPoints(restaurantId: string, customerId: string): number {
  try {
    const raw = localStorage.getItem(loyaltyKey(restaurantId));
    if (!raw) return 0;
    const map = JSON.parse(raw) as Record<string, number>;
    return Number(map[customerId] ?? 0) || 0;
  } catch {
    return 0;
  }
}

export function addRedeemedPoints(restaurantId: string, customerId: string, points: number): number {
  try {
    const raw = localStorage.getItem(loyaltyKey(restaurantId));
    const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    const next = Math.max(0, (Number(map[customerId] ?? 0) || 0) + Math.floor(points));
    map[customerId] = next;
    localStorage.setItem(loyaltyKey(restaurantId), JSON.stringify(map));
    return next;
  } catch {
    return points;
  }
}

/* -------------------------------------------------------------------------- */
/* Promo Codes, Happy Hour & Combos                                           */
/* -------------------------------------------------------------------------- */

export type PromoKind = 'promo_code' | 'happy_hour' | 'combo';

export interface PromoRule {
  id: string;
  code: string;
  name: string;
  kind: PromoKind;
  discountType: 'percent' | 'fixed';
  value: number;
  minOrder: number;
  startTime?: string; // HH:MM (for happy_hour)
  endTime?: string; // HH:MM (for happy_hour)
  active: boolean;
  usageCount: number;
  createdAt: string;
}

const DEFAULT_PROMOS: PromoRule[] = [
  {
    id: 'promo-welcome',
    code: 'WELCOME10',
    name: 'Welcome 10% Off',
    kind: 'promo_code',
    discountType: 'percent',
    value: 10,
    minOrder: 10,
    active: true,
    usageCount: 0,
    createdAt: '2026-12-01T08:00:00Z',
  },
  {
    id: 'promo-quraac',
    code: 'QURAAC15',
    name: 'Morning Happy Hour (Quraac)',
    kind: 'happy_hour',
    discountType: 'percent',
    value: 15,
    minOrder: 5,
    startTime: '06:30',
    endTime: '10:30',
    active: true,
    usageCount: 0,
    createdAt: '2026-12-01T08:00:00Z',
  },
];

function promosKey(restaurantId: string) {
  return `sombill.promos.${restaurantId}`;
}

export function loadPromos(restaurantId: string): PromoRule[] {
  try {
    const raw = localStorage.getItem(promosKey(restaurantId));
    if (!raw) return DEFAULT_PROMOS;
    const parsed = JSON.parse(raw) as PromoRule[];
    return Array.isArray(parsed) ? parsed : DEFAULT_PROMOS;
  } catch {
    return DEFAULT_PROMOS;
  }
}

export function savePromos(restaurantId: string, promos: PromoRule[]): void {
  try {
    localStorage.setItem(promosKey(restaurantId), JSON.stringify(promos));
  } catch {
    /* ignore */
  }
}

export function incrementPromoUsage(restaurantId: string, promoId: string): void {
  const list = loadPromos(restaurantId).map((p) =>
    p.id === promoId ? { ...p, usageCount: (p.usageCount || 0) + 1 } : p,
  );
  savePromos(restaurantId, list);
}

function hhmmToMins(s?: string): number | null {
  if (!s || !/^\d{2}:\d{2}$/.test(s)) return null;
  const [h = 0, m = 0] = s.split(':').map(Number);
  return h * 60 + m;
}

export function evaluatePromo(
  promo: PromoRule,
  orderTotal: number,
  now: Date = new Date(),
): { ok: true; discountAmount: number; reason: string } | { ok: false; error: string } {
  if (!promo.active) return { ok: false, error: `Promo "${promo.code}" is currently paused.` };
  if (orderTotal < promo.minOrder) {
    return { ok: false, error: `Minimum order for ${promo.code} is $${promo.minOrder.toFixed(2)}.` };
  }
  if (promo.kind === 'happy_hour') {
    const start = hhmmToMins(promo.startTime);
    const end = hhmmToMins(promo.endTime);
    if (start !== null && end !== null) {
      const cur = now.getHours() * 60 + now.getMinutes();
      const inWindow = start <= end ? cur >= start && cur <= end : cur >= start || cur <= end;
      if (!inWindow) {
        return {
          ok: false,
          error: `${promo.name} is only active between ${promo.startTime} and ${promo.endTime}.`,
        };
      }
    }
  }
  const raw = promo.discountType === 'percent' ? (orderTotal * promo.value) / 100 : promo.value;
  const discountAmount = Number(Math.min(orderTotal, Math.max(0, raw)).toFixed(2));
  if (discountAmount <= 0) return { ok: false, error: 'Discount amount is zero.' };
  const label = promo.discountType === 'percent' ? `${promo.value}%` : `$${promo.value.toFixed(2)}`;
  return { ok: true, discountAmount, reason: `Promo ${promo.code} (${promo.name} · ${label})` };
}

/* -------------------------------------------------------------------------- */
/* Smart Recipe Food-Cost & Profit Margin Calculator                          */
/* -------------------------------------------------------------------------- */

export interface RecipeMarginAnalysis {
  cost: number;
  profit: number;
  marginPct: number;
  foodCostPct: number;
  health: 'healthy' | 'tight' | 'loss';
  suggestedPrice: number;
}

export function calculateRecipeMargin(sellingPrice: number, recipeCost: number): RecipeMarginAnalysis {
  const price = Math.max(0, Number(sellingPrice) || 0);
  const cost = Math.max(0, Number(recipeCost) || 0);
  const profit = Number((price - cost).toFixed(2));
  const marginPct = price > 0 ? Number(((profit / price) * 100).toFixed(1)) : 0;
  const foodCostPct = price > 0 ? Number(((cost / price) * 100).toFixed(1)) : 0;
  const health: RecipeMarginAnalysis['health'] =
    profit <= 0 || foodCostPct >= 50 ? 'loss' : foodCostPct > 35 ? 'tight' : 'healthy';
  // Standard restaurant target: 30% food cost
  const suggestedPrice = cost > 0 ? Number((cost / 0.3).toFixed(2)) : price;
  return { cost, profit, marginPct, foodCostPct, health, suggestedPrice };
}
