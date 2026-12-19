import { useMemo, useState } from 'react';
import { Clock, Flame, Pause, Play, Plus, Sparkles, Tag, Trash2 } from 'lucide-react';
import { useRestaurant } from '@sombill/shared-hooks/AuthContext';
import { formatMoney } from '@sombill/shared-utils/format';
import {
  loadPromos,
  savePromos,
  type PromoKind,
  type PromoRule,
} from '@sombill/shared-utils/loyaltyAndPromos';
import { Badge, Card, EmptyState, PageHeader, StatCard } from '../ui/Feedback';
import { Button } from '../ui/Button';
import { Input, Select } from '../ui/Field';
import { Modal } from '../ui/Modal';
import { useToast } from '../ui/Toast';

export default function PromotionsPage() {
  const r = useRestaurant();
  const toast = useToast();
  const [promos, setPromos] = useState<PromoRule[]>(() => loadPromos(r.id));
  const [filter, setFilter] = useState<'all' | PromoKind>('all');
  const [creating, setCreating] = useState(false);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [kind, setKind] = useState<PromoKind>('promo_code');
  const [discountType, setDiscountType] = useState<'percent' | 'fixed'>('percent');
  const [value, setValue] = useState('10');
  const [minOrder, setMinOrder] = useState('0');
  const [startTime, setStartTime] = useState('07:00');
  const [endTime, setEndTime] = useState('10:30');

  const persist = (next: PromoRule[]) => {
    setPromos(next);
    savePromos(r.id, next);
  };

  const handleCreate = () => {
    const cleanCode = code.trim().toUpperCase().replace(/\s+/g, '');
    const numVal = Number(value);
    if (cleanCode.length < 3) {
      toast.error('Promo code must be at least 3 characters (e.g. RAMADAN15).');
      return;
    }
    if (!name.trim()) {
      toast.error('Give this promotion a descriptive name.');
      return;
    }
    if (!Number.isFinite(numVal) || numVal <= 0 || (discountType === 'percent' && numVal > 100)) {
      toast.error('Enter a valid discount value.');
      return;
    }
    if (promos.some((p) => p.code.toUpperCase() === cleanCode)) {
      toast.error(`Code "${cleanCode}" already exists.`);
      return;
    }
    const next: PromoRule = {
      id: typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `pr-${Date.now()}`,
      code: cleanCode,
      name: name.trim(),
      kind,
      discountType,
      value: numVal,
      minOrder: Math.max(0, Number(minOrder) || 0),
      startTime: kind === 'happy_hour' ? startTime : undefined,
      endTime: kind === 'happy_hour' ? endTime : undefined,
      active: true,
      usageCount: 0,
      createdAt: new Date().toISOString(),
    };
    persist([next, ...promos]);
    toast.success(`Promotion "${cleanCode}" is now live in Cashier POS.`);
    setCode('');
    setName('');
    setCreating(false);
  };

  const toggleActive = (id: string) => {
    persist(promos.map((p) => (p.id === id ? { ...p, active: !p.active } : p)));
  };

  const removePromo = (id: string) => {
    persist(promos.filter((p) => p.id !== id));
    toast.success('Promotion removed.');
  };

  const filtered = useMemo(
    () => promos.filter((p) => filter === 'all' || p.kind === filter),
    [promos, filter],
  );

  const activeCount = promos.filter((p) => p.active).length;
  const happyHourCount = promos.filter((p) => p.kind === 'happy_hour' && p.active).length;
  const totalUses = promos.reduce((s, p) => s + (p.usageCount || 0), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Growth & Pricing · Promotions"
        title="Promotions & Happy Hour"
        description="Create promo codes, scheduled Happy Hour discounts, and meal combos. Active codes work immediately in Cashier POS."
        icon={<Sparkles className="h-6 w-6" />}
        actions={
          <Button variant="orange" icon={<Plus className="h-4 w-4" />} onClick={() => setCreating(true)}>
            New Promotion
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Total Campaigns" value={promos.length} icon={<Tag className="h-5 w-5" />} tone="navy" />
        <StatCard label="Active Now" value={activeCount} icon={<Play className="h-5 w-5" />} tone="green" />
        <StatCard label="Happy Hours" value={happyHourCount} icon={<Clock className="h-5 w-5" />} tone="orange" />
        <StatCard label="Total Redemptions" value={totalUses} icon={<Flame className="h-5 w-5" />} tone="navy" />
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['all', 'All Promotions'],
            ['promo_code', 'Promo Codes'],
            ['happy_hour', 'Happy Hours'],
            ['combo', 'Combos'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilter(k)}
            className={
              filter === k
                ? 'rounded-xl bg-brand-orange px-3.5 py-1.5 text-xs font-bold text-white shadow-xs'
                : 'rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-600 hover:border-orange-300 [[data-sb-theme="obsidian"]_&]:border-white/10 [[data-sb-theme="obsidian"]_&]:bg-white/[0.04] [[data-sb-theme="obsidian"]_&]:text-slate-300'
            }
          >
            {label}
          </button>
        ))}
      </div>

      <Card title={`Configured Promotions (${filtered.length})`}>
        {filtered.length === 0 ? (
          <EmptyState
            icon={<Tag className="h-6 w-6" />}
            title="No promotions yet"
            message="Create a promo code or Happy Hour discount so cashiers can apply it with one tap."
          />
        ) : (
          <div className="divide-y divide-slate-200/70 [[data-sb-theme='obsidian']_&]:divide-white/10">
            {filtered.map((p) => (
              <div key={p.id} className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-brand-orange/15 px-2.5 py-0.5 font-mono text-xs font-extrabold text-brand-orange">
                      {p.code}
                    </span>
                    <span className="text-sm font-bold text-brand-navy [[data-sb-theme='obsidian']_&]:text-white">
                      {p.name}
                    </span>
                    <Badge tone={p.active ? 'green' : 'gray'}>{p.active ? 'Active' : 'Paused'}</Badge>
                    <Badge tone="blue">
                      {p.kind === 'happy_hour' ? 'Happy Hour' : p.kind === 'combo' ? 'Combo' : 'Promo Code'}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500">
                    Discount:{' '}
                    <b>{p.discountType === 'percent' ? `${p.value}% off` : `${formatMoney(p.value, r.currency)} off`}</b>
                    {p.minOrder > 0 && ` · Min order ${formatMoney(p.minOrder, r.currency)}`}
                    {p.kind === 'happy_hour' && p.startTime && p.endTime && ` · Active ${p.startTime}–${p.endTime}`}
                    {` · Used ${p.usageCount || 0}×`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={p.active ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    onClick={() => toggleActive(p.id)}
                  >
                    {p.active ? 'Pause' : 'Activate'}
                  </Button>
                  <Button size="sm" variant="ghost" icon={<Trash2 className="h-4 w-4 text-red-500" />} onClick={() => removePromo(p.id)}>
                    Remove
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="Create Promotion / Happy Hour"
        description="Cashiers can apply active codes directly from Payment Processing."
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreating(false)}>
              Cancel
            </Button>
            <Button variant="orange" icon={<Plus className="h-4 w-4" />} onClick={handleCreate}>
              Create Promotion
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Promo code"
              placeholder="e.g. RAMADAN15"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
            <Select label="Campaign type" value={kind} onChange={(e) => setKind(e.target.value as PromoKind)}>
              <option value="promo_code">Promo Code</option>
              <option value="happy_hour">Happy Hour (Time Window)</option>
              <option value="combo">Meal Combo Deal</option>
            </Select>
          </div>
          <Input
            label="Campaign name"
            placeholder="e.g. Weekend Family 15% Off"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <Select
              label="Discount type"
              value={discountType}
              onChange={(e) => setDiscountType(e.target.value as 'percent' | 'fixed')}
            >
              <option value="percent">Percentage (%)</option>
              <option value="fixed">Fixed ({r.currency})</option>
            </Select>
            <Input label="Discount value" type="number" min={1} value={value} onChange={(e) => setValue(e.target.value)} />
            <Input
              label={`Min order (${r.currency})`}
              type="number"
              min={0}
              value={minOrder}
              onChange={(e) => setMinOrder(e.target.value)}
            />
          </div>
          {kind === 'happy_hour' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Start time" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
              <Input label="End time" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
