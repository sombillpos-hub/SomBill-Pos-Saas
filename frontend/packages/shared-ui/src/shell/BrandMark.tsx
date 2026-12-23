import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

const DEFAULT_LOGO_SRC = '/branding/sombill-logo.jpg';

/**
 * Brand lockup for the dashboard shell: displays the business's own uploaded logo & name
 * when configured, falling back cleanly to the official SomBill logo & wordmark.
 */
export function BrandMark({
  to,
  collapsed,
  subtitle,
  crown,
  logoUrl,
  brandName,
}: {
  to: string;
  collapsed?: boolean;
  subtitle?: string;
  /** Gold revolving crown badge (Super Admin). */
  crown?: boolean;
  /** Optional custom business logo URL. */
  logoUrl?: string | null;
  /** Optional custom business name (replaces "SomBill" in tenant workspaces). */
  brandName?: string;
}) {
  const src = logoUrl || DEFAULT_LOGO_SRC;
  const [state, setState] = useState<'loading' | 'mark' | 'wordmark' | 'missing'>('loading');
  useEffect(() => {
    setState('loading');
  }, [src]);

  const showImage = state !== 'missing';
  const customTitle =
    brandName && brandName.trim() && !/^sombill(\s+(pos|group hq))?$/i.test(brandName.trim())
      ? brandName.trim()
      : null;

  return (
    <Link to={to} className="sb-brand" aria-label={customTitle ? `${customTitle} home` : 'SomBill home'}>
      <span className="sb-brand-mark" aria-hidden>
        <span className="sb-brand-glow" />
        {state === 'missing' && (
          <span className="sb-brand-tile">{(customTitle || 'S').slice(0, 1).toUpperCase()}</span>
        )}
        {showImage && state !== 'wordmark' && (
          <img
            src={src}
            alt={customTitle || 'SomBill'}
            className="sb-brand-img rounded-xl object-cover shadow-md ring-1 ring-white/15"
            style={state === 'loading' ? { opacity: 0, position: 'absolute' } : undefined}
            onLoad={() => setState('mark')}
            onError={() => setState('missing')}
          />
        )}
        {state === 'wordmark' && <img src={src} alt="" className="sb-brand-img" style={{ width: 'auto' }} />}
        {crown && <span className="sb-brand-crown">👑</span>}
      </span>
      {!collapsed && state !== 'wordmark' && (
        <span className="sb-brand-stack min-w-0">
          <span className="sb-brand-text truncate">
            {customTitle ? (
              <b>{customTitle}</b>
            ) : (
              <>
                Som<b>Bill</b>
              </>
            )}
          </span>
          {subtitle && <span className="sb-brand-sub">{subtitle}</span>}
        </span>
      )}
    </Link>
  );
}
