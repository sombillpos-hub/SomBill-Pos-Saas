import { useMemo, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Flame,
  LayoutGrid,
  Monitor,
  Moon,
  Printer,
  RotateCcw,
  Save,
  Settings,
  ShieldCheck,
  Sliders,
  Sun,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { useAuth, useRestaurant } from '@sombill/shared-hooks/AuthContext';
import { useSbTheme } from '@sombill/shared-hooks/useSbTheme';
import { isSoundMuted, playNotificationChime, setSoundMuted, type NotificationSoundKind } from '@sombill/shared-utils/sound';
import { printHtml } from '@sombill/shared-utils/print';
import { cn } from '@sombill/shared-utils/cn';
import { Badge, Card, PageHeader, StatCard } from '../ui/Feedback';
import { Tabs } from '../ui/Filters';
import { Button } from '../ui/Button';
import { Checkbox, Input, Select } from '../ui/Field';
import { useToast } from '../ui/Toast';

export type PosSettingsRole = 'cashier' | 'waiter' | 'kitchen';

interface CashierPrefs {
  paperWidth: '80mm' | '58mm';
  autoPrintReceipt: boolean;
  printDuplicateCopy: boolean;
  showSlshEquivalent: boolean;
  defaultPaymentMethod: 'cash' | 'zaad' | 'edahab' | 'card';
  quickTenderAmounts: string;
  autoOpenCashDrawer: boolean;
  roundSlshTo: '100' | '500' | '1000';
  varianceWarnUsd: number;
  barcodeFocusMode: boolean;
  compactPosGrid: boolean;
  confirmBeforePayment: boolean;
  idleLockMinutes: number;
}

interface WaiterPrefs {
  defaultOrderType: 'dine_in' | 'takeaway';
  autoPreviewFoodTicket: boolean;
  oneTapQuickAdd: boolean;
  showMenuImages: boolean;
  largeTouchTargets: boolean;
  floorRefreshSeconds: number;
  tableWaitAlertMinutes: number;
  myTablesOnlyDefault: boolean;
  confirmBillRequest: boolean;
  vibrateOnReady: boolean;
  idleLockMinutes: number;
}

interface KitchenPrefs {
  warnMinutes: number;
  urgentMinutes: number;
  boardColumns: '2' | '3' | '4';
  ticketDensity: 'compact' | 'standard' | 'tv';
  defaultStation: 'all' | 'kitchen' | 'grill' | 'bar' | 'bakery';
  highlightAllergies: boolean;
  autoHideCompletedMinutes: number;
  repeatUrgentChimeMinutes: number;
  flashRushBorder: boolean;
  autoPrintNewTicket: boolean;
  paperWidth: '80mm' | '58mm';
}

const DEFAULT_CASHIER: CashierPrefs = {
  paperWidth: '80mm',
  autoPrintReceipt: true,
  printDuplicateCopy: false,
  showSlshEquivalent: true,
  defaultPaymentMethod: 'cash',
  quickTenderAmounts: '5, 10, 20, 50, 100',
  autoOpenCashDrawer: true,
  roundSlshTo: '500',
  varianceWarnUsd: 5,
  barcodeFocusMode: false,
  compactPosGrid: false,
  confirmBeforePayment: false,
  idleLockMinutes: 15,
};

const DEFAULT_WAITER: WaiterPrefs = {
  defaultOrderType: 'dine_in',
  autoPreviewFoodTicket: true,
  oneTapQuickAdd: true,
  showMenuImages: true,
  largeTouchTargets: true,
  floorRefreshSeconds: 15,
  tableWaitAlertMinutes: 25,
  myTablesOnlyDefault: false,
  confirmBillRequest: true,
  vibrateOnReady: true,
  idleLockMinutes: 15,
};

const DEFAULT_KITCHEN: KitchenPrefs = {
  warnMinutes: 10,
  urgentMinutes: 20,
  boardColumns: '3',
  ticketDensity: 'standard',
  defaultStation: 'all',
  highlightAllergies: true,
  autoHideCompletedMinutes: 5,
  repeatUrgentChimeMinutes: 3,
  flashRushBorder: true,
  autoPrintNewTicket: false,
  paperWidth: '80mm',
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...(JSON.parse(raw) as Partial<T>) };
  } catch {
    return fallback;
  }
}

export default function PosTerminalSettingsPage({ role }: { role: PosSettingsRole }) {
  const r = useRestaurant();
  const { profile } = useAuth();
  const { mode: theme, toggle: toggleTheme } = useSbTheme();
  const toast = useToast();

  const storageKey = `sombill.${role}_settings.${r.id}`;
  const [cashier, setCashier] = useState<CashierPrefs>(() => loadJson(storageKey, DEFAULT_CASHIER));
  const [waiter, setWaiter] = useState<WaiterPrefs>(() => loadJson(storageKey, DEFAULT_WAITER));
  const [kitchen, setKitchen] = useState<KitchenPrefs>(() => loadJson(storageKey, DEFAULT_KITCHEN));
  const [muted, setMuted] = useState(() => isSoundMuted());
  const [tab, setTab] = useState<string>('operations');

  const meta = useMemo(() => {
    if (role === 'cashier') {
      return {
        eyebrow: 'Cashier POS · Terminal Control',
        title: 'Cashier Settings',
        description:
          'Configure thermal receipt printing, cash drawer behavior, mobile money checkout speed, audio alerts, and terminal security.',
        tabs: [
          { id: 'operations', label: 'Checkout & Drawer' },
          { id: 'printing', label: 'Printer & Receipts' },
          { id: 'alerts', label: 'Sounds & Display' },
          { id: 'security', label: 'Security & Backup' },
        ],
      };
    }
    if (role === 'waiter') {
      return {
        eyebrow: 'Waiter POS · Handheld & Floor Control',
        title: 'Waiter Settings',
        description:
          'Tune floor plan refresh, 1-tap ordering speed, low-data menu display, food-items ticket printing, and ready-order chimes.',
        tabs: [
          { id: 'operations', label: 'Ordering & Floor' },
          { id: 'printing', label: 'Items Ticket & Print' },
          { id: 'alerts', label: 'Sounds & Display' },
          { id: 'security', label: 'Security & Backup' },
        ],
      };
    }
    return {
      eyebrow: 'Kitchen Display · KDS Station Control',
      title: 'Kitchen Settings',
      description:
        'Configure SLA warning & urgent timers, KDS board columns, station routing, rush-order chimes, and kitchen ticket printing.',
      tabs: [
        { id: 'operations', label: 'SLA & KDS Board' },
        { id: 'printing', label: 'Kitchen Printer' },
        { id: 'alerts', label: 'Chimes & Display' },
        { id: 'security', label: 'Station Backup' },
      ],
    };
  }, [role]);

  const save = (msg = 'Settings saved for this terminal.') => {
    try {
      const payload = role === 'cashier' ? cashier : role === 'waiter' ? waiter : kitchen;
      localStorage.setItem(storageKey, JSON.stringify(payload));
      if (role === 'cashier') {
        localStorage.setItem('sombill.idle_lock_minutes', String(cashier.idleLockMinutes));
      } else if (role === 'waiter') {
        localStorage.setItem('sombill.idle_lock_minutes', String(waiter.idleLockMinutes));
      }
      toast.success(msg);
    } catch {
      toast.error('Could not save settings in this browser.');
    }
  };

  const resetDefaults = () => {
    if (role === 'cashier') setCashier(DEFAULT_CASHIER);
    else if (role === 'waiter') setWaiter(DEFAULT_WAITER);
    else setKitchen(DEFAULT_KITCHEN);
    try {
      localStorage.removeItem(storageKey);
    } catch {
      /* ignore */
    }
    toast.success('Reset to recommended defaults.');
  };

  const exportConfig = () => {
    const payload = {
      exported_at: new Date().toISOString(),
      role,
      restaurant_id: r.id,
      restaurant_name: r.name,
      staff: profile?.full_name ?? role,
      theme,
      sound_muted: muted,
      settings: role === 'cashier' ? cashier : role === 'waiter' ? waiter : kitchen,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sombill_${role}_settings_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Terminal settings JSON exported.');
  };

  const toggleMute = () => {
    const next = !muted;
    setSoundMuted(next);
    setMuted(next);
    toast.success(next ? 'Terminal sounds muted.' : 'Terminal sounds enabled.');
  };

  const testChime = (kind: NotificationSoundKind, label: string) => {
    if (muted) {
      toast.error('Unmute sounds first to test chimes.');
      return;
    }
    playNotificationChime(kind);
    toast.success(`Played ${label} chime.`);
  };

  const testPrint = () => {
    const width = role === 'cashier' ? cashier.paperWidth : role === 'kitchen' ? kitchen.paperWidth : '80mm';
    const px = width === '58mm' ? '210px' : '290px';
    printHtml(
      `<!doctype html>
<html>
  <head>
    <title>SomBill · ${role.toUpperCase()} Test Print</title>
    <style>
      body { margin: 0; padding: 14px; font-family: ui-monospace, monospace; background: #fff; color: #0f172a; }
      .slip { width: ${px}; margin: 0 auto; border: 1px dashed #94a3b8; padding: 12px; font-size: 12px; text-align: center; }
      h2 { margin: 0 0 4px; font-size: 14px; }
      hr { border: none; border-top: 1px dashed #cbd5e1; margin: 8px 0; }
      .row { display: flex; justify-content: space-between; margin: 3px 0; }
    </style>
  </head>
  <body>
    <div class="slip">
      <h2>${r.name}</h2>
      <div>${role.toUpperCase()} TERMINAL TEST (${width})</div>
      <hr />
      <div class="row"><span>Operator</span><span>${profile?.full_name || role}</span></div>
      <div class="row"><span>Currency</span><span>${r.currency}</span></div>
      <div class="row"><span>Time</span><span>${new Date().toLocaleTimeString()}</span></div>
      <hr />
      <div>SomBill POS · Alignment OK</div>
    </div>
  </body>
</html>`,
      width,
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={meta.eyebrow}
        title={meta.title}
        description={meta.description}
        icon={<Settings className="h-6 w-6" />}
        actions={
          <>
            <Button variant="secondary" size="sm" icon={<RotateCcw className="h-4 w-4" />} onClick={resetDefaults}>
              Reset
            </Button>
            <Button variant="orange" size="sm" icon={<Save className="h-4 w-4" />} onClick={() => save()}>
              Save settings
            </Button>
          </>
        }
      />

      {/* Top Live Status Cards */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard
          label="Active Theme"
          value={theme === 'dark' ? 'Obsidian Dark' : 'Warm Light'}
          sub="Click Display tab to switch"
          icon={theme === 'dark' ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
          tone="navy"
        />
        <StatCard
          label="Audio Alerts"
          value={muted ? 'Muted' : 'Active'}
          sub={muted ? 'Chimes silenced' : 'Live chimes enabled'}
          icon={muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
          tone={muted ? 'red' : 'green'}
        />
        {role === 'cashier' && (
          <>
            <StatCard
              label="Receipt Paper"
              value={cashier.paperWidth}
              sub={cashier.autoPrintReceipt ? 'Auto-print on pay' : 'Manual print'}
              icon={<Printer className="h-5 w-5" />}
              tone="orange"
            />
            <StatCard
              label="Default Tender"
              value={cashier.defaultPaymentMethod.toUpperCase()}
              sub={`Drawer warn: $${cashier.varianceWarnUsd}`}
              icon={<CreditCard className="h-5 w-5" />}
              tone="navy"
            />
          </>
        )}
        {role === 'waiter' && (
          <>
            <StatCard
              label="Default Order"
              value={waiter.defaultOrderType === 'dine_in' ? 'Dine-in' : 'Takeaway'}
              sub={waiter.oneTapQuickAdd ? '1-tap fast add' : 'Notes modal'}
              icon={<UtensilsCrossed className="h-5 w-5" />}
              tone="orange"
            />
            <StatCard
              label="Floor Refresh"
              value={`${waiter.floorRefreshSeconds}s`}
              sub={`Wait alert > ${waiter.tableWaitAlertMinutes}m`}
              icon={<LayoutGrid className="h-5 w-5" />}
              tone="navy"
            />
          </>
        )}
        {role === 'kitchen' && (
          <>
            <StatCard
              label="SLA Thresholds"
              value={`${kitchen.warnMinutes}m / ${kitchen.urgentMinutes}m`}
              sub="Warn / Urgent late alert"
              icon={<Flame className="h-5 w-5" />}
              tone="orange"
            />
            <StatCard
              label="KDS Layout"
              value={`${kitchen.boardColumns} Columns`}
              sub={`Station: ${kitchen.defaultStation.toUpperCase()}`}
              icon={<Monitor className="h-5 w-5" />}
              tone="navy"
            />
          </>
        )}
      </div>

      <Tabs value={tab} onChange={setTab} tabs={meta.tabs} />

      {/* TAB 1: ROLE-SPECIFIC OPERATIONS */}
      {tab === 'operations' && role === 'cashier' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card title="Checkout & Payment Speed" action={<Zap className="h-4 w-4 text-brand-orange" />}>
            <div className="space-y-4">
              <Select
                label="Default payment method"
                value={cashier.defaultPaymentMethod}
                onChange={(e) =>
                  setCashier((p) => ({
                    ...p,
                    defaultPaymentMethod: e.target.value as CashierPrefs['defaultPaymentMethod'],
                  }))
                }
              >
                <option value="cash">Cash (USD / SLSH)</option>
                <option value="zaad">ZAAD Mobile Money</option>
                <option value="edahab">eDahab Mobile Money</option>
                <option value="card">Card / POS Terminal</option>
              </Select>
              <Input
                label="Quick cash tender buttons (comma separated)"
                value={cashier.quickTenderAmounts}
                onChange={(e) => setCashier((p) => ({ ...p, quickTenderAmounts: e.target.value }))}
                hint="Shown as 1-tap bills during checkout (e.g. 5, 10, 20, 50, 100)"
              />
              <Select
                label="SLSH rounding precision"
                value={cashier.roundSlshTo}
                onChange={(e) =>
                  setCashier((p) => ({ ...p, roundSlshTo: e.target.value as CashierPrefs['roundSlshTo'] }))
                }
              >
                <option value="100">Nearest 100 SLSH</option>
                <option value="500">Nearest 500 SLSH (Recommended)</option>
                <option value="1000">Nearest 1,000 SLSH</option>
              </Select>
              <Checkbox
                label="Barcode / SKU rapid focus mode"
                description="Keep search input focused automatically after adding an item"
                checked={cashier.barcodeFocusMode}
                onChange={(e) => setCashier((p) => ({ ...p, barcodeFocusMode: e.target.checked }))}
              />
              <Checkbox
                label="Compact high-density POS menu grid"
                description="Fit more items per screen on 13-inch and tablet registers"
                checked={cashier.compactPosGrid}
                onChange={(e) => setCashier((p) => ({ ...p, compactPosGrid: e.target.checked }))}
              />
            </div>
          </Card>

          <Card title="Cash Drawer & Shift Safeguards" action={<ShieldCheck className="h-4 w-4 text-emerald-500" />}>
            <div className="space-y-4">
              <Input
                label="Cash drawer variance warning threshold ($)"
                type="number"
                min={0}
                step={1}
                value={cashier.varianceWarnUsd}
                onChange={(e) => setCashier((p) => ({ ...p, varianceWarnUsd: Number(e.target.value) || 0 }))}
                hint="Highlights shift close variance in red when difference exceeds this amount"
              />
              <Checkbox
                label="Auto-trigger cash drawer kick pulse"
                description="Send drawer-open signal on cash payments when thermal printer is connected"
                checked={cashier.autoOpenCashDrawer}
                onChange={(e) => setCashier((p) => ({ ...p, autoOpenCashDrawer: e.target.checked }))}
              />
              <Checkbox
                label="Require confirmation before recording payment"
                description="Adds an extra confirmation prompt to prevent accidental double tenders"
                checked={cashier.confirmBeforePayment}
                onChange={(e) => setCashier((p) => ({ ...p, confirmBeforePayment: e.target.checked }))}
              />
              <div className="flex justify-end pt-2">
                <Button variant="orange" icon={<Save className="h-4 w-4" />} onClick={() => save('Checkout settings saved.')}>
                  Save checkout settings
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {tab === 'operations' && role === 'waiter' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card title="Order Taking & Menu Speed" action={<UtensilsCrossed className="h-4 w-4 text-brand-orange" />}>
            <div className="space-y-4">
              <Select
                label="Default order type"
                value={waiter.defaultOrderType}
                onChange={(e) =>
                  setWaiter((p) => ({ ...p, defaultOrderType: e.target.value as WaiterPrefs['defaultOrderType'] }))
                }
              >
                <option value="dine_in">Dine-in (Table Service)</option>
                <option value="takeaway">Takeaway / Pickup</option>
              </Select>
              <Checkbox
                label="1-tap quick add to cart"
                description="Tap a dish once to increment quantity immediately without opening a modal"
                checked={waiter.oneTapQuickAdd}
                onChange={(e) => setWaiter((p) => ({ ...p, oneTapQuickAdd: e.target.checked }))}
              />
              <Checkbox
                label="Show dish photos in menu grid"
                description="Disable on slow 3G/2G Wi-Fi to make menu scrolling instantaneous"
                checked={waiter.showMenuImages}
                onChange={(e) => setWaiter((p) => ({ ...p, showMenuImages: e.target.checked }))}
              />
              <Checkbox
                label="Large handheld touch buttons"
                description="Increase button height for one-handed phone & tablet use on the floor"
                checked={waiter.largeTouchTargets}
                onChange={(e) => setWaiter((p) => ({ ...p, largeTouchTargets: e.target.checked }))}
              />
            </div>
          </Card>

          <Card title="Floor Plan & Table Service" action={<LayoutGrid className="h-4 w-4 text-brand-orange" />}>
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Floor refresh interval (sec)"
                  type="number"
                  min={5}
                  max={120}
                  value={waiter.floorRefreshSeconds}
                  onChange={(e) => setWaiter((p) => ({ ...p, floorRefreshSeconds: Number(e.target.value) || 15 }))}
                />
                <Input
                  label="Long-wait table alert (min)"
                  type="number"
                  min={5}
                  max={180}
                  value={waiter.tableWaitAlertMinutes}
                  onChange={(e) => setWaiter((p) => ({ ...p, tableWaitAlertMinutes: Number(e.target.value) || 25 }))}
                />
              </div>
              <Checkbox
                label="Show only my assigned tables by default"
                description="Filters floor view to tables with your active orders"
                checked={waiter.myTablesOnlyDefault}
                onChange={(e) => setWaiter((p) => ({ ...p, myTablesOnlyDefault: e.target.checked }))}
              />
              <Checkbox
                label="Ask confirmation before requesting bill"
                description="Prevents locking a table accidentally while guests are still ordering"
                checked={waiter.confirmBillRequest}
                onChange={(e) => setWaiter((p) => ({ ...p, confirmBillRequest: e.target.checked }))}
              />
              <div className="flex justify-end pt-2">
                <Button variant="orange" icon={<Save className="h-4 w-4" />} onClick={() => save('Floor & ordering settings saved.')}>
                  Save floor settings
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {tab === 'operations' && role === 'kitchen' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card title="SLA & Prep Urgency Timers" action={<Clock className="h-4 w-4 text-brand-orange" />}>
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Warning threshold (minutes)"
                  type="number"
                  min={1}
                  max={90}
                  value={kitchen.warnMinutes}
                  onChange={(e) => setKitchen((p) => ({ ...p, warnMinutes: Number(e.target.value) || 10 }))}
                  hint="Tickets turn amber after this time"
                />
                <Input
                  label="Urgent / late threshold (minutes)"
                  type="number"
                  min={2}
                  max={120}
                  value={kitchen.urgentMinutes}
                  onChange={(e) => setKitchen((p) => ({ ...p, urgentMinutes: Number(e.target.value) || 20 }))}
                  hint="Tickets pulse red and trigger urgent chime"
                />
              </div>
              <div className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3 text-center text-xs font-bold [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03]">
                <div className="rounded-xl bg-emerald-500/15 px-2 py-2 text-emerald-700 [[data-sb-theme='obsidian']_&]:text-emerald-300">
                  0 – {kitchen.warnMinutes}m
                  <div className="text-[10px] font-medium opacity-80">On Time</div>
                </div>
                <div className="rounded-xl bg-amber-500/15 px-2 py-2 text-amber-700 [[data-sb-theme='obsidian']_&]:text-amber-300">
                  {kitchen.warnMinutes} – {kitchen.urgentMinutes}m
                  <div className="text-[10px] font-medium opacity-80">Warning</div>
                </div>
                <div className="rounded-xl bg-red-500/15 px-2 py-2 text-red-700 [[data-sb-theme='obsidian']_&]:text-red-300">
                  &gt; {kitchen.urgentMinutes}m
                  <div className="text-[10px] font-medium opacity-80">Urgent Rush</div>
                </div>
              </div>
              <Checkbox
                label="Highlight allergy & special prep notes"
                description="Displays customer/waiter item notes in high-contrast amber callout banners"
                checked={kitchen.highlightAllergies}
                onChange={(e) => setKitchen((p) => ({ ...p, highlightAllergies: e.target.checked }))}
              />
              <Checkbox
                label="Flash red border on rush tickets"
                description="Visual indicator for loud kitchen environments"
                checked={kitchen.flashRushBorder}
                onChange={(e) => setKitchen((p) => ({ ...p, flashRushBorder: e.target.checked }))}
              />
            </div>
          </Card>

          <Card title="KDS Board & Station Routing" action={<Sliders className="h-4 w-4 text-brand-orange" />}>
            <div className="space-y-4">
              <Select
                label="Station filter default"
                value={kitchen.defaultStation}
                onChange={(e) =>
                  setKitchen((p) => ({ ...p, defaultStation: e.target.value as KitchenPrefs['defaultStation'] }))
                }
              >
                <option value="all">All Stations (Expeditor View)</option>
                <option value="kitchen">Main Kitchen / Hot Line</option>
                <option value="grill">Grill & Charcoal</option>
                <option value="bar">Bar & Beverages</option>
                <option value="bakery">Bakery & Desserts</option>
              </Select>
              <div className="grid gap-4 sm:grid-cols-2">
                <Select
                  label="Board columns"
                  value={kitchen.boardColumns}
                  onChange={(e) =>
                    setKitchen((p) => ({ ...p, boardColumns: e.target.value as KitchenPrefs['boardColumns'] }))
                  }
                >
                  <option value="2">2 Columns (Large TV)</option>
                  <option value="3">3 Columns (Standard)</option>
                  <option value="4">4 Columns (High Volume)</option>
                </Select>
                <Select
                  label="Ticket density"
                  value={kitchen.ticketDensity}
                  onChange={(e) =>
                    setKitchen((p) => ({ ...p, ticketDensity: e.target.value as KitchenPrefs['ticketDensity'] }))
                  }
                >
                  <option value="compact">Compact</option>
                  <option value="standard">Standard</option>
                  <option value="tv">Wall TV (Extra Large)</option>
                </Select>
              </div>
              <Input
                label="Auto-hide completed tickets after (min)"
                type="number"
                min={1}
                max={60}
                value={kitchen.autoHideCompletedMinutes}
                onChange={(e) =>
                  setKitchen((p) => ({ ...p, autoHideCompletedMinutes: Number(e.target.value) || 5 }))
                }
              />
              <div className="flex justify-end pt-2">
                <Button variant="orange" icon={<Save className="h-4 w-4" />} onClick={() => save('KDS board settings saved.')}>
                  Save KDS settings
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 2: PRINTING */}
      {tab === 'printing' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card title="Thermal Printer & Paper Configuration" action={<Printer className="h-4 w-4 text-brand-orange" />}>
            <div className="space-y-4">
              {role === 'cashier' && (
                <>
                  <Select
                    label="Receipt paper width"
                    value={cashier.paperWidth}
                    onChange={(e) => setCashier((p) => ({ ...p, paperWidth: e.target.value as '80mm' | '58mm' }))}
                  >
                    <option value="80mm">80mm Standard POS Thermal</option>
                    <option value="58mm">58mm Compact Portable Thermal</option>
                  </Select>
                  <Checkbox
                    label="Auto-print receipt after payment"
                    description="Opens thermal print dialog immediately once payment succeeds"
                    checked={cashier.autoPrintReceipt}
                    onChange={(e) => setCashier((p) => ({ ...p, autoPrintReceipt: e.target.checked }))}
                  />
                  <Checkbox
                    label="Print duplicate merchant copy"
                    description="Automatically prints a second copy for accounting archive"
                    checked={cashier.printDuplicateCopy}
                    onChange={(e) => setCashier((p) => ({ ...p, printDuplicateCopy: e.target.checked }))}
                  />
                  <Checkbox
                    label="Show SLSH dual-currency equivalent"
                    description="Prints both USD and local SLSH total at the bottom of the receipt"
                    checked={cashier.showSlshEquivalent}
                    onChange={(e) => setCashier((p) => ({ ...p, showSlshEquivalent: e.target.checked }))}
                  />
                </>
              )}
              {role === 'waiter' && (
                <>
                  <Checkbox
                    label="Auto-preview food items ticket after sending order"
                    description="Opens the price-free food items receipt modal right after submitting an order"
                    checked={waiter.autoPreviewFoodTicket}
                    onChange={(e) => setWaiter((p) => ({ ...p, autoPreviewFoodTicket: e.target.checked }))}
                  />
                  <p className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-xs text-slate-600 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03] [[data-sb-theme='obsidian']_&]:text-slate-300">
                    Paid customer receipts can be printed directly from <b>Bills → Print receipt</b> or saved as an
                    80mm PDF.
                  </p>
                </>
              )}
              {role === 'kitchen' && (
                <>
                  <Select
                    label="Kitchen ticket paper width"
                    value={kitchen.paperWidth}
                    onChange={(e) => setKitchen((p) => ({ ...p, paperWidth: e.target.value as '80mm' | '58mm' }))}
                  >
                    <option value="80mm">80mm Standard Kitchen Printer</option>
                    <option value="58mm">58mm Compact Printer</option>
                  </Select>
                  <Checkbox
                    label="Auto-print kitchen ticket on new incoming order"
                    description="Automatically triggers thermal ticket printing when a new order hits the queue"
                    checked={kitchen.autoPrintNewTicket}
                    onChange={(e) => setKitchen((p) => ({ ...p, autoPrintNewTicket: e.target.checked }))}
                  />
                </>
              )}
              <div className="flex flex-wrap gap-2 pt-2">
                <Button variant="secondary" icon={<Printer className="h-4 w-4" />} onClick={testPrint}>
                  Print test slip
                </Button>
                <Button variant="orange" icon={<Save className="h-4 w-4" />} onClick={() => save('Printer settings saved.')}>
                  Save printer settings
                </Button>
              </div>
            </div>
          </Card>

          <Card title="Printer Readiness Checklist" action={<CheckCircle2 className="h-4 w-4 text-emerald-500" />}>
            <ul className="space-y-2.5 text-sm text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
              <li className="flex items-start gap-2.5">
                <Badge tone="green">1</Badge>
                <span>Same-origin iframe printing enabled — works with zero popup-blocker interference.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Badge tone="green">2</Badge>
                <span>80mm &amp; 58mm continuous thermal page sizing automatically removes top/bottom margins.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Badge tone="green">3</Badge>
                <span>Click <b>Print test slip</b> on the left to verify paper width and font alignment right now.</span>
              </li>
            </ul>
          </Card>
        </div>
      )}

      {/* TAB 3: SOUNDS & DISPLAY */}
      {tab === 'alerts' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card title="Live Audio Chimes & Sound Tester" action={<BellRing className="h-4 w-4 text-brand-orange" />}>
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03]">
                <div>
                  <p className="text-sm font-bold text-brand-navy [[data-sb-theme='obsidian']_&]:text-white">
                    Terminal sound alerts
                  </p>
                  <p className="text-xs text-slate-500">
                    {muted ? 'All notification chimes are currently muted.' : 'Chimes play live for orders, ready alerts, and payments.'}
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

              {role === 'waiter' && (
                <Checkbox
                  label="Vibrate handheld when order is Ready"
                  description="Uses device haptic vibration on supported Android phones & tablets"
                  checked={waiter.vibrateOnReady}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setWaiter((p) => ({ ...p, vibrateOnReady: checked }));
                    if (checked && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
                      navigator.vibrate?.(120);
                    }
                  }}
                />
              )}

              {role === 'kitchen' && (
                <Input
                  label="Repeat urgent chime every (minutes)"
                  type="number"
                  min={0}
                  max={30}
                  value={kitchen.repeatUrgentChimeMinutes}
                  onChange={(e) =>
                    setKitchen((p) => ({ ...p, repeatUrgentChimeMinutes: Number(e.target.value) || 0 }))
                  }
                  hint="Set to 0 to disable repeat reminders for late orders"
                />
              )}
            </div>
          </Card>

          <Card title="Appearance & Theme" action={theme === 'dark' ? <Moon className="h-4 w-4 text-brand-orange" /> : <Sun className="h-4 w-4 text-brand-orange" />}>
            <div className="space-y-4">
              <p className="text-sm text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                Choose between <b>Warm Light</b> for bright dining rooms and <b>Obsidian Dark</b> for low-glare evening
                service and kitchen monitors.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => theme === 'dark' && toggleTheme()}
                  className={cn(
                    'flex flex-col items-start gap-1.5 rounded-2xl border p-4 text-left transition-all',
                    theme === 'light'
                      ? 'border-brand-orange bg-orange-50/70 ring-2 ring-brand-orange/25'
                      : 'border-slate-200/80 hover:border-orange-300 [[data-sb-theme="obsidian"]_&]:border-white/10',
                  )}
                >
                  <Sun className="h-5 w-5 text-brand-orange" />
                  <span className="text-sm font-bold text-brand-navy [[data-sb-theme='obsidian']_&]:text-white">Warm Light</span>
                  <span className="text-xs text-slate-500">High contrast daylight mode</span>
                </button>
                <button
                  type="button"
                  onClick={() => theme === 'light' && toggleTheme()}
                  className={cn(
                    'flex flex-col items-start gap-1.5 rounded-2xl border p-4 text-left transition-all',
                    theme === 'dark'
                      ? 'border-brand-orange bg-orange-500/15 ring-2 ring-brand-orange/30'
                      : 'border-slate-200/80 hover:border-orange-300',
                  )}
                >
                  <Moon className="h-5 w-5 text-brand-orange" />
                  <span className="text-sm font-bold text-brand-navy [[data-sb-theme='obsidian']_&]:text-white">Obsidian Dark</span>
                  <span className="text-xs text-slate-500">Low-glare night &amp; KDS mode</span>
                </button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 4: SECURITY & BACKUP */}
      {tab === 'security' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card title="Terminal Session Security" action={<ShieldCheck className="h-4 w-4 text-emerald-500" />}>
            <div className="space-y-4">
              {role !== 'kitchen' && (
                <Input
                  label="Idle screen lock timeout (minutes)"
                  type="number"
                  min={1}
                  max={120}
                  value={role === 'cashier' ? cashier.idleLockMinutes : waiter.idleLockMinutes}
                  onChange={(e) => {
                    const val = Number(e.target.value) || 15;
                    if (role === 'cashier') setCashier((p) => ({ ...p, idleLockMinutes: val }));
                    else setWaiter((p) => ({ ...p, idleLockMinutes: val }));
                  }}
                  hint="Locks the POS screen automatically after inactivity"
                />
              )}
              <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-3.5 text-xs text-emerald-800 [[data-sb-theme='obsidian']_&]:text-emerald-200">
                <b>Per-Tab Login Protection Active:</b> Closing this browser tab automatically clears the login session
                so opening a new tab always requires email and password.
              </div>
              <div className="flex justify-end">
                <Button variant="orange" icon={<Save className="h-4 w-4" />} onClick={() => save('Security preferences saved.')}>
                  Save security settings
                </Button>
              </div>
            </div>
          </Card>

          <Card title="Backup & Reset Terminal Preferences" action={<Download className="h-4 w-4 text-brand-orange" />}>
            <div className="space-y-4">
              <p className="text-sm text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                Export your terminal settings as a JSON snapshot for backup or reset all local preferences back to
                SomBill POS factory defaults.
              </p>
              <div className="flex flex-wrap gap-2.5">
                <Button variant="secondary" icon={<Download className="h-4 w-4" />} onClick={exportConfig}>
                  Export JSON Backup
                </Button>
                <Button variant="ghost" icon={<RotateCcw className="h-4 w-4" />} onClick={resetDefaults}>
                  Restore Defaults
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
