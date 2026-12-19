import { describe, expect, it } from 'vitest';
import { calculateLoyalty, calculateRecipeMargin, evaluatePromo, type PromoRule } from '../loyaltyAndPromos';

describe('loyalty, promos, and recipe margin helpers', () => {
  it('computes loyalty tiers and redeemable value', () => {
    expect(calculateLoyalty(45).tier).toBe('Bronze');
    const silver = calculateLoyalty(240, 40);
    expect(silver.tier).toBe('Silver');
    expect(silver.availablePoints).toBe(200);
    expect(silver.redeemableUsd).toBe(10);
    expect(calculateLoyalty(650).tier).toBe('Gold VIP');
  });

  it('evaluates promo codes and happy hour windows accurately', () => {
    const happy: PromoRule = {
      id: 'h1',
      code: 'QURAAC15',
      name: 'Morning Happy Hour',
      kind: 'happy_hour',
      discountType: 'percent',
      value: 15,
      minOrder: 10,
      startTime: '07:00',
      endTime: '10:30',
      active: true,
      usageCount: 0,
      createdAt: '2026-12-01T00:00:00Z',
    };
    const morning = new Date('2026-12-19T08:15:00');
    const ok = evaluatePromo(happy, 20, morning);
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.discountAmount).toBe(3);

    const evening = new Date('2026-12-19T19:00:00');
    const late = evaluatePromo(happy, 20, evening);
    expect(late.ok).toBe(false);
  });

  it('calculates recipe food cost percentage, margin, and health', () => {
    const healthy = calculateRecipeMargin(10, 2.5);
    expect(healthy.foodCostPct).toBe(25);
    expect(healthy.marginPct).toBe(75);
    expect(healthy.health).toBe('healthy');

    const tight = calculateRecipeMargin(10, 4.2);
    expect(tight.health).toBe('tight');

    const loss = calculateRecipeMargin(5, 6);
    expect(loss.health).toBe('loss');
    expect(loss.suggestedPrice).toBe(20);
  });
});
