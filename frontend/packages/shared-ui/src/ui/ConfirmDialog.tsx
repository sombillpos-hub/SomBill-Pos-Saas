import { useState } from 'react';
import { AlertTriangle, Lock, LogOut, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { Modal } from './Modal';
import { Button } from './Button';
import { Textarea } from './Field';
import { useDashboardLang } from '@sombill/shared-hooks/useDashboardLang';

interface Props {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  requireReason?: boolean;
  onConfirm: (reason: string) => Promise<void> | void;
  onClose: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  danger,
  requireReason,
  onConfirm,
  onClose,
}: Props) {
  const { t } = useDashboardLang();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const tooShort = requireReason && reason.trim().length < 3;
  const isSignOut = /sign out|log out|logout/i.test(`${title} ${confirmLabel}`);
  const isCritical = Boolean(danger || isSignOut);

  const close = () => {
    setReason('');
    setErr(null);
    onClose();
  };
  const go = async () => {
    if (tooShort) {
      setErr('Please enter a reason (at least 3 characters).');
      return;
    }
    setBusy(true);
    try {
      await onConfirm(reason.trim());
      setReason('');
      setErr(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={close} title={title} size="sm" hideHeader className="sb-confirm-dialog">
      <div className="relative overflow-hidden rounded-[22px]">
        {/* Sculpted Obsidian-Ember / Amber Spatial Hero Header */}
        <div
          className="relative overflow-hidden px-6 pb-6 pt-7 text-center text-white"
          style={{
            background: isCritical
              ? 'radial-gradient(120% 100% at 80% 0%, rgba(249,115,22,0.42) 0%, rgba(220,38,38,0.22) 38%, rgba(18,6,8,0.98) 100%), linear-gradient(135deg, #160507 0%, #3a0b09 55%, #5c160c 100%)'
              : 'radial-gradient(120% 100% at 80% 0%, rgba(245,158,11,0.38) 0%, rgba(217,119,6,0.2) 38%, rgba(18,10,5,0.98) 100%), linear-gradient(135deg, #170c04 0%, #3d1c07 55%, #5e2c0a 100%)',
          }}
        >
          {/* Subtle architectural grid & ambient glow */}
          <div
            className="pointer-events-none absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px)',
              backgroundSize: '22px 22px',
            }}
            aria-hidden
          />
          <span className="sb-confirm-glow" data-tone={isCritical ? 'ruby' : 'amber'} aria-hidden />

          {/* Close X button */}
          <button
            type="button"
            onClick={close}
            disabled={busy}
            aria-label="Close"
            className="absolute right-4 top-4 z-10 inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white/75 backdrop-blur-md transition hover:scale-105 hover:bg-white/20 hover:text-white disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>

          {/* 3D Sculpted Icon Medallion with pulsing dual halo */}
          <div className="relative z-10 mx-auto mb-3.5 flex h-16 w-16 items-center justify-center">
            <span className="sb-confirm-halo" data-tone={isCritical ? 'ruby' : 'amber'} aria-hidden />
            <div
              className="sb-confirm-medallion ring-1 ring-white/25"
              data-tone={isCritical ? 'ruby' : 'amber'}
            >
              {isSignOut ? (
                <LogOut className="h-7 w-7 text-white drop-shadow" />
              ) : danger ? (
                <ShieldAlert className="h-7 w-7 text-white drop-shadow" />
              ) : (
                <AlertTriangle className="h-7 w-7 text-white drop-shadow" />
              )}
            </div>
          </div>

          {/* Eyebrow status pill */}
          <div className="relative z-10 mb-2 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.15em] text-orange-200 backdrop-blur-md">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-gradient-to-r from-red-400 to-orange-300" />
            {isSignOut ? 'Session Security' : danger ? 'Critical Action' : 'Confirm Action'}
          </div>

          {/* Editorial Title */}
          <h2 className="relative z-10 text-[22px] font-extrabold tracking-tight text-white drop-shadow-sm">
            {title}
          </h2>
        </div>

        {/* Adaptive Porcelain / Obsidian Body */}
        <div className="bg-white px-6 pb-6 pt-5 text-center [[data-sb-theme='obsidian']_&]:bg-[#14090b]">
          <p className="mx-auto max-w-[34ch] text-sm font-medium leading-relaxed text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
            {t(message)}
          </p>

          {/* Contextual Security / Audit Strip */}
          <div
            className="mt-4 flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/90 px-3.5 py-2.5 text-left text-xs text-slate-600 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.04] [[data-sb-theme='obsidian']_&]:text-slate-300"
          >
            <span
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-orange-500/15 to-red-500/15 text-orange-600 [[data-sb-theme='obsidian']_&]:text-orange-300"
              aria-hidden
            >
              {isSignOut ? <Lock className="h-3.5 w-3.5" /> : <ShieldCheck className="h-3.5 w-3.5" />}
            </span>
            <span className="leading-snug">
              {isSignOut
                ? 'Active session token will be cleared safely. Unsent offline drafts stay protected on this device.'
                : danger
                  ? 'This action is recorded in the branch audit log and takes effect immediately.'
                  : 'Please review before confirming. You can cancel to return safely.'}
            </span>
          </div>

          {requireReason && (
            <div className="mt-4 text-left">
              <Textarea
                label="Reason"
                name="confirm-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={500}
              />
            </div>
          )}

          {err && (
            <p
              role="alert"
              className="mt-3 rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-600 [[data-sb-theme='obsidian']_&]:text-red-300"
            >
              {err}
            </p>
          )}

          {/* Dual Full-Width Flagship Action Bar */}
          <div className="mt-5 flex items-center gap-3">
            <Button
              variant="secondary"
              onClick={close}
              disabled={busy}
              className="sb-confirm-cancel h-11 flex-1 justify-center rounded-xl font-bold transition-transform hover:-translate-y-0.5"
            >
              Cancel
            </Button>
            <Button
              variant={danger ? 'primary' : 'navy'}
              onClick={go}
              loading={busy}
              className="sb-confirm-cta h-11 flex-1 justify-center rounded-xl font-bold text-white shadow-lg shadow-orange-600/25 transition-transform hover:-translate-y-0.5"
              data-tone={isCritical ? 'ruby' : 'amber'}
            >
              {isSignOut && <LogOut className="h-4 w-4" aria-hidden />}
              {t(confirmLabel)}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
