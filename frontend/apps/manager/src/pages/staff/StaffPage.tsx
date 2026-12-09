import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Activity,
  ChefHat,
  Clock,
  CreditCard,
  Download,
  KeyRound,
  LayoutGrid,
  List,
  Plus,
  ShieldCheck,
  UserCheck,
  UserCog,
  UserPlus,
  UserX,
  Users,
  Utensils,
} from 'lucide-react';
import { useAuth, useRestaurant } from '@sombill/shared-hooks/AuthContext';
import { useQuery } from '@sombill/shared-hooks/useQuery';
import { useStaffDirectory, type StaffEntry } from '@sombill/shared-hooks/useStaffDirectory';
import { supabase } from '@sombill/api-client/supabase';
import { staffSchema, nullIfEmpty, type StaffForm } from '@sombill/shared-types/schemas';
import { fetchAudit } from '@sombill/api-client/queries';
import { formatDateTime, ROLE_LABEL } from '@sombill/shared-utils/format';
import { downloadCsv } from '@sombill/shared-utils/csv';
import { cn } from '@sombill/shared-utils/cn';
import type { AppRole } from '@sombill/shared-types/types';
import { Badge, Card, EmptyState, ErrorState, PageHeader, Skeleton, StatCard } from '@sombill/shared-ui/ui/Feedback';
import { DataTable, type Column } from '@sombill/shared-ui/ui/DataTable';
import { SearchInput } from '@sombill/shared-ui/ui/Filters';
import { Button } from '@sombill/shared-ui/ui/Button';
import { Input, Select } from '@sombill/shared-ui/ui/Field';
import { Modal } from '@sombill/shared-ui/ui/Modal';
import { ConfirmDialog } from '@sombill/shared-ui/ui/ConfirmDialog';
import { useToast } from '@sombill/shared-ui/ui/Toast';
import { IconBtn } from '@sombill/manager/pages/menu/ProductsPage';
import { describeAudit } from '@sombill/manager/pages/dashboard/DashboardPage';

/** Calls the manage-staff Edge Function. The service-role key lives only on the server. */
export async function staffAction(body: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await supabase.functions.invoke('manage-staff', { body });
  if (error) {
    let msg = error.message;
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === 'function') {
      try {
        const j = (await ctx.json()) as { error?: string };
        if (j.error) msg = j.error;
      } catch {
        /* keep generic */
      }
    }
    throw new Error(msg);
  }
  return data;
}

const ROLE_AVATAR_BG: Record<AppRole, string> = {
  manager: 'from-[#dc2626] to-[#f97316]',
  cashier: 'from-sky-600 to-blue-500',
  waiter: 'from-emerald-600 to-teal-500',
  kitchen: 'from-amber-600 to-orange-500',
};

export default function StaffPage() {
  const r = useRestaurant();
  const { session } = useAuth();
  const toast = useToast();
  const staff = useStaffDirectory(r.id);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'' | AppRole>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended' | 'on_shift'>('all');
  const [view, setView] = useState<'list' | 'cards'>(() => {
    try {
      return localStorage.getItem('sombill.manager.staff.view') === 'cards' ? 'cards' : 'list';
    } catch {
      return 'list';
    }
  });
  const [creating, setCreating] = useState(false);
  const [activityFor, setActivityFor] = useState<StaffEntry | null>(null);
  const [confirm, setConfirm] = useState<{ kind: 'suspend' | 'activate' | 'reset'; m: StaffEntry } | null>(null);
  const [recoveryLink, setRecoveryLink] = useState<{ name: string; email: string; url: string } | null>(null);
  const me = session?.user.id;

  const changeView = (next: 'list' | 'cards') => {
    setView(next);
    try {
      localStorage.setItem('sombill.manager.staff.view', next);
    } catch {
      /* ignore */
    }
  };

  const activeShifts = useQuery(async () => {
    const res = await supabase
      .from('staff_shifts')
      .select('user_id')
      .eq('restaurant_id', r.id)
      .is('ended_at', null);
    if (res.error || !res.data) return new Set<string>();
    return new Set((res.data as { user_id: string }[]).map((row) => row.user_id));
  }, [r.id]);

  const rows = useMemo(() => {
    const t = search.trim().toLowerCase();
    return (staff.data ?? [])
      .filter((m) => {
        if (roleFilter && m.role !== roleFilter) return false;
        if (statusFilter === 'active' && m.status !== 'active') return false;
        if (statusFilter === 'suspended' && m.status !== 'suspended') return false;
        if (statusFilter === 'on_shift' && !(activeShifts.data?.has(m.user_id) ?? false)) return false;
        if (t && ![m.profile?.full_name, m.profile?.email, m.profile?.phone].some((v) => v?.toLowerCase().includes(t)))
          return false;
        return true;
      })
      .sort((a, b) =>
        a.status === b.status
          ? (a.profile?.full_name ?? a.profile?.email ?? '').localeCompare(b.profile?.full_name ?? b.profile?.email ?? '')
          : a.status === 'active'
            ? -1
            : 1,
      );
  }, [staff.data, search, roleFilter, statusFilter, activeShifts.data]);

  const changeRole = async (m: StaffEntry, role: AppRole) => {
    try {
      await staffAction({ action: 'update_role', member_id: m.id, role });
      toast.success(`${m.profile?.full_name ?? 'Staff member'} is now ${ROLE_LABEL[role].toLowerCase()}.`);
      await staff.reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };

  const runConfirm = async (reason: string) => {
    if (!confirm) return;
    const { kind, m } = confirm;
    if (kind === 'reset') {
      const res = (await staffAction({
        action: 'reset_password',
        member_id: m.id,
        redirect_to: `${window.location.origin}/reset-password`,
      })) as { sent?: boolean; rate_limited?: boolean; action_link?: string };
      if (res?.action_link) {
        setRecoveryLink({
          name: m.profile?.full_name || m.profile?.email || 'Staff member',
          email: m.profile?.email || '',
          url: res.action_link,
        });
        toast.info('Email rate limit reached — generated a direct one-time reset link to share.');
      } else {
        toast.success(`Password reset email sent to ${m.profile?.email}.`);
      }
    } else {
      await staffAction({
        action: 'set_status',
        member_id: m.id,
        status: kind === 'suspend' ? 'suspended' : 'active',
        reason,
      });
      toast.success(`${m.profile?.full_name} ${kind === 'suspend' ? 'suspended' : 'reactivated'}.`);
    }
    setConfirm(null);
    await staff.reload();
  };

  const columns: Column<StaffEntry>[] = [
    {
      key: 'name',
      header: 'Employee',
      cell: (m) => {
        const onShift = activeShifts.data?.has(m.user_id) ?? false;
        const displayName = m.profile?.full_name || m.profile?.email?.split('@')[0] || 'Staff';
        const initial = displayName.slice(0, 1).toUpperCase();
        return (
          <div className="flex items-center gap-3">
            <div className="relative shrink-0">
              <div
                className={cn(
                  'flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br text-sm font-extrabold text-white shadow-sm',
                  ROLE_AVATAR_BG[m.role],
                )}
              >
                {initial}
              </div>
              {onShift && (
                <span
                  className="absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-white bg-emerald-500 shadow-xs"
                  title="Currently on shift"
                />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="font-bold text-slate-900 [[data-sb-theme='obsidian']_&]:text-white">
                  {displayName} {m.user_id === me && <Badge tone="blue">You</Badge>}
                </p>
                {onShift && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-500/30 [[data-sb-theme='obsidian']_&]:text-emerald-300">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                    On Shift
                  </span>
                )}
              </div>
              <p className="truncate text-xs font-medium text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                {m.profile?.email}
                {m.profile?.phone ? ` · ${m.profile.phone}` : ''}
              </p>
            </div>
          </div>
        );
      },
    },
    {
      key: 'role',
      header: 'Role',
      cell: (m) => (
        <select
          className="input h-8 w-32 py-0 text-xs"
          aria-label={`Role for ${m.profile?.full_name}`}
          value={m.role}
          disabled={m.user_id === me}
          onChange={(e) => void changeRole(m, e.target.value as AppRole)}
        >
          {(Object.keys(ROLE_LABEL) as AppRole[]).map((k) => (
            <option key={k} value={k}>
              {ROLE_LABEL[k]}
            </option>
          ))}
        </select>
      ),
    },
    {
      key: 'status',
      header: 'Account',
      cell: (m) => (
        <Badge tone={m.status === 'active' ? 'green' : 'red'}>{m.status === 'active' ? 'Active' : 'Suspended'}</Badge>
      ),
    },
    {
      key: 'login',
      header: 'Last login',
      cell: (m) => (
        <span className="whitespace-nowrap text-slate-600">
          {m.profile?.last_login_at ? formatDateTime(m.profile.last_login_at, r.timezone) : 'Never'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (m) => (
        <div className="flex justify-end gap-1">
          <IconBtn label="Activity" onClick={() => setActivityFor(m)}>
            <Activity className="h-4 w-4" />
          </IconBtn>
          <IconBtn label="Send password reset" onClick={() => setConfirm({ kind: 'reset', m })}>
            <KeyRound className="h-4 w-4" />
          </IconBtn>
          {m.user_id !== me &&
            (m.status === 'active' ? (
              <IconBtn label="Suspend" onClick={() => setConfirm({ kind: 'suspend', m })}>
                <UserX className="h-4 w-4" />
              </IconBtn>
            ) : (
              <IconBtn label="Reactivate" onClick={() => setConfirm({ kind: 'activate', m })}>
                <UserCheck className="h-4 w-4" />
              </IconBtn>
            ))}
        </div>
      ),
    },
  ];

  const p = r.settings.permissions;
  const allStaff = staff.data ?? [];
  const activeCount = allStaff.filter((m) => m.status === 'active').length;
  const suspendedCount = allStaff.length - activeCount;
  const onShiftCount = allStaff.filter((m) => activeShifts.data?.has(m.user_id)).length;
  const pendingFirstLogin = allStaff.filter((m) => !m.profile?.last_login_at).length;
  const waitersCount = allStaff.filter((m) => m.role === 'waiter').length;
  const cashiersCount = allStaff.filter((m) => m.role === 'cashier').length;
  const kitchenCount = allStaff.filter((m) => m.role === 'kitchen').length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="People · Team & Permissions"
        title="Staff Management"
        description="Invite employees, assign roles and control access. Passwords are set by employees themselves — never visible to managers."
        icon={<Users className="h-6 w-6" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              icon={<Download className="h-4 w-4" />}
              disabled={!rows.length}
              onClick={() =>
                downloadCsv(
                  'staff',
                  ['Name', 'Email', 'Phone', 'Role', 'Status'],
                  rows.map((m) => [
                    m.profile?.full_name ?? '',
                    m.profile?.email ?? '',
                    m.profile?.phone ?? '',
                    ROLE_LABEL[m.role],
                    m.status,
                  ]),
                )
              }
            >
              Export CSV
            </Button>
            <Button icon={<Plus className="h-4 w-4" />} onClick={() => setCreating(true)}>
              Add staff
            </Button>
          </div>
        }
      />

      {/* 3D Bento Team KPI Strip */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard
          featured
          loading={staff.loading && !staff.data}
          tone="orange"
          icon={<Users className="h-5 w-5" />}
          label="Total team"
          value={allStaff.length}
          sub={`${activeCount} active · ${suspendedCount} suspended`}
        />
        <StatCard
          loading={staff.loading && !staff.data}
          tone="green"
          icon={<Clock className="h-5 w-5" />}
          label="On shift right now"
          value={onShiftCount}
          sub="Live active shifts"
        />
        <StatCard
          loading={staff.loading && !staff.data}
          tone="navy"
          icon={<ShieldCheck className="h-5 w-5" />}
          label="Team roles"
          value={`${waitersCount}W · ${cashiersCount}C · ${kitchenCount}K`}
          sub="Waiters · Cashiers · Kitchen"
        />
        <StatCard
          loading={staff.loading && !staff.data}
          tone="red"
          icon={<UserPlus className="h-5 w-5" />}
          label="Awaiting first login"
          value={pendingFirstLogin}
          sub={pendingFirstLogin > 0 ? 'Invited accounts' : 'All staff signed in'}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-4">
        <Card bodyClassName="p-0" className="xl:col-span-3">
          <div className="flex flex-col gap-3 border-b border-slate-200/80 p-4 [[data-sb-theme='obsidian']_&]:border-white/10">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-1 flex-col gap-3 sm:flex-row">
                <SearchInput
                  value={search}
                  onChange={setSearch}
                  placeholder="Search name, email or phone"
                  className="sm:w-72"
                />
                <select
                  className="input h-11 sm:w-44"
                  aria-label="Role filter"
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value as AppRole | '')}
                >
                  <option value="">All roles</option>
                  {(Object.keys(ROLE_LABEL) as AppRole[]).map((k) => (
                    <option key={k} value={k}>
                      {ROLE_LABEL[k]}
                    </option>
                  ))}
                </select>
              </div>
              <div
                className="inline-flex self-start rounded-xl border border-slate-200 bg-slate-100/90 p-1 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/5"
                role="group"
                aria-label="Staff view mode"
              >
                <button
                  type="button"
                  onClick={() => changeView('list')}
                  aria-pressed={view === 'list'}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition',
                    view === 'list'
                      ? "bg-white text-slate-900 shadow-xs [[data-sb-theme='obsidian']_&]:bg-orange-500 [[data-sb-theme='obsidian']_&]:text-white"
                      : "text-slate-600 hover:text-slate-900 [[data-sb-theme='obsidian']_&]:text-slate-300",
                  )}
                >
                  <List className="h-3.5 w-3.5" />
                  List
                </button>
                <button
                  type="button"
                  onClick={() => changeView('cards')}
                  aria-pressed={view === 'cards'}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition',
                    view === 'cards'
                      ? "bg-white text-slate-900 shadow-xs [[data-sb-theme='obsidian']_&]:bg-orange-500 [[data-sb-theme='obsidian']_&]:text-white"
                      : "text-slate-600 hover:text-slate-900 [[data-sb-theme='obsidian']_&]:text-slate-300",
                  )}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  Cards
                </button>
              </div>
            </div>

            {/* Status filter pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['all', 'All team', allStaff.length],
                  ['active', 'Active', activeCount],
                  ['on_shift', 'On shift', onShiftCount],
                  ['suspended', 'Suspended', suspendedCount],
                ] as const
              ).map(([id, label, count]) => {
                const active = statusFilter === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setStatusFilter(id)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition',
                      active
                        ? 'bg-gradient-to-r from-[#dc2626] to-[#f97316] text-white shadow-sm'
                        : "border border-slate-200 bg-white text-slate-700 hover:border-orange-300 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/5 [[data-sb-theme='obsidian']_&]:text-slate-300",
                    )}
                  >
                    <span>{label}</span>
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.5 font-mono text-[10px] font-extrabold',
                        active
                          ? 'bg-white/25 text-white'
                          : "bg-slate-100 text-slate-700 [[data-sb-theme='obsidian']_&]:bg-white/10 [[data-sb-theme='obsidian']_&]:text-slate-200",
                      )}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {view === 'list' ? (
            <DataTable
              columns={columns}
              rows={rows}
              rowKey={(m) => m.id}
              loading={staff.loading && !staff.data}
              error={staff.error}
              onRetry={staff.reload}
              empty={
                <EmptyState
                  title="No staff found"
                  action={
                    <Button icon={<Plus className="h-4 w-4" />} onClick={() => setCreating(true)}>
                      Add staff
                    </Button>
                  }
                />
              }
            />
          ) : (
            <div className="p-4 sm:p-5">
              {staff.error ? (
                <ErrorState message={staff.error} onRetry={staff.reload} />
              ) : staff.loading && !staff.data ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <Skeleton key={i} className="h-48 w-full rounded-2xl" />
                  ))}
                </div>
              ) : !rows.length ? (
                <EmptyState
                  title="No staff found"
                  action={
                    <Button icon={<Plus className="h-4 w-4" />} onClick={() => setCreating(true)}>
                      Add staff
                    </Button>
                  }
                />
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {rows.map((m) => {
                    const onShift = activeShifts.data?.has(m.user_id) ?? false;
                    const displayName = m.profile?.full_name || m.profile?.email?.split('@')[0] || 'Staff';
                    const initial = displayName.slice(0, 1).toUpperCase();
                    return (
                      <article
                        key={m.id}
                        className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-orange-300 hover:shadow-md [[data-sb-theme='obsidian']_&]:border-white/15 [[data-sb-theme='obsidian']_&]:bg-white/[0.04]"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-3">
                              <div className="relative shrink-0">
                                <div
                                  className={cn(
                                    'flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br text-base font-extrabold text-white shadow-sm',
                                    ROLE_AVATAR_BG[m.role],
                                  )}
                                >
                                  {initial}
                                </div>
                                {onShift && (
                                  <span className="absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-white bg-emerald-500" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-extrabold text-slate-900 [[data-sb-theme='obsidian']_&]:text-white">
                                  {displayName} {m.user_id === me && <Badge tone="blue">You</Badge>}
                                </p>
                                <p className="truncate text-xs text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
                                  {m.profile?.email}
                                </p>
                              </div>
                            </div>
                            <Badge tone={m.status === 'active' ? 'green' : 'red'}>
                              {m.status === 'active' ? 'Active' : 'Suspended'}
                            </Badge>
                          </div>

                          <div className="mt-3 space-y-2 rounded-xl border border-slate-100 bg-slate-50/80 p-3 text-xs [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">Role</span>
                              <select
                                className="input h-7 w-28 py-0 text-xs"
                                aria-label={`Card role for ${displayName}`}
                                value={m.role}
                                disabled={m.user_id === me}
                                onChange={(e) => void changeRole(m, e.target.value as AppRole)}
                              >
                                {(Object.keys(ROLE_LABEL) as AppRole[]).map((k) => (
                                  <option key={k} value={k}>
                                    {ROLE_LABEL[k]}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">Phone</span>
                              <span className="font-mono font-medium text-slate-800 [[data-sb-theme='obsidian']_&]:text-slate-200">
                                {m.profile?.phone || '—'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
                                Last login
                              </span>
                              <span className="font-medium text-slate-700 [[data-sb-theme='obsidian']_&]:text-slate-300">
                                {m.profile?.last_login_at ? formatDateTime(m.profile.last_login_at, r.timezone) : 'Never'}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="mt-3 flex items-center justify-end gap-1.5 border-t border-slate-100 pt-2.5 [[data-sb-theme='obsidian']_&]:border-white/10">
                          <IconBtn label="Activity" onClick={() => setActivityFor(m)}>
                            <Activity className="h-4 w-4" />
                          </IconBtn>
                          <IconBtn label="Send password reset" onClick={() => setConfirm({ kind: 'reset', m })}>
                            <KeyRound className="h-4 w-4" />
                          </IconBtn>
                          {m.user_id !== me &&
                            (m.status === 'active' ? (
                              <IconBtn label="Suspend" onClick={() => setConfirm({ kind: 'suspend', m })}>
                                <UserX className="h-4 w-4" />
                              </IconBtn>
                            ) : (
                              <IconBtn label="Reactivate" onClick={() => setConfirm({ kind: 'activate', m })}>
                                <UserCheck className="h-4 w-4" />
                              </IconBtn>
                            ))}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </Card>

        <Card title="Role permissions" action={<ShieldCheck className="h-4 w-4 text-orange-500" />}>
          <ul className="space-y-3 text-xs">
            <li className="rounded-xl border border-slate-200/80 bg-slate-50/75 p-3 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03]">
              <div className="flex items-center gap-2 font-bold text-slate-900 [[data-sb-theme='obsidian']_&]:text-white">
                <UserCog className="h-4 w-4 text-red-500" />
                Manager
              </div>
              <p className="mt-1 leading-relaxed text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                Full access to dashboard, menu, stock, purchasing, expenses, reports and staff.
              </p>
            </li>
            <li className="rounded-xl border border-slate-200/80 bg-slate-50/75 p-3 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03]">
              <div className="flex items-center gap-2 font-bold text-slate-900 [[data-sb-theme='obsidian']_&]:text-white">
                <CreditCard className="h-4 w-4 text-sky-500" />
                Cashier
              </div>
              <p className="mt-1 leading-relaxed text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                Takes payments in Cashier POS.{p.cashier_can_refund ? ' Can refund.' : ''}
                {p.cashier_can_cancel_orders ? ' Can cancel orders.' : ''}
                {p.cashier_can_create_customers ? ' Can add customers.' : ''}
              </p>
            </li>
            <li className="rounded-xl border border-slate-200/80 bg-slate-50/75 p-3 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03]">
              <div className="flex items-center gap-2 font-bold text-slate-900 [[data-sb-theme='obsidian']_&]:text-white">
                <Utensils className="h-4 w-4 text-emerald-500" />
                Waiter
              </div>
              <p className="mt-1 leading-relaxed text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                Creates orders and adds items to unpaid orders in Waiter POS, marks Ready served, requests bills.
                {p.waiter_can_create_customers ? ' Can add customers.' : ''}
                {p.waiter_can_edit_others_orders ? ' Can work on colleagues\u2019 orders.' : ''}
              </p>
            </li>
            <li className="rounded-xl border border-slate-200/80 bg-slate-50/75 p-3 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03]">
              <div className="flex items-center gap-2 font-bold text-slate-900 [[data-sb-theme='obsidian']_&]:text-white">
                <ChefHat className="h-4 w-4 text-amber-500" />
                Kitchen
              </div>
              <p className="mt-1 leading-relaxed text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                Moves orders through Accepted, Preparing and Ready. Cannot create orders or change items.
              </p>
            </li>
          </ul>
          <Link
            to="/settings?tab=permissions"
            className="mt-4 inline-flex w-full items-center justify-center rounded-xl border border-orange-200 bg-orange-50 px-3 py-2 text-xs font-bold text-orange-700 transition hover:bg-orange-100 [[data-sb-theme='obsidian']_&]:border-orange-500/30 [[data-sb-theme='obsidian']_&]:bg-orange-500/15 [[data-sb-theme='obsidian']_&]:text-orange-300"
          >
            Edit permissions
          </Link>
        </Card>
      </div>

      {creating && (
        <CreateStaffModal
          restaurantId={r.id}
          onClose={() => setCreating(false)}
          onDone={async () => {
            setCreating(false);
            await staff.reload();
          }}
        />
      )}
      {activityFor && <ActivityModal member={activityFor} onClose={() => setActivityFor(null)} />}
      <ConfirmDialog
        open={!!confirm}
        danger={confirm?.kind === 'suspend'}
        requireReason={confirm?.kind === 'suspend'}
        title={
          confirm?.kind === 'reset'
            ? 'Send password reset?'
            : confirm?.kind === 'suspend'
              ? `Suspend ${confirm?.m.profile?.full_name}?`
              : `Reactivate ${confirm?.m.profile?.full_name}?`
        }
        message={
          confirm?.kind === 'reset'
            ? `A secure reset link will be emailed to ${confirm.m.profile?.email}. You will not see the new password.`
            : confirm?.kind === 'suspend'
              ? 'They will immediately lose access to all SomBill apps for this restaurant.'
              : 'They will regain access with their current role.'
        }
        confirmLabel={confirm?.kind === 'reset' ? 'Send email' : confirm?.kind === 'suspend' ? 'Suspend' : 'Reactivate'}
        onConfirm={runConfirm}
        onClose={() => setConfirm(null)}
      />
      <Modal
        open={!!recoveryLink}
        onClose={() => setRecoveryLink(null)}
        size="md"
        title={`Direct Reset Link · ${recoveryLink?.name ?? ''}`}
        description="Supabase's built-in email rate limit was reached, so we generated a secure one-time password reset link. Copy and send it via WhatsApp or SMS."
        footer={
          <>
            <Button variant="secondary" onClick={() => setRecoveryLink(null)}>
              Close
            </Button>
            <Button
              variant="orange"
              onClick={() => {
                if (!recoveryLink) return;
                void navigator.clipboard?.writeText(recoveryLink.url);
                toast.success('Reset link copied to clipboard.');
              }}
            >
              Copy reset link
            </Button>
          </>
        }
      >
        {recoveryLink && (
          <div className="space-y-2">
            <p className="text-xs text-slate-500">Account: {recoveryLink.email}</p>
            <textarea
              readOnly
              rows={3}
              className="input font-mono text-xs"
              value={recoveryLink.url}
              onFocus={(e) => e.currentTarget.select()}
            />
          </div>
        )}
      </Modal>
    </div>
  );
}

function CreateStaffModal({
  restaurantId,
  onClose,
  onDone,
}: {
  restaurantId: string;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const toast = useToast();
  const [serverError, setServerError] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<StaffForm>({
    resolver: zodResolver(staffSchema),
    defaultValues: { full_name: '', email: '', phone: '', role: 'waiter' },
  });
  const submit = async (raw: StaffForm) => {
    const v = staffSchema.parse(raw);
    setServerError(null);
    if (password && password.length < 6) {
      setServerError('Password must be at least 6 characters.');
      return;
    }
    try {
      const res = (await staffAction({
        action: 'create',
        restaurant_id: restaurantId,
        full_name: v.full_name,
        email: v.email.toLowerCase(),
        phone: nullIfEmpty(v.phone),
        ...(password ? { password } : {}),
        role: v.role,
        redirect_to: `${window.location.origin}/reset-password`,
      })) as { invited?: boolean; created_with_password?: boolean };
      toast.success(
        res?.created_with_password
          ? `${v.full_name} created with instant login credentials.`
          : res?.invited
            ? `Invitation emailed to ${v.email}.`
            : `${v.full_name} added to your restaurant.`,
      );
      await onDone();
    } catch (e) {
      setServerError(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Add staff member"
      description="New employees receive an email invitation to set their own password."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSubmit(submit)} loading={isSubmitting}>
            Send invitation
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit(submit)} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
        <Input
          label="Full name"
          {...register('full_name')}
          error={errors.full_name?.message}
          required
          wrapClassName="sm:col-span-2"
        />
        <Input label="Email" type="email" {...register('email')} error={errors.email?.message} required />
        <Input label="Phone" type="tel" {...register('phone')} error={errors.phone?.message} placeholder="+252 63 …" />
        <Select label="Role" {...register('role')}>
          <option value="waiter">Waiter</option>
          <option value="cashier">Cashier</option>
          <option value="kitchen">Kitchen</option>
          <option value="manager">Manager</option>
        </Select>
        <Input
          label="Initial password (optional)"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Min 6 chars (instant login)"
          hint="Leave blank to email an invite"
        />
        {serverError && (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 sm:col-span-2">
            {serverError}
          </p>
        )}
      </form>
    </Modal>
  );
}

function ActivityModal({ member, onClose }: { member: StaffEntry; onClose: () => void }) {
  const r = useRestaurant();
  const displayName = member.profile?.full_name || member.profile?.email?.split('@')[0] || 'Staff';
  const q = useQuery(async () => {
    const [audit, orders, payments] = await Promise.all([
      fetchAudit(r.id, { limit: 300 }).then((a) => a.filter((x) => x.actor_id === member.user_id).slice(0, 40)),
      supabase
        .from('orders')
        .select('id', { count: 'exact', head: true })
        .eq('restaurant_id', r.id)
        .eq('waiter_id', member.user_id),
      supabase
        .from('payments')
        .select('id', { count: 'exact', head: true })
        .eq('restaurant_id', r.id)
        .eq('cashier_id', member.user_id),
    ]);
    return { audit, orders: orders.count ?? 0, payments: payments.count ?? 0 };
  }, [member.user_id]);
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`Activity · ${displayName}`}
      description={`${ROLE_LABEL[member.role]} · Member since ${formatDateTime(member.created_at, r.timezone)}`}
    >
      {q.loading ? (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-3">
            <Skeleton className="h-20 rounded-2xl" />
            <Skeleton className="h-20 rounded-2xl" />
            <Skeleton className="h-20 rounded-2xl" />
          </div>
          <Skeleton className="h-44 rounded-2xl" />
        </div>
      ) : q.error ? (
        <p className="text-sm text-red-600">{q.error}</p>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-orange-200/80 bg-orange-50/70 p-3.5 text-center [[data-sb-theme='obsidian']_&]:border-orange-500/30 [[data-sb-theme='obsidian']_&]:bg-orange-500/10">
              <p className="font-mono text-2xl font-black text-orange-700 [[data-sb-theme='obsidian']_&]:text-orange-300">
                {q.data?.orders ?? 0}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                Orders as waiter
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-3.5 text-center [[data-sb-theme='obsidian']_&]:border-emerald-500/30 [[data-sb-theme='obsidian']_&]:bg-emerald-500/10">
              <p className="font-mono text-2xl font-black text-emerald-700 [[data-sb-theme='obsidian']_&]:text-emerald-300">
                {q.data?.payments ?? 0}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                Payments handled
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3.5 text-center [[data-sb-theme='obsidian']_&]:border-white/15 [[data-sb-theme='obsidian']_&]:bg-white/[0.04]">
              <p className="font-mono text-2xl font-black text-slate-900 [[data-sb-theme='obsidian']_&]:text-white">
                {q.data?.audit.length ?? 0}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                Recent audit events
              </p>
            </div>
          </div>

          {!q.data?.audit.length ? (
            <EmptyState title="No recorded actions yet" />
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.02]">
              <ul className="divide-y divide-slate-100 [[data-sb-theme='obsidian']_&]:divide-white/10">
                {q.data.audit.map((a) => (
                  <li
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm transition hover:bg-slate-50/80 [[data-sb-theme='obsidian']_&]:hover:bg-white/[0.03]"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="h-2 w-2 shrink-0 rounded-full bg-orange-500" aria-hidden />
                      <span className="font-semibold text-slate-800 [[data-sb-theme='obsidian']_&]:text-slate-100">
                        {describeAudit(a.action, a.entity_type)}
                      </span>
                    </div>
                    <time
                      dateTime={a.created_at}
                      className="shrink-0 font-mono text-xs font-medium text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400"
                    >
                      {formatDateTime(a.created_at, r.timezone)}
                    </time>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
