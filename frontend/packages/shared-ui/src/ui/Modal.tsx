import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { FilePenLine, X } from 'lucide-react';
import { cn } from '@sombill/shared-utils/cn';
import { useDashboardLang } from '@sombill/shared-hooks/useDashboardLang';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /** Hide the standard header bar when the body renders its own custom hero header. */
  hideHeader?: boolean;
  className?: string;
}

const SIZES = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' };

let openModalCount = 0;

function syncModalOpenAttr() {
  if (typeof document === 'undefined') return;
  if (openModalCount > 0) {
    document.documentElement.setAttribute('data-sb-modal-open', 'true');
  } else {
    document.documentElement.removeAttribute('data-sb-modal-open');
  }
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  hideHeader = false,
  className,
}: ModalProps) {
  const { t } = useDashboardLang();
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    openModalCount += 1;
    syncModalOpenAttr();
    const first = panel.current?.querySelector<HTMLElement>(
      'input:not([type=hidden]),select,textarea,button[data-autofocus]',
    );
    first?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      openModalCount = Math.max(0, openModalCount - 1);
      syncModalOpenAttr();
      if (openModalCount === 0) {
        document.body.style.overflow = '';
      }
      prev?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div
      data-sb="modal-overlay"
      className="sb-modal-overlay fixed inset-0 z-[120] flex items-end justify-center bg-brand-navy/55 p-0 backdrop-blur-lg sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panel}
        data-sb="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={hideHeader ? undefined : titleId}
        aria-label={hideHeader ? title : undefined}
        className={cn(
          'sb-modal-panel relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl',
          SIZES[size],
          className,
        )}
      >
        <span className="sb-modal-top-beam" aria-hidden />
        {!hideHeader && (
          <div
            data-sb="modal-header"
            className="sb-modal-head flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="sb-modal-ico" aria-hidden>
                <FilePenLine className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <h2 id={titleId} className="sb-modal-title text-lg font-extrabold tracking-tight text-brand-navy">
                  {t(title)}
                </h2>
                {description && <p className="sb-modal-desc mt-0.5 text-xs font-medium text-slate-500">{t(description)}</p>}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="sb-modal-close rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        <div className={cn('sb-modal-body flex-1 overflow-y-auto', hideHeader ? 'p-0' : 'px-6 py-5')}>{children}</div>
        {footer && (
          <div
            data-sb="modal-footer"
            className="sb-modal-foot flex flex-wrap justify-end gap-2.5 border-t border-slate-100 bg-slate-50/60 px-6 py-3.5"
          >
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
