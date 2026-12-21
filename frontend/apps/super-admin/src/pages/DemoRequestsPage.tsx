import { useCallback, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Copy,
  Inbox,
  KeyRound,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Trash2,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { supabase, friendlyError } from '@sombill/api-client/supabase';
import { useQuery } from '@sombill/shared-hooks/useQuery';
import { formatDateTime } from '@sombill/shared-utils/format';
import { openWhatsApp } from '@sombill/shared-utils/whatsapp';
import { Badge, Card, EmptyState, ErrorState, PageHeader, StatCard, TableSkeleton, type Tone } from '@sombill/shared-ui/ui/Feedback';
import { Button } from '@sombill/shared-ui/ui/Button';
import { Checkbox, Input, Textarea } from '@sombill/shared-ui/ui/Field';
import { Modal } from '@sombill/shared-ui/ui/Modal';
import { ExportMenu } from '@sombill/shared-ui/ui/ExportMenu';
import { useToast } from '@sombill/shared-ui/ui/Toast';

type LeadStatus = 'new' | 'contacted' | 'approved' | 'rejected';

interface DemoRequestRow {
  id: string;
  reference_code: string;
  full_name: string;
  email: string | null;
  business_name: string;
  business_type: string;
  city: string;
  phone: string;
  preferred_plan: string;
  branches_scale: string;
  notes: string | null;
  status: LeadStatus;
  admin_notes: string | null;
  last_emailed_at: string | null;
  emailed_count: number;
  created_user_id: string | null;
  created_restaurant_id: string | null;
  created_at: string;
}

const STATUS_META: Record<LeadStatus, { label: string; tone: Tone }> = {
  new: { label: 'New Request', tone: 'orange' },
  contacted: { label: 'Contacted', tone: 'blue' },
  approved: { label: 'Approved & Active', tone: 'green' },
  rejected: { label: 'Rejected', tone: 'red' },
};

function generateStrongPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$';
  let out = 'Sb!';
  for (let i = 0; i < 10; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export default function DemoRequestsPage() {
  const toast = useToast();
  const [filter, setFilter] = useState<'all' | LeadStatus>('all');
  const [search, setSearch] = useState('');

  // Email Composer Modal
  const [emailTarget, setEmailTarget] = useState<DemoRequestRow | null>(null);
  const [emailTo, setEmailTo] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailNeedsConfig, setEmailNeedsConfig] = useState(false);

  // Provision Account Modal
  const [provisionTarget, setProvisionTarget] = useState<DemoRequestRow | null>(null);
  const [provEmail, setProvEmail] = useState('');
  const [provPassword, setProvPassword] = useState('');
  const [provAttachOrg, setProvAttachOrg] = useState(false);
  const [provSendEmail, setProvSendEmail] = useState(true);
  const [provBusy, setProvBusy] = useState(false);
  const [provisionedCreds, setProvisionedCreds] = useState<{
    businessName: string;
    fullName: string;
    phone: string;
    email: string;
    password: string;
    emailSent: boolean;
  } | null>(null);

  const q = useQuery<DemoRequestRow[]>(async () => {
    const { data, error } = await (supabase as unknown as {
      from: (t: string) => {
        select: (cols: string) => {
          order: (col: string, opts: { ascending: boolean }) => Promise<{ data: DemoRequestRow[] | null; error: { message: string } | null }>;
        };
      };
    })
      .from('demo_requests')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  }, []);

  const reload = useCallback(() => void q.reload(), [q]);
  const rows = useMemo(() => q.data ?? [], [q.data]);

  const filtered = useMemo(() => {
    const qStr = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter !== 'all' && r.status !== filter) return false;
      if (!qStr) return true;
      return (
        r.full_name.toLowerCase().includes(qStr) ||
        r.business_name.toLowerCase().includes(qStr) ||
        (r.email?.toLowerCase().includes(qStr) ?? false) ||
        r.phone.toLowerCase().includes(qStr) ||
        r.city.toLowerCase().includes(qStr) ||
        r.reference_code.toLowerCase().includes(qStr)
      );
    });
  }, [rows, filter, search]);

  const updateStatus = async (id: string, status: LeadStatus) => {
    try {
      const { error } = await (supabase as unknown as {
        from: (t: string) => {
          update: (v: Record<string, unknown>) => { eq: (c: string, val: string) => Promise<{ error: { message: string } | null }> };
        };
      })
        .from('demo_requests')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', id);
      if (error) throw new Error(error.message);
      toast.success(`Request marked ${STATUS_META[status].label}.`);
      await q.reload();
    } catch (e) {
      toast.error(friendlyError(e));
    }
  };

  const deleteLead = async (id: string) => {
    try {
      const { error } = await (supabase as unknown as {
        from: (t: string) => {
          delete: () => { eq: (c: string, val: string) => Promise<{ error: { message: string } | null }> };
        };
      })
        .from('demo_requests')
        .delete()
        .eq('id', id);
      if (error) throw new Error(error.message);
      toast.success('Demo request deleted.');
      await q.reload();
    } catch (e) {
      toast.error(friendlyError(e));
    }
  };

  const openEmailModal = (lead: DemoRequestRow) => {
    setEmailTarget(lead);
    setEmailTo(lead.email ?? '');
    setEmailSubject(`SomBill POS Demo & Onboarding — ${lead.business_name} (${lead.reference_code})`);
    setEmailBody(
      [
        `Asc ${lead.full_name},`,
        '',
        `Waad ku mahadsan tahay la soo xidhiidhka SomBill Hospitality OS! Waxaan helnay codsigaaga (${lead.reference_code}) ee ganacsiga ${lead.business_name} (${lead.city}).`,
        '',
        `Kooxdeena Hargeisa ayaa diyaar u ah inay kuu qabato live walkthrough (15 daqiiqo) oo ku saabsan ${lead.preferred_plan} (${lead.branches_scale}) kadibna kuu furto koontadaada rasmiga ah.`,
        '',
        'Fadlan noogu soo jawaab email-kan ama WhatsApp (+252 63 8486667) wakhtiga kuugu habboon.',
        '',
        'Mahadsanid,',
        'SomBill POS Team · sombill.com',
      ].join('\n'),
    );
    setEmailNeedsConfig(false);
  };

  const handleSendEmail = async () => {
    if (!emailTarget) return;
    if (!emailTo.trim() || !emailTo.includes('@')) {
      toast.error('Enter a valid recipient email address.');
      return;
    }
    setEmailBusy(true);
    setEmailNeedsConfig(false);
    try {
      const { data, error } = await supabase.functions.invoke('manage-demo-leads', {
        body: {
          action: 'send_email',
          leadId: emailTarget.id,
          to: emailTo.trim(),
          subject: emailSubject.trim(),
          message: emailBody.trim(),
        },
      });
      if (error) throw error;
      const res = data as { sent?: boolean; needsConfig?: boolean; error?: string };
      if (!res?.sent) {
        if (res?.needsConfig) {
          setEmailNeedsConfig(true);
          toast.error('RESEND_API_KEY is not set on Supabase yet — see notice below or use mailto.');
          return;
        }
        throw new Error(res?.error || 'Could not send email.');
      }
      toast.success(`Real email delivered to ${emailTo.trim()}!`);
      setEmailTarget(null);
      await q.reload();
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setEmailBusy(false);
    }
  };

  const openProvisionModal = (lead: DemoRequestRow) => {
    setProvisionTarget(lead);
    setProvEmail(lead.email ?? '');
    setProvPassword(generateStrongPassword());
    setProvAttachOrg(false);
    setProvSendEmail(Boolean(lead.email));
    setProvisionedCreds(null);
  };

  const handleProvisionAccount = async () => {
    if (!provisionTarget) return;
    if (!provEmail.trim() || !provEmail.includes('@')) {
      toast.error('Enter a valid email address for the new account.');
      return;
    }
    if (provPassword.length < 8) {
      toast.error('Password must be at least 8 characters.');
      return;
    }
    setProvBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('manage-demo-leads', {
        body: {
          action: 'provision_account',
          leadId: provisionTarget.id,
          email: provEmail.trim(),
          password: provPassword,
          attachToOrg: provAttachOrg,
          sendWelcomeEmail: provSendEmail,
        },
      });
      if (error) throw error;
      const res = data as { ok?: boolean; error?: string; emailResult?: { sent?: boolean } };
      if (!res?.ok) throw new Error(res?.error || 'Failed to provision account.');
      setProvisionedCreds({
        businessName: provisionTarget.business_name,
        fullName: provisionTarget.full_name,
        phone: provisionTarget.phone,
        email: provEmail.trim(),
        password: provPassword,
        emailSent: Boolean(res.emailResult?.sent),
      });
      toast.success(`Account & workspace created for ${provisionTarget.business_name}!`);
      await q.reload();
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setProvBusy(false);
    }
  };

  const newCount = rows.filter((r) => r.status === 'new').length;
  const contactedCount = rows.filter((r) => r.status === 'contacted').length;
  const approvedCount = rows.filter((r) => r.status === 'approved').length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Global Command · Onboarding & Leads"
        title="Demo & Business Requests"
        description="Every business request submitted on sombill.com lands here live. Verify leads, send real emails, and provision official login accounts (email & password)."
        icon={<Inbox className="h-6 w-6" />}
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              icon={<RefreshCw className="h-4 w-4" />}
              loading={q.loading}
              onClick={async () => {
                await reload();
                toast.success('Demo requests refreshed.');
              }}
            >
              Refresh
            </Button>
            <ExportMenu
              size="sm"
              label="Export"
              filename="sombill_demo_requests"
              title="Website Demo & Onboarding Requests"
              subtitle={`${filtered.length} lead records`}
              branchName="SomBill Group HQ"
              roleBadge="SUPER ADMIN LEADS"
              headers={['Ref', 'Full Name', 'Business', 'Type', 'City', 'Phone', 'Email', 'Plan', 'Status', 'Submitted']}
              rows={filtered.map((r) => [
                r.reference_code,
                r.full_name,
                r.business_name,
                r.business_type,
                r.city,
                r.phone,
                r.email ?? '—',
                r.preferred_plan,
                r.status,
                formatDateTime(r.created_at, 'Africa/Mogadishu'),
              ])}
            />
          </>
        }
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Total Requests" value={rows.length} icon={<Inbox className="h-5 w-5" />} tone="navy" />
        <StatCard label="New / Pending" value={newCount} sub="Awaiting review" icon={<Sparkles className="h-5 w-5" />} tone="orange" />
        <StatCard label="Contacted" value={contactedCount} sub="In conversation" icon={<Mail className="h-5 w-5" />} tone="navy" />
        <StatCard label="Approved & Active" value={approvedCount} sub="Account provisioned" icon={<CheckCircle2 className="h-5 w-5" />} tone="green" />
      </div>

      <Card title={`Incoming Requests (${filtered.length})`}>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search business, name, email, phone, city, or reference…"
              className="input w-full pl-10"
              aria-label="Search demo requests"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'new', 'contacted', 'approved', 'rejected'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setFilter(st)}
                className={
                  filter === st
                    ? 'rounded-xl bg-brand-orange px-3 py-1.5 text-xs font-bold text-white shadow-xs'
                    : 'rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:border-orange-300 [[data-sb-theme="obsidian"]_&]:border-white/10 [[data-sb-theme="obsidian"]_&]:bg-white/[0.04] [[data-sb-theme="obsidian"]_&]:text-slate-300'
                }
              >
                {st === 'all' ? 'All' : STATUS_META[st].label}
              </button>
            ))}
          </div>
        </div>

        {q.loading && !q.data ? (
          <TableSkeleton rows={5} cols={4} />
        ) : q.error ? (
          <ErrorState message={q.error} onRetry={reload} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Inbox className="h-6 w-6" />}
            title="No demo requests yet"
            message="When a business submits the 'Book Your SomBill Demo' form on sombill.com, it will appear right here."
          />
        ) : (
          <div className="divide-y divide-slate-200/70 [[data-sb-theme='obsidian']_&]:divide-white/10">
            {filtered.map((lead) => (
              <div key={lead.id} className="flex flex-col gap-4 py-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-bold text-orange-300">
                      {lead.reference_code}
                    </span>
                    <span className="text-base font-extrabold text-brand-navy [[data-sb-theme='obsidian']_&]:text-white">
                      {lead.business_name}
                    </span>
                    <Badge tone={STATUS_META[lead.status].tone}>{STATUS_META[lead.status].label}</Badge>
                    <Badge tone="blue">{lead.preferred_plan}</Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <Building2 className="h-3.5 w-3.5 text-brand-orange" />
                      {lead.full_name} · {lead.business_type}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                      {lead.city} ({lead.branches_scale})
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono font-semibold">
                      <Phone className="h-3.5 w-3.5 text-emerald-500" />
                      {lead.phone}
                    </span>
                    {lead.email && (
                      <span className="inline-flex items-center gap-1">
                        <Mail className="h-3.5 w-3.5 text-sky-500" />
                        {lead.email}
                      </span>
                    )}
                  </div>

                  {lead.notes && (
                    <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600 [[data-sb-theme='obsidian']_&]:bg-white/[0.03] [[data-sb-theme='obsidian']_&]:text-slate-300">
                      “{lead.notes}”
                    </p>
                  )}

                  <p className="text-[11px] text-slate-400">
                    Submitted {formatDateTime(lead.created_at, 'Africa/Mogadishu')}
                    {lead.emailed_count > 0 && lead.last_emailed_at && (
                      <span className="ml-2 text-emerald-600 [[data-sb-theme='obsidian']_&]:text-emerald-400">
                        · Emailed {lead.emailed_count}× (last {formatDateTime(lead.last_emailed_at, 'Africa/Mogadishu')})
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<Mail className="h-4 w-4 text-sky-600" />}
                    onClick={() => openEmailModal(lead)}
                  >
                    Send Email
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<MessageCircle className="h-4 w-4 text-emerald-600" />}
                    onClick={() => {
                      openWhatsApp(
                        lead.phone,
                        `Asc ${lead.full_name}, waa kooxda SomBill POS. Waxaan helnay codsigaaga (${lead.reference_code}) ee ${lead.business_name}. Goorma ayaan kuu qabanaa demo-ga?`,
                      );
                      if (lead.status === 'new') void updateStatus(lead.id, 'contacted');
                    }}
                  >
                    WhatsApp
                  </Button>
                  {lead.status !== 'approved' && (
                    <Button
                      size="sm"
                      variant="orange"
                      icon={<UserPlus className="h-4 w-4" />}
                      onClick={() => openProvisionModal(lead)}
                    >
                      Approve &amp; Create Account
                    </Button>
                  )}
                  {lead.status !== 'rejected' && lead.status !== 'approved' && (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<XCircle className="h-4 w-4 text-red-500" />}
                      onClick={() => void updateStatus(lead.id, 'rejected')}
                    >
                      Reject
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Trash2 className="h-4 w-4 text-slate-400" />}
                    onClick={() => void deleteLead(lead.id)}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Send Real Email Modal */}
      <Modal
        open={emailTarget !== null}
        onClose={() => setEmailTarget(null)}
        title={`Send Email · ${emailTarget?.business_name ?? ''}`}
        description="Delivers a branded SomBill HTML email directly to the applicant's inbox."
        footer={
          <>
            <Button variant="secondary" onClick={() => setEmailTarget(null)}>
              Cancel
            </Button>
            <Button variant="orange" loading={emailBusy} icon={<Send className="h-4 w-4" />} onClick={() => void handleSendEmail()}>
              Send Email Now
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input label="Recipient email" type="email" value={emailTo} onChange={(e) => setEmailTo(e.target.value)} />
          <Input label="Subject" value={emailSubject} onChange={(e) => setEmailSubject(e.target.value)} />
          <Textarea label="Message" rows={7} value={emailBody} onChange={(e) => setEmailBody(e.target.value)} />
          {emailNeedsConfig && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-900 [[data-sb-theme='obsidian']_&]:text-amber-200 space-y-2">
              <p className="font-bold">Direct Email Delivery Setup Required</p>
              <p>
                Add <code className="font-mono">RESEND_API_KEY</code> (and optional <code className="font-mono">EMAIL_FROM</code>)
                in your Supabase Edge Function Secrets to send automated emails directly from SomBill.
              </p>
              <a
                href={`mailto:${encodeURIComponent(emailTo)}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`}
                className="inline-flex items-center gap-1.5 font-bold text-brand-orange underline"
              >
                Open in your Email App now →
              </a>
            </div>
          )}
        </div>
      </Modal>

      {/* Approve & Create Business Account Modal */}
      <Modal
        open={provisionTarget !== null}
        onClose={() => setProvisionTarget(null)}
        title={`Approve & Create Account · ${provisionTarget?.business_name ?? ''}`}
        description="Creates an official verified SomBill Manager login (email & password) and restaurant workspace for this business."
        footer={
          provisionedCreds ? (
            <Button variant="orange" onClick={() => setProvisionTarget(null)}>
              Done
            </Button>
          ) : (
            <>
              <Button variant="secondary" onClick={() => setProvisionTarget(null)}>
                Cancel
              </Button>
              <Button
                variant="orange"
                loading={provBusy}
                icon={<UserPlus className="h-4 w-4" />}
                onClick={() => void handleProvisionAccount()}
              >
                Create Account &amp; Approve
              </Button>
            </>
          )
        }
      >
        {provisionedCreds ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 text-xs space-y-2">
              <p className="text-sm font-extrabold text-emerald-700 [[data-sb-theme='obsidian']_&]:text-emerald-300">
                Account Provisioned Successfully!
              </p>
              <p>
                <b>Business:</b> {provisionedCreds.businessName}
              </p>
              <p>
                <b>Login URL:</b> https://www.sombill.com/login
              </p>
              <p>
                <b>Email:</b> <code className="font-mono font-bold">{provisionedCreds.email}</code>
              </p>
              <p>
                <b>Password:</b> <code className="font-mono font-bold">{provisionedCreds.password}</code>
              </p>
              <p className="text-[11px] text-slate-500">
                {provisionedCreds.emailSent
                  ? 'Welcome email with login credentials was sent automatically.'
                  : 'Copy or send the credentials below via WhatsApp.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                icon={<Copy className="h-4 w-4" />}
                onClick={() => {
                  const txt = `SomBill POS Login (${provisionedCreds.businessName})\nURL: https://www.sombill.com/login\nEmail: ${provisionedCreds.email}\nPassword: ${provisionedCreds.password}`;
                  void navigator.clipboard.writeText(txt);
                  toast.success('Credentials copied to clipboard.');
                }}
              >
                Copy Credentials
              </Button>
              <Button
                variant="orange"
                icon={<MessageCircle className="h-4 w-4" />}
                onClick={() => {
                  const msg = `Asc ${provisionedCreds.fullName},\n\nKoontadaada SomBill POS (${provisionedCreds.businessName}) waa la diyaariyay!\n• Login: https://www.sombill.com/login\n• Email: ${provisionedCreds.email}\n• Password: ${provisionedCreds.password}\n\nKu soo dhawaaw SomBill POS!`;
                  openWhatsApp(provisionedCreds.phone, msg);
                }}
              >
                Send Credentials via WhatsApp
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <Input
              label="Account Email"
              type="email"
              value={provEmail}
              onChange={(e) => setProvEmail(e.target.value)}
              placeholder="owner@restaurant.com"
            />
            <div className="flex items-end gap-2">
              <Input
                label="Initial Password (min 8 chars)"
                value={provPassword}
                onChange={(e) => setProvPassword(e.target.value)}
                wrapClassName="flex-1"
              />
              <Button
                variant="secondary"
                size="sm"
                className="mb-0.5 h-10"
                icon={<KeyRound className="h-4 w-4" />}
                onClick={() => setProvPassword(generateStrongPassword())}
              >
                Generate
              </Button>
            </div>
            <Checkbox
              label="Email login credentials automatically to this customer"
              description="Sends a branded welcome email with their login URL, email, and password"
              checked={provSendEmail}
              onChange={(e) => setProvSendEmail(e.target.checked)}
            />
            <Checkbox
              label="Attach this restaurant under my Group HQ organization"
              description="Leave unchecked for an independent client business"
              checked={provAttachOrg}
              onChange={(e) => setProvAttachOrg(e.target.checked)}
            />
          </div>
        )}
      </Modal>
    </div>
  );
}
