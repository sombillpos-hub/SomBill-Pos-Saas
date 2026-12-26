import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Bell, ChevronDown, ChevronRight, Layers, Lock, LogOut, MapPin, Menu, Moon, Search, ShieldCheck, Sun } from 'lucide-react';
import type { SbThemeMode } from '@sombill/shared-hooks/useSbTheme';
import { useRealtimeHealth } from '@sombill/shared-hooks/useRealtime';
import { useDashboardLang, type DashboardLang } from '@sombill/shared-hooks/useDashboardLang';
import { ConnectionBadge } from './ConnectionBadge';
import { ThemeToggle } from './ThemeToggle';
import type { AccountMenuItem, Crumb } from './ShellTopbar';

interface Props {
  /** App name, e.g. "Cashier POS". */
  title: string;
  /** Breadcrumbs: Dashboard > Current Page. */
  crumbs?: Crumb[];
  /** Restaurant (branch) shown inside account menu. */
  place?: string;
  onOpenMenu: () => void;
  onOpenSearch?: () => void;
  searchShortcut?: string;
  /** Extra status items before the theme switch (e.g. Open Shift on Cashier or Ping Team on Waiter). */
  children?: ReactNode;
  themeMode: SbThemeMode;
  onToggleTheme: () => void;
  notificationsTo: string;
  unread: number;
  userName?: string;
  userEmail?: string;
  userRole?: string;
  avatarUrl?: string | null;
  initial: string;
  accountItems?: AccountMenuItem[];
  onLogout?: () => void;
}

/** 2026 clean operational glass topbar for POS & Kitchen: Breadcrumbs, Search, Role action, Theme, Bell, Profile. */
export function PosTopbar({
  title,
  crumbs,
  place,
  onOpenMenu,
  onOpenSearch,
  searchShortcut = 'Ctrl K',
  children,
  themeMode,
  onToggleTheme,
  notificationsTo,
  unread,
  userName,
  userEmail,
  userRole,
  avatarUrl,
  initial,
  accountItems = [],
  onLogout,
}: Props) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const health = useRealtimeHealth();
  const { lang, setLang, t } = useDashboardLang();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  return (
    <header
      className="sb-topbar sb-topbar--pos no-print"
      data-scrolled={scrolled}
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty('--sb-mx', `${Math.round(e.clientX - rect.left)}px`);
      }}
    >
      <span className="sb-aurora" aria-hidden />
      <button type="button" className="sb-icon-btn sb-menu-btn" onClick={onOpenMenu} aria-label="Open menu">
        <Menu className="h-5 w-5" />
      </button>

      <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
        <ol className="sb-crumbs sb-crumbs-capsule truncate">
          {(crumbs && crumbs.length > 0 ? crumbs : [{ label: title }]).map((c, i, arr) => {
            const isLast = i === arr.length - 1;
            const isRoot = i === 0;
            return (
              <li key={i} className="flex min-w-0 items-center gap-1.5">
                {i > 0 && <ChevronRight className="sb-crumb-sep h-3.5 w-3.5 shrink-0" aria-hidden />}
                {c.to ? (
                  <Link to={c.to} className="sb-crumb-link inline-flex min-w-0 items-center gap-1.5 truncate">
                    {isRoot && (
                      <span className="sb-crumb-ico" aria-hidden>
                        <Layers className="h-3 w-3" />
                      </span>
                    )}
                    <span className="truncate">{c.label}</span>
                  </Link>
                ) : (
                  <span
                    className={
                      isLast
                        ? 'sb-crumb-active inline-flex min-w-0 items-center gap-1.5 truncate'
                        : 'sb-crumb-link inline-flex min-w-0 items-center gap-1.5 truncate'
                    }
                    aria-current={isLast ? 'page' : undefined}
                  >
                    {isRoot && !isLast && (
                      <span className="sb-crumb-ico" aria-hidden>
                        <Layers className="h-3 w-3" />
                      </span>
                    )}
                    {isLast && <span className="sb-crumb-dot" aria-hidden />}
                    <span className="truncate">{c.label}</span>
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="sb-pos-right">
        {onOpenSearch && (
          <button type="button" className="sb-search" onClick={onOpenSearch} aria-label="Search pages and actions">
            <span className="sb-search-ico" aria-hidden>
              <Search className="h-3.5 w-3.5 shrink-0" />
            </span>
            <span className="sb-search-text">{t('Search…')}</span>
            <kbd className="sb-kbd" aria-hidden>
              {searchShortcut}
            </kbd>
          </button>
        )}
        {health !== 'live' && <ConnectionBadge />}
        <div
          className="hidden items-center rounded-xl border border-slate-200/80 bg-white/75 p-0.5 text-[11px] font-bold shadow-xs sm:inline-flex [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.04]"
          role="group"
          aria-label="Dashboard language"
        >
          {(['en', 'so', 'ar'] as DashboardLang[]).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setLang(code)}
              className={
                lang === code
                  ? 'rounded-lg bg-brand-orange px-2 py-1 text-white shadow-xs transition-all'
                  : 'rounded-lg px-2 py-1 text-slate-500 transition-colors hover:text-brand-navy [[data-sb-theme="obsidian"]_&]:text-slate-400 [[data-sb-theme="obsidian"]_&]:hover:text-white'
              }
            >
              {code.toUpperCase()}
            </button>
          ))}
        </div>
        {children}
        <ThemeToggle mode={themeMode} onToggle={onToggleTheme} />
        <Link
          to={notificationsTo}
          className="sb-icon-btn sb-alerts-btn"
          aria-label={`Notifications (${unread} unread)`}
        >
          {unread > 0 && <span className="sb-bell-ping" aria-hidden />}
          <Bell className="h-[16px] w-[16px] shrink-0" aria-hidden />
          <span className="hidden text-[12.5px] font-bold tracking-tight sm:inline">{t('Alerts')}</span>
          {unread > 0 && <span className="sb-bell-badge">{unread > 9 ? '9+' : unread}</span>}
        </Link>

        <div ref={menuRef} className="relative">
          <button
            type="button"
            className="sb-account-trigger"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label="Account menu"
            onClick={() => setMenuOpen((o) => !o)}
          >
            <span className="sb-avatar-wrap">
              {avatarUrl ? (
                <img src={avatarUrl} alt="" className="sb-avatar" />
              ) : (
                <span className="sb-avatar" aria-hidden>
                  {initial}
                </span>
              )}
              <span className="sb-avatar-dot" data-state={health} aria-hidden />
            </span>
            <span className="sb-account-meta">
              <span className="sb-avatar-org">{userName || title}</span>
              <span className="sb-avatar-role">{userRole}</span>
            </span>
            <ChevronDown className={`sb-account-chev h-4 w-4 ${menuOpen ? 'rotate-180' : ''}`} aria-hidden />
          </button>

          {menuOpen && (
            <div className="sb-account-menu" role="menu" aria-label="Account options">
              <div className="sb-account-head">
                <div className="flex items-center gap-3">
                  {avatarUrl ? (
                    <img src={avatarUrl} alt="" className="sb-avatar h-10 w-10" />
                  ) : (
                    <span className="sb-avatar h-10 w-10 text-base" aria-hidden>
                      {initial}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="sb-account-name truncate">{userName || title}</p>
                    {userEmail && <p className="sb-account-email truncate">{userEmail}</p>}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  {place && (
                    <span className="sb-account-org-pill inline-flex items-center gap-1.5 truncate">
                      <MapPin className="h-3 w-3 shrink-0 opacity-80" aria-hidden />
                      <span className="truncate">{place}</span>
                    </span>
                  )}
                  {userRole && (
                    <span className="sb-account-role-pill inline-flex items-center gap-1 truncate">
                      <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden />
                      <span className="truncate">{userRole}</span>
                    </span>
                  )}
                  <span className="sb-account-sync" data-state={health}>
                    <i aria-hidden />{' '}
                    {health === 'live' ? t('Live sync') : health === 'connecting' ? t('Connecting…') : t('Offline')}
                  </span>
                </div>
              </div>

              {accountItems.length > 0 && (
                <div className="sb-account-group">
                  {accountItems.map((item, idx) => {
                    const Icon = item.icon;
                    const isCmd = item.label.toLowerCase().includes('command');
                    return (
                      <button
                        key={item.label}
                        type="button"
                        role="menuitem"
                        className={`sb-account-item${idx === 0 ? ' sb-account-item--featured' : ''}`}
                        onClick={() => {
                          setMenuOpen(false);
                          item.onClick();
                        }}
                      >
                        <span className="sb-account-item-ico" aria-hidden>
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0 flex-1 text-left">
                          <span className="block text-[13px] font-semibold leading-tight">{t(item.label)}</span>
                          {item.description && (
                            <span className="sb-account-item-desc block truncate text-[11px]">{item.description}</span>
                          )}
                        </span>
                        {isCmd ? (
                          <span className="inline-flex shrink-0 items-center gap-1" aria-hidden>
                            <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                              Ctrl
                            </kbd>
                            <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                              K
                            </kbd>
                          </span>
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-40" aria-hidden />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="sb-account-group">
                <button
                  type="button"
                  role="menuitem"
                  className="sb-account-item"
                  onClick={() => {
                    onToggleTheme();
                    setMenuOpen(false);
                  }}
                >
                  <span className="sb-account-item-ico sb-account-item-ico--theme" aria-hidden>
                    {themeMode === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                  </span>
                  <span className="min-w-0 flex-1 text-left">
                    <span className="block text-[13px] font-semibold leading-tight">
                      {themeMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                    </span>
                    <span className="sb-account-item-desc block text-[11px]">
                      {themeMode === 'dark' ? 'Clean porcelain theme' : 'Obsidian Ruby dark theme'}
                    </span>
                  </span>
                  <span className="sb-account-switch" data-checked={themeMode === 'dark'} aria-hidden>
                    <span />
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="sb-account-item"
                  onClick={() => {
                    setMenuOpen(false);
                    window.dispatchEvent(
                      new KeyboardEvent('keydown', { key: 'l', ctrlKey: true, shiftKey: true, bubbles: true }),
                    );
                  }}
                >
                  <span className="sb-account-item-ico sb-account-item-ico--lock" aria-hidden>
                    <Lock className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1 text-left">
                    <span className="block text-[13px] font-semibold leading-tight">Lock screen</span>
                    <span className="sb-account-item-desc block text-[11px]">Secure terminal immediately</span>
                  </span>
                  <kbd className="rounded border border-slate-200/80 bg-slate-50/90 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600 [[data-sb-theme='obsidian']_&]:border-white/15 [[data-sb-theme='obsidian']_&]:bg-white/10 [[data-sb-theme='obsidian']_&]:text-slate-200">
                    Ctrl+Shift+L
                  </kbd>
                </button>
              </div>

              {onLogout && (
                <div className="sb-account-group">
                  <button
                    type="button"
                    role="menuitem"
                    className="sb-account-item sb-account-item--danger"
                    onClick={() => {
                      setMenuOpen(false);
                      onLogout();
                    }}
                  >
                    <span className="sb-account-item-ico" aria-hidden>
                      <LogOut className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1 text-left">
                      <span className="block text-[13px] font-semibold leading-tight">Sign out</span>
                      <span className="sb-account-item-desc block text-[11px]">End current shift session</span>
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
