import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Building2, CheckCircle2, Copy, ImagePlus, KeyRound, Layers, Pencil, Plus, Trash2, Zap } from 'lucide-react';
import { Badge, Card, EmptyState, ErrorState, PageHeader, TableSkeleton } from '@sombill/shared-ui/ui/Feedback';
import { ExportMenu } from '@sombill/shared-ui/ui/ExportMenu';
import { Button } from '@sombill/shared-ui/ui/Button';
import { Modal } from '@sombill/shared-ui/ui/Modal';
import { Input, Select } from '@sombill/shared-ui/ui/Field';
import { useToast } from '@sombill/shared-ui/ui/Toast';
import { friendlyError, supabase } from '@sombill/api-client/supabase';
import { uploadFile } from '@sombill/api-client/storage';
import { formatDuration, formatMoney, formatNumber } from '@sombill/shared-utils/format';
import { createBranch, staffAction, updateBranch } from '../services/hq';
import { useHq } from '../features/HqContext';
import { useDashboardLang } from '@sombill/shared-hooks/useDashboardLang';
import { useSummary } from '../hooks/hq';
import { useEnterBranch } from '../components/useEnterBranch';
import { branchColor } from '../features/lib/colors';
import type { Branch } from '../features/types';

const EMPTY = {
  name: '',
  address: '',
  phone: '',
  currency: 'USD',
  timezone: 'Africa/Mogadishu',
  taxPct: '0',
  managerName: '',
  managerEmail: '',
  managerPhone: '',
  managerPassword: '',
};

interface GroupBranchDraft {
  key: string;
  name: string;
  address: string;
  phone: string;
  managerName: string;
  managerEmail: string;
  managerPassword: string;
}

interface CreatedGroupResult {
  organization: { id: string; name: string; plan: string; max_branches: number };
  owner: { fullName: string; email: string; password: string };
  branches: Array<{
    id: string;
    name: string;
    address: string | null;
    managerName: string | null;
    managerEmail: string | null;
    managerPassword: string | null;
    warning?: string;
  }>;
}

function makePass(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#';
  let out = 'Sb';
  for (let i = 0; i < 8; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function emptyGroupBranch(idx: number): GroupBranchDraft {
  return {
    key: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    name: '',
    address: '',
    phone: '',
    managerName: '',
    managerEmail: '',
    managerPassword: makePass(),
  };
}

export default function BranchesPage() {
  const { org, branches, branchesLoading, branchesError, reloadBranches, refreshLive } = useHq();
  const { t } = useDashboardLang();
  const summary = useSummary('today');
  const enter = useEnterBranch();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [branchLogoFile, setBranchLogoFile] = useState<File | null>(null);
  const [branchLogoPreview, setBranchLogoPreview] = useState<string | null>(null);
  const [editLogoFile, setEditLogoFile] = useState<File | null>(null);
  const [editLogoPreview, setEditLogoPreview] = useState<string | null>(null);
  const [editLogoRemoved, setEditLogoRemoved] = useState(false);

  // Multi-Branch Business Group modal state
  const [groupOpen, setGroupOpen] = useState(false);
  const [groupBusy, setGroupBusy] = useState(false);
  const [groupError, setGroupError] = useState<string | null>(null);
  const [groupResult, setGroupResult] = useState<CreatedGroupResult | null>(null);
  const [groupForm, setGroupForm] = useState({
    groupName: '',
    plan: 'growth',
    maxBranches: '10',
    currency: 'USD',
    timezone: 'Africa/Mogadishu',
    ownerName: '',
    ownerEmail: '',
    ownerPhone: '',
    ownerPassword: makePass(),
  });
  const [groupBranches, setGroupBranches] = useState<GroupBranchDraft[]>(() => [
    emptyGroupBranch(1),
    emptyGroupBranch(2),
  ]);

  const openGroupModal = () => {
    setGroupError(null);
    setGroupResult(null);
    setGroupForm({
      groupName: '',
      plan: 'growth',
      maxBranches: '10',
      currency: 'USD',
      timezone: 'Africa/Mogadishu',
      ownerName: '',
      ownerEmail: '',
      ownerPhone: '',
      ownerPassword: makePass(),
    });
    setGroupBranches([emptyGroupBranch(1), emptyGroupBranch(2)]);
    setGroupOpen(true);
  };

  const submitMultiBranchGroup = async () => {
    setGroupError(null);
    if (groupForm.groupName.trim().length < 2) return setGroupError('Business group name is required (min 2 chars).');
    if (groupForm.ownerName.trim().length < 2) return setGroupError('Group owner full name is required.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(groupForm.ownerEmail.trim()))
      return setGroupError('Enter a valid group owner email.');
    if (groupForm.ownerPassword.length < 8)
      return setGroupError('Group owner password must be at least 8 characters.');
    if (groupBranches.length < 1) return setGroupError('Add at least 1 branch.');
    for (let i = 0; i < groupBranches.length; i++) {
      const br = groupBranches[i]!;
      if (br.name.trim().length < 2) return setGroupError(`Branch #${i + 1}: enter a branch name.`);
      if (br.managerEmail.trim() || br.managerName.trim()) {
        if (br.managerName.trim().length < 2) return setGroupError(`Branch #${i + 1}: manager name is required.`);
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(br.managerEmail.trim()))
          return setGroupError(`Branch #${i + 1}: enter a valid manager email.`);
        if (br.managerPassword.length < 8)
          return setGroupError(`Branch #${i + 1}: manager password must be at least 8 characters.`);
      }
    }

    setGroupBusy(true);
    try {
      const { data, error: fnErr } = await supabase.functions.invoke('manage-demo-leads', {
        body: {
          action: 'create_multi_branch_group',
          groupName: groupForm.groupName.trim(),
          plan: groupForm.plan,
          maxBranches: Number(groupForm.maxBranches) || 10,
          currency: groupForm.currency.trim().toUpperCase() || 'USD',
          timezone: groupForm.timezone.trim() || 'Africa/Mogadishu',
          owner: {
            fullName: groupForm.ownerName.trim(),
            email: groupForm.ownerEmail.trim(),
            password: groupForm.ownerPassword,
            phone: groupForm.ownerPhone.trim() || undefined,
          },
          branches: groupBranches.map((b) => ({
            name: b.name.trim(),
            address: b.address.trim() || undefined,
            phone: b.phone.trim() || undefined,
            managerName: b.managerName.trim() || undefined,
            managerEmail: b.managerEmail.trim() || undefined,
            managerPassword: b.managerPassword || undefined,
          })),
        },
      });
      if (fnErr) throw fnErr;
      const res = data as (CreatedGroupResult & { ok?: boolean; error?: string }) | null;
      if (!res?.ok) throw new Error(res?.error || 'Failed to create multi-branch business group.');
      setGroupResult(res);
      toast.success(`Created ${res.organization.name} with ${res.branches.length} isolated branch(es)!`);
    } catch (e) {
      setGroupError(friendlyError(e));
    } finally {
      setGroupBusy(false);
    }
  };

  const copyGroupCredentials = async (res: CreatedGroupResult) => {
    const lines = [
      `SomBill POS — ${res.organization.name} (Multi-Branch Group)`,
      `Login URL: https://www.sombill.com/login`,
      '',
      `GROUP OWNER (Sees all ${res.branches.length} branches):`,
      `• Name: ${res.owner.fullName}`,
      `• Email: ${res.owner.email}`,
      `• Password: ${res.owner.password}`,
      '',
      'BRANCH MANAGERS (Each sees ONLY their own branch):',
      ...res.branches.map((b, i) =>
        b.managerEmail
          ? `${i + 1}. ${b.name} — Manager: ${b.managerName ?? ''} | Email: ${b.managerEmail} | Password: ${b.managerPassword ?? ''}`
          : `${i + 1}. ${b.name} — (Managed by Group Owner)`,
      ),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      toast.success('All group & branch logins copied to clipboard!');
    } catch {
      toast.error('Could not copy automatically — select and copy manually.');
    }
  };

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setError(null);
      setAdding(true);
      searchParams.delete('new');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);
  const [edit, setEdit] = useState<Branch | null>(null);
  const [editForm, setEditForm] = useState({ name: '', address: '', phone: '', email: '', timezone: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const atLimit = branches.length >= org.max_branches;
  const sumOf = (id: string) => summary.data?.cur.find((s) => s.restaurant_id === id);

  const after = async () => {
    await Promise.all([reloadBranches(), summary.reload(), refreshLive()]);
  };
  const add = async () => {
    setError(null);
    const pct = Number(form.taxPct);
    if (form.name.trim().length < 2) return setError('Branch name is too short.');
    if (!/^[A-Za-z]{3}$/.test(form.currency)) return setError('Currency must be a 3-letter code, e.g. USD.');
    if (!Number.isFinite(pct) || pct < 0 || pct >= 100) return setError('Tax must be between 0 and 99.99 %.');
    const hasManager = Boolean(form.managerEmail.trim() || form.managerName.trim());
    if (hasManager) {
      if (form.managerName.trim().length < 2) return setError('Manager full name is required (at least 2 characters).');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.managerEmail.trim())) return setError('Enter a valid manager email.');
      if (form.managerPassword && form.managerPassword.length < 6)
        return setError('Manager password must be at least 6 characters.');
    }
    setBusy(true);
    try {
      const branchId = await createBranch(org.id, {
        name: form.name.trim(),
        currency: form.currency.toUpperCase(),
        timezone: form.timezone.trim(),
        address: form.address.trim(),
        phone: form.phone.trim(),
        taxRate: pct / 100,
      });
      if (branchId && branchLogoFile) {
        try {
          const uploadedUrl = await uploadFile('branding', branchId, 'logo', branchLogoFile);
          await supabase.from('restaurants').update({ logo_url: uploadedUrl }).eq('id', branchId);
        } catch {
          // Non-fatal: branch still created cleanly; manager can upload logo in Settings anytime
        }
      }
      if (hasManager && branchId) {
        await staffAction({
          action: 'create',
          restaurant_id: branchId,
          full_name: form.managerName.trim(),
          email: form.managerEmail.trim(),
          phone: form.managerPhone.trim() || undefined,
          password: form.managerPassword || undefined,
          role: 'manager',
          redirect_to: `${window.location.origin}/reset-password`,
        });
        toast.success(`${form.name.trim()} & Manager account (${form.managerEmail.trim()}) created!`);
      } else {
        toast.success(`${form.name.trim()} added to the group.`);
      }
      setAdding(false);
      setForm(EMPTY);
      setBranchLogoFile(null);
      setBranchLogoPreview(null);
      await after();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    if (!edit) return;
    setError(null);
    if (editForm.name.trim().length < 2) return setError('Branch name is too short.');
    setBusy(true);
    try {
      let nextLogoUrl: string | null | undefined = undefined;
      if (editLogoFile) {
        nextLogoUrl = await uploadFile('branding', edit.id, 'logo', editLogoFile);
      } else if (editLogoRemoved) {
        nextLogoUrl = null;
      }
      await updateBranch(edit.id, {
        name: editForm.name.trim(),
        address: editForm.address.trim() || null,
        phone: editForm.phone.trim() || null,
        email: editForm.email.trim() || null,
        timezone: editForm.timezone.trim(),
        ...(nextLogoUrl !== undefined ? { logo_url: nextLogoUrl } : {}),
      });
      toast.success('Branch updated.');
      setEdit(null);
      setEditLogoFile(null);
      setEditLogoPreview(null);
      setEditLogoRemoved(false);
      await after();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Global Command · Fleet"
        title="Multi-Branch Fleet"
        description={`${branches.length} of ${org.max_branches} branches on the ${org.plan} plan.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ExportMenu
              filename="hq_branches_fleet"
              title="Multi-Branch Fleet Directory"
              subtitle={`${branches.length} of ${org.max_branches} branches (${org.plan} plan)`}
              branchName={org.name}
              roleBadge="PLATFORM EXECUTIVE"
              headers={['Branch Name', 'Currency', 'Timezone', 'Phone', 'Address']}
              rows={branches.map((b) => [b.name, b.currency, b.timezone, b.phone ?? '-', b.address ?? '-'])}
              kpis={[
                { label: 'Active Branches', value: String(branches.length), tone: 'ember' },
                { label: 'Plan Limit', value: String(org.max_branches), tone: 'cyan' },
                { label: 'Plan Tier', value: org.plan.toUpperCase(), tone: 'gold' },
              ]}
              disabled={branchesLoading}
            />
            <Button
              variant="orange"
              icon={<Layers className="h-4 w-4" />}
              onClick={openGroupModal}
            >
              Multi-Branch Business
            </Button>
            <Button
              icon={<Plus className="h-4 w-4" />}
              disabled={atLimit}
              title={atLimit ? 'Your plan’s branch limit is reached' : undefined}
              onClick={() => {
                setError(null);
                setAdding(true);
              }}
            >
              Add branch
            </Button>
          </div>
        }
      />
      {atLimit && (
        <p className="mb-4 text-sm text-amber-700">
          Branch limit reached for your plan. Contact your SomBill account manager to add more.
        </p>
      )}
      <Card bodyClassName="p-0">
        {branchesError ? (
          <ErrorState message={branchesError} onRetry={reloadBranches} />
        ) : branchesLoading ? (
          <TableSkeleton cols={6} />
        ) : branches.length === 0 ? (
          <EmptyState
            icon={<Building2 className="h-6 w-6" />}
            title="No branches yet"
            message="Add the first branch to start collecting group numbers."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="sa-table min-w-full">
              <thead>
                <tr>
                  <th scope="col">{t('Branch')}</th>
                  <th scope="col">{t('Currency · tax')}</th>
                  <th scope="col" className="text-right">
                    {t('Today')}
                  </th>
                  <th scope="col" className="text-right">
                    {t('Orders')}
                  </th>
                  <th scope="col">{t('Tables')}</th>
                  <th scope="col">{t('Registers · staff')}</th>
                  <th scope="col">{t('Last order')}</th>
                  <th scope="col" className="text-right">
                    {t('Actions')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {branches.map((b, i) => {
                  const s = sumOf(b.id);
                  return (
                    <tr key={b.id}>
                      <td>
                        <div className="flex items-center gap-2.5">
                          {b.logo_url ? (
                            <img
                              src={b.logo_url}
                              alt={`${b.name} logo`}
                              className="h-8 w-8 shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-0.5 [[data-sb-theme='obsidian']_&]:border-white/15 [[data-sb-theme='obsidian']_&]:bg-white/10"
                            />
                          ) : (
                            <i className="sa-dot shrink-0" style={{ background: branchColor(i) }} aria-hidden />
                          )}
                          <div className="min-w-0">
                            <p className="truncate font-semibold">{b.name}</p>
                            <p className="truncate text-xs text-slate-500">
                              {b.address || b.timezone}
                              {b.phone ? ` · ${b.phone}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td>
                        {b.currency} ·{' '}
                        <Badge>
                          {(b.tax_rate * 100).toFixed(2).replace(/\.?0+$/, '')}% {b.tax_label}
                        </Badge>
                      </td>
                      <td className="text-right tabular-nums">{s ? formatMoney(s.gross, b.currency) : '—'}</td>
                      <td className="text-right tabular-nums">{s ? formatNumber(s.orders_count) : '—'}</td>
                      <td>{s ? `${s.tables_occupied}/${s.tables_total}` : '—'}</td>
                      <td>{s ? `${s.open_cashier_shifts} open · ${s.staff_on_duty} on duty` : '—'}</td>
                      <td>{s?.last_order_at ? `${formatDuration(s.last_order_at)} ago` : '—'}</td>
                      <td className="whitespace-nowrap text-right">
                        <Button size="sm" icon={<Zap className="h-3.5 w-3.5" />} onClick={() => enter(b.id)}>
                          Open
                        </Button>{' '}
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={<Pencil className="h-3.5 w-3.5" />}
                          aria-label={`Edit ${b.name}`}
                          onClick={() => {
                            setError(null);
                            setEdit(b);
                            setEditLogoFile(null);
                            setEditLogoPreview(b.logo_url ?? null);
                            setEditLogoRemoved(false);
                            setEditForm({
                              name: b.name,
                              address: b.address ?? '',
                              phone: b.phone ?? '',
                              email: b.email ?? '',
                              timezone: b.timezone,
                            });
                          }}
                        >
                          Edit
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={adding}
        onClose={() => setAdding(false)}
        title="Add branch"
        description="The branch starts empty. Open it to set up its menu, tables and staff."
        footer={
          <>
            <Button variant="secondary" onClick={() => setAdding(false)}>
              Cancel
            </Button>
            <Button loading={busy} onClick={add}>
              Add branch
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="Branch name"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            wrapClassName="sm:col-span-2"
          />
          <Input
            label="Address / city"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
          />
          <Input label="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <Input
            label="Currency"
            maxLength={3}
            value={form.currency}
            onChange={(e) => setForm({ ...form, currency: e.target.value.toUpperCase() })}
            hint="3-letter code, e.g. USD"
          />
          <Input
            label="Tax rate (%)"
            type="number"
            min={0}
            step="0.01"
            value={form.taxPct}
            onChange={(e) => setForm({ ...form, taxPct: e.target.value })}
          />
          <Input
            label="Time zone"
            value={form.timezone}
            onChange={(e) => setForm({ ...form, timezone: e.target.value })}
            wrapClassName="sm:col-span-2"
            hint="e.g. Africa/Mogadishu"
          />
          <div className="sm:col-span-2">
            <span className="label">Business Logo (Optional)</span>
            <div className="flex items-center gap-3 rounded-xl border border-slate-200 p-2.5 [[data-sb-theme='obsidian']_&]:border-white/10">
              {branchLogoPreview ? (
                <img src={branchLogoPreview} alt="Logo preview" className="h-11 w-11 rounded-xl object-cover" />
              ) : (
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-500/15 text-brand-orange">
                  <Building2 className="h-5 w-5" />
                </span>
              )}
              <div className="min-w-0 flex-1 text-xs">
                <p className="font-semibold">
                  {branchLogoFile ? branchLogoFile.name : 'Upload business logo (appears on Dashboard, Receipts & PDF Reports)'}
                </p>
                <div className="mt-1 flex items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-orange-500/35 bg-orange-500/10 px-2.5 py-1 text-[11px] font-bold text-brand-orange hover:bg-orange-500/20">
                    Choose Logo
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0] ?? null;
                        setBranchLogoFile(f);
                        if (f) {
                          const r = new FileReader();
                          r.onload = () => setBranchLogoPreview(String(r.result ?? ''));
                          r.readAsDataURL(f);
                        } else {
                          setBranchLogoPreview(null);
                        }
                      }}
                    />
                  </label>
                  {branchLogoFile && (
                    <button
                      type="button"
                      onClick={() => {
                        setBranchLogoFile(null);
                        setBranchLogoPreview(null);
                      }}
                      className="text-[11px] font-semibold text-red-500 hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
          <div className="mt-2 border-t border-slate-200 pt-3 [[data-sb-theme='obsidian']_&]:border-white/10 sm:col-span-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Assign Branch Manager Login (Optional)
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Create the manager login immediately so they can sign in and run this business.
            </p>
          </div>
          <Input
            label="Manager full name"
            placeholder="e.g. Mohamed Ali"
            value={form.managerName}
            onChange={(e) => setForm({ ...form, managerName: e.target.value })}
          />
          <Input
            label="Manager phone"
            placeholder="+252 63 ..."
            value={form.managerPhone}
            onChange={(e) => setForm({ ...form, managerPhone: e.target.value })}
          />
          <Input
            label="Manager email"
            type="email"
            placeholder="manager@business.com"
            value={form.managerEmail}
            onChange={(e) => setForm({ ...form, managerEmail: e.target.value })}
          />
          <Input
            label="Initial password"
            type="password"
            placeholder="Min 6 chars (instant login)"
            value={form.managerPassword}
            onChange={(e) => setForm({ ...form, managerPassword: e.target.value })}
            hint="Leave blank to send an email invite instead"
          />
        </div>
        {error && (
          <p role="alert" className="mt-3 text-sm font-medium text-red-600">
            {error}
          </p>
        )}
      </Modal>

      <Modal
        open={edit !== null}
        onClose={() => setEdit(null)}
        title={`Edit ${edit?.name ?? 'branch'}`}
        description="Currency and tax are changed in the branch's own Settings or in Platform Controls."
        footer={
          <>
            <Button variant="secondary" onClick={() => setEdit(null)}>
              Cancel
            </Button>
            <Button loading={busy} onClick={save}>
              Save
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="Branch name"
            required
            value={editForm.name}
            onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
            wrapClassName="sm:col-span-2"
          />
          <Input
            label="Address / city"
            value={editForm.address}
            onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
          />
          <Input
            label="Phone"
            value={editForm.phone}
            onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
          />
          <Input
            label="Email"
            type="email"
            value={editForm.email}
            onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
          />
          <Input
            label="Time zone"
            value={editForm.timezone}
            onChange={(e) => setEditForm({ ...editForm, timezone: e.target.value })}
          />
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 [[data-sb-theme='obsidian']_&]:text-slate-300">
              Business Logo (Dashboard, Receipts & PDF Reports)
            </label>
            <div className="flex items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-3 py-2.5 [[data-sb-theme='obsidian']_&]:border-white/15 [[data-sb-theme='obsidian']_&]:bg-white/[0.03]">
              {editLogoPreview ? (
                <img
                  src={editLogoPreview}
                  alt="Branch logo preview"
                  className="h-11 w-11 shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-1 [[data-sb-theme='obsidian']_&]:border-white/15"
                />
              ) : (
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-200/70 text-slate-500 [[data-sb-theme='obsidian']_&]:bg-white/10 [[data-sb-theme='obsidian']_&]:text-slate-400">
                  <ImagePlus className="h-5 w-5" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-slate-700 [[data-sb-theme='obsidian']_&]:text-slate-200">
                  {editLogoFile
                    ? editLogoFile.name
                    : editLogoPreview
                      ? 'Current business logo active'
                      : 'No business logo uploaded yet'}
                </p>
                <div className="mt-1 flex items-center gap-3">
                  <label className="cursor-pointer text-[11px] font-bold text-orange-600 hover:underline [[data-sb-theme='obsidian']_&]:text-orange-400">
                    {editLogoPreview ? 'Change logo' : 'Upload logo'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0] ?? null;
                        if (f) {
                          setEditLogoFile(f);
                          setEditLogoRemoved(false);
                          const reader = new FileReader();
                          reader.onload = () => setEditLogoPreview(String(reader.result ?? ''));
                          reader.readAsDataURL(f);
                        }
                      }}
                    />
                  </label>
                  {editLogoPreview && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditLogoFile(null);
                        setEditLogoPreview(null);
                        setEditLogoRemoved(true);
                      }}
                      className="text-[11px] font-semibold text-red-500 hover:underline"
                    >
                      Remove logo
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
        {error && (
          <p role="alert" className="mt-3 text-sm font-medium text-red-600">
            {error}
          </p>
        )}
      </Modal>

      <Modal
        open={groupOpen}
        onClose={() => setGroupOpen(false)}
        size="lg"
        title={groupResult ? `${groupResult.organization.name} — Ready!` : 'New Multi-Branch Business (Group)'}
        description={
          groupResult
            ? 'Copy and share these logins with the business owner and branch managers. Data is 100% isolated from all other clients.'
            : 'Create one isolated business group with its own Group Owner HQ + multiple branches, each with its own dedicated Manager.'
        }
        footer={
          groupResult ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                icon={<Copy className="h-4 w-4" />}
                onClick={() => void copyGroupCredentials(groupResult)}
              >
                Copy All Logins
              </Button>
              <Button variant="orange" onClick={() => setGroupOpen(false)}>
                Done
              </Button>
            </div>
          ) : (
            <>
              <Button variant="secondary" onClick={() => setGroupOpen(false)}>
                Cancel
              </Button>
              <Button variant="orange" loading={groupBusy} onClick={() => void submitMultiBranchGroup()}>
                Create Group &amp; {groupBranches.length} Branch{groupBranches.length === 1 ? '' : 'es'}
              </Button>
            </>
          )
        }
      >
        {groupResult ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
              <p className="flex items-center gap-2 text-sm font-bold text-emerald-700 [[data-sb-theme='obsidian']_&]:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" /> Group Owner HQ Account (Sees all {groupResult.branches.length} branches)
              </p>
              <div className="mt-2 grid gap-1 font-mono text-xs">
                <p>
                  <span className="opacity-70">Owner:</span> <b>{groupResult.owner.fullName}</b>
                </p>
                <p>
                  <span className="opacity-70">Email:</span> <b>{groupResult.owner.email}</b>
                </p>
                <p>
                  <span className="opacity-70">Password:</span> <b>{groupResult.owner.password}</b>
                </p>
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Branch Manager Accounts (Each sees ONLY their own branch)
              </p>
              {groupResult.branches.map((br, idx) => (
                <div
                  key={`${br.id}-${idx}`}
                  className="rounded-xl border border-slate-200 p-3 text-xs [[data-sb-theme='obsidian']_&]:border-white/10"
                >
                  <p className="font-bold text-sm">
                    {idx + 1}. {br.name} {br.address ? `· ${br.address}` : ''}
                  </p>
                  {br.warning && <p className="mt-1 text-amber-600">{br.warning}</p>}
                  {br.managerEmail ? (
                    <p className="mt-1 font-mono">
                      Manager: <b>{br.managerName}</b> · Email: <b>{br.managerEmail}</b> · Password:{' '}
                      <b>{br.managerPassword}</b>
                    </p>
                  ) : (
                    <p className="mt-1 text-slate-500">No separate manager assigned (managed by Group Owner).</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="max-h-[65vh] space-y-4 overflow-y-auto pr-1">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Business Group Name"
                required
                placeholder="e.g. Gulf Star Hospitality Group"
                value={groupForm.groupName}
                onChange={(e) => setGroupForm({ ...groupForm, groupName: e.target.value })}
                wrapClassName="sm:col-span-2"
              />
              <Select
                label="Plan Tier"
                value={groupForm.plan}
                onChange={(e) => setGroupForm({ ...groupForm, plan: e.target.value })}
              >
                <option value="starter">Starter</option>
                <option value="growth">Growth</option>
                <option value="enterprise">Enterprise</option>
              </Select>
              <Input
                label="Max Branches Allowed"
                type="number"
                value={groupForm.maxBranches}
                onChange={(e) => setGroupForm({ ...groupForm, maxBranches: e.target.value })}
              />
              <div className="mt-1 border-t border-slate-200 pt-3 [[data-sb-theme='obsidian']_&]:border-white/10 sm:col-span-2">
                <p className="text-xs font-bold uppercase tracking-wider text-brand-orange">
                  1. Group Owner Login (Sees all branches of this business)
                </p>
              </div>
              <Input
                label="Owner Full Name"
                required
                placeholder="e.g. Abdi Rahman"
                value={groupForm.ownerName}
                onChange={(e) => setGroupForm({ ...groupForm, ownerName: e.target.value })}
              />
              <Input
                label="Owner Phone"
                placeholder="+252 63 ..."
                value={groupForm.ownerPhone}
                onChange={(e) => setGroupForm({ ...groupForm, ownerPhone: e.target.value })}
              />
              <Input
                label="Owner Email"
                type="email"
                required
                placeholder="owner@business.com"
                value={groupForm.ownerEmail}
                onChange={(e) => setGroupForm({ ...groupForm, ownerEmail: e.target.value })}
              />
              <div>
                <div className="flex items-end gap-1.5">
                  <Input
                    label="Owner Password (min 8)"
                    required
                    value={groupForm.ownerPassword}
                    onChange={(e) => setGroupForm({ ...groupForm, ownerPassword: e.target.value })}
                    wrapClassName="flex-1"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="mb-0.5 h-10"
                    title="Generate strong password"
                    icon={<KeyRound className="h-3.5 w-3.5" />}
                    onClick={() => setGroupForm({ ...groupForm, ownerPassword: makePass() })}
                  >
                    Gen
                  </Button>
                </div>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-3 [[data-sb-theme='obsidian']_&]:border-white/10">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-brand-orange">
                  2. Branches &amp; Dedicated Branch Managers ({groupBranches.length})
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  icon={<Plus className="h-3.5 w-3.5" />}
                  onClick={() => setGroupBranches((prev) => [...prev, emptyGroupBranch(prev.length + 1)])}
                >
                  Add Branch
                </Button>
              </div>
              <div className="space-y-3">
                {groupBranches.map((br, idx) => (
                  <div
                    key={br.key}
                    className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03]"
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                        Branch #{idx + 1}
                      </span>
                      {groupBranches.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setGroupBranches((prev) => prev.filter((x) => x.key !== br.key))}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Remove
                        </button>
                      )}
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <Input
                        label="Branch Name"
                        required
                        placeholder={`e.g. ${groupForm.groupName || 'Business'} — Branch ${idx + 1}`}
                        value={br.name}
                        onChange={(e) =>
                          setGroupBranches((prev) =>
                            prev.map((x) => (x.key === br.key ? { ...x, name: e.target.value } : x)),
                          )
                        }
                      />
                      <Input
                        label="Area / City"
                        placeholder="e.g. Jigjiga Yar, Hargeisa"
                        value={br.address}
                        onChange={(e) =>
                          setGroupBranches((prev) =>
                            prev.map((x) => (x.key === br.key ? { ...x, address: e.target.value } : x)),
                          )
                        }
                      />
                      <Input
                        label="Manager Full Name"
                        placeholder="e.g. Ahmed Ali"
                        value={br.managerName}
                        onChange={(e) =>
                          setGroupBranches((prev) =>
                            prev.map((x) => (x.key === br.key ? { ...x, managerName: e.target.value } : x)),
                          )
                        }
                      />
                      <Input
                        label="Manager Email"
                        type="email"
                        placeholder={`manager${idx + 1}@business.com`}
                        value={br.managerEmail}
                        onChange={(e) =>
                          setGroupBranches((prev) =>
                            prev.map((x) => (x.key === br.key ? { ...x, managerEmail: e.target.value } : x)),
                          )
                        }
                      />
                      <div className="flex items-end gap-1.5 sm:col-span-2">
                        <Input
                          label="Manager Password (min 8)"
                          value={br.managerPassword}
                          onChange={(e) =>
                            setGroupBranches((prev) =>
                              prev.map((x) => (x.key === br.key ? { ...x, managerPassword: e.target.value } : x)),
                            )
                          }
                          wrapClassName="flex-1"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          className="mb-0.5 h-10"
                          icon={<KeyRound className="h-3.5 w-3.5" />}
                          onClick={() =>
                            setGroupBranches((prev) =>
                              prev.map((x) => (x.key === br.key ? { ...x, managerPassword: makePass() } : x)),
                            )
                          }
                        >
                          Gen
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {groupError && (
              <p role="alert" className="rounded-lg bg-red-50 p-2.5 text-sm font-medium text-red-700">
                {groupError}
              </p>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
