import { AlertTriangle, Lock, LogOut, MessageCircle } from 'lucide-react';
import type { Restaurant } from '@sombill/shared-types/types';

const SOMBILL_SUPPORT_WA = '252638486667';

export function isAiEnabledForRestaurant(r: Restaurant | null | undefined): boolean {
  if (!r) return true;
  return r.settings?.subscription?.ai_enabled !== false;
}

export function evaluateBranchSubscription(
  r: { settings?: { subscription?: { plan?: string; status?: string; expires_at?: string | null; grace_days?: number } } | Record<string, unknown> | null } | null | undefined,
): {
  locked: boolean;
  warning: string | null;
  daysLeft: number | null;
} {
  const settingsObj = r?.settings as Restaurant['settings'] | undefined;
  const sub = settingsObj?.subscription;
  if (!sub) return { locked: false, warning: null, daysLeft: null };

  if (sub.status === 'suspended') {
    return {
      locked: true,
      warning: 'This branch subscription has been suspended.',
      daysLeft: 0,
    };
  }

  let daysLeft: number | null = null;
  if (sub.expires_at) {
    const expMs = new Date(`${sub.expires_at.slice(0, 10)}T23:59:59Z`).getTime();
    if (!Number.isNaN(expMs)) {
      daysLeft = Math.ceil((expMs - Date.now()) / 86_400_000);
    }
  }

  const grace = Math.max(0, Number(sub.grace_days ?? 3));
  if (daysLeft !== null && daysLeft < -grace) {
    return {
      locked: true,
      warning: `Subscription expired on ${sub.expires_at?.slice(0, 10)}.`,
      daysLeft,
    };
  }

  if (daysLeft !== null && daysLeft < 0) {
    const graceRemaining = grace + daysLeft;
    return {
      locked: false,
      warning: `Subscription expired (${sub.expires_at?.slice(0, 10)}). Grace period ends in ${Math.max(1, graceRemaining)} day(s) — renew now to avoid lock.`,
      daysLeft,
    };
  }

  if (sub.status === 'past_due') {
    return {
      locked: false,
      warning: 'Subscription payment is past due. Please renew with SomBill Support to avoid service interruption.',
      daysLeft,
    };
  }

  if (daysLeft !== null && daysLeft <= 5) {
    return {
      locked: false,
      warning:
        daysLeft === 0
          ? 'Your SomBill subscription expires today. Contact SomBill Support to renew.'
          : `Your SomBill subscription expires in ${daysLeft} day${daysLeft === 1 ? '' : 's'} (${sub.expires_at?.slice(0, 10)}).`,
      daysLeft,
    };
  }

  return { locked: false, warning: null, daysLeft };
}

export function SubscriptionBanner({
  restaurant,
}: {
  restaurant: Restaurant | null | undefined;
}) {
  const { warning } = evaluateBranchSubscription(restaurant);
  if (!warning) return null;

  const waUrl = `https://wa.me/${SOMBILL_SUPPORT_WA}?text=${encodeURIComponent(
    `Hello SomBill Support, I would like to renew the subscription for ${restaurant?.name ?? 'our branch'}.`,
  )}`;

  return (
    <div
      role="status"
      className="no-print mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs font-semibold text-amber-800 [[data-sb-theme='obsidian']_&]:text-amber-200"
    >
      <span className="flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" aria-hidden />
        {warning}
      </span>
      <a
        href={waUrl}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#dc2626] to-[#f97316] px-3 py-1.5 text-xs font-bold text-white no-underline shadow-sm"
      >
        <MessageCircle className="h-3.5 w-3.5" /> Renew via WhatsApp
      </a>
    </div>
  );
}

export function SubscriptionLockScreen({
  restaurant,
  onSignOut,
}: {
  restaurant: Restaurant;
  onSignOut: () => void;
}) {
  const sub = restaurant.settings?.subscription;
  const waUrl = `https://wa.me/${SOMBILL_SUPPORT_WA}?text=${encodeURIComponent(
    `Hello SomBill Support, our POS account for ${restaurant.name} is locked (${sub?.status ?? 'expired'}). Please assist with renewal.`,
  )}`;

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0c0407] p-6 text-slate-100">
      <div className="w-full max-w-md rounded-3xl border border-orange-500/30 bg-[#16070c] p-8 text-center shadow-2xl">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#dc2626] to-[#f97316] text-white shadow-lg">
          <Lock className="h-8 w-8" />
        </div>
        <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-orange-400">
          {restaurant.name}
        </p>
        <h1 className="mt-2 text-2xl font-black text-white">Subscription Expired</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-300">
          {sub?.status === 'suspended'
            ? 'This business account has been suspended by the platform administrator. Your orders, menu, and financial records remain safely stored.'
            : `Your SomBill POS subscription expired${sub?.expires_at ? ` on ${sub.expires_at.slice(0, 10)}` : ''}. Renew your plan to unlock instant access for all staff.`}
        </p>
        <div className="mt-6 flex flex-col gap-3">
          <a
            href={waUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#dc2626] to-[#f97316] px-4 py-3 text-sm font-bold text-white no-underline shadow-lg"
          >
            <MessageCircle className="h-4 w-4" />
            Renew via WhatsApp (+252 63 8486667)
          </a>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-white/10"
          >
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
