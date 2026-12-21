import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Check, Eye, EyeOff, Lock } from 'lucide-react';
import { passwordSchema } from '@sombill/shared-types/schemas';
import { supabase, friendlyError } from '@sombill/api-client/supabase';
import type { AuthLang } from '../i18n';
import { Spinner } from './Spinner';

type Form = z.input<typeof passwordSchema>;

interface Strength {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  barColor: string;
  textColor: string;
  hasLen: boolean;
  hasLetter: boolean;
  hasNumber: boolean;
  hasBonus: boolean;
}

function evaluateStrength(pw: string): Strength {
  const hasLen = pw.length >= 10;
  const hasLetter = /[A-Za-z]/.test(pw);
  const hasNumber = /\d/.test(pw);
  const hasBonus = (/[^A-Za-z0-9]/.test(pw) || (/[A-Z]/.test(pw) && /[a-z]/.test(pw))) && pw.length >= 8;
  const raw = (pw.length >= 6 ? 1 : 0) + (hasLen ? 1 : 0) + (hasLetter && hasNumber ? 1 : 0) + (hasBonus ? 1 : 0);
  const score = (pw.length === 0 ? 0 : Math.min(4, Math.max(1, raw))) as 0 | 1 | 2 | 3 | 4;
  if (score <= 1) return { score, label: 'Weak', barColor: '#ef4444', textColor: '#f87171', hasLen, hasLetter, hasNumber, hasBonus };
  if (score === 2) return { score, label: 'Fair', barColor: '#f59e0b', textColor: '#fbbf24', hasLen, hasLetter, hasNumber, hasBonus };
  if (score === 3) return { score, label: 'Good', barColor: '#f97316', textColor: '#fb923c', hasLen, hasLetter, hasNumber, hasBonus };
  return { score, label: 'Strong', barColor: '#10b981', textColor: '#34d399', hasLen, hasLetter, hasNumber, hasBonus };
}

/** Sets a new password for the person who has just proved their email (code or link). */
export function NewPasswordForm({ auth, onSaved }: { auth: AuthLang; onSaved: () => Promise<void> | void }) {
  const { t } = auth;
  const [error, setError] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const {
    register,
    watch,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Form>({ resolver: zodResolver(passwordSchema) });

  const pwValue = watch('password') ?? '';
  const confirmValue = watch('confirm') ?? '';
  const strength = useMemo(() => evaluateStrength(pwValue), [pwValue]);
  const matches = confirmValue.length > 0 && confirmValue === pwValue;

  const msg = (m?: string) =>
    m === 'Use at least 10 characters'
      ? t('pwShort')
      : m === 'Include a letter'
        ? t('pwLetter')
        : m === 'Include a number'
          ? t('pwNumber')
          : m === 'Passwords do not match'
            ? t('pwMatch')
            : m;

  const submit = async (v: Form) => {
    setError(null);
    const { error: e } = await supabase.auth.updateUser({ password: v.password });
    if (e) return setError(friendlyError(e));
    await onSaved();
  };

  return (
    <form onSubmit={handleSubmit(submit)} className="au-form" noValidate>
      <div className="au-field">
        <label htmlFor="au-new-pw">{t('newPw')}</label>
        <div className="au-control" data-invalid={Boolean(errors.password)}>
          <Lock className="au-icon" aria-hidden />
          <input
            id="au-new-pw"
            type={showNew ? 'text' : 'password'}
            autoComplete="new-password"
            {...register('password')}
          />
          <button
            type="button"
            className="au-eye"
            aria-label={showNew ? t('hidePw') : t('showPw')}
            onClick={() => setShowNew((s) => !s)}
          >
            {showNew ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
          </button>
        </div>

        {/* Password Strength Progress Bar */}
        {pwValue.length > 0 && (
          <div className="mt-2 space-y-1.5" aria-live="polite">
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span className="text-slate-400">Password strength</span>
              <span style={{ color: strength.textColor }}>{strength.label}</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5" role="progressbar" aria-valuenow={strength.score} aria-valuemin={0} aria-valuemax={4}>
              {[1, 2, 3, 4].map((step) => (
                <span
                  key={step}
                  className="h-1.5 rounded-full transition-all duration-300"
                  style={{
                    backgroundColor: step <= strength.score ? strength.barColor : 'rgba(255,255,255,0.12)',
                    boxShadow: step <= strength.score ? `0 0 10px ${strength.barColor}66` : 'none',
                  }}
                />
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5 pt-0.5 text-[11px]">
              {[
                { ok: strength.hasLen, text: '10+ chars' },
                { ok: strength.hasLetter, text: 'Letter' },
                { ok: strength.hasNumber, text: 'Number' },
                { ok: strength.hasBonus, text: 'Upper / Symbol' },
              ].map((c) => (
                <span
                  key={c.text}
                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold transition-colors"
                  style={{
                    background: c.ok ? 'rgba(16, 185, 129, 0.14)' : 'rgba(255, 255, 255, 0.06)',
                    color: c.ok ? '#34d399' : 'rgba(226, 232, 240, 0.65)',
                    border: c.ok ? '1px solid rgba(52, 211, 153, 0.35)' : '1px solid rgba(255, 255, 255, 0.08)',
                  }}
                >
                  {c.ok && <Check className="h-3 w-3" aria-hidden />}
                  {c.text}
                </span>
              ))}
            </div>
          </div>
        )}

        {errors.password && (
          <p role="alert" className="au-err">
            {msg(errors.password.message)}
          </p>
        )}
      </div>

      <div className="au-field">
        <label htmlFor="au-confirm-pw">{t('confirmPw')}</label>
        <div className="au-control" data-invalid={Boolean(errors.confirm)}>
          <Lock className="au-icon" aria-hidden />
          <input
            id="au-confirm-pw"
            type={showConfirm ? 'text' : 'password'}
            autoComplete="new-password"
            {...register('confirm')}
          />
          <button
            type="button"
            className="au-eye"
            aria-label={showConfirm ? t('hidePw') : t('showPw')}
            onClick={() => setShowConfirm((s) => !s)}
          >
            {showConfirm ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
          </button>
        </div>
        {matches && !errors.confirm && (
          <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
            <Check className="h-3.5 w-3.5" aria-hidden /> Passwords match
          </p>
        )}
        {errors.confirm && (
          <p role="alert" className="au-err">
            {msg(errors.confirm.message)}
          </p>
        )}
      </div>
      {error && (
        <p role="alert" className="au-alert">
          {error}
        </p>
      )}
      <button type="submit" className="au-primary" disabled={isSubmitting}>
        {isSubmitting ? <Spinner /> : null}
        <span>{isSubmitting ? t('saving') : t('savePw')}</span>
      </button>
    </form>
  );
}
