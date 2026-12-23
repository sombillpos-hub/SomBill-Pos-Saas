import { useEffect, useMemo, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Building2, FileSearch, Radio, Settings, Sparkles, UserCircle } from 'lucide-react';
import { useHotkeys } from 'react-hotkeys-hook';
import '@fontsource-variable/inter';
import '@fontsource-variable/outfit';
import '@fontsource-variable/jetbrains-mono';
import { useAuth } from '@sombill/shared-hooks/AuthContext';
import { useSbTheme } from '@sombill/shared-hooks/useSbTheme';
import { SbSkinProvider } from '@sombill/shared-ui/skin/SbSkin';
import { ConfirmDialog } from '@sombill/shared-ui/ui/ConfirmDialog';
import { AmbientBackdrop } from '@sombill/shared-ui/shell/AmbientBackdrop';
import { ShellSidebar } from '@sombill/shared-ui/shell/ShellSidebar';
import { ShellTopbar } from '@sombill/shared-ui/shell/ShellTopbar';
import { ShellFooter } from '@sombill/shared-ui/shell/ShellFooter';
import { CommandPalette } from '@sombill/shared-ui/shell/CommandPalette';
import { ThemeToggle } from '@sombill/shared-ui/shell/ThemeToggle';
import { TeamNotificationBell } from '@sombill/shared-ui/shell/TeamNotificationBell';
import { AiCopilotWidget } from '@sombill/shared-ui/ai/AiCopilotWidget';
import { HqProvider, useHq } from '../features/HqContext';
import { HQ, SUPER_ADMIN_NAV, crumbsFor } from './navigation';
import { BranchSwitcher } from '../components/BranchSwitcher';
import { BroadcastModal } from '../components/BroadcastModal';

const COLLAPSE_KEY = 'sombill.hq.collapsed';
const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent);

export function SuperAdminLayout() {
  return (
    <SbSkinProvider skin="ember">
      <HqProvider>
        <Shell />
      </HqProvider>
    </SbSkinProvider>
  );
}

function Shell() {
  const { mode: themeMode, toggle: toggleTheme } = useSbTheme(true, 'dark');
  const { profile, signOut, leaveBranch } = useAuth();
  const { org, live, alerts, branches } = useHq();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [broadcastOpen, setBroadcastOpen] = useState(false);

  // Being at HQ means not being inside a branch.
  useEffect(() => {
    leaveBranch();
  }, [leaveBranch]);
  useEffect(() => setMobileOpen(false), [location.pathname]);
  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0');
    } catch {
      /* storage unavailable */
    }
  }, [collapsed]);
  useHotkeys(
    'mod+k',
    (e) => {
      e.preventDefault();
      setPaletteOpen((o) => !o);
    },
    { enableOnFormTags: true },
  );

  const registers = live.reduce((n, b) => n + b.open_cashier_shifts, 0);
  const crumbs = useMemo(() => crumbsFor(location.pathname), [location.pathname]);
  const badge = (to: string) =>
    to === `${HQ}/branches`
      ? branches.length
      : to === `${HQ}/terminals`
        ? registers
        : to === `${HQ}/audit`
          ? alerts.length
          : 0;
  const doLogout = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <div
      className="sb-app-root sa-root manager-dashboard-root dashboard-container flex min-h-screen"
      data-app="super-admin"
      data-collapsed={collapsed}
    >
      <AmbientBackdrop />
      <ShellSidebar
        items={SUPER_ADMIN_NAV}
        homeTo={HQ}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        onLogout={() => setConfirmLogout(true)}
        subtitle="Group HQ"
        note="SomLink Technology · Trusted Hospitality Partner"
        navLabel="Super Admin navigation"
        badge={badge}
        crown
        branchName="SomBill Group HQ"
        branchMeta={`${branches.length} branch${branches.length === 1 ? '' : 'es'} · ${registers} open`}
      />
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-[100] lg:hidden">
          <div
            className="absolute inset-0"
            style={{ background: 'rgba(4,1,2,.7)', backdropFilter: 'blur(6px)' }}
            onClick={() => setMobileOpen(false)}
          />
          <ShellSidebar
            variant="drawer"
            items={SUPER_ADMIN_NAV}
            homeTo={HQ}
            onClose={() => setMobileOpen(false)}
            onLogout={() => {
              setMobileOpen(false);
              setConfirmLogout(true);
            }}
            subtitle="Group HQ"
            navLabel="Super Admin navigation"
            badge={badge}
            crown
            branchName="SomBill Group HQ"
            branchMeta={`${branches.length} branch${branches.length === 1 ? '' : 'es'} · ${registers} open`}
          />
        </div>
      )}

      <div className="sb-content flex min-w-0 flex-1 flex-col">
        <ShellTopbar
          crumbs={crumbs}
          onOpenMenu={() => setMobileOpen(true)}
          onOpenSearch={() => setPaletteOpen(true)}
          searchShortcut={IS_MAC ? '⌘K' : 'Ctrl K'}
          actions={
            <>
              <BranchSwitcher />
              <button
                type="button"
                className="sa-broadcast"
                onClick={() => setBroadcastOpen(true)}
                aria-label="Broadcast to staff"
                title="Broadcast to staff"
              >
                <Radio className="h-4 w-4" aria-hidden /> <span className="sa-btn-label">Broadcast</span>
              </button>
              <TeamNotificationBell homePath={HQ} />
              <ThemeToggle mode={themeMode} onToggle={toggleTheme} />
            </>
          }
          orgName={org.name}
          userName={profile?.full_name || profile?.email || 'Super Admin'}
          userEmail={profile?.email ?? undefined}
          userLine="Owner / Group CEO"
          avatarUrl={profile?.avatar_url}
          initial={(profile?.full_name || 'O').slice(0, 1).toUpperCase()}
          themeMode={themeMode}
          onToggleTheme={toggleTheme}
          onLogout={() => setConfirmLogout(true)}
          accountItems={[
            {
              label: 'Multi-Branch Fleet',
              description: `${branches.length} active branches`,
              icon: Building2,
              onClick: () => navigate(`${HQ}/branches`),
            },
            {
              label: 'Audit & Anti-Fraud',
              description: alerts.length ? `${alerts.length} open alerts` : 'Review security stream',
              icon: FileSearch,
              onClick: () => navigate(`${HQ}/audit`),
            },
            {
              label: 'SaaS Subscription',
              description: `${org.plan} plan & branch quota`,
              icon: Sparkles,
              onClick: () => navigate(`${HQ}/licenses`),
            },
            {
              label: 'Platform Controls',
              description: 'Group currency, FX & governance',
              icon: Settings,
              onClick: () => navigate(`${HQ}/settings`),
            },
            {
              label: 'My Profile',
              description: 'Profile photo, details & password',
              icon: UserCircle,
              onClick: () => navigate(`${HQ}/profile`),
            },
          ]}
        />
        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
          {(org.license_status === 'past_due' ||
            org.license_status === 'suspended' ||
            (org.license_expires_at &&
              new Date(org.license_expires_at).getTime() - Date.now() < 7 * 86_400_000)) && (
            <div
              role="status"
              className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs font-semibold text-red-700 [[data-sb-theme='obsidian']_&]:text-red-200"
            >
              <span>
                {org.license_status === 'suspended'
                  ? 'SaaS License suspended — renew immediately to restore branch operations.'
                  : org.license_status === 'past_due'
                    ? 'Subscription payment is past due — please settle your invoice.'
                    : `Your SomBill ${org.plan} license expires soon (${org.license_expires_at?.slice(0, 10)}).`}
              </span>
              <Link
                to={`${HQ}/licenses`}
                className="rounded-lg bg-gradient-to-r from-[#dc2626] to-[#f97316] px-3 py-1.5 text-xs font-bold text-white no-underline shadow-sm"
              >
                Manage Subscription →
              </Link>
            </div>
          )}
          <div key={location.pathname} className="sb-page-enter">
            <Outlet />
          </div>
          <ShellFooter
            product="SomBill Enterprise OS"
            company="SomLink Technology"
            extra={
              <p className="df-meta">
                {alerts.length ? `${alerts.length} open alert${alerts.length === 1 ? '' : 's'}` : 'No open alerts'}
              </p>
            }
          />
        </main>
      </div>

      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        items={SUPER_ADMIN_NAV}
        themeMode={themeMode}
        onToggleTheme={toggleTheme}
        onSelect={(to) => {
          setPaletteOpen(false);
          navigate(to);
        }}
      />
      <BroadcastModal open={broadcastOpen} onClose={() => setBroadcastOpen(false)} />
      <ConfirmDialog
        open={confirmLogout}
        title="Sign out?"
        message="You will need to sign in again to reach the group HQ."
        confirmLabel="Sign out"
        onConfirm={doLogout}
        onClose={() => setConfirmLogout(false)}
      />
      <AiCopilotWidget organizationId={org.id} workspaceLabel={org.name} />
    </div>
  );
}
