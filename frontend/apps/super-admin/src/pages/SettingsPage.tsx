import { useState } from 'react';
import {
  BellRing,
  Building2,
  Coins,
  Download,
  Layers,
  Lock,
  Printer,
  Save,
  ShieldCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Badge, Card, PageHeader, StatCard } from '@sombill/shared-ui/ui/Feedback';
import { Tabs } from '@sombill/shared-ui/ui/Filters';
import { Button } from '@sombill/shared-ui/ui/Button';
import { ConfirmDialog } from '@sombill/shared-ui/ui/ConfirmDialog';
import { Checkbox, Input, Select } from '@sombill/shared-ui/ui/Field';
import { useToast } from '@sombill/shared-ui/ui/Toast';
import { useAuth } from '@sombill/shared-hooks/AuthContext';
import { friendlyError } from '@sombill/api-client/supabase';
import { isSoundMuted, playNotificationChime, setSoundMuted, type NotificationSoundKind } from '@sombill/shared-utils/sound';
import { applyDefaults, updateSettings } from '../services/hq';
import { useHq } from '../features/HqContext';

const PERMS: [string, string][] = [
  ['cashier_can_cancel_orders', 'Cashiers can cancel orders'],
  ['cashier_can_refund', 'Cashiers can refund'],
  ['cashier_can_create_customers', 'Cashiers can create customers'],
  ['waiter_can_create_customers', 'Waiters can create customers'],
];

interface HqGovernancePrefs {
  fleetPaperWidth: '80mm' | '58mm';
  slshRounding: '100' | '500' | '1000';
  mobileMoneySlaSec: number;
  zReportSchedule: string;
  idleLockMinutes: number;
  enforceManagerMfa: boolean;
  refundAlertThresholdUsd: number;
  voidRateAnomalyPct: number;
  auditRetentionDays: number;
  strictPerTabLogin: boolean;
}

const DEFAULT_HQ_PREFS: HqGovernancePrefs = {
  fleetPaperWidth: '80mm',
  slshRounding: '500',
  mobileMoneySlaSec: 60,
  zReportSchedule: '23:30',
  idleLockMinutes: 15,
  enforceManagerMfa: true,
  refundAlertThresholdUsd: 50,
  voidRateAnomalyPct: 5,
  auditRetentionDays: 365,
  strictPerTabLogin: true,
};

function loadHqPrefs(orgId: string): HqGovernancePrefs {
  try {
    const raw = localStorage.getItem(`sombill.hq_governance.${orgId}`);
    if (!raw) return DEFAULT_HQ_PREFS;
    return { ...DEFAULT_HQ_PREFS, ...(JSON.parse(raw) as Partial<HqGovernancePrefs>) };
  } catch {
    return DEFAULT_HQ_PREFS;
  }
}

export default function SettingsPage() {
  const { org, fx, branches } = useHq();
  const { reloadOrganization } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState<'group' | 'governance' | 'standards'>('group');
  const [hqPrefs, setHqPrefs] = useState<HqGovernancePrefs>(() => loadHqPrefs(org.id));
  const [muted, setMuted] = useState(() => isSoundMuted());
  const [name, setName] = useState(org.name);
  const [reporting, setReporting] = useState(fx.reporting);
  const [rates, setRates] = useState<{ cur: string; rate: string }[]>(
    Object.entries(fx.rates).map(([cur, rate]) => ({ cur, rate: String(rate) })),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [targets, setTargets] = useState<string[]>(branches.map((b) => b.id));
  const [apply, setApply] = useState({
    tax: false,
    taxPct: '',
    label: '',
    inclusive: false,
    setInclusive: false,
    footer: false,
    footerText: '',
  });
  const [perms, setPerms] = useState<Record<string, boolean | undefined>>({});
  const [confirm, setConfirm] = useState(false);

  const saveGroup = async () => {
    setError(null);
    const map: Record<string, number> = {};
    for (const r of rates) {
      if (!r.cur.trim() && !r.rate.trim()) continue;
      const v = Number(r.rate);
      if (!/^[A-Za-z]{3}$/.test(r.cur.trim()) || !(v > 0))
        return setError('Each exchange rate needs a 3-letter currency and a number above 0.');
      map[r.cur.trim().toUpperCase()] = v;
    }
    setBusy(true);
    try {
      await updateSettings(org.id, name.trim(), reporting.trim().toUpperCase(), map);
      await reloadOrganization();
      toast.success('Group settings saved.');
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const fields = () => {
    const f: Record<string, unknown> = {};
    if (apply.tax) f.tax_rate = Number(apply.taxPct) / 100;
    if (apply.tax && apply.label.trim()) f.tax_label = apply.label.trim();
    if (apply.setInclusive) f.tax_inclusive = apply.inclusive;
    if (apply.footer) f.receipt_footer = apply.footerText;
    const p = Object.fromEntries(Object.entries(perms).filter(([, v]) => v !== undefined));
    if (Object.keys(p).length) f.permissions = p;
    return f;
  };
  const chosen = fields();
  const taxOk = !apply.tax || (apply.taxPct.trim() !== '' && Number(apply.taxPct) >= 0 && Number(apply.taxPct) < 100);
  const canApply = Object.keys(chosen).length > 0 && targets.length > 0 && taxOk;

  const run = async () => {
    try {
      const n = await applyDefaults(org.id, targets, chosen);
      toast.success(`Applied to ${n} branch${n === 1 ? '' : 'es'}.`);
      setConfirm(false);
    } catch (e) {
      throw new Error(friendlyError(e));
    }
  };

  const saveHqPrefs = (msg = 'HQ governance policy saved.') => {
    try {
      localStorage.setItem(`sombill.hq_governance.${org.id}`, JSON.stringify(hqPrefs));
      localStorage.setItem('sombill.idle_lock_minutes', String(hqPrefs.idleLockMinutes));
      toast.success(msg);
    } catch {
      toast.error('Could not save HQ policy in this browser.');
    }
  };

  const exportHqPolicy = () => {
    const payload = {
      exported_at: new Date().toISOString(),
      organization_id: org.id,
      organization_name: name,
      reporting_currency: reporting,
      branches_count: branches.length,
      governance: hqPrefs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sombill_hq_policy_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('HQ governance policy exported.');
  };

  const toggleMute = () => {
    const next = !muted;
    setSoundMuted(next);
    setMuted(next);
    toast.success(next ? 'HQ audio alerts muted.' : 'HQ audio alerts enabled.');
  };

  const testChime = (kind: NotificationSoundKind, label: string) => {
    if (muted) {
      toast.error('Unmute audio first to test chimes.');
      return;
    }
    playNotificationChime(kind);
    toast.success(`Played ${label} chime.`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Security & Infra · Governance"
        title="Platform Controls"
        description="Group-wide exchange rates, branch policy pushes, POS fleet standards, and enterprise security governance."
        actions={
          <Button variant="secondary" size="sm" icon={<Download className="h-4 w-4" />} onClick={exportHqPolicy}>
            Export HQ Policy
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard
          label="Managed Branches"
          value={branches.length}
          sub="Active in organization"
          icon={<Building2 className="h-5 w-5" />}
          tone="navy"
        />
        <StatCard
          label="Reporting Currency"
          value={reporting}
          sub={`${rates.length} FX rate${rates.length === 1 ? '' : 's'} configured`}
          icon={<Coins className="h-5 w-5" />}
          tone="orange"
        />
        <StatCard
          label="Fleet Paper Standard"
          value={hqPrefs.fleetPaperWidth}
          sub={`Z-Report: ${hqPrefs.zReportSchedule}`}
          icon={<Printer className="h-5 w-5" />}
          tone="navy"
        />
        <StatCard
          label="Security Posture"
          value={hqPrefs.strictPerTabLogin ? 'Per-Tab Strict' : 'Standard'}
          sub={`Idle lock: ${hqPrefs.idleLockMinutes}m`}
          icon={<ShieldCheck className="h-5 w-5" />}
          tone="green"
        />
      </div>

      <Tabs
        value={tab}
        onChange={(v) => setTab(v as 'group' | 'governance' | 'standards')}
        tabs={[
          { id: 'group', label: 'Group & Branch Defaults' },
          { id: 'governance', label: 'Security & Governance' },
          { id: 'standards', label: 'POS Fleet & Alerts' },
        ]}
      />

      {tab === 'group' && (
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-5">
          <Card
            title="Group & exchange rates"
        action={
          <Button icon={<Save className="h-4 w-4" />} loading={busy} onClick={saveGroup}>
            Save
          </Button>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Group name" value={name} onChange={(e) => setName(e.target.value)} />
          <Input
            label="Reporting currency"
            maxLength={3}
            value={reporting}
            onChange={(e) => setReporting(e.target.value.toUpperCase())}
            hint="Group totals are shown in this currency"
          />
        </div>
        <fieldset className="mt-4">
          <legend className="label">Exchange rates (units of the currency per 1 USD)</legend>
          <div className="space-y-2">
            {rates.map((r, i) => (
              <div key={i} className="flex gap-2">
                <input
                  className="input h-10 w-24"
                  aria-label={`Currency ${i + 1}`}
                  maxLength={3}
                  placeholder="SLS"
                  value={r.cur}
                  onChange={(e) =>
                    setRates(rates.map((x, j) => (j === i ? { ...x, cur: e.target.value.toUpperCase() } : x)))
                  }
                />
                <input
                  className="input h-10 w-40"
                  aria-label={`Rate ${i + 1}`}
                  type="number"
                  min={0}
                  step="any"
                  placeholder="11800"
                  value={r.rate}
                  onChange={(e) => setRates(rates.map((x, j) => (j === i ? { ...x, rate: e.target.value } : x)))}
                />
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setRates(rates.filter((_, j) => j !== i))}
                  aria-label={`Remove rate ${i + 1}`}
                >
                  Remove
                </Button>
              </div>
            ))}
            <Button variant="secondary" size="sm" onClick={() => setRates([...rates, { cur: '', rate: '' }])}>
              Add rate
            </Button>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Without a rate, amounts in that currency are listed separately instead of being added to group totals.
          </p>
        </fieldset>
        {error && (
          <p role="alert" className="mt-3 text-sm font-medium text-red-600">
            {error}
          </p>
        )}
          </Card>
        </div>

        <div className="xl:col-span-7">
          <Card
            title="Apply defaults to branches"
        action={
          <Button
            variant="secondary"
            icon={<Layers className="h-4 w-4" />}
            disabled={!canApply}
            onClick={() => setConfirm(true)}
          >
            Apply…
          </Button>
        }
      >
        <p className="mb-3 text-sm text-slate-600">
          Tick what to change. Anything unticked stays as each branch has it.
        </p>
        <fieldset className="mb-4">
          <legend className="label">Branches</legend>
          <div className="flex flex-wrap gap-2">
            {branches.map((b) => (
              <label
                key={b.id}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <input
                  type="checkbox"
                  checked={targets.includes(b.id)}
                  onChange={(e) => setTargets((c) => (e.target.checked ? [...c, b.id] : c.filter((x) => x !== b.id)))}
                />
                {b.name}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="space-y-3">
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              checked={apply.tax}
              onChange={(e) => setApply({ ...apply, tax: e.target.checked })}
            />{' '}
            Tax rate
          </label>
          {apply.tax && (
            <div className="grid max-w-md gap-3 sm:grid-cols-2">
              <Input
                label="Rate (%)"
                type="number"
                min={0}
                step="0.01"
                value={apply.taxPct}
                onChange={(e) => setApply({ ...apply, taxPct: e.target.value })}
              />
              <Input
                label="Label"
                placeholder="VAT"
                value={apply.label}
                onChange={(e) => setApply({ ...apply, label: e.target.value })}
              />
            </div>
          )}
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              checked={apply.setInclusive}
              onChange={(e) => setApply({ ...apply, setInclusive: e.target.checked })}
            />{' '}
            Prices include tax
          </label>
          {apply.setInclusive && (
            <label className="ml-6 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={apply.inclusive}
                onChange={(e) => setApply({ ...apply, inclusive: e.target.checked })}
              />{' '}
              Yes, menu prices already include tax
            </label>
          )}
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              checked={apply.footer}
              onChange={(e) => setApply({ ...apply, footer: e.target.checked })}
            />{' '}
            Receipt footer
          </label>
          {apply.footer && (
            <Input
              label="Footer text"
              value={apply.footerText}
              onChange={(e) => setApply({ ...apply, footerText: e.target.value })}
              wrapClassName="max-w-md"
            />
          )}
          <fieldset>
            <legend className="label">Staff permissions</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {PERMS.map(([k, label]) => (
                <div
                  key={k}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <span>{label}</span>
                  <select
                    className="input h-8 w-32"
                    aria-label={label}
                    value={perms[k] === undefined ? 'keep' : perms[k] ? 'on' : 'off'}
                    onChange={(e) =>
                      setPerms({ ...perms, [k]: e.target.value === 'keep' ? undefined : e.target.value === 'on' })
                    }
                  >
                    <option value="keep">Keep</option>
                    <option value="on">Allow</option>
                    <option value="off">Deny</option>
                  </select>
                </div>
              ))}
            </div>
          </fieldset>
        </div>
          </Card>
        </div>
      </div>
      )}

      {tab === 'governance' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card title="Enterprise Security & Anti-Fraud Policy" action={<Lock className="h-4 w-4 text-brand-orange" />}>
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Fleet idle lock timeout (min)"
                  type="number"
                  min={1}
                  max={120}
                  value={hqPrefs.idleLockMinutes}
                  onChange={(e) => setHqPrefs((p) => ({ ...p, idleLockMinutes: Number(e.target.value) || 15 }))}
                />
                <Input
                  label="Audit & Recycle Bin retention (days)"
                  type="number"
                  min={30}
                  max={3650}
                  value={hqPrefs.auditRetentionDays}
                  onChange={(e) => setHqPrefs((p) => ({ ...p, auditRetentionDays: Number(e.target.value) || 365 }))}
                />
                <Input
                  label={`High-value refund alert (${reporting})`}
                  type="number"
                  min={1}
                  value={hqPrefs.refundAlertThresholdUsd}
                  onChange={(e) => setHqPrefs((p) => ({ ...p, refundAlertThresholdUsd: Number(e.target.value) || 50 }))}
                />
                <Input
                  label="Void-rate anomaly alert (%)"
                  type="number"
                  min={1}
                  max={50}
                  value={hqPrefs.voidRateAnomalyPct}
                  onChange={(e) => setHqPrefs((p) => ({ ...p, voidRateAnomalyPct: Number(e.target.value) || 5 }))}
                />
              </div>
              <Checkbox
                label="Enforce MFA for branch managers & HQ owners"
                description="Requires 2-step authenticator verification for privileged accounts"
                checked={hqPrefs.enforceManagerMfa}
                onChange={(e) => setHqPrefs((p) => ({ ...p, enforceManagerMfa: e.target.checked }))}
              />
              <Checkbox
                label="Strict per-tab login enforcement"
                description="Closing any browser tab clears auth tokens so new tabs always require credentials"
                checked={hqPrefs.strictPerTabLogin}
                onChange={(e) => setHqPrefs((p) => ({ ...p, strictPerTabLogin: e.target.checked }))}
              />
              <div className="flex justify-end pt-2">
                <Button variant="orange" icon={<Save className="h-4 w-4" />} onClick={() => saveHqPrefs('HQ security policy saved.')}>
                  Save governance policy
                </Button>
              </div>
            </div>
          </Card>

          <Card title="Compliance & Data Protection Status" action={<ShieldCheck className="h-4 w-4 text-emerald-500" />}>
            <ul className="space-y-3 text-sm text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
              <li className="flex items-start gap-2.5">
                <Badge tone="green">Enforced</Badge>
                <span>Multi-branch Recycle Bin preserves soft-deleted records with 1-click HQ restoration.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Badge tone="green">Enforced</Badge>
                <span>Postgres Row-Level Security isolates branch financial data &amp; prevents unauthorized hard deletes.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Badge tone="green">Enforced</Badge>
                <span>Same-origin thermal print headers allow secure receipt printing on all POS terminals.</span>
              </li>
            </ul>
          </Card>
        </div>
      )}

      {tab === 'standards' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card title="POS Fleet Billing & Printer Standards" action={<Printer className="h-4 w-4 text-brand-orange" />}>
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Select
                  label="Fleet thermal paper width"
                  value={hqPrefs.fleetPaperWidth}
                  onChange={(e) => setHqPrefs((p) => ({ ...p, fleetPaperWidth: e.target.value as '80mm' | '58mm' }))}
                >
                  <option value="80mm">80mm Standard POS</option>
                  <option value="58mm">58mm Compact Portable</option>
                </Select>
                <Select
                  label="SLSH rounding standard"
                  value={hqPrefs.slshRounding}
                  onChange={(e) =>
                    setHqPrefs((p) => ({ ...p, slshRounding: e.target.value as '100' | '500' | '1000' }))
                  }
                >
                  <option value="100">Nearest 100 SLSH</option>
                  <option value="500">Nearest 500 SLSH</option>
                  <option value="1000">Nearest 1,000 SLSH</option>
                </Select>
                <Input
                  label="Mobile money verification SLA (sec)"
                  type="number"
                  min={10}
                  max={600}
                  value={hqPrefs.mobileMoneySlaSec}
                  onChange={(e) => setHqPrefs((p) => ({ ...p, mobileMoneySlaSec: Number(e.target.value) || 60 }))}
                />
                <Input
                  label="Daily Z-Report consolidation time"
                  type="time"
                  value={hqPrefs.zReportSchedule}
                  onChange={(e) => setHqPrefs((p) => ({ ...p, zReportSchedule: e.target.value }))}
                />
              </div>
              <div className="flex justify-end pt-2">
                <Button variant="orange" icon={<Save className="h-4 w-4" />} onClick={() => saveHqPrefs('POS fleet standards saved.')}>
                  Save fleet standards
                </Button>
              </div>
            </div>
          </Card>

          <Card title="HQ Audio Alert & Chime Tester" action={<BellRing className="h-4 w-4 text-brand-orange" />}>
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03]">
                <div>
                  <p className="text-sm font-bold text-brand-navy [[data-sb-theme='obsidian']_&]:text-white">
                    HQ notification sounds
                  </p>
                  <p className="text-xs text-slate-500">
                    {muted ? 'HQ audio alerts are muted.' : 'Plays chimes on critical escalations and alerts.'}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant={muted ? 'orange' : 'secondary'}
                  icon={muted ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                  onClick={toggleMute}
                >
                  {muted ? 'Unmute' : 'Mute'}
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <Button variant="secondary" size="sm" onClick={() => testChime('alert', 'Audit Escalation')}>
                  Test Alert Chime
                </Button>
                <Button variant="secondary" size="sm" onClick={() => testChime('payment', 'Settlement')}>
                  Test Payment Chime
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}
      <ConfirmDialog
        open={confirm}
        title="Apply to branches?"
        message={`This changes ${Object.keys(chosen).join(', ').replace(/_/g, ' ')} in ${targets.length} branch${targets.length === 1 ? '' : 'es'}. Changes are recorded in each branch's audit log.`}
        confirmLabel="Apply"
        onConfirm={run}
        onClose={() => setConfirm(false)}
      />
    </div>
  );
}
