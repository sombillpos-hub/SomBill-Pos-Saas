/** SLA thresholds (minutes) for KDS tickets, from the kitchen settings or branch prefs; defaults 10 / 20. */
export function readKdsSla(restaurantId: string): { warnMinutes: number; urgentMinutes: number } {
  try {
    const kRaw = localStorage.getItem(`sombill.kitchen_settings.${restaurantId}`);
    if (kRaw) {
      const k = JSON.parse(kRaw) as { warnMinutes?: number; urgentMinutes?: number };
      if (typeof k.warnMinutes === 'number' && typeof k.urgentMinutes === 'number') {
        return { warnMinutes: k.warnMinutes, urgentMinutes: k.urgentMinutes };
      }
    }
    const bRaw = localStorage.getItem(`sombill.branch_prefs.${restaurantId}`);
    if (bRaw) {
      const b = JSON.parse(bRaw) as { kdsWarnMinutes?: number; kdsUrgentMinutes?: number };
      if (typeof b.kdsWarnMinutes === 'number' && typeof b.kdsUrgentMinutes === 'number') {
        return { warnMinutes: b.kdsWarnMinutes, urgentMinutes: b.kdsUrgentMinutes };
      }
    }
  } catch {
    /* ignore */
  }
  return { warnMinutes: 10, urgentMinutes: 20 };
}
