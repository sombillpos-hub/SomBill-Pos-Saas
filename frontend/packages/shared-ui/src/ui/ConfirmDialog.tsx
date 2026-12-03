import { useState } from 'react';
import { AlertTriangle, LogOut, ShieldAlert, X } from 'lucide-react';
import { Modal } from './Modal';
import { Button } from './Button';
import { Textarea } from './Field';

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
      <div className="relative px-6 pb-6 pt-7 text-center">
        {/* Ambient corner glow */}
        <span className="sb-confirm-glow" data-tone={isCritical ? 'ruby' : 'amber'} aria-hidden />

        {/* Close X button */}
        <button
          type="button"
          onClick={close}
          disabled={busy}
          aria-label="Close"
          className="sb-modal-close absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 transition"
        >
          <X className="h-4 w-4" />
        </button>

        {/* 3D Sculpted Icon Medallion with pulsing halo */}
        <div className="relative mx-auto mb-4 flex h-16 w-16 items-center justify-center">
          <span className="sb-confirm-halo" data-tone={isCritical ? 'ruby' : 'amber'} aria-hidden />
          <div className="sb-confirm-medallion" data-tone={isCritical ? 'ruby' : 'amber'}>
            {isSignOut ? (
              <LogOut className="h-7 w-7 text-white" />
            ) : danger ? (
              <ShieldAlert className="h-7 w-7 text-white" />
            ) : (
              <AlertTriangle className="h-7 w-7 text-white" />
            )}
          </div>
        </div>

        {/* Eyebrow status pill */}
        <div className="mb-2.5 inline-flex items-center gap-1.5 rounded-full border border-orange-500/20 bg-orange-500/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-orange-600 dark:text-orange-300">
          <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-r from-red-500 to-orange-400" />
          {isSignOut ? 'Session Security' : danger ? 'Critical Action' : 'Confirm Action'}
        </div>

        {/* Editorial Title & Message */}
        <h2 className="text-xl font-extrabold tracking-tight text-brand-navy">{title}</h2>
        <p className="mx-auto mt-2 max-w-[32ch] text-sm leading-relaxed text-slate-500">{message}</p>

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
          <p role="alert" className="mt-3 rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-600">
            {err}
          </p>
        )}

        {/* Dual Full-Width Flagship Action Bar */}
        <div className="mt-6 flex items-center gap-3">
          <Button
            variant="secondary"
            onClick={close}
            disabled={busy}
            className="sb-confirm-cancel h-11 flex-1 justify-center rounded-xl font-bold"
          >
            Cancel
          </Button>
          <Button
            variant={danger ? 'primary' : 'navy'}
            onClick={go}
            loading={busy}
            className="sb-confirm-cta h-11 flex-1 justify-center rounded-xl font-bold text-white"
            data-tone={isCritical ? 'ruby' : 'amber'}
          >
            {isSignOut && <LogOut className="h-4 w-4" aria-hidden />}
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
