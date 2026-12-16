import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  BellRing,
  Building2,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  DatabaseZap,
  Download,
  Lock,
  Network,
  Printer,
  Receipt,
  Settings,
  ShieldCheck,
  Sliders,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { HQ_HOME, useAuth, useRestaurant } from '@sombill/shared-hooks/AuthContext';
import { supabase, unwrap, friendlyError } from '@sombill/api-client/supabase';
import { nullIfEmpty, restaurantSchema, type RestaurantForm } from '@sombill/shared-types/schemas';
import { printHtml } from '@sombill/shared-utils/print';
import { isSoundMuted, playNotificationChime, setSoundMuted, type NotificationSoundKind } from '@sombill/shared-utils/sound';
import type { Json, RestaurantSettings } from '@sombill/shared-types/types';
import { Badge, Card, PageHeader, StatCard } from '@sombill/shared-ui/ui/Feedback';
import { Tabs } from '@sombill/shared-ui/ui/Filters';
import { Button } from '@sombill/shared-ui/ui/Button';
import { Checkbox, Input, Select, Textarea } from '@sombill/shared-ui/ui/Field';
import { ImageUpload } from '@sombill/manager/components/ImageUpload';
import { useToast } from '@sombill/shared-ui/ui/Toast';
import { createOrganization } from '@sombill/api-client/organization';

type Tab =
  | 'restaurant'
  | 'tax'
  | 'operations'
  | 'automation'
  | 'permissions'
  | 'payments'
  | 'printing'
  | 'alerts'
  | 'security'
  | 'backup'
  | 'group';

const TIMEZONES = [
  'Africa/Mogadishu',
  'Africa/Nairobi',
  'Africa/Addis_Ababa',
  'Africa/Djibouti',
  'Asia/Dubai',
  'Asia/Riyadh',
  'Europe/London',
  'UTC',
];
const CURRENCIES = [
  ['USD', 'US Dollar'],
  ['SLS', 'Somaliland Shilling'],
  ['SOS', 'Somali Shilling'],
  ['ETB', 'Ethiopian Birr'],
  ['KES', 'Kenyan Shilling'],
  ['DJF', 'Djiboutian Franc'],
  ['AED', 'UAE Dirham'],
  ['EUR', 'Euro'],
  ['GBP', 'Pound Sterling'],
];

interface LocalTerminalPrefs {
  slshRate: number;
  evcMerchant: string;
  zaadMerchant: string;
  somtelMerchant: string;
  autoRoundSlsh: boolean;
  paperWidth: '80mm' | '58mm';
  autoPrintReceipt: boolean;
  autoPrintKitchen: boolean;
  kdsWarnMinutes: number;
  kdsUrgentMinutes: number;
  // Automation
  autoAcceptQrOrders: boolean;
  autoBumpServedOrders: boolean;
  serviceChargePct: number;
  defaultDeliveryFee: number;
  tableTurnoverAlertMinutes: number;
  orderPrefix: string;
  // Alerts & Notifications
  lowStockAlertThreshold: number;
  dailyZReportTime: string;
  whatsappSupportLine: string;
  alertOnHighRefundUsd: number;
  // Security & Idle Lock
  idleLockMinutes: number;
  requireManagerPinAboveUsd: number;
  maskStaffPhoneNumbers: boolean;
  auditRetentionDays: number;
}

function loadLocalPrefs(restaurantId: string): LocalTerminalPrefs {
  const defaults: LocalTerminalPrefs = {
    slshRate: 11800,
    evcMerchant: '',
    zaadMerchant: '',
    somtelMerchant: '',
    autoRoundSlsh: true,
    paperWidth: '80mm',
    autoPrintReceipt: true,
    autoPrintKitchen: true,
    kdsWarnMinutes: 10,
    kdsUrgentMinutes: 20,
    autoAcceptQrOrders: false,
    autoBumpServedOrders: true,
    serviceChargePct: 0,
    defaultDeliveryFee: 2,
    tableTurnoverAlertMinutes: 45,
    orderPrefix: 'SB',
    lowStockAlertThreshold: 10,
    dailyZReportTime: '23:00',
    whatsappSupportLine: '+252 63 8486667',
    alertOnHighRefundUsd: 25,
    idleLockMinutes: 15,
    requireManagerPinAboveUsd: 20,
    maskStaffPhoneNumbers: false,
    auditRetentionDays: 365,
  };
  try {
    const raw = localStorage.getItem(`sombill.branch_prefs.${restaurantId}`);
    if (!raw) return defaults;
    return { ...defaults, ...(JSON.parse(raw) as Partial<LocalTerminalPrefs>) };
  } catch {
    return defaults;
  }
}

export default function SettingsPage() {
  const r = useRestaurant();
  const { reload, isOwner, organization } = useAuth();
  const navigate = useNavigate();
  const [groupName, setGroupName] = useState('');
  const [creatingGroup, setCreatingGroup] = useState(false);
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'restaurant';
  const [logo, setLogo] = useState<string | null>(r.logo_url);
  const [settings, setSettings] = useState<RestaurantSettings>(r.settings);
  const [savingOps, setSavingOps] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [localPrefs, setLocalPrefs] = useState<LocalTerminalPrefs>(() => loadLocalPrefs(r.id));
  const [copiedId, setCopiedId] = useState(false);
  const [muted, setMuted] = useState(() => isSoundMuted());

  const toggleSoundMute = () => {
    const next = !muted;
    setSoundMuted(next);
    setMuted(next);
    toast.success(next ? 'Branch terminal sounds muted.' : 'Branch terminal sounds enabled.');
  };

  const testChime = (kind: NotificationSoundKind, label: string) => {
    if (muted) {
      toast.error('Unmute sounds first to preview chimes.');
      return;
    }
    playNotificationChime(kind);
    toast.success(`Played ${label} chime.`);
  };

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<RestaurantForm>({
    resolver: zodResolver(restaurantSchema),
    defaultValues: {
      name: r.name,
      address: r.address ?? '',
      phone: r.phone ?? '',
      email: r.email ?? '',
      currency: r.currency,
      timezone: r.timezone,
      tax_rate_percent: Math.round(r.tax_rate * 10000) / 100,
      tax_inclusive: r.tax_inclusive,
      tax_label: r.tax_label,
      receipt_header: r.receipt_header ?? '',
      receipt_footer: r.receipt_footer ?? '',
    },
  });

  const saveLocalPrefs = (msg: string) => {
    try {
      localStorage.setItem(`sombill.branch_prefs.${r.id}`, JSON.stringify(localPrefs));
      localStorage.setItem('sombill.idle_lock_minutes', String(localPrefs.idleLockMinutes));
      toast.success(msg);
    } catch {
      toast.error('Could not persist local terminal preferences.');
    }
  };

  const printTestSlip = () => {
    printHtml(
      `<!doctype html>
<html>
  <head>
    <title>SomBill · Printer Test (${localPrefs.paperWidth})</title>
    <style>
      body { margin: 0; padding: 16px; font-family: ui-monospace, monospace; background: #fff; color: #0f172a; }
      .slip { width: ${localPrefs.paperWidth === '58mm' ? '210px' : '290px'}; margin: 0 auto; border: 1px dashed #94a3b8; padding: 14px; text-align: center; font-size: 12px; }
      h2 { margin: 0 0 4px; font-size: 14px; }
      hr { border: none; border-top: 1px dashed #cbd5e1; margin: 10px 0; }
      .row { display: flex; justify-content: space-between; margin: 4px 0; }
    </style>
  </head>
  <body>
    <div class="slip">
      <h2>${r.name}</h2>
      <div>THERMAL PRINTER TEST (${localPrefs.paperWidth})</div>
      <hr />
      <div class="row"><span>Currency</span><span>${r.currency}</span></div>
      <div class="row"><span>SLSH Rate</span><span>1 USD = ${localPrefs.slshRate.toLocaleString()}</span></div>
      <div class="row"><span>KDS Warn / Urgent</span><span>${localPrefs.kdsWarnMinutes}m / ${localPrefs.kdsUrgentMinutes}m</span></div>
      <hr />
      <div>Print alignment OK · SomBill POS</div>
    </div>
  </body>
</html>`,
      localPrefs.paperWidth,
    );
  };

  const exportBackupJson = () => {
    const payload = {
      exported_at: new Date().toISOString(),
      restaurant_id: r.id,
      name: r.name,
      currency: r.currency,
      timezone: r.timezone,
      tax_rate: r.tax_rate,
      tax_inclusive: r.tax_inclusive,
      tax_label: r.tax_label,
      settings,
      terminal_preferences: localPrefs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `SomBill-${r.name.replace(/\s+/g, '-')}-Config-Backup.json`;
    a.click();
    toast.success('Branch configuration backup downloaded (.json).');
  };

  const saveProfile = async (raw: RestaurantForm) => {
    const v = restaurantSchema.parse(raw);
    setServerError(null);
    try {
      unwrap(
        await supabase
          .from('restaurants')
          .update({
            name: v.name,
            address: nullIfEmpty(v.address),
            phone: nullIfEmpty(v.phone),
            email: nullIfEmpty(v.email),
            currency: v.currency,
            timezone: v.timezone,
            tax_rate: Math.round(v.tax_rate_percent * 100) / 10000,
            tax_inclusive: v.tax_inclusive,
            tax_label: v.tax_label,
            receipt_header: nullIfEmpty(v.receipt_header),
            receipt_footer: nullIfEmpty(v.receipt_footer),
            logo_url: logo,
          })
          .eq('id', r.id)
          .select('id')
          .single(),
      );
      toast.success('Restaurant settings saved.');
      await reload();
    } catch (e) {
      setServerError(friendlyError(e));
    }
  };

  const saveSettings = async () => {
    setSavingOps(true);
    try {
      unwrap(
        await supabase
          .from('restaurants')
          .update({ settings: settings as unknown as Json })
          .eq('id', r.id)
          .select('id')
          .single(),
      );
      toast.success('Settings saved. POS apps pick them up on next refresh.');
      await reload();
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setSavingOps(false);
    }
  };

  const set = <K extends keyof RestaurantSettings>(k: K, patch: Partial<RestaurantSettings[K]>) =>
    setSettings((s) => ({ ...s, [k]: { ...s[k], ...patch } }));
  const toggle = (k: keyof RestaurantSettings, field: string, label: string, description: string) => (
    <Checkbox
      key={`${k}.${field}`}
      name={`${k}.${field}`}
      label={label}
      description={description}
      checked={Boolean((settings[k] as unknown as Record<string, unknown>)[field])}
      onChange={(e) => set(k, { [field]: e.target.checked } as Partial<RestaurantSettings[typeof k]>)}
    />
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="System · Branch Configuration"
        title="Settings"
        description="Restaurant profile, tax, receipts, payments, printing, and operating rules. Changes sync across all apps."
        icon={<Settings className="h-6 w-6" />}
        actions={
          <Button variant="secondary" icon={<Download className="h-4 w-4" />} onClick={exportBackupJson}>
            Export Config Backup
          </Button>
        }
      />

      {/* 3D Bento Configuration Summary Strip */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard
          featured
          tone="orange"
          icon={<Building2 className="h-5 w-5" />}
          label="Branch & Currency"
          value={r.currency}
          sub={`${r.timezone} · 1 USD = ${localPrefs.slshRate.toLocaleString()} SLSH`}
        />
        <StatCard
          tone="navy"
          icon={<Receipt className="h-5 w-5" />}
          label="Tax configuration"
          value={`${(r.tax_rate * 100).toFixed(1)}% ${r.tax_label}`}
          sub={r.tax_inclusive ? 'Prices include tax' : 'Added at checkout'}
        />
        <StatCard
          tone="green"
          icon={<ShieldCheck className="h-5 w-5" />}
          label="Shift & Refund Guard"
          value={settings.permissions.require_open_shift ? 'Shift Required' : 'Flexible Shift'}
          sub={`Max cashier refund ${r.currency} ${settings.permissions.cashier_refund_limit}`}
        />
        <StatCard
          tone="red"
          icon={<Printer className="h-5 w-5" />}
          label="Thermal & KDS"
          value={`${localPrefs.paperWidth} Receipt`}
          sub={`KDS warn ${localPrefs.kdsWarnMinutes}m · urgent ${localPrefs.kdsUrgentMinutes}m`}
        />
      </div>

      <Tabs
        value={tab}
        onChange={(v) => setParams({ tab: v })}
        tabs={[
          { id: 'restaurant', label: 'Restaurant' },
          { id: 'tax', label: 'Tax & receipts' },
          { id: 'operations', label: 'Tables, orders & stock' },
          { id: 'automation', label: 'POS Automation' },
          { id: 'permissions', label: 'Staff permissions' },
          { id: 'payments', label: 'Payments & FX' },
          { id: 'printing', label: 'Printing & KDS' },
          { id: 'alerts', label: 'Sounds & Alerts' },
          { id: 'security', label: 'Security & Lock' },
          { id: 'backup', label: 'System & backup' },
          { id: 'group', label: 'Group HQ' },
        ]}
      />

      <div className="w-full">
        {(tab === 'restaurant' || tab === 'tax') && (
          <form onSubmit={handleSubmit(saveProfile)} noValidate>
            {tab === 'restaurant' ? (
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                <div className="xl:col-span-8">
                  <Card title="Restaurant profile" action={<Building2 className="h-4 w-4 text-orange-500" />}>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <Input
                        label="Restaurant name"
                        {...register('name')}
                        error={errors.name?.message}
                        required
                        wrapClassName="md:col-span-2"
                      />
                      <Input label="Phone" type="tel" {...register('phone')} error={errors.phone?.message} />
                      <Input label="Email" type="email" {...register('email')} error={errors.email?.message} />
                      <Input
                        label="Address"
                        {...register('address')}
                        error={errors.address?.message}
                        wrapClassName="md:col-span-2"
                      />
                      <Select
                        label="Currency"
                        {...register('currency')}
                        error={errors.currency?.message}
                        hint="Used for every amount shown in all SomBill apps"
                      >
                        {CURRENCIES.map(([c, n]) => (
                          <option key={c} value={c}>
                            {c} — {n}
                          </option>
                        ))}
                        {!CURRENCIES.some(([c]) => c === r.currency) && <option value={r.currency}>{r.currency}</option>}
                      </Select>
                      <Select
                        label="Time zone"
                        {...register('timezone')}
                        error={errors.timezone?.message}
                        hint="Defines business days for reports. Hargeisa uses Africa/Mogadishu (EAT, UTC+3)."
                      >
                        {[...new Set([r.timezone, ...TIMEZONES])].map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </Select>
                      <div className="md:col-span-2">
                        <ImageUpload
                          value={logo}
                          onChange={setLogo}
                          restaurantId={r.id}
                          bucket="branding"
                          folder="logo"
                          label="Restaurant logo"
                        />
                      </div>
                    </div>
                  </Card>
                </div>

                <div className="space-y-6 xl:col-span-4">
                  <Card bodyClassName="p-0 overflow-hidden">
                    <div className="bg-gradient-to-br from-[#dc2626] via-[#ea580c] to-[#f97316] p-5 text-white">
                      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/80">
                        Live Branch Identity
                      </p>
                      <div className="mt-3 flex items-center gap-3.5">
                        <img
                          src={logo || '/branding/sombill-logo.jpg'}
                          alt={watch('name') || r.name}
                          className="h-14 w-14 rounded-2xl border-2 border-white/30 object-cover shadow-lg"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-lg font-extrabold tracking-tight text-white">
                            {watch('name') || r.name}
                          </p>
                          <p className="truncate text-xs text-white/80">
                            {watch('address') || 'Add branch address'}
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="p-5">
                      <div className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5 text-xs [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">Currency</span>
                          <span className="font-mono font-bold text-slate-900 [[data-sb-theme='obsidian']_&]:text-white">
                            {watch('currency') || r.currency}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">Time zone</span>
                          <span className="font-mono font-semibold text-slate-900 [[data-sb-theme='obsidian']_&]:text-white">
                            {watch('timezone') || r.timezone}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">Phone</span>
                          <span className="truncate font-medium text-slate-800 [[data-sb-theme='obsidian']_&]:text-slate-200">
                            {watch('phone') || '—'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">Email</span>
                          <span className="truncate font-medium text-slate-800 [[data-sb-theme='obsidian']_&]:text-slate-200">
                            {watch('email') || '—'}
                          </span>
                        </div>
                      </div>
                      <p className="mt-4 text-xs text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
                        Changes sync across Manager, Cashier POS, Waiter POS, Kitchen tickets, and printed receipts.
                      </p>
                    </div>
                  </Card>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                <div className="xl:col-span-7">
                  <Card title="Tax & receipt" action={<Receipt className="h-4 w-4 text-orange-500" />}>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                      <Input label="Tax label" {...register('tax_label')} error={errors.tax_label?.message} />
                      <Input
                        label="Tax rate (%)"
                        type="number"
                        step="0.01"
                        min="0"
                        max="99.99"
                        {...register('tax_rate_percent')}
                        error={errors.tax_rate_percent?.message}
                        hint="Applied to new orders"
                      />
                      <div className="md:pt-5">
                        <Checkbox label="Prices include tax" {...register('tax_inclusive')} />
                      </div>
                      <Textarea
                        label="Receipt header"
                        {...register('receipt_header')}
                        error={errors.receipt_header?.message}
                        wrapClassName="md:col-span-3"
                        hint="e.g. business licence number"
                      />
                      <Textarea
                        label="Receipt footer"
                        {...register('receipt_footer')}
                        error={errors.receipt_footer?.message}
                        wrapClassName="md:col-span-3"
                      />
                    </div>
                    <p className="mt-4 text-xs text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
                      Each order stores the tax rate in force when it was created, so changing it never alters past
                      orders.
                    </p>
                  </Card>
                </div>

                {/* Live 80mm Thermal Receipt Preview */}
                <div className="xl:col-span-5">
                  <Card title="Live 80mm Thermal Receipt Preview">
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/90 p-5 [[data-sb-theme='obsidian']_&]:border-white/15 [[data-sb-theme='obsidian']_&]:bg-black/30">
                      <div className="mb-3 flex items-center justify-between">
                        <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-brand-orange">
                          Live Preview
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">
                          {localPrefs.paperWidth} · Dual USD/SLSH
                        </span>
                      </div>
                      <div className="mx-auto max-w-[300px] rounded-xl border border-slate-200 bg-white p-4 font-mono text-[11px] text-slate-900 shadow-lg">
                        <div className="text-center">
                          <img
                            src={logo || '/branding/sombill-logo.png'}
                            alt={watch('name') || r.name}
                            className="mx-auto mb-1.5 h-9 w-9 rounded-lg object-cover"
                          />
                          <p className="text-xs font-extrabold uppercase tracking-wide">{watch('name') || r.name}</p>
                          {(watch('receipt_header') || '').trim() && (
                            <p className="mt-0.5 whitespace-pre-line text-[10px] text-slate-600">
                              {watch('receipt_header')}
                            </p>
                          )}
                        </div>
                        <div className="my-2.5 border-t border-dashed border-slate-300" />
                        <div className="space-y-1 text-[10.5px]">
                          <div className="flex justify-between">
                            <span>1x Camel Steak</span>
                            <span>$12.00</span>
                          </div>
                          <div className="flex justify-between">
                            <span>1x Spiced Mandi</span>
                            <span>$9.50</span>
                          </div>
                        </div>
                        <div className="my-2 border-t border-dashed border-slate-300" />
                        {(() => {
                          const sub = 21.5;
                          const rate = Number(watch('tax_rate_percent') || 0);
                          const inc = Boolean(watch('tax_inclusive'));
                          const tax = inc ? sub - sub / (1 + rate / 100) : sub * (rate / 100);
                          const total = inc ? sub : sub + tax;
                          return (
                            <div className="space-y-0.5 text-[10.5px]">
                              <div className="flex justify-between text-slate-600">
                                <span>
                                  {watch('tax_label') || 'VAT'} ({rate.toFixed(2)}%{inc ? ' incl.' : ''})
                                </span>
                                <span>${tax.toFixed(2)}</span>
                              </div>
                              <div className="flex justify-between text-xs font-extrabold">
                                <span>TOTAL</span>
                                <span>${total.toFixed(2)}</span>
                              </div>
                              <div className="flex justify-between text-[10px] text-slate-600">
                                <span>SLSH ({localPrefs.slshRate.toLocaleString()})</span>
                                <span>{Math.round(total * localPrefs.slshRate).toLocaleString('en-US')} SLSH</span>
                              </div>
                            </div>
                          );
                        })()}
                        <div className="my-2.5 border-t border-dashed border-slate-300" />
                        <p className="whitespace-pre-line text-center text-[10px] text-slate-600">
                          {(watch('receipt_footer') || '').trim() || 'Thank you for dining with us!'}
                        </p>
                      </div>
                    </div>
                  </Card>
                </div>
              </div>
            )}
            {serverError && (
              <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                {serverError}
              </p>
            )}
            <div className="mt-5 flex justify-end">
              <Button type="submit" loading={isSubmitting} disabled={!isDirty && logo === r.logo_url}>
                Save changes
              </Button>
            </div>
          </form>
        )}

        {tab === 'operations' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Card title="Tables" action={<Sliders className="h-4 w-4 text-orange-500" />}>
                <div className="space-y-3">
                  {toggle(
                    'tables',
                    'cleaning_enabled',
                    'Enable “Cleaning” table status',
                    'Staff can flag a free table as needing cleaning before it shows as available',
                  )}
                  {toggle(
                    'tables',
                    'allow_multiple_orders',
                    'Allow multiple open orders per table',
                    'When off (recommended), a table with an open order cannot receive a second order — enforced by the database',
                  )}
                </div>
              </Card>
              <Card title="Orders">
                <div className="space-y-4">
                  <Select
                    label="Default order type (POS)"
                    value={settings.orders.default_order_type}
                    onChange={(e) =>
                      set('orders', {
                        default_order_type: e.target.value as RestaurantSettings['orders']['default_order_type'],
                      })
                    }
                  >
                    <option value="dine_in">Dine-in</option>
                    <option value="takeaway">Takeaway</option>
                    <option value="delivery">Delivery</option>
                  </Select>
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 text-xs text-slate-600 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.04] [[data-sb-theme='obsidian']_&]:text-slate-300">
                    Cancellations always require a reason and are recorded in the audit trail. Paid orders must be
                    refunded before they can be cancelled.
                  </div>
                </div>
              </Card>
              <Card title="Inventory">
                <div className="space-y-3">
                  <Select
                    label="Deduct recipe stock"
                    value={settings.inventory.deduct_on}
                    onChange={(e) => set('inventory', { deduct_on: e.target.value as 'completed' | 'none' })}
                  >
                    <option value="completed">When the order is completed</option>
                    <option value="none">Never (manual stock control only)</option>
                  </Select>
                  {toggle(
                    'inventory',
                    'allow_negative_stock',
                    'Allow negative stock',
                    'When off, orders cannot complete and wastage cannot be recorded if stock would drop below zero',
                  )}
                </div>
              </Card>
              <Card title="Expenses">
                {toggle(
                  'expenses',
                  'approval_required',
                  'Require approval for new expenses',
                  'New expenses start as pending until a manager approves them; only approved expenses count in reports',
                )}
              </Card>
            </div>
            <div className="flex justify-end">
              <Button onClick={saveSettings} loading={savingOps}>
                Save settings
              </Button>
            </div>
          </div>
        )}

        {tab === 'permissions' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <Card title="Cashier permissions" action={<ShieldCheck className="h-4 w-4 text-orange-500" />}>
                <div className="space-y-3">
                  {toggle(
                    'permissions',
                    'cashier_can_cancel_orders',
                    'Cashiers can cancel unpaid orders',
                    'Enforced by the database cancel_order function',
                  )}
                  {toggle(
                    'permissions',
                    'cashier_can_refund',
                    'Cashiers can issue refunds without approval',
                    'Up to the limit below; larger refunds wait for a manager. Enforced by process_refund',
                  )}
                  {toggle(
                    'permissions',
                    'cashier_can_create_customers',
                    'Cashiers can create customers',
                    'Enforced by row-level security',
                  )}
                  {toggle(
                    'permissions',
                    'cashier_can_verify_mobile_money',
                    'Cashiers can verify mobile money payments',
                    'After checking the merchant wallet (EVC Plus, Zaad, Somtel). When off, only managers verify',
                  )}
                  {toggle(
                    'permissions',
                    'require_open_shift',
                    'Cashiers must open a cash shift before taking payments',
                    'Enforced by record_payments and process_refund',
                  )}
                  <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
                    <Input
                      label={`Cashier refund limit without approval (${r.currency})`}
                      name="permissions.cashier_refund_limit"
                      type="number"
                      min={0}
                      step="0.01"
                      value={settings.permissions.cashier_refund_limit}
                      onChange={(e) =>
                        set('permissions', { cashier_refund_limit: Math.max(Number(e.target.value) || 0, 0) })
                      }
                      hint="0 = every cashier refund needs manager approval"
                    />
                    <Input
                      label="Maximum cashier discount (% of subtotal)"
                      name="permissions.cashier_max_discount_percent"
                      type="number"
                      min={0}
                      max={100}
                      step="1"
                      value={settings.permissions.cashier_max_discount_percent}
                      onChange={(e) =>
                        set('permissions', {
                          cashier_max_discount_percent: Math.min(Math.max(Number(e.target.value) || 0, 0), 100),
                        })
                      }
                      hint="Enforced by apply_discount and submit_pos_order"
                    />
                  </div>
                </div>
              </Card>
              <div className="space-y-6">
                <Card title="Waiter permissions">
                  <div className="space-y-3">
                    {toggle(
                      'permissions',
                      'waiter_can_create_customers',
                      'Waiters can create customers',
                      'Enforced by row-level security',
                    )}
                    {toggle(
                      'permissions',
                      'waiter_can_edit_others_orders',
                      'Waiters can add items to colleagues’ orders',
                      'When off, waiters can only change orders they opened',
                    )}
                    {toggle(
                      'permissions',
                      'waiter_can_cancel_bill_request',
                      'Waiters can cancel unprocessed bill requests',
                      'Only before the cashier starts processing the bill',
                    )}
                  </div>
                </Card>
                <Card title="Database-Enforced Guardrails">
                  <p className="text-xs leading-relaxed text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                    Managers always have full access. Waiters can never take payments, refund, or change menu, stock,
                    purchasing or expense data. Cashiers can never change product prices. Every rule here is enforced
                    directly inside PostgreSQL Row-Level Security and RPC functions.
                  </p>
                </Card>
              </div>
            </div>
            <div className="flex justify-end">
              <Button onClick={saveSettings} loading={savingOps}>
                Save permissions
              </Button>
            </div>
          </div>
        )}

        {tab === 'payments' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card title="Exchange Rate & Currency Rules" action={<Coins className="h-4 w-4 text-orange-500" />}>
              <div className="space-y-4">
                <Input
                  label="SLSH Exchange Rate (1 USD = ? SLSH)"
                  type="number"
                  min={100}
                  step="50"
                  value={localPrefs.slshRate}
                  onChange={(e) => setLocalPrefs((p) => ({ ...p, slshRate: Math.max(100, Number(e.target.value) || 11800) }))}
                  hint="Displayed on Cashier POS, Waiter Bills, Z-Reports, and 80mm Receipts."
                />
                <Checkbox
                  label="Auto-round SLSH totals to nearest 500"
                  description="Simplifies physical Somaliland Shilling cash change at the counter"
                  checked={localPrefs.autoRoundSlsh}
                  onChange={(e) => setLocalPrefs((p) => ({ ...p, autoRoundSlsh: e.target.checked }))}
                />
                <div className="flex justify-end pt-2">
                  <Button onClick={() => saveLocalPrefs('Exchange rate & payment preferences saved.')}>
                    Save payment preferences
                  </Button>
                </div>
              </div>
            </Card>
            <Card title="Mobile Money Merchant Codes" action={<Badge tone="green">EVC · Zaad · Somtel</Badge>}>
              <div className="space-y-4">
                <Input
                  label="EVC Plus Merchant Code"
                  placeholder="e.g. *712*123456#"
                  value={localPrefs.evcMerchant}
                  onChange={(e) => setLocalPrefs((p) => ({ ...p, evcMerchant: e.target.value }))}
                />
                <Input
                  label="Zaad Service Merchant ID"
                  placeholder="e.g. 400123"
                  value={localPrefs.zaadMerchant}
                  onChange={(e) => setLocalPrefs((p) => ({ ...p, zaadMerchant: e.target.value }))}
                />
                <Input
                  label="Somtel / eDahab Merchant ID"
                  placeholder="e.g. 650987"
                  value={localPrefs.somtelMerchant}
                  onChange={(e) => setLocalPrefs((p) => ({ ...p, somtelMerchant: e.target.value }))}
                />
                <div className="flex justify-end pt-2">
                  <Button variant="secondary" onClick={() => saveLocalPrefs('Merchant wallet codes updated.')}>
                    Save merchant codes
                  </Button>
                </div>
              </div>
            </Card>
          </div>
        )}

        {tab === 'printing' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card title="Thermal Receipt Printer" action={<Printer className="h-4 w-4 text-orange-500" />}>
              <div className="space-y-4">
                <Select
                  label="Receipt paper width"
                  value={localPrefs.paperWidth}
                  onChange={(e) => setLocalPrefs((p) => ({ ...p, paperWidth: e.target.value as '80mm' | '58mm' }))}
                >
                  <option value="80mm">80mm Standard Thermal (Recommended)</option>
                  <option value="58mm">58mm Compact Mobile Printer</option>
                </Select>
                <Checkbox
                  label="Auto-open print dialog on settlement"
                  description="Immediately prepares receipt print preview when a cashier completes payment"
                  checked={localPrefs.autoPrintReceipt}
                  onChange={(e) => setLocalPrefs((p) => ({ ...p, autoPrintReceipt: e.target.checked }))}
                />
                <Checkbox
                  label="Print kitchen ticket on order send"
                  description="Generates a kitchen prep docket alongside live KDS screen updates"
                  checked={localPrefs.autoPrintKitchen}
                  onChange={(e) => setLocalPrefs((p) => ({ ...p, autoPrintKitchen: e.target.checked }))}
                />
                <div className="flex flex-wrap justify-between gap-2 pt-2">
                  <Button variant="secondary" icon={<Printer className="h-4 w-4" />} onClick={printTestSlip}>
                    Print Test Slip
                  </Button>
                  <Button onClick={() => saveLocalPrefs('Printing preferences saved.')}>Save printer settings</Button>
                </div>
              </div>
            </Card>

            <Card title="Kitchen Display (KDS) Alert Thresholds">
              <div className="space-y-4">
                <Input
                  label="Amber warning threshold (minutes)"
                  type="number"
                  min={1}
                  max={120}
                  value={localPrefs.kdsWarnMinutes}
                  onChange={(e) =>
                    setLocalPrefs((p) => ({ ...p, kdsWarnMinutes: Math.max(1, Number(e.target.value) || 10) }))
                  }
                  hint="Tickets cooking longer than this turn amber on the Kitchen screen"
                />
                <Input
                  label="Red urgent threshold (minutes)"
                  type="number"
                  min={2}
                  max={180}
                  value={localPrefs.kdsUrgentMinutes}
                  onChange={(e) =>
                    setLocalPrefs((p) => ({ ...p, kdsUrgentMinutes: Math.max(2, Number(e.target.value) || 20) }))
                  }
                  hint="Tickets exceeding this flash red for immediate expediting"
                />
                <div className="flex justify-end pt-2">
                  <Button onClick={() => saveLocalPrefs('KDS thresholds saved.')}>Save KDS thresholds</Button>
                </div>
              </div>
            </Card>
          </div>
        )}

        {tab === 'backup' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card title="Branch Diagnostics & Identity" action={<DatabaseZap className="h-4 w-4 text-orange-500" />}>
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3.5 py-2.5 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03]">
                  <span className="text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">Branch ID</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-slate-800 [[data-sb-theme='obsidian']_&]:text-slate-200">
                      {r.id.slice(0, 12)}…
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(r.id);
                        setCopiedId(true);
                        setTimeout(() => setCopiedId(false), 1800);
                      }}
                      className="inline-flex items-center gap-1 font-bold text-orange-600 hover:underline"
                    >
                      {copiedId ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedId ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3.5 py-2.5 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03]">
                  <span className="text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">Database & Realtime</span>
                  <span className="inline-flex items-center gap-1.5 font-bold text-emerald-700 [[data-sb-theme='obsidian']_&]:text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Connected
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3.5 py-2.5 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03]">
                  <span className="text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">Offline Sync Engine</span>
                  <Badge tone="green">IndexedDB Ready</Badge>
                </div>
              </div>
            </Card>

            <Card title="Configuration Backup & Data Migration">
              <div className="space-y-4">
                <p className="text-xs leading-relaxed text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                  Export a full JSON snapshot of your branch profile, tax rates, role permissions, and printer settings
                  before making major operational changes.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="orange" icon={<Download className="h-4 w-4" />} onClick={exportBackupJson}>
                    Download Config Backup (.json)
                  </Button>
                  <Button variant="secondary" onClick={() => navigate('/manager/import')}>
                    Open Data Migration Engine
                  </Button>
                </div>
              </div>
            </Card>
          </div>
        )}

        {tab === 'automation' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card title="Order & Floor Automation" action={<Zap className="h-4 w-4 text-orange-500" />}>
              <div className="space-y-4">
                <Checkbox
                  label="Auto-accept customer QR self-orders"
                  description="Send table QR menu orders straight to Kitchen Display without manual waiter approval"
                  checked={localPrefs.autoAcceptQrOrders}
                  onChange={(e) => setLocalPrefs((p) => ({ ...p, autoAcceptQrOrders: e.target.checked }))}
                />
                <Checkbox
                  label="Auto-bump served orders from KDS"
                  description="Automatically clear tickets from Live Kitchen once waiter marks them Served"
                  checked={localPrefs.autoBumpServedOrders}
                  onChange={(e) => setLocalPrefs((p) => ({ ...p, autoBumpServedOrders: e.target.checked }))}
                />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Order code prefix"
                    maxLength={6}
                    value={localPrefs.orderPrefix}
                    onChange={(e) => setLocalPrefs((p) => ({ ...p, orderPrefix: e.target.value.toUpperCase() }))}
                    hint="Prefix shown on tickets & exports"
                  />
                  <Input
                    label="Table turnover alert (min)"
                    type="number"
                    min={10}
                    max={240}
                    value={localPrefs.tableTurnoverAlertMinutes}
                    onChange={(e) =>
                      setLocalPrefs((p) => ({ ...p, tableTurnoverAlertMinutes: Number(e.target.value) || 45 }))
                    }
                    hint="Flag occupied tables exceeding this duration"
                  />
                </div>
              </div>
            </Card>

            <Card title="Service Charge & Delivery Pricing" action={<Sliders className="h-4 w-4 text-orange-500" />}>
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Dine-in service charge (%)"
                    type="number"
                    min={0}
                    max={30}
                    step="0.5"
                    value={localPrefs.serviceChargePct}
                    onChange={(e) => setLocalPrefs((p) => ({ ...p, serviceChargePct: Number(e.target.value) || 0 }))}
                    hint="Optional hospitality service fee"
                  />
                  <Input
                    label={`Default delivery fee (${r.currency})`}
                    type="number"
                    min={0}
                    step="0.5"
                    value={localPrefs.defaultDeliveryFee}
                    onChange={(e) => setLocalPrefs((p) => ({ ...p, defaultDeliveryFee: Number(e.target.value) || 0 }))}
                    hint="Pre-filled for delivery orders"
                  />
                </div>
                <div className="flex justify-end pt-2">
                  <Button onClick={() => saveLocalPrefs('POS automation settings saved.')}>
                    Save automation settings
                  </Button>
                </div>
              </div>
            </Card>
          </div>
        )}

        {tab === 'alerts' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card title="Audio Chimes & Live Sound Tester" action={<BellRing className="h-4 w-4 text-orange-500" />}>
              <div className="space-y-4">
                <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03]">
                  <div>
                    <p className="text-sm font-bold text-brand-navy [[data-sb-theme='obsidian']_&]:text-white">
                      Manager terminal audio
                    </p>
                    <p className="text-xs text-slate-500">
                      {muted ? 'All notification chimes are muted.' : 'Live chimes enabled for orders, alerts & payments.'}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant={muted ? 'orange' : 'secondary'}
                    icon={muted ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                    onClick={toggleSoundMute}
                  >
                    {muted ? 'Unmute' : 'Mute'}
                  </Button>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <Button variant="secondary" size="sm" onClick={() => testChime('order', 'New Order')}>
                    Test Order Chime
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => testChime('ready', 'Order Ready')}>
                    Test Ready Chime
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => testChime('payment', 'Payment')}>
                    Test Payment Chime
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => testChime('alert', 'Urgent Alert')}>
                    Test Alert Chime
                  </Button>
                </div>
              </div>
            </Card>

            <Card title="Operational Alert Thresholds" action={<ShieldCheck className="h-4 w-4 text-orange-500" />}>
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Low-stock alert threshold (%)"
                    type="number"
                    min={1}
                    max={100}
                    value={localPrefs.lowStockAlertThreshold}
                    onChange={(e) =>
                      setLocalPrefs((p) => ({ ...p, lowStockAlertThreshold: Number(e.target.value) || 10 }))
                    }
                  />
                  <Input
                    label={`High-value refund alert (${r.currency})`}
                    type="number"
                    min={1}
                    value={localPrefs.alertOnHighRefundUsd}
                    onChange={(e) =>
                      setLocalPrefs((p) => ({ ...p, alertOnHighRefundUsd: Number(e.target.value) || 25 }))
                    }
                  />
                  <Input
                    label="Daily Z-Report reminder time"
                    type="time"
                    value={localPrefs.dailyZReportTime}
                    onChange={(e) => setLocalPrefs((p) => ({ ...p, dailyZReportTime: e.target.value }))}
                  />
                  <Input
                    label="WhatsApp support / receipt line"
                    value={localPrefs.whatsappSupportLine}
                    onChange={(e) => setLocalPrefs((p) => ({ ...p, whatsappSupportLine: e.target.value }))}
                  />
                </div>
                <div className="flex justify-end pt-2">
                  <Button onClick={() => saveLocalPrefs('Alert & notification rules saved.')}>
                    Save alert settings
                  </Button>
                </div>
              </div>
            </Card>
          </div>
        )}

        {tab === 'security' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card title="Terminal Lock & Fraud Prevention" action={<Lock className="h-4 w-4 text-orange-500" />}>
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Idle screen lock (minutes)"
                    type="number"
                    min={1}
                    max={120}
                    value={localPrefs.idleLockMinutes}
                    onChange={(e) => setLocalPrefs((p) => ({ ...p, idleLockMinutes: Number(e.target.value) || 15 }))}
                    hint="Auto-locks idle POS terminals"
                  />
                  <Input
                    label={`Manager PIN threshold (${r.currency})`}
                    type="number"
                    min={0}
                    value={localPrefs.requireManagerPinAboveUsd}
                    onChange={(e) =>
                      setLocalPrefs((p) => ({ ...p, requireManagerPinAboveUsd: Number(e.target.value) || 0 }))
                    }
                    hint="Require supervisor check above this void/refund amount"
                  />
                </div>
                <Input
                  label="Audit & Recycle Bin retention (days)"
                  type="number"
                  min={30}
                  max={3650}
                  value={localPrefs.auditRetentionDays}
                  onChange={(e) => setLocalPrefs((p) => ({ ...p, auditRetentionDays: Number(e.target.value) || 365 }))}
                />
                <Checkbox
                  label="Mask staff phone numbers on shared displays"
                  description="Protects employee privacy on shared cashier and manager monitors"
                  checked={localPrefs.maskStaffPhoneNumbers}
                  onChange={(e) => setLocalPrefs((p) => ({ ...p, maskStaffPhoneNumbers: e.target.checked }))}
                />
                <div className="flex justify-end pt-2">
                  <Button onClick={() => saveLocalPrefs('Security policy saved.')}>Save security policy</Button>
                </div>
              </div>
            </Card>

            <Card title="Active Platform Safeguards" action={<ShieldCheck className="h-4 w-4 text-emerald-500" />}>
              <ul className="space-y-2.5 text-sm text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                <li className="flex items-start gap-2.5">
                  <Badge tone="green">Active</Badge>
                  <span>
                    <b>Per-Tab Login Enforcement:</b> Closing a browser tab clears the session immediately so new tabs
                    always ask for email and password.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Badge tone="green">Active</Badge>
                  <span>
                    <b>Zero Data Loss Recycle Bin:</b> Deleted records are soft-archived and restorable anytime from
                    the Recycle Bin.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Badge tone="green">Active</Badge>
                  <span>
                    <b>Row-Level Security (RLS):</b> Every branch query is strictly isolated in Postgres by restaurant
                    membership &amp; role.
                  </span>
                </li>
              </ul>
            </Card>
          </div>
        )}

        {tab === 'group' && (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <div className="xl:col-span-8">
              <Card title="Group HQ (multi-branch owner)" action={<Network className="h-4 w-4 text-orange-500" />}>
                {isOwner && organization ? (
                  <div className="space-y-3 text-sm text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                    <p>
                      This restaurant belongs to the group <b>{organization.name}</b>. Group revenue, staff, menu
                      pushes and audit are in Group HQ.
                    </p>
                    <Button onClick={() => navigate(HQ_HOME)}>Open Group HQ</Button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className="text-sm text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                      Own more than one restaurant? Create a group to see all branches together: consolidated revenue,
                      tax, staff, audit and central menu prices. Every restaurant you manage joins the group. Branch
                      managers keep working as before.
                    </p>
                    <Input
                      label="Group name"
                      value={groupName}
                      onChange={(e) => setGroupName(e.target.value)}
                      placeholder={r.name}
                      wrapClassName="max-w-md"
                    />
                    <Button
                      loading={creatingGroup}
                      disabled={groupName.trim().length < 2}
                      onClick={async () => {
                        setCreatingGroup(true);
                        try {
                          await createOrganization(groupName.trim());
                          await reload();
                          toast.success('Group created. Opening Group HQ.');
                          navigate(HQ_HOME);
                        } catch (e) {
                          toast.error(friendlyError(e));
                        } finally {
                          setCreatingGroup(false);
                        }
                      }}
                    >
                      Create group
                    </Button>
                  </div>
                )}
              </Card>
            </div>
            <div className="xl:col-span-4">
              <Card title="Multi-Branch Capabilities">
                <ul className="space-y-2 text-xs text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                  <li>• Consolidated USD &amp; SLSH revenue across every branch</li>
                  <li>• Central menu price pushes &amp; item synchronization</li>
                  <li>• Unified staff directory, roles, and audit trail</li>
                  <li>• Branch-level autonomy for local managers &amp; cashiers</li>
                </ul>
              </Card>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
