import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Bell, ChevronDown, ChevronRight, LogOut, MapPin, Menu, Moon, Search, Sun } from 'lucide-react';
import type { SbThemeMode } from '@sombill/shared-hooks/useSbTheme';
import { useRealtimeHealth } from '@sombill/shared-hooks/useRealtime';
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
        <ol className="sb-crumbs truncate">
          {(crumbs && crumbs.length > 0 ? crumbs : [{ label: title }]).map((c, i) => (
            <li key={i} className="flex min-w-0 items-center gap-1.5">
              {i > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-50" aria-hidden />}
              {c.to ? (
                <Link to={c.to} className="truncate">
                  {c.label}
                </Link>
              ) : (
                <span className="truncate" aria-current="page">
                  {c.label}
                </span>
              )}
            </li>
          ))}
        </ol>
      </nav>

      <div className="sb-pos-right">
        {onOpenSearch && (
          <button type="button" className="sb-search" onClick={onOpenSearch} aria-label="Search pages and actions">
            <Search className="h-4 w-4 shrink-0" aria-hidden />
            <span>Search…</span>
            <kbd className="sb-kbd" aria-hidden>
              {searchShortcut}
            </kbd>
          </button>
        )}
        {children}
        <ThemeToggle mode={themeMode} onToggle={onToggleTheme} />
        <Link to={notificationsTo} className="sb-icon-btn" aria-label={`Notifications (${unread} unread)`}>
          {unread > 0 && <span className="sb-bell-ping" aria-hidden />}
          <Bell className="h-[18px] w-[18px]" aria-hidden />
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
                  <span className="sb-account-sync" data-state={health}>
                    <i aria-hidden />{' '}
                    {health === 'live' ? 'Live sync' : health === 'connecting' ? 'Connecting…' : 'Offline'}
                  </span>
                </div>
              </div>

              {accountItems.length > 0 && (
                <div className="sb-account-group">
                  {accountItems.map((item, idx) => {
                    const Icon = item.icon;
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
                          <span className="block text-[13px] font-semibold leading-tight">{item.label}</span>
                          {item.description && (
                            <span className="sb-account-item-desc block truncate text-[11px]">{item.description}</span>
                          )}
                        </span>
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-40" aria-hidden />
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
