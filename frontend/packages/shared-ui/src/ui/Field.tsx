import {
  Children,
  cloneElement,
  forwardRef,
  isValidElement,
  useId,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { cn } from '@sombill/shared-utils/cn';
import { useDashboardLang } from '@sombill/shared-hooks/useDashboardLang';

interface WrapProps {
  label?: string;
  error?: string;
  hint?: string;
  children: ReactNode;
  className?: string;
  htmlFor?: string;
  required?: boolean;
}

export function FieldWrap({ label, error, hint, children, className, htmlFor, required }: WrapProps) {
  const { t } = useDashboardLang();
  return (
    <div className={className}>
      {label && (
        <label htmlFor={htmlFor} className="label">
          {t(label)}
          {required && <span className="text-brand-red"> *</span>}
        </label>
      )}
      {children}
      {error ? (
        <p role="alert" className="mt-1 text-xs font-medium text-red-600">
          {t(error)}
        </p>
      ) : hint ? (
        <p className="mt-1 text-xs text-slate-500">{t(hint)}</p>
      ) : null}
    </div>
  );
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  error?: string;
  hint?: string;
  wrapClassName?: string;
};
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, hint, wrapClassName, className, id, required, placeholder, ...rest },
  ref,
) {
  const { t } = useDashboardLang();
  const auto = useId();
  const fid = id ?? rest.name ?? auto;
  return (
    <FieldWrap label={label} error={error} hint={hint} className={wrapClassName} htmlFor={fid} required={required}>
      <input
        ref={ref}
        id={fid}
        placeholder={placeholder ? t(placeholder) : undefined}
        aria-invalid={Boolean(error)}
        className={cn('input', error && 'border-red-400', className)}
        {...rest}
      />
    </FieldWrap>
  );
});

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label?: string;
  error?: string;
  hint?: string;
  wrapClassName?: string;
};
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, error, hint, wrapClassName, className, id, children, required, ...rest },
  ref,
) {
  const { t } = useDashboardLang();
  const auto = useId();
  const fid = id ?? rest.name ?? auto;
  const translatedChildren = Children.map(children, (child) => {
    if (isValidElement(child) && child.type === 'option') {
      const opt = child as ReactElement<{ children?: ReactNode }>;
      if (typeof opt.props.children === 'string') {
        return cloneElement(opt, undefined, t(opt.props.children));
      }
    }
    return child;
  });
  return (
    <FieldWrap label={label} error={error} hint={hint} className={wrapClassName} htmlFor={fid} required={required}>
      <select
        ref={ref}
        id={fid}
        aria-invalid={Boolean(error)}
        className={cn('input pe-8', error && 'border-red-400', className)}
        {...rest}
      >
        {translatedChildren}
      </select>
    </FieldWrap>
  );
});

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label?: string;
  error?: string;
  hint?: string;
  wrapClassName?: string;
};
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, error, hint, wrapClassName, className, id, placeholder, ...rest },
  ref,
) {
  const { t } = useDashboardLang();
  const auto = useId();
  const fid = id ?? rest.name ?? auto;
  return (
    <FieldWrap label={label} error={error} hint={hint} className={wrapClassName} htmlFor={fid}>
      <textarea
        ref={ref}
        id={fid}
        rows={3}
        placeholder={placeholder ? t(placeholder) : undefined}
        aria-invalid={Boolean(error)}
        className={cn('input', error && 'border-red-400', className)}
        {...rest}
      />
    </FieldWrap>
  );
});

export const Checkbox = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & { label: string; description?: string }
>(function Checkbox({ label, description, id, ...rest }, ref) {
  const { t } = useDashboardLang();
  const auto = useId();
  const fid = id ?? rest.name ?? auto;
  return (
    <label
      htmlFor={fid}
      className="sb-check-card flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200/90 bg-white/80 p-3.5 transition hover:border-orange-300/80 hover:bg-orange-50/30 has-[:checked]:border-orange-400/70 has-[:checked]:bg-orange-50/55 [[data-sb-theme='obsidian']_&]:border-white/15 [[data-sb-theme='obsidian']_&]:bg-white/[0.04] [[data-sb-theme='obsidian']_&]:hover:border-orange-400/45 [[data-sb-theme='obsidian']_&]:has-[:checked]:border-orange-400/60 [[data-sb-theme='obsidian']_&]:has-[:checked]:bg-orange-500/15"
    >
      <input
        ref={ref}
        id={fid}
        type="checkbox"
        className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-brand-red"
        {...rest}
      />
      <span>
        <span className="block text-sm font-semibold text-slate-800 [[data-sb-theme='obsidian']_&]:text-slate-100">
          {t(label)}
        </span>
        {description && (
          <span className="mt-0.5 block text-xs text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
            {t(description)}
          </span>
        )}
      </span>
    </label>
  );
});
