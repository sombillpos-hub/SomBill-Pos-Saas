import { useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Lock,
  Pencil,
  Plus,
  ShieldCheck,
  Sparkles,
  Unlock,
} from 'lucide-react';
import { Badge, Card, PageHeader } from '@sombill/shared-ui/ui/Feedback';
import { Button } from '@sombill/shared-ui/ui/Button';
import { Modal } from '@sombill/shared-ui/ui/Modal';
import { Input, Select } from '@sombill/shared-ui/ui/Field';
import { useToast } from '@sombill/shared-ui/ui/Toast';
import { useQuery } from '@sombill/shared-hooks/useQuery';
import { useDashboardLang } from '@sombill/shared-hooks/useDashboardLang';
import { supabase, unwrap, friendlyError } from '@sombill/api-client/supabase';
import { DEFAULT_SUBSCRIPTION, normalizeSettings } from '@sombill/shared-config/settings';
import { formatDate, formatMoney } from '@sombill/shared-utils/format';
import { evaluateBranchSubscription } from '@sombill/shared-ui/shell/SubscriptionGuard';
import { staffList } from '../services/hq';
import { useHq } from '../features/HqContext';
import type { BranchSubscriptionSettings, Json, LicenseStatus, PlanCode } from '@sombill/shared-types/types';
import type { Branch } from '../features/types';

const STATUS: Record<LicenseStatus, { label: string; tone: 'green' | 'yellow' | 'red' | 'blue' }> = {
  active: { label: 'Active', tone: 'green' },
  trial: { label: 'Trial', tone: 'blue' },
  past_due: { label: 'Payment overdue', tone: 'yellow' },
  suspended: { label: 'Suspended', tone: 'red' },
};
const PLAN: Record<PlanCode, string> = { starter: 'Starter', growth: 'Growth', enterprise: 'Enterprise' };

function Meter({ label, used, max }: { label: string; used: number; max: number }) {
  const pct = Math.min(100, Math.round((used / Math.max(1, max)) * 100));
  return (
    <div className="sa-gauge" role="img" aria-label={`${label}: ${used} of ${max}`}>
      <div className="sa-gauge-head">
        <span>{label}</span>
        <b>
          {used} of {max}
        </b>
      </div>
      <div className="sa-gauge-bar" data-warn={pct >= 90}>
        <i style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function addDaysIso(baseDate: string | null | undefined, addDays: number): string {
  const baseMs =
    baseDate && new Date(`${baseDate.slice(0, 10)}T00:00:00Z`).getTime() > Date.now()
      ? new Date(`${baseDate.slice(0, 10)}T00:00:00Z`).getTime()
      : Date.now();
  return new Date(baseMs + addDays * 86_400_000).toISOString().slice(0, 10);
}

/** Plan, limits, usage, and per-branch subscription/expiry/AI feature controls. */
export default function LicensesPage() {
  const { org, branches, reloadBranches } = useHq();
  const { t } = useDashboardLang();
  const toast = useToast();
  const staff = useQuery(() => staffList(branches.map((b) => b.id)), [branches.length]);
  const active = new Set((staff.data ?? []).filter((s) => s.status === 'active').map((s) => s.user_id)).size;
  const st = STATUS[org.license_status];
  const days = org.license_expires_at
    ? Math.ceil((new Date(org.license_expires_at).getTime() - Date.now()) / 86400000)
    : null;

  const [busyId, setBusyId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Branch | null>(null);
  const [form, setForm] = useState<BranchSubscriptionSettings>(DEFAULT_SUBSCRIPTION);

  const saveBranchSub = async (branch: Branch, nextSub: BranchSubscriptionSettings, msg: string) => {
    setBusyId(branch.id);
    try {
      const normalized = normalizeSettings(branch.settings);
      const nextSettings = { ...normalized, subscription: nextSub };
      unwrap(
        await supabase
          .from('restaurants')
          .update({ settings: nextSettings as unknown as Json })
          .eq('id', branch.id)
          .select('id')
          .single(),
      );
      toast.success(msg);
      await reloadBranches();
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setBusyId(null);
    }
  };

  const openEditor = (b: Branch) => {
    const sub = normalizeSettings(b.settings).subscription ?? DEFAULT_SUBSCRIPTION;
    setForm({ ...sub });
    setEditing(b);
  };

  const totalMrr = branches.reduce(
    (sum, b) => sum + Number(normalizeSettings(b.settings).subscription?.monthly_fee_usd ?? 0),
    0,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Consolidated Finance · Plan & Billing"
        title="SaaS Subscription"
        description="Manage your SomBill plan, per-branch expiry dates, automatic lockouts, and SomBill AI feature access."
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Platform Plan">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="sa-plan">
                <ShieldCheck className="h-5 w-5" aria-hidden /> {PLAN[org.plan]}
              </span>
              <Badge tone={st.tone}>{st.label}</Badge>
              {totalMrr > 0 && <Badge tone="orange">MRR: {formatMoney(totalMrr, 'USD')}/mo</Badge>}
            </div>
            <p className="flex items-center gap-2 text-sm text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
              <CalendarClock className="h-4 w-4" aria-hidden />
              {org.license_expires_at
                ? `Renews / expires ${formatDate(org.license_expires_at)}${days !== null ? (days >= 0 ? ` (${days} day${days === 1 ? '' : 's'} left)` : ' (expired)') : ''}`
                : 'No expiry date set'}
            </p>
            {org.license_status === 'suspended' && (
              <p role="alert" className="text-sm font-medium text-red-600">
                The subscription is suspended: new branches cannot be added.
              </p>
            )}
            {org.license_status === 'past_due' && (
              <p role="alert" className="text-sm font-medium text-amber-700">
                Payment is overdue. Contact your SomBill account manager to avoid suspension.
              </p>
            )}
          </div>
        </Card>
        <Card title="Usage">
          <div className="space-y-4">
            <Meter label="Branches" used={branches.length} max={org.max_branches} />
            <Meter label="Staff accounts" used={active} max={org.max_staff} />
            <p className="text-xs text-slate-500">
              Set an expiry date on any branch below to enable automatic 5-day warnings and post-grace-period lockouts.
            </p>
          </div>
        </Card>
      </div>

      <Card title="Branch Subscriptions & Feature Access" bodyClassName="p-0">
        {branches.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">No branches registered yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="sa-table min-w-full">
              <thead>
                <tr>
                  <th scope="col">{t('Business / Branch')}</th>
                  <th scope="col">{t('Plan & Fee')}</th>
                  <th scope="col">{t('Status')}</th>
                  <th scope="col">{t('Expiry Date')}</th>
                  <th scope="col">{t('SomBill AI')}</th>
                  <th scope="col" className="text-right">
                    {t('Quick Actions')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {branches.map((b) => {
                  const sub = normalizeSettings(b.settings).subscription ?? DEFAULT_SUBSCRIPTION;
                  const ev = evaluateBranchSubscription(b);
                  const bStatus = STATUS[sub.status] ?? STATUS.active;
                  const isBusy = busyId === b.id;
                  return (
                    <tr key={b.id}>
                      <td>
                        <p className="font-semibold">{b.name}</p>
                        <p className="text-xs text-slate-500">{b.address || b.timezone}</p>
                      </td>
                      <td>
                        <span className="font-semibold">{PLAN[sub.plan]}</span>
                        <span className="ml-1.5 font-mono text-xs text-slate-500">
                          {sub.monthly_fee_usd > 0 ? `$${sub.monthly_fee_usd}/mo` : 'Free'}
                        </span>
                      </td>
                      <td>
                        <Badge tone={ev.locked ? 'red' : bStatus.tone}>
                          {ev.locked ? 'Locked' : bStatus.label}
                        </Badge>
                      </td>
                      <td className="text-xs">
                        {sub.expires_at ? (
                          <div>
                            <p className="font-mono font-semibold">{sub.expires_at.slice(0, 10)}</p>
                            <p className={ev.daysLeft !== null && ev.daysLeft <= 5 ? 'text-amber-600' : 'text-slate-500'}>
                              {ev.daysLeft === null
                                ? ''
                                : ev.daysLeft >= 0
                                  ? `${ev.daysLeft}d left`
                                  : `Expired ${Math.abs(ev.daysLeft)}d ago`}
                            </p>
                          </div>
                        ) : (
                          <span className="text-slate-400">No expiry (Unlimited)</span>
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void saveBranchSub(
                              b,
                              { ...sub, ai_enabled: !sub.ai_enabled },
                              `SomBill AI ${!sub.ai_enabled ? 'enabled' : 'disabled'} for ${b.name}.`,
                            )
                          }
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold transition ${
                            sub.ai_enabled
                              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-600 [[data-sb-theme="obsidian"]_&]:text-emerald-300'
                              : 'border-slate-300 bg-slate-100 text-slate-500 [[data-sb-theme="obsidian"]_&]:border-white/15 [[data-sb-theme="obsidian"]_&]:bg-white/5 [[data-sb-theme="obsidian"]_&]:text-slate-400'
                          }`}
                        >
                          <Sparkles className="h-3 w-3" />
                          {sub.ai_enabled ? 'AI Active' : 'AI Off'}
                        </button>
                      </td>
                      <td className="whitespace-nowrap text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={<Plus className="h-3 w-3" />}
                            disabled={isBusy}
                            onClick={() =>
                              void saveBranchSub(
                                b,
                                { ...sub, status: 'active', expires_at: addDaysIso(sub.expires_at, 30) },
                                `${b.name} renewed +30 days.`,
                              )
                            }
                          >
                            +30d
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={sub.status === 'suspended' ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                            disabled={isBusy}
                            onClick={() =>
                              void saveBranchSub(
                                b,
                                { ...sub, status: sub.status === 'suspended' ? 'active' : 'suspended' },
                                sub.status === 'suspended' ? `${b.name} reactivated.` : `${b.name} locked/suspended.`,
                              )
                            }
                          >
                            {sub.status === 'suspended' ? 'Unlock' : 'Lock'}
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={<Pencil className="h-3 w-3" />}
                            disabled={isBusy}
                            onClick={() => openEditor(b)}
                          >
                            Edit
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={`Subscription · ${editing?.name ?? ''}`}
        description="Configure plan tier, monthly billing, expiry auto-lock, and SomBill AI access."
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button
              variant="orange"
              loading={busyId === editing?.id}
              icon={<CheckCircle2 className="h-4 w-4" />}
              onClick={() => {
                if (!editing) return;
                void saveBranchSub(editing, form, `Subscription saved for ${editing.name}.`).then(() =>
                  setEditing(null),
                );
              }}
            >
              Save Subscription
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label="Plan Tier"
            value={form.plan}
            onChange={(e) => setForm({ ...form, plan: e.target.value as PlanCode })}
          >
            <option value="starter">Starter</option>
            <option value="growth">Growth</option>
            <option value="enterprise">Enterprise</option>
          </Select>
          <Select
            label="License Status"
            value={form.status}
            onChange={(e) => setForm({ ...form, status: e.target.value as LicenseStatus })}
          >
            <option value="active">Active</option>
            <option value="trial">Trial</option>
            <option value="past_due">Past Due (Warning)</option>
            <option value="suspended">Suspended (Locked)</option>
          </Select>
          <Input
            label="Expiry Date (Auto-lock after grace)"
            type="date"
            value={form.expires_at ?? ''}
            onChange={(e) => setForm({ ...form, expires_at: e.target.value || null })}
            hint="Leave empty for unlimited access"
          />
          <Input
            label="Grace Period (days)"
            type="number"
            min={0}
            max={30}
            value={String(form.grace_days)}
            onChange={(e) => setForm({ ...form, grace_days: Math.max(0, Number(e.target.value) || 0) })}
          />
          <Input
            label="Monthly Fee (USD)"
            type="number"
            min={0}
            step="1"
            value={String(form.monthly_fee_usd)}
            onChange={(e) => setForm({ ...form, monthly_fee_usd: Math.max(0, Number(e.target.value) || 0) })}
          />
          <div className="flex items-end pb-1">
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-semibold [[data-sb-theme='obsidian']_&]:border-white/15">
              <input
                type="checkbox"
                checked={form.ai_enabled}
                onChange={(e) => setForm({ ...form, ai_enabled: e.target.checked })}
                className="h-4 w-4 accent-orange-500"
              />
              <span>Enable SomBill AI Copilot</span>
            </label>
          </div>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setForm({ ...form, status: 'active', expires_at: addDaysIso(form.expires_at, 30) })}
            >
              +30 Days
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setForm({ ...form, status: 'active', expires_at: addDaysIso(form.expires_at, 90) })}
            >
              +90 Days
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setForm({ ...form, status: 'active', expires_at: addDaysIso(form.expires_at, 365) })}
            >
              +1 Year
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
