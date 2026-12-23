import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  BellRing,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Laptop,
  LogOut,
  Monitor,
  Moon,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  UserCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { uploadFile } from '@sombill/api-client/storage';
import { useAuth } from '@sombill/shared-hooks/AuthContext';
import { supabase, unwrap, friendlyError } from '@sombill/api-client/supabase';
import { nullIfEmpty, passwordSchema, PHONE_RE } from '@sombill/shared-types/schemas';
import { formatDateTime, ROLE_LABEL } from '@sombill/shared-utils/format';
import { isSoundMuted, playNotificationChime, setSoundMuted } from '@sombill/shared-utils/sound';
import { cn } from '@sombill/shared-utils/cn';
import { Badge, Card, PageHeader } from '@sombill/shared-ui/ui/Feedback';
import { Button } from '@sombill/shared-ui/ui/Button';
import { Input } from '@sombill/shared-ui/ui/Field';
import { ConfirmDialog } from '@sombill/shared-ui/ui/ConfirmDialog';
import { useToast } from '@sombill/shared-ui/ui/Toast';

/** Unsent drafts are device-local; discard them on logout. */
export function clearPosDrafts() {
  try {
    ['sombill.waiter.cart', 'sombill.cashier.sale'].forEach((k) => sessionStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}

export const profileSchema = z.object({
  full_name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  phone: z.string().refine((v) => v.trim() === '' || PHONE_RE.test(v.trim()), 'Enter a valid phone number'),
});
type ProfileForm = z.input<typeof profileSchema>;
type PasswordForm = z.input<typeof passwordSchema>;

interface TotpFactor {
  id: string;
  friendly_name?: string | null;
  status: string;
}

function passwordStrength(val: string): { score: number; label: string; color: string } {
  if (!val) return { score: 0, label: 'Enter a password', color: 'bg-slate-200' };
  let score = 0;
  if (val.length >= 8) score++;
  if (/[A-Z]/.test(val) && /[a-z]/.test(val)) score++;
  if (/\d/.test(val)) score++;
  if (/[^A-Za-z0-9]/.test(val)) score++;
  if (score <= 1) return { score: 1, label: 'Weak', color: 'bg-red-500' };
  if (score === 2) return { score: 2, label: 'Fair', color: 'bg-amber-500' };
  if (score === 3) return { score: 3, label: 'Strong', color: 'bg-emerald-500' };
  return { score: 4, label: 'Very strong', color: 'bg-emerald-600' };
}

function detectDevice(): { browser: string; os: string } {
  if (typeof navigator === 'undefined') return { browser: 'POS Terminal', os: 'Web' };
  const ua = navigator.userAgent;
  const browser = ua.includes('Edg')
    ? 'Microsoft Edge'
    : ua.includes('Chrome')
      ? 'Google Chrome'
      : ua.includes('Firefox')
        ? 'Firefox'
        : ua.includes('Safari')
          ? 'Safari'
          : 'Web Browser';
  const os = ua.includes('Windows')
    ? 'Windows'
    : ua.includes('Mac')
      ? 'macOS'
      : ua.includes('Android')
        ? 'Android'
        : ua.includes('iPhone') || ua.includes('iPad')
          ? 'iOS'
          : 'Linux';
  return { browser, os };
}

export default function ProfilePage() {
  const { profile, membership, restaurant, organization, session, reload, signOut } = useAuth();
  const r = restaurant ?? {
    id: organization?.id ?? 'hq',
    name: organization?.name ?? 'SomBill Group HQ',
    timezone: 'Africa/Mogadishu',
    currency: 'USD',
    address: null,
    phone: null,
  };
  const toast = useToast();
  const navigate = useNavigate();
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);

  const compressImageToDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read image file.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Invalid image file.'));
        img.onload = () => {
          const max = 256;
          const scale = Math.min(1, max / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) return reject(new Error('Canvas unavailable.'));
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.src = String(reader.result ?? '');
      };
      reader.readAsDataURL(file);
    });

  const handleAvatarUpload = async (file: File | null) => {
    if (!file || !session?.user.id) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please select a JPG, PNG, or WebP image.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      toast.error('Image must be under 4 MB.');
      return;
    }
    setAvatarBusy(true);
    try {
      let avatarUrl: string;
      try {
        avatarUrl = await uploadFile('branding', r.id, 'avatars', file);
      } catch {
        // Fallback for non-manager staff when storage RLS is manager-scoped: compact 256px JPEG data URL
        avatarUrl = await compressImageToDataUrl(file);
      }
      unwrap(
        await supabase
          .from('profiles')
          .update({ avatar_url: avatarUrl })
          .eq('id', session.user.id)
          .select('id')
          .single(),
      );
      toast.success('Profile photo updated!');
      await reload();
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleAvatarRemove = async () => {
    if (!session?.user.id) return;
    setAvatarBusy(true);
    try {
      unwrap(
        await supabase
          .from('profiles')
          .update({ avatar_url: null })
          .eq('id', session.user.id)
          .select('id')
          .single(),
      );
      toast.success('Profile photo removed.');
      await reload();
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setAvatarBusy(false);
    }
  };

  // 2FA / MFA state (Supabase TOTP)
  const [mfaLoading, setMfaLoading] = useState(true);
  const [factors, setFactors] = useState<TotpFactor[]>([]);
  const [enrollData, setEnrollData] = useState<{
    id: string;
    qr: string;
    secret: string;
  } | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [mfaBusy, setMfaBusy] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);

  // Session & Workspace preferences state
  const [signingOutOthers, setSigningOutOthers] = useState(false);
  const [theme, setTheme] = useState<'light' | 'obsidian'>(() => {
    if (typeof document === 'undefined') return 'light';
    return document.documentElement.dataset.sbTheme === 'obsidian' ? 'obsidian' : 'light';
  });
  const [soundAlerts, setSoundAlerts] = useState<boolean>(() => !isSoundMuted());

  const pf = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: { full_name: profile?.full_name ?? '', phone: profile?.phone ?? '' },
  });
  const pw = useForm<PasswordForm>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { password: '', confirm: '' },
  });
  const watchedPw = pw.watch('password') ?? '';
  const strength = useMemo(() => passwordStrength(watchedPw), [watchedPw]);
  const device = useMemo(() => detectDevice(), []);

  const loadFactors = async () => {
    setMfaLoading(true);
    try {
      const mfaApi = (supabase.auth as unknown as { mfa?: typeof supabase.auth.mfa }).mfa;
      if (!mfaApi?.listFactors) {
        setFactors([]);
        return;
      }
      const { data, error } = await mfaApi.listFactors();
      if (!error && data?.totp) {
        setFactors(data.totp as TotpFactor[]);
      }
    } catch {
      setFactors([]);
    } finally {
      setMfaLoading(false);
    }
  };

  useEffect(() => {
    void loadFactors();
  }, []);

  const verifiedFactor = factors.find((f) => f.status === 'verified');

  const startEnroll2FA = async () => {
    const mfaApi = (supabase.auth as unknown as { mfa?: typeof supabase.auth.mfa }).mfa;
    if (!mfaApi?.enroll) {
      toast.error('Two-step verification is unavailable in this session.');
      return;
    }
    setMfaBusy(true);
    try {
      const { data, error } = await mfaApi.enroll({ factorType: 'totp', friendlyName: 'SomBill Authenticator' });
      if (error) throw error;
      setEnrollData({
        id: data.id,
        qr: data.totp.qr_code,
        secret: data.totp.secret,
      });
      setTotpCode('');
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setMfaBusy(false);
    }
  };

  const verifyEnroll2FA = async () => {
    if (!enrollData || totpCode.trim().length < 6) return;
    const mfaApi = (supabase.auth as unknown as { mfa?: typeof supabase.auth.mfa }).mfa;
    if (!mfaApi?.challengeAndVerify) return;
    setMfaBusy(true);
    try {
      const { error } = await mfaApi.challengeAndVerify({
        factorId: enrollData.id,
        code: totpCode.trim(),
      });
      if (error) throw error;
      toast.success('Two-step verification enabled.');
      setEnrollData(null);
      setTotpCode('');
      await loadFactors();
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setMfaBusy(false);
    }
  };

  const disable2FA = async (factorId: string) => {
    const mfaApi = (supabase.auth as unknown as { mfa?: typeof supabase.auth.mfa }).mfa;
    if (!mfaApi?.unenroll) return;
    setMfaBusy(true);
    try {
      const { error } = await mfaApi.unenroll({ factorId });
      if (error) throw error;
      toast.success('Two-step verification disabled.');
      await loadFactors();
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setMfaBusy(false);
    }
  };

  const signOutOtherDevices = async () => {
    setSigningOutOthers(true);
    try {
      const { error } = await supabase.auth.signOut({ scope: 'others' });
      if (error) throw error;
      toast.success('Signed out of all other devices.');
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setSigningOutOthers(false);
    }
  };

  const switchTheme = (next: 'light' | 'obsidian') => {
    setTheme(next);
    document.documentElement.dataset.sbTheme = next;
    try {
      localStorage.setItem('sombill.theme', next);
    } catch {
      /* ignore */
    }
  };

  const toggleSound = () => {
    const next = !soundAlerts;
    setSoundAlerts(next);
    setSoundMuted(!next);
    if (next) playNotificationChime('ready');
    toast.success(next ? 'POS sound alerts enabled.' : 'POS sound alerts muted.');
  };

  const saveProfile = async (raw: ProfileForm) => {
    const v = profileSchema.parse(raw);
    try {
      unwrap(
        await supabase
          .from('profiles')
          .update({ full_name: v.full_name, phone: nullIfEmpty(v.phone) })
          .eq('id', session!.user.id)
          .select('id')
          .single(),
      );
      toast.success('Profile updated.');
      await reload();
      pf.reset(v);
    } catch (e) {
      toast.error(friendlyError(e));
    }
  };
  const savePassword = async (v: PasswordForm) => {
    const { error } = await supabase.auth.updateUser({ password: v.password });
    if (error) {
      toast.error(friendlyError(error));
      return;
    }
    toast.success('Password changed.');
    pw.reset();
  };

  const emailVerified = Boolean(session?.user.email_confirmed_at);

  return (
    <div className="w-full space-y-6">
      <PageHeader
        eyebrow="Account · Security & Identity"
        title="My Profile"
        description="Manage your personal details, two-step verification, active sessions, and workspace preferences."
        icon={<UserCheck className="h-6 w-6" />}
      />

      {/* Row 1: Identity, Edit Details, Change Password */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card bodyClassName="p-0 overflow-hidden">
          <div className="bg-gradient-to-br from-[#dc2626] via-[#ea580c] to-[#f97316] p-5 text-white">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3.5">
                <label
                  className="group relative flex h-14 w-14 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-2xl border-2 border-white/35 bg-white/15 text-lg font-extrabold text-white shadow-md backdrop-blur-sm transition hover:border-white"
                  title="Upload your profile photo"
                >
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    disabled={avatarBusy}
                    onChange={(e) => {
                      const f = e.target.files?.[0] ?? null;
                      e.target.value = '';
                      void handleAvatarUpload(f);
                    }}
                  />
                  {profile?.avatar_url ? (
                    <img
                      src={profile.avatar_url}
                      alt={profile.full_name || 'Profile photo'}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span>{(profile?.full_name || session?.user.email || 'U').slice(0, 1).toUpperCase()}</span>
                  )}
                  <span className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition group-hover:opacity-100">
                    <Camera className="h-4 w-4 text-white" />
                  </span>
                </label>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/80">Employee Pass</p>
                  <p className="truncate text-lg font-extrabold tracking-tight text-white">
                    {profile?.full_name || session?.user.email || 'Staff'}
                  </p>
                  <div className="mt-1 flex items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-white/15 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-white/25">
                      <Camera className="h-3 w-3" />
                      {avatarBusy ? 'Saving…' : profile?.avatar_url ? 'Change photo' : 'Upload photo'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        disabled={avatarBusy}
                        onChange={(e) => {
                          const f = e.target.files?.[0] ?? null;
                          e.target.value = '';
                          void handleAvatarUpload(f);
                        }}
                      />
                    </label>
                    {profile?.avatar_url && (
                      <button
                        type="button"
                        disabled={avatarBusy}
                        onClick={() => void handleAvatarRemove()}
                        className="inline-flex items-center gap-0.5 rounded-md bg-black/20 px-1.5 py-0.5 text-[10px] font-bold text-white/90 hover:bg-black/35"
                        title="Remove photo"
                      >
                        <Trash2 className="h-3 w-3" /> Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-700 shadow-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {membership?.status === 'active' ? 'Active' : 'Suspended'}
              </span>
            </div>
          </div>
          <div className="p-5">
            <dl className="divide-y divide-slate-100 text-sm [[data-sb-theme='obsidian']_&]:divide-white/10">
              <div className="flex justify-between gap-2 py-2 first:pt-0">
                <dt className="text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">Name</dt>
                <dd className="text-right font-semibold text-slate-900 [[data-sb-theme='obsidian']_&]:text-white">
                  {profile?.full_name || '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-2 py-2">
                <dt className="text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">Email</dt>
                <dd className="truncate text-right font-medium text-slate-800 [[data-sb-theme='obsidian']_&]:text-slate-200">
                  {profile?.email ?? session?.user.email ?? '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-2 py-2">
                <dt className="text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">Phone</dt>
                <dd className="text-right font-medium text-slate-800 [[data-sb-theme='obsidian']_&]:text-slate-200">
                  {profile?.phone || '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-2 py-2">
                <dt className="text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">Restaurant</dt>
                <dd className="text-right font-semibold text-slate-900 [[data-sb-theme='obsidian']_&]:text-white">
                  {r.name}
                </dd>
              </div>
              <div className="flex justify-between gap-2 py-2">
                <dt className="text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">Role</dt>
                <dd className="font-semibold text-slate-900 [[data-sb-theme='obsidian']_&]:text-white">
                  {membership ? ROLE_LABEL[membership.role] : '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-2 py-2">
                <dt className="text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">Account status</dt>
                <dd>
                  <Badge tone={membership?.status === 'active' ? 'green' : 'red'}>
                    {membership?.status === 'active' ? 'Active' : 'Suspended'}
                  </Badge>
                </dd>
              </div>
              <div className="flex justify-between gap-2 py-2 last:pb-0">
                <dt className="text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">Member since</dt>
                <dd className="text-right text-xs font-medium text-slate-700 [[data-sb-theme='obsidian']_&]:text-slate-300">
                  {membership ? formatDateTime(membership.created_at, r.timezone) : '—'}
                </dd>
              </div>
            </dl>
            <Button
              variant="danger"
              className="mt-5 h-12 w-full"
              icon={<LogOut className="h-5 w-5" />}
              onClick={() => setConfirmLogout(true)}
            >
              Log out
            </Button>
          </div>
        </Card>

        <Card title="Edit details" action={<UserCheck className="h-4 w-4 text-orange-500" />}>
          <form onSubmit={pf.handleSubmit(saveProfile)} className="space-y-4" noValidate>
            <Input
              label="Full name"
              {...pf.register('full_name')}
              error={pf.formState.errors.full_name?.message}
              className="h-11"
            />
            <Input
              label="Phone"
              type="tel"
              {...pf.register('phone')}
              error={pf.formState.errors.phone?.message}
              className="h-11"
            />
            <p className="rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-2 text-xs text-slate-600 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03] [[data-sb-theme='obsidian']_&]:text-slate-400">
              Email, role and restaurant are managed by your manager.
            </p>
            <Button
              type="submit"
              className="h-11 w-full sm:w-auto"
              loading={pf.formState.isSubmitting}
              disabled={!pf.formState.isDirty}
            >
              Save
            </Button>
          </form>
        </Card>

        <Card title="Change password" action={<KeyRound className="h-4 w-4 text-orange-500" />}>
          <form onSubmit={pw.handleSubmit(savePassword)} className="space-y-4" noValidate>
            <div>
              <Input
                label="New password"
                type="password"
                autoComplete="new-password"
                {...pw.register('password')}
                error={pw.formState.errors.password?.message}
                className="h-11"
              />
              {watchedPw.length > 0 && (
                <div className="mt-2 space-y-1.5">
                  <div className="grid grid-cols-4 gap-1.5" aria-hidden>
                    {[1, 2, 3, 4].map((seg) => (
                      <div
                        key={seg}
                        className={cn(
                          'h-1.5 rounded-full transition-colors',
                          seg <= strength.score
                            ? strength.color
                            : "bg-slate-200 [[data-sb-theme='obsidian']_&]:bg-white/10",
                        )}
                      />
                    ))}
                  </div>
                  <p className="text-[11px] font-semibold text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                    Strength: {strength.label}
                  </p>
                </div>
              )}
            </div>
            <Input
              label="Confirm password"
              type="password"
              autoComplete="new-password"
              {...pw.register('confirm')}
              error={pw.formState.errors.confirm?.message}
              className="h-11"
            />
            <Button type="submit" variant="navy" className="h-11 w-full sm:w-auto" loading={pw.formState.isSubmitting}>
              Change password
            </Button>
          </form>
        </Card>
      </div>

      {/* Row 2: Two-Step Verification, Active Sessions & Device, Workspace Preferences */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card
          title="Two-step verification (2FA)"
          action={
            verifiedFactor ? (
              <Badge tone="green">Enabled · TOTP</Badge>
            ) : (
              <Badge tone="orange">Recommended</Badge>
            )
          }
        >
          {mfaLoading ? (
            <p className="text-xs text-slate-500">Checking security factors…</p>
          ) : verifiedFactor ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-3.5 [[data-sb-theme='obsidian']_&]:border-emerald-500/30 [[data-sb-theme='obsidian']_&]:bg-emerald-500/10">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 [[data-sb-theme='obsidian']_&]:text-emerald-400" />
                <div className="text-xs leading-relaxed text-emerald-900 [[data-sb-theme='obsidian']_&]:text-emerald-200">
                  <p className="font-bold">Authenticator app active</p>
                  <p className="mt-0.5 opacity-85">
                    Your account requires a 6-digit verification code when signing in from a new terminal.
                  </p>
                </div>
              </div>
              <Button
                variant="danger"
                className="h-11 w-full"
                loading={mfaBusy}
                onClick={() => void disable2FA(verifiedFactor.id)}
              >
                Disable 2FA
              </Button>
            </div>
          ) : enrollData ? (
            <div className="space-y-3">
              <p className="text-xs font-medium text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                Scan this QR code with Google Authenticator or Authy, then enter the 6-digit code below.
              </p>
              <div className="flex justify-center rounded-2xl border border-slate-200 bg-white p-3">
                <img src={enrollData.qr} alt="2FA QR Code" className="h-36 w-36" />
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-2 text-xs [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/5">
                <span className="truncate font-mono font-semibold text-slate-700 [[data-sb-theme='obsidian']_&]:text-slate-200">
                  {enrollData.secret}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(enrollData.secret);
                    setCopiedSecret(true);
                    setTimeout(() => setCopiedSecret(false), 1800);
                  }}
                  className="inline-flex shrink-0 items-center gap-1 font-bold text-orange-600 hover:underline"
                >
                  {copiedSecret ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedSecret ? 'Copied' : 'Copy'}
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="000000"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="input h-11 flex-1 text-center font-mono text-base font-bold tracking-[0.25em]"
                />
                <Button
                  variant="orange"
                  className="h-11"
                  loading={mfaBusy}
                  disabled={totpCode.length < 6}
                  onClick={() => void verifyEnroll2FA()}
                >
                  Verify
                </Button>
              </div>
              <button
                type="button"
                onClick={() => setEnrollData(null)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 [[data-sb-theme='obsidian']_&]:hover:text-white"
              >
                Cancel setup
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/70 p-3.5 [[data-sb-theme='obsidian']_&]:border-amber-500/30 [[data-sb-theme='obsidian']_&]:bg-amber-500/10">
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 [[data-sb-theme='obsidian']_&]:text-amber-400" />
                <div className="text-xs leading-relaxed text-amber-900 [[data-sb-theme='obsidian']_&]:text-amber-200">
                  <p className="font-bold">Protect your POS account</p>
                  <p className="mt-0.5 opacity-85">
                    Add an authenticator app (Google Authenticator, Authy, 1Password) for an extra layer of sign-in
                    security.
                  </p>
                </div>
              </div>
              <Button
                variant="orange"
                className="h-11 w-full"
                icon={<Smartphone className="h-4 w-4" />}
                loading={mfaBusy}
                onClick={() => void startEnroll2FA()}
              >
                Enable 2FA
              </Button>
            </div>
          )}
        </Card>

        <Card title="Active sessions & security" action={<Laptop className="h-4 w-4 text-orange-500" />}>
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3.5 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03]">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 [[data-sb-theme='obsidian']_&]:text-emerald-400">
                  <Monitor className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-900 [[data-sb-theme='obsidian']_&]:text-white">
                    {device.browser} · {device.os}
                  </p>
                  <p className="text-xs font-medium text-emerald-600 [[data-sb-theme='obsidian']_&]:text-emerald-400">
                    Active now · This terminal
                  </p>
                </div>
              </div>
              <Badge tone="green">Current</Badge>
            </div>

            <dl className="space-y-2 rounded-2xl border border-slate-200/80 bg-white p-3.5 text-xs [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.02]">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">Email verification</dt>
                <dd className="inline-flex items-center gap-1 font-bold text-emerald-700 [[data-sb-theme='obsidian']_&]:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {emailVerified ? 'Verified' : 'Pending'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">Last sign-in</dt>
                <dd className="font-mono font-semibold text-slate-800 [[data-sb-theme='obsidian']_&]:text-slate-200">
                  {session?.user.last_sign_in_at
                    ? formatDateTime(session.user.last_sign_in_at, r.timezone)
                    : 'Just now'}
                </dd>
              </div>
            </dl>

            <Button
              variant="secondary"
              className="h-11 w-full"
              loading={signingOutOthers}
              onClick={() => void signOutOtherDevices()}
            >
              Sign out other devices
            </Button>
          </div>
        </Card>

        <Card title="Workspace preferences" action={<BellRing className="h-4 w-4 text-orange-500" />}>
          <div className="space-y-4">
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
                Appearance
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => switchTheme('light')}
                  className={cn(
                    'flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition',
                    theme === 'light'
                      ? 'border-orange-500 bg-orange-50 text-orange-700 shadow-xs'
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/5 [[data-sb-theme='obsidian']_&]:text-slate-300",
                  )}
                >
                  <Sun className="h-4 w-4" />
                  Light
                </button>
                <button
                  type="button"
                  onClick={() => switchTheme('obsidian')}
                  className={cn(
                    'flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition',
                    theme === 'obsidian'
                      ? 'border-orange-500 bg-orange-500/15 text-orange-400 shadow-xs'
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/5 [[data-sb-theme='obsidian']_&]:text-slate-300",
                  )}
                >
                  <Moon className="h-4 w-4" />
                  Obsidian
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3.5 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03]">
              <div className="flex items-center gap-2.5">
                {soundAlerts ? (
                  <Volume2 className="h-4 w-4 text-orange-500" />
                ) : (
                  <VolumeX className="h-4 w-4 text-slate-400" />
                )}
                <div>
                  <p className="text-xs font-bold text-slate-900 [[data-sb-theme='obsidian']_&]:text-white">
                    Live POS sound alerts
                  </p>
                  <p className="text-[11px] text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
                    Chime on ready orders & table calls
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={soundAlerts}
                onClick={toggleSound}
                className={cn(
                  'relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors',
                  soundAlerts ? 'bg-orange-500' : 'bg-slate-300',
                )}
              >
                <span
                  className={cn(
                    'pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transition-transform',
                    soundAlerts ? 'translate-x-5' : 'translate-x-0',
                  )}
                />
              </button>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.02]">
              <span className="font-medium text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                Quick command search
              </span>
              <kbd className="rounded-md border border-slate-300 bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-800 [[data-sb-theme='obsidian']_&]:border-white/20 [[data-sb-theme='obsidian']_&]:bg-white/10 [[data-sb-theme='obsidian']_&]:text-white">
                Ctrl + K
              </kbd>
            </div>
          </div>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmLogout}
        title="Log out?"
        message="Any unsent draft order on this device will be discarded."
        confirmLabel="Log out"
        onConfirm={async () => {
          clearPosDrafts();
          await signOut();
          navigate('/login', { replace: true });
        }}
        onClose={() => setConfirmLogout(false)}
      />
    </div>
  );
}
