import { useMemo, useState } from 'react';
import { Split, Users } from 'lucide-react';
import { formatMoney } from '@sombill/shared-utils/format';
import type { OrderItem } from '@sombill/shared-types/types';
import { Modal } from '@sombill/shared-ui/ui/Modal';
import { Button } from '@sombill/shared-ui/ui/Button';
import { cn } from '@sombill/shared-utils/cn';

const SEATS = [1, 2, 3, 4] as const;

export function SplitBySeatModal({
  open,
  orderNumber,
  items,
  payable,
  currency,
  onClose,
  onSelectAmount,
}: {
  open: boolean;
  orderNumber: number;
  items: OrderItem[];
  payable: number;
  currency: string;
  onClose: () => void;
  onSelectAmount: (amount: number, label: string) => void;
}) {
  const activeItems = useMemo(() => items.filter((i) => !i.is_voided), [items]);
  const [mode, setMode] = useState<'seat' | 'even'>('seat');
  const [seatCount, setSeatCount] = useState<number>(2);
  const [assignments, setAssignments] = useState<Record<string, number>>({});

  const seatOf = (id: string) => assignments[id] ?? 1;
  const totalItemsSum = activeItems.reduce((s, i) => s + Number(i.line_total), 0);

  const seatTotals = useMemo(() => {
    const map = new Map<number, { items: OrderItem[]; raw: number; share: number }>();
    for (const s of SEATS) map.set(s, { items: [], raw: 0, share: 0 });
    for (const it of activeItems) {
      const s = seatOf(it.id);
      const entry = map.get(s)!;
      entry.items.push(it);
      entry.raw += Number(it.line_total);
    }
    for (const entry of map.values()) {
      entry.share = totalItemsSum > 0 ? Number(((entry.raw / totalItemsSum) * payable).toFixed(2)) : 0;
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeItems, assignments, payable, totalItemsSum]);

  const evenShare = Number((payable / Math.max(2, seatCount)).toFixed(2));

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={`Split Bill · Order #${orderNumber}`}
      description="Assign dishes to seats or split the remaining balance evenly so each guest can pay with Cash, ZAAD, eDahab, or Card."
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setMode('seat')}
            className={cn(
              'flex-1 rounded-xl border px-3 py-2 text-xs font-bold transition',
              mode === 'seat'
                ? 'border-brand-orange bg-brand-orange text-white'
                : 'border-slate-200 bg-slate-50 text-slate-600 [[data-sb-theme="obsidian"]_&]:border-white/10 [[data-sb-theme="obsidian"]_&]:bg-white/[0.04] [[data-sb-theme="obsidian"]_&]:text-slate-300',
            )}
          >
            <Users className="mr-1.5 inline h-3.5 w-3.5" />
            Split by Seat / Item
          </button>
          <button
            type="button"
            onClick={() => setMode('even')}
            className={cn(
              'flex-1 rounded-xl border px-3 py-2 text-xs font-bold transition',
              mode === 'even'
                ? 'border-brand-orange bg-brand-orange text-white'
                : 'border-slate-200 bg-slate-50 text-slate-600 [[data-sb-theme="obsidian"]_&]:border-white/10 [[data-sb-theme="obsidian"]_&]:bg-white/[0.04] [[data-sb-theme="obsidian"]_&]:text-slate-300',
            )}
          >
            <Split className="mr-1.5 inline h-3.5 w-3.5" />
            Split Evenly
          </button>
        </div>

        {mode === 'even' ? (
          <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                Number of guests:
              </span>
              {[2, 3, 4, 5, 6].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setSeatCount(n)}
                  className={cn(
                    'h-9 w-10 rounded-xl border font-mono text-sm font-extrabold transition',
                    seatCount === n
                      ? 'border-brand-orange bg-brand-orange text-white'
                      : 'border-slate-200 bg-white text-brand-navy [[data-sb-theme="obsidian"]_&]:border-white/10 [[data-sb-theme="obsidian"]_&]:bg-white/[0.04] [[data-sb-theme="obsidian"]_&]:text-white',
                  )}
                >
                  {n}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between rounded-xl bg-white p-3.5 shadow-xs [[data-sb-theme='obsidian']_&]:bg-white/[0.05]">
              <div>
                <p className="text-xs text-slate-500">Per person ({seatCount} ways)</p>
                <p className="font-mono text-xl font-extrabold text-brand-orange">{formatMoney(evenShare, currency)}</p>
              </div>
              <Button
                variant="orange"
                onClick={() => {
                  onSelectAmount(evenShare, `1/${seatCount} split share`);
                  onClose();
                }}
              >
                Pay {formatMoney(evenShare, currency)}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="max-h-56 divide-y divide-slate-200/70 overflow-y-auto rounded-2xl border border-slate-200/80 [[data-sb-theme='obsidian']_&]:divide-white/10 [[data-sb-theme='obsidian']_&]:border-white/10">
              {activeItems.map((it) => {
                const curSeat = seatOf(it.id);
                return (
                  <div key={it.id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                    <div className="min-w-0 flex-1">
                      <span className="font-bold text-brand-navy [[data-sb-theme='obsidian']_&]:text-white">
                        {it.quantity}× {it.product_name}
                      </span>
                      <span className="ml-2 font-mono text-slate-500">{formatMoney(it.line_total, currency)}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      {SEATS.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setAssignments((p) => ({ ...p, [it.id]: s }))}
                          className={cn(
                            'rounded-lg border px-2 py-1 text-[11px] font-bold transition',
                            curSeat === s
                              ? 'border-brand-orange bg-brand-orange text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-orange-300 [[data-sb-theme="obsidian"]_&]:border-white/10 [[data-sb-theme="obsidian"]_&]:bg-white/[0.04] [[data-sb-theme="obsidian"]_&]:text-slate-300',
                          )}
                        >
                          Seat {s}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {SEATS.map((s) => {
                const info = seatTotals.get(s)!;
                return (
                  <div
                    key={s}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03]"
                  >
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Seat {s}</p>
                      <p className="mt-0.5 font-mono text-base font-extrabold text-brand-navy [[data-sb-theme='obsidian']_&]:text-white">
                        {formatMoney(info.share, currency)}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {info.items.length} item{info.items.length === 1 ? '' : 's'}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant={info.share > 0 ? 'orange' : 'secondary'}
                      disabled={info.share <= 0}
                      className="mt-2.5 w-full"
                      onClick={() => {
                        onSelectAmount(info.share, `Seat ${s}`);
                        onClose();
                      }}
                    >
                      Pay Seat {s}
                    </Button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
