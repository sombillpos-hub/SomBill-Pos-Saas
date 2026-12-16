import { useState } from 'react';
import { ArrowLeftRight, Coins, RotateCcw } from 'lucide-react';
import { formatMoney } from '@sombill/shared-utils/format';

function readSlshRate(restaurantId: string): { rate: number; roundTo: number } {
  let rate = 11800;
  let roundTo = 500;
  try {
    const bRaw = localStorage.getItem(`sombill.branch_prefs.${restaurantId}`);
    if (bRaw) {
      const b = JSON.parse(bRaw) as { slshRate?: number };
      if (typeof b.slshRate === 'number' && b.slshRate > 0) rate = b.slshRate;
    }
    const cRaw = localStorage.getItem(`sombill.cashier_settings.${restaurantId}`);
    if (cRaw) {
      const c = JSON.parse(cRaw) as { roundSlshTo?: string };
      const parsed = Number(c.roundSlshTo);
      if (parsed === 100 || parsed === 500 || parsed === 1000) roundTo = parsed;
    }
  } catch {
    /* ignore */
  }
  return { rate, roundTo };
}

function roundSlsh(amount: number, step: number): number {
  if (!step || step <= 1) return Math.round(amount);
  return Math.round(amount / step) * step;
}

export function DualCurrencyCalculator({
  restaurantId,
  currency,
  dueUsd,
  onApplyUsd,
}: {
  restaurantId: string;
  currency: string;
  dueUsd: number;
  onApplyUsd?: (usdTendered: number) => void;
}) {
  const initial = readSlshRate(restaurantId);
  const [rate, setRate] = useState<number>(initial.rate);
  const [usdGiven, setUsdGiven] = useState<string>('');
  const [slshGiven, setSlshGiven] = useState<string>('');

  const dueSlsh = roundSlsh(dueUsd * rate, initial.roundTo);
  const usdNum = Math.max(0, Number(usdGiven) || 0);
  const slshNum = Math.max(0, Number(slshGiven) || 0);
  const totalGivenUsd = usdNum + slshNum / rate;
  const diffUsd = totalGivenUsd - dueUsd;
  const changeUsd = Math.max(0, diffUsd);
  const shortUsd = Math.max(0, -diffUsd);
  const changeSlsh = roundSlsh(changeUsd * rate, initial.roundTo);
  const shortSlsh = roundSlsh(shortUsd * rate, initial.roundTo);

  const addSlsh = (amt: number) => setSlshGiven(String(slshNum + amt));
  const reset = () => {
    setUsdGiven('');
    setSlshGiven('');
  };

  return (
    <div className="rounded-2xl border border-orange-500/25 bg-orange-50/50 p-4 text-xs shadow-xs [[data-sb-theme='obsidian']_&]:border-orange-500/25 [[data-sb-theme='obsidian']_&]:bg-orange-500/[0.06]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-bold text-brand-navy [[data-sb-theme='obsidian']_&]:text-white">
          <ArrowLeftRight className="h-4 w-4 text-brand-orange" />
          <span>Dual-Currency Cash Calculator (USD ↔ SLSH)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-slate-500">1 USD =</span>
          <input
            type="number"
            min={100}
            step={100}
            aria-label="SLSH exchange rate"
            value={rate}
            onChange={(e) => setRate(Math.max(1, Number(e.target.value) || 11800))}
            className="input h-7 w-24 px-2 text-right font-mono text-xs font-bold"
          />
          <span className="font-mono text-[11px] font-bold text-slate-500">SLSH</span>
          <button
            type="button"
            onClick={reset}
            title="Clear calculator"
            className="ml-1 rounded-lg p-1 text-slate-400 hover:bg-slate-200/60 hover:text-brand-navy"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="mb-3 grid grid-cols-2 gap-2 rounded-xl border border-slate-200/80 bg-white/80 p-2.5 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03]">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Due ({currency})</span>
          <p className="font-mono text-base font-extrabold text-brand-navy [[data-sb-theme='obsidian']_&]:text-white">
            {formatMoney(dueUsd, currency)}
          </p>
        </div>
        <div className="text-right">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Due (SLSH)</span>
          <p className="font-mono text-base font-extrabold text-brand-orange">
            {dueSlsh.toLocaleString()} SLSH
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-[11px] font-bold text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
            Customer gave ({currency})
          </span>
          <input
            type="number"
            min={0}
            step="0.5"
            placeholder="0.00"
            value={usdGiven}
            onChange={(e) => setUsdGiven(e.target.value)}
            className="input h-9 w-full font-mono text-sm font-bold"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[11px] font-bold text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
            Customer gave (SLSH)
          </span>
          <input
            type="number"
            min={0}
            step="500"
            placeholder="0"
            value={slshGiven}
            onChange={(e) => setSlshGiven(e.target.value)}
            className="input h-9 w-full font-mono text-sm font-bold"
          />
        </label>
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {[10000, 20000, 50000, 100000].map((bill) => (
          <button
            key={bill}
            type="button"
            onClick={() => addSlsh(bill)}
            className="inline-flex items-center gap-1 rounded-lg border border-orange-300/60 bg-white px-2 py-1 font-mono text-[11px] font-bold text-brand-navy hover:bg-orange-100/70 [[data-sb-theme='obsidian']_&]:border-orange-500/30 [[data-sb-theme='obsidian']_&]:bg-white/[0.04] [[data-sb-theme='obsidian']_&]:text-orange-200"
          >
            <Coins className="h-3 w-3 text-brand-orange" />+{(bill / 1000).toFixed(0)}k SLSH
          </button>
        ))}
        <button
          type="button"
          onClick={() => setSlshGiven(String(dueSlsh))}
          className="ml-auto rounded-lg bg-brand-orange/15 px-2.5 py-1 font-mono text-[11px] font-bold text-brand-orange hover:bg-brand-orange/25"
        >
          Exact SLSH
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-900 px-3 py-2.5 text-white">
        {shortUsd > 0.005 ? (
          <>
            <div>
              <span className="text-[10px] font-bold uppercase text-amber-300">Still Remaining</span>
              <p className="font-mono text-sm font-extrabold text-amber-200">
                {formatMoney(shortUsd, currency)} · {shortSlsh.toLocaleString()} SLSH
              </p>
            </div>
            <span className="font-mono text-[11px] text-slate-300">
              Given ≈ {formatMoney(totalGivenUsd, currency)}
            </span>
          </>
        ) : (
          <>
            <div>
              <span className="text-[10px] font-bold uppercase text-emerald-300">Change to Return</span>
              <p className="font-mono text-sm font-extrabold text-emerald-300">
                {formatMoney(changeUsd, currency)} · {changeSlsh.toLocaleString()} SLSH
              </p>
            </div>
            {onApplyUsd && totalGivenUsd > 0 && (
              <button
                type="button"
                onClick={() => onApplyUsd(Number(totalGivenUsd.toFixed(2)))}
                className="rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-600"
              >
                Use {formatMoney(totalGivenUsd, currency)}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
