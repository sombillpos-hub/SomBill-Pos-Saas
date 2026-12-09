import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Eye, EyeOff, Lock, Mail, User } from 'lucide-react';
import { z } from 'zod';
import { roleHome, useAuth } from '@sombill/shared-hooks/AuthContext';
import { friendlyError, supabase } from '@sombill/api-client/supabase';
import { FullPageLoader } from '@/app/router/ProtectedRoute';
import { AuthFrame } from '../components/AuthFrame';
import { Spinner } from '../components/Spinner';
import { useAuthLang } from '../i18n';

const signupSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name').max(120),
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});
type SignupForm = z.input<typeof signupSchema>;

/** Self-serve 14-day free trial registration; hands off to SetupRestaurantPage once authenticated. */
export function SignupPage() {
  const auth = useAuthLang();
  const { access, role, session, reload } = useAuth();
  const navigate = useNavigate();
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmSent, setConfirmSent] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupForm>({ resolver: zodResolver(signupSchema) });

  if (access === 'loading') return <FullPageLoader />;
  if (access !== 'signed_out' && session) return <Navigate to={roleHome(role)} replace />;

  const onSubmit = async (raw: SignupForm) => {
    setError(null);
    const v = signupSchema.parse(raw);
    const { data, error: signUpErr } = await supabase.auth.signUp({
      email: v.email.toLowerCase(),
      password: v.password,
      options: {
        data: { full_name: v.fullName },
        emailRedirectTo: `${window.location.origin}/login`,
      },
    });
    if (signUpErr) {
      setError(friendlyError(signUpErr));
      return;
    }
    if (data.session) {
      await reload();
      navigate('/manager', { replace: true });
      return;
    }
    setConfirmSent(v.email.toLowerCase());
  };

  return (
    <AuthFrame auth={auth}>
      <div className="au-view">
        <span className="au-eyebrow">14-Day Free Trial · Self-Serve</span>
        <h1 className="au-title">Create your SomBill account</h1>
        <p className="au-sub">Set up your restaurant workspace in under 2 minutes.</p>

        {confirmSent ? (
          <div className="mt-6 space-y-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <p className="text-sm text-slate-300">
              We sent a verification link to <strong className="text-white">{confirmSent}</strong>. Open your inbox,
              confirm your email, and sign in to create your restaurant.
            </p>
            <Link to="/login" className="au-primary inline-flex items-center justify-center gap-2 no-underline">
              Go to Sign In <ArrowRight className="au-arrow h-4 w-4" aria-hidden />
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="au-form" noValidate>
            <div className="au-field">
              <label htmlFor="au-signup-name">Full name</label>
              <div className="au-control" data-invalid={Boolean(errors.fullName)}>
                <User className="au-icon" aria-hidden />
                <input
                  id="au-signup-name"
                  type="text"
                  autoComplete="name"
                  placeholder="e.g. Mohamed Sheikh"
                  {...register('fullName')}
                />
              </div>
              {errors.fullName && (
                <p role="alert" className="au-err">
                  {errors.fullName.message}
                </p>
              )}
            </div>

            <div className="au-field">
              <label htmlFor="au-signup-email">Work email</label>
              <div className="au-control" data-invalid={Boolean(errors.email)}>
                <Mail className="au-icon" aria-hidden />
                <input
                  id="au-signup-email"
                  type="email"
                  autoComplete="email"
                  placeholder="owner@restaurant.com"
                  {...register('email')}
                />
              </div>
              {errors.email && (
                <p role="alert" className="au-err">
                  {errors.email.message}
                </p>
              )}
            </div>

            <div className="au-field">
              <label htmlFor="au-signup-pw">Password (min 8 characters)</label>
              <div className="au-control" data-invalid={Boolean(errors.password)}>
                <Lock className="au-icon" aria-hidden />
                <input
                  id="au-signup-pw"
                  type={showPw ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Create a strong password"
                  {...register('password')}
                />
                <button
                  type="button"
                  className="au-eye"
                  onClick={() => setShowPw((s) => !s)}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                >
                  {showPw ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
                </button>
              </div>
              {errors.password && (
                <p role="alert" className="au-err">
                  {errors.password.message}
                </p>
              )}
            </div>

            {error && (
              <p role="alert" className="au-alert">
                {error}
              </p>
            )}

            <button type="submit" disabled={isSubmitting} className="au-primary">
              {isSubmitting ? <Spinner /> : null}
              <span>Create Free Trial Account</span>
              {!isSubmitting && <ArrowRight className="au-arrow h-[18px] w-[18px]" aria-hidden />}
            </button>

            <p className="mt-4 text-center text-xs text-slate-400">
              Already have a SomBill account?{' '}
              <Link to="/login" className="font-bold text-orange-400 hover:underline">
                Sign in
              </Link>
            </p>
          </form>
        )}
      </div>
    </AuthFrame>
  );
}
