import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { NavLink } from 'react-router-dom';
import { ArrowRight, ChevronDown, Link2, LogOut, Search, ShieldCheck, X, type LucideIcon } from 'lucide-react';
import { cn } from '@sombill/shared-utils/cn';
import { prefetchRoute } from '@sombill/shared-utils/routePrefetch';
import { useDashboardLang } from '@sombill/shared-hooks/useDashboardLang';
import { BrandMark } from './BrandMark';

export interface ShellNavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  group?: string;
  /** Match the route exactly (e.g. a dashboard at the app root). */
  end?: boolean;
}

interface Props {
  items: ShellNavItem[];
  homeTo: string;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onLogout: () => void;
  /** `drawer` renders inside a mobile overlay instead of fixed to the viewport. */
  variant?: 'fixed' | 'drawer';
  onClose?: () => void;
  subtitle?: string;
  note?: string;
  /** Accessible name of the navigation landmark. */
  navLabel?: string;
  /** Optional count shown at the end of a link (queues, unread items). */
  badge?: (to: string) => number;
  /** Gold crown on the brand mark (Super Admin). */
  crown?: boolean;
  /** Optional branch / workspace context card shown below the brand header. */
  branchName?: string;
  branchMeta?: string;
  /** Optional custom business logo URL shown in the sidebar brand mark. */
  brandLogoUrl?: string | null;
}

function SidebarToggleIcon({ collapsed }: { collapsed: boolean }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      className="h-[17px] w-[17px] sb-collapse-svg"
    >
      {/* Sculpted sidebar dock rail */}
      <rect
        x="2.5"
        y="3.5"
        width="4"
        height="13"
        rx="1.8"
        fill="currentColor"
        fillOpacity="0.24"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      {/* Kinetic double-chevron */}
      {collapsed ? (
        <g className="sb-collapse-chevron">
          <path
            d="M9.5 6.5L13 10L9.5 13.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M13.5 6.5L17 10L13.5 13.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity="0.6"
          />
        </g>
      ) : (
        <g className="sb-collapse-chevron">
          <path
            d="M13 6.5L9.5 10L13 13.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M17 6.5L13.5 10L17 13.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity="0.6"
          />
        </g>
      )}
    </svg>
  );
}

/** Floating glass sidebar: grouped navigation, glowing active state, quick menu search, collapse control. */
export function ShellSidebar({
  items,
  homeTo,
  collapsed = false,
  onToggleCollapse,
  onLogout,
  variant = 'fixed',
  onClose,
  subtitle,
  note,
  navLabel = 'Main navigation',
  badge,
  crown,
  branchName,
  brandLogoUrl,
}: Props) {
  const { t } = useDashboardLang();
  const [closedGroups, setClosedGroups] = useState<Record<string, boolean>>({});
  const [menuQuery, setMenuQuery] = useState('');
  const [hoverTip, setHoverTip] = useState<{ label: string; top: number; left: number; count?: number } | null>(null);

  useEffect(() => {
    if (!collapsed) setHoverTip(null);
    if (collapsed) setMenuQuery('');
  }, [collapsed]);

  const sections = useMemo(() => {
    const q = menuQuery.trim().toLowerCase();
    const filtered = q
      ? items.filter((item) => item.label.toLowerCase().includes(q) || item.group?.toLowerCase().includes(q))
      : items;
    const out: Array<{ group?: string; items: ShellNavItem[] }> = [];
    for (const item of filtered) {
      const last = out[out.length - 1];
      if (last && last.group === item.group) last.items.push(item);
      else out.push({ group: item.group, items: [item] });
    }
    return out;
  }, [items, menuQuery]);

  const toggleGroup = (g: string) => setClosedGroups((prev) => ({ ...prev, [g]: !prev[g] }));

  return (
    <aside
      className={cn('sb-sidebar no-print', variant === 'drawer' && 'sb-sidebar--drawer')}
      data-collapsed={collapsed}
    >
      <div className="sb-sidebar-head">
        <BrandMark
          to={homeTo}
          collapsed={collapsed}
          subtitle={subtitle}
          crown={crown}
          logoUrl={brandLogoUrl}
          brandName={branchName}
        />
        {variant === 'fixed' && onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="sb-collapse-btn"
          >
            <SidebarToggleIcon collapsed={collapsed} />
          </button>
        )}
        {variant === 'drawer' && (
          <button type="button" onClick={onClose} aria-label="Close menu" className="sb-icon-btn">
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {!collapsed && (
        <div className="sb-menu-search-wrap">
          <Search className="sb-menu-search-ico h-3.5 w-3.5" aria-hidden />
          <input
            type="text"
            value={menuQuery}
            onChange={(e) => setMenuQuery(e.target.value)}
            placeholder="Search menu…"
            aria-label="Filter sidebar menu"
            className="sb-menu-search-input"
          />
          {menuQuery && (
            <button
              type="button"
              onClick={() => setMenuQuery('')}
              aria-label="Clear menu filter"
              className="sb-menu-search-clear"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      )}

      <nav
        className="sb-nav"
        aria-label={navLabel}
        onScroll={() => setHoverTip(null)}
      >
        {sections.map((sec, idx) => {
          const isDropdown = Boolean(sec.group && sec.items.length > 1 && !menuQuery.trim());
          const isOpen = Boolean(menuQuery.trim()) || !sec.group || !closedGroups[sec.group];
          return (
            <div key={sec.group ?? `sec-${idx}`} className="sb-nav-section">
              {sec.group &&
                (collapsed ? (
                  idx > 0 && <div className="sb-nav-divider" role="presentation" />
                ) : isDropdown ? (
                  <button
                    type="button"
                    className="sb-nav-group-btn"
                    aria-expanded={isOpen}
                    onClick={() => toggleGroup(sec.group!)}
                  >
                    <span>{t(sec.group)}</span>
                    <span className="sb-nav-group-meta">
                      {!isOpen && <span className="sb-nav-group-count">{sec.items.length}</span>}
                      <ChevronDown className={cn('sb-nav-chevron h-3.5 w-3.5', !isOpen && '-rotate-90')} aria-hidden />
                    </span>
                  </button>
                ) : (
                  <p className="sb-nav-group" aria-hidden>
                    {t(sec.group)}
                  </p>
                ))}
              {(collapsed || isOpen) &&
                sec.items.map(({ to, label, icon: Icon, end }) => {
                  const displayLabel = t(label);
                  return (
                    <NavLink
                      key={to}
                      to={to}
                      end={end}
                      onMouseEnter={(e) => {
                        prefetchRoute(to);
                        if (collapsed) {
                          e.currentTarget.removeAttribute('title');
                          const rect = e.currentTarget.getBoundingClientRect();
                          setHoverTip({
                            label: displayLabel,
                            top: rect.top + rect.height / 2,
                            left: rect.right + 14,
                            count: badge?.(to),
                          });
                        }
                      }}
                      onMouseLeave={(e) => {
                        if (collapsed) e.currentTarget.setAttribute('title', displayLabel);
                        setHoverTip(null);
                      }}
                      onFocus={() => prefetchRoute(to)}
                      title={collapsed ? displayLabel : undefined}
                      aria-label={collapsed ? displayLabel : undefined}
                      className={({ isActive }) =>
                        cn('sb-nav-link', isActive && 'active', collapsed && 'sb-nav-link--collapsed')
                      }
                    >
                      <span className="sb-nav-ico" aria-hidden>
                        <Icon className="h-[16px] w-[16px]" />
                      </span>
                      {!collapsed && <span className="truncate">{displayLabel}</span>}
                      {!collapsed && (badge?.(to) ?? 0) > 0 && <span className="sb-nav-badge">{badge?.(to)}</span>}
                    </NavLink>
                  );
                })}
            </div>
          );
        })}
        <div className="sb-nav-divider" role="presentation" />
        <button
          type="button"
          onClick={onLogout}
          onMouseEnter={(e) => {
            if (collapsed) {
              e.currentTarget.removeAttribute('title');
              const rect = e.currentTarget.getBoundingClientRect();
              setHoverTip({ label: 'Logout', top: rect.top + rect.height / 2, left: rect.right + 14 });
            }
          }}
          onMouseLeave={(e) => {
            if (collapsed) e.currentTarget.setAttribute('title', 'Logout');
            setHoverTip(null);
          }}
          title={collapsed ? 'Logout' : undefined}
          aria-label="Logout"
          className={cn(
            'sb-logout-card group relative mt-auto flex w-full shrink-0 items-center gap-3 overflow-hidden transition-all duration-300',
            collapsed ? 'min-h-[48px] justify-center rounded-2xl p-2' : 'min-h-[58px] rounded-2xl px-3 py-2.5',
          )}
        >
          <span
            className="sb-logout-pod flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110"
            aria-hidden
          >
            <LogOut className="h-4 w-4" />
          </span>
          {!collapsed && (
            <>
              <div className="min-w-0 flex-1 text-left">
                <p className="truncate text-[13.5px] font-extrabold tracking-tight text-rose-700 [[data-sb-theme='obsidian']_&]:text-white">
                  Logout
                </p>
                <p className="mt-0.5 truncate text-[10.5px] font-medium text-rose-700/70 [[data-sb-theme='obsidian']_&]:text-rose-200/70">
                  End current session
                </p>
              </div>
              <span
                className="sb-logout-arrow flex h-7 w-7 shrink-0 items-center justify-center rounded-xl transition-all duration-300 group-hover:translate-x-0.5"
                aria-hidden
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </>
          )}
        </button>
      </nav>

      {variant === 'fixed' && !collapsed && (
        <div className="sb-sidebar-foot">
          <div
            className="relative flex items-center gap-3 overflow-hidden rounded-2xl p-3 text-white shadow-lg ring-1 ring-white/10"
            style={{
              background:
                'radial-gradient(120% 100% at 88% 20%, rgba(249,115,22,0.42), transparent 56%), linear-gradient(135deg, #1b0608 0%, #3a0d08 60%, #5c190c 100%)',
            }}
          >
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl shadow-md"
              style={{
                background: 'linear-gradient(135deg, #f97316 0%, #ef4444 100%)',
                boxShadow: '0 8px 18px -6px rgba(249, 115, 22, 0.55)',
              }}
              aria-hidden
            >
              <Link2 className="h-4 w-4 text-white" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-extrabold tracking-tight text-white">
                SomLink Technology
              </p>
              <p className="mt-0.5 flex items-center gap-1 truncate text-[10.5px] font-medium text-orange-100/80">
                <ShieldCheck className="h-3 w-3 shrink-0 text-orange-400" aria-hidden />
                <span>{note?.includes('Trusted') ? 'Trusted Hospitality Partner' : note || 'Trusted Hospitality Partner'}</span>
              </p>
            </div>
          </div>
        </div>
      )}
      {collapsed &&
        hoverTip &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="tooltip"
            className="sb-collapsed-tip"
            style={{ top: hoverTip.top, left: hoverTip.left }}
          >
            <span className="sb-collapsed-tip-arrow" aria-hidden />
            <span className="sb-collapsed-tip-dot" aria-hidden />
            <span className="sb-collapsed-tip-label">{hoverTip.label}</span>
            {(hoverTip.count ?? 0) > 0 && <span className="sb-collapsed-tip-badge">{hoverTip.count}</span>}
          </div>,
          document.body,
        )}
    </aside>
  );
}
