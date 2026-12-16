import { useCallback, useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { z } from 'zod';
import { AlertTriangle, ArrowLeft, ArrowRight, Check, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { roleHome, useAuth } from '@sombill/shared-hooks/AuthContext';
import { isProductionRuntime } from '@sombill/shared-utils/env';
import { scheduleIdlePrefetch } from '@sombill/shared-utils/routePrefetch';
import { loginSchema } from '@sombill/shared-types/schemas';
import { supabase, supabaseConfigured, friendlyError } from '@sombill/api-client/supabase';
import { FullPageLoader } from '@/app/router/ProtectedRoute';
import { AuthFrame } from '../components/AuthFrame';
import { NewPasswordForm } from '../components/NewPasswordForm';
import { OtpInput } from '../components/OtpInput';
import { Spinner } from '../components/Spinner';
import { TurnstileWidget, turnstileEnabled } from '../components/TurnstileWidget';
import { authConfig } from '../config';
import { useAuthLang } from '../i18n';
import { applyRememberMe } from '../session';

type LoginForm = z.input<typeof loginSchema>;
type View = 'signin' | 'email' | 'otp' | 'new' | 'mfa';

const FAIL_KEY = 'sombill.auth.failCount';
const LOCK_KEY = 'sombill.auth.lockUntil';
function readAuthNum(key: string): number {
  if (!isProductionRuntime()) return 0;
  try {
    const s = sessionStorage.getItem(key);
    const l = localStorage.getItem(key);
    return Math.max(Number(s ?? 0) || 0, Number(l ?? 0) || 0);
  } catch {
    return 0;
  }
}
function writeAuthLock(fails: number, until: number): void {
  if (!isProductionRuntime()) return;
  try {
    if (fails === 0 && until === 0) {
      sessionStorage.removeItem(FAIL_KEY);
      sessionStorage.removeItem(LOCK_KEY);
      localStorage.removeItem(FAIL_KEY);
      localStorage.removeItem(LOCK_KEY);
      return;
    }
    sessionStorage.setItem(FAIL_KEY, String(fails));
    sessionStorage.setItem(LOCK_KEY, String(until));
    localStorage.setItem(FAIL_KEY, String(fails));
    localStorage.setItem(LOCK_KEY, String(until));
  } catch {
    /* storage unavailable */
  }
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function ResetStepper({ step }: { step: 1 | 2 | 3 }) {
  const steps = [
    { n: 1 as const, label: 'Email' },
    { n: 2 as const, label: 'Code' },
    { n: 3 as const, label: 'New password' },
  ];
  return (
    <ol className="au-stepper" aria-label="Password reset progress">
      {steps.map((s, idx) => {
        const done = step > s.n;
        const active = step === s.n;
        return (
          <li key={s.n} className="au-step-item" data-state={done ? 'done' : active ? 'active' : 'pending'}>
            <span className="au-step-num" aria-hidden>
              {done ? <Check className="h-3 w-3" /> : s.n}
            </span>
            <span className="au-step-label">{s.label}</span>
            {idx < steps.length - 1 && <span className="au-step-line" aria-hidden />}
          </li>
        );
      })}
    </ol>
  );
}

/** Counts down once per second after `start()`. */
function useCountdown() {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (left <= 0) return;
    const id = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [left]);
  return [left, setLeft] as const;
}

export function LoginPage() {
  const auth = useAuthLang();
  const { t } = auth;
  const { signIn, signOut, reload, access, role, session, error: authError } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const reduce = useReducedMotion();

  const [view, setView] = useState<View>('signin');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Set while someone is proving their email with a code: they get a session before they have chosen a new password,
  // and must not be redirected into the app until the password is saved.
  const recovering = useRef(false);

  // ---- sign in
  const [showPw, setShowPw] = useState(false);
  const [caps, setCaps] = useState(false);
  const [remember, setRemember] = useState(false);
  const [emailFocus, setEmailFocus] = useState(false);
  const [failCount, setFailCount] = useState(() => readAuthNum(FAIL_KEY));
  const [lockUntil, setLockUntil] = useState(() => readAuthNum(LOCK_KEY));
  const [lockLeft, setLockLeft] = useState(0);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const [mfaCode, setMfaCode] = useState('');
  const [mfaBusy, setMfaBusy] = useState(false);
  const [mfaErr, setMfaErr] = useState<string | null>(null);

  useEffect(() => {
    if (lockUntil <= Date.now()) {
      setLockLeft(0);
      return;
    }
    const update = () => setLockLeft(Math.max(0, Math.ceil((lockUntil - Date.now()) / 1000)));
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [lockUntil]);
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({ resolver: zodResolver(loginSchema) });
  const emailReg = register('email');
  const typed = watch('email') ?? '';

  // ---- forgot password
  const [resetEmail, setResetEmail] = useState('');
  const [resetErr, setResetErr] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [codeBad, setCodeBad] = useState(false);
  const [left, setLeft] = useCountdown();

  const go = useCallback((v: View) => {
    setError(null);
    setNotice(null);
    setView(v);
  }, []);

  if (access === 'loading') return <FullPageLoader />;
  // Only redirect into the app when AuthContext has verified an active session and user id.
  if (access !== 'signed_out' && Boolean(session?.user?.id) && !recovering.current) {
    return <Navigate to={roleHome(role)} replace />;
  }

  const fieldError = (m?: string) =>
    m === 'Enter a valid email address' ? t('badEmail') : m === 'Enter your password' ? t('needPassword') : m;

  const onSubmit = async (v: LoginForm) => {
    setError(null);
    if (isProductionRuntime() && lockLeft > 0) {
      setError(`Too many failed attempts. Please wait ${lockLeft}s before trying again.`);
      return;
    }
    if (turnstileEnabled && !captchaToken) {
      setError('Please complete the security check before signing in.');
      return;
    }
    try {
      const res = captchaToken ? await signIn(v.email, v.password, captchaToken) : await signIn(v.email, v.password);
      setFailCount(0);
      setLockUntil(0);
      writeAuthLock(0, 0);
      applyRememberMe(remember);
      if (res?.mfaRequired) {
        recovering.current = true;
        setMfaCode('');
        setMfaErr(null);
        go('mfa');
        return;
      }
      const rawFrom = (location.state as { from?: string } | null)?.from;
      const safeFrom =
        typeof rawFrom === 'string' && rawFrom.startsWith('/') && !rawFrom.startsWith('//') && rawFrom !== '/login'
          ? rawFrom
          : null;
      const target = safeFrom ?? (res?.role ? roleHome(res.role) : '/');
      scheduleIdlePrefetch(target);
      navigate(target, { replace: true });
    } catch (e) {
      if (isProductionRuntime()) {
        const nextFails = failCount + 1;
        const nextUntil = nextFails >= 5 ? Date.now() + 30_000 : 0;
        setFailCount(nextFails);
        if (nextUntil) setLockUntil(nextUntil);
        writeAuthLock(nextFails, nextUntil);
      }
      setCaptchaReset((n) => n + 1);
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const openForgot = () => {
    setResetEmail(typed.trim());
    setResetErr(null);
    setCode('');
    go('email');
  };

  const sendCode = async () => {
    const email = resetEmail.trim();
    if (!z.string().email().safeParse(email).success) return setResetErr(t('badEmail'));
    if (turnstileEnabled && !captchaToken) return setResetErr('Please complete the security check first.');
    setResetErr(null);
    setSending(true);
    const { error: e } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
      ...(captchaToken ? { captchaToken } : {}),
    });
    setSending(false);
    setCaptchaReset((n) => n + 1);
    if (e) {
      const msg = friendlyError(e);
      return setResetErr(
        /rate.?limit|429/i.test(msg)
          ? 'Email rate limit reached (Supabase free email allows 2 emails/hour). Please wait a few minutes or ask your manager/admin to generate a direct reset link.'
          : msg,
      );
    }
    setCode('');
    setCodeBad(false);
    setLeft(authConfig.resendSeconds);
    setNotice(t('sent'));
    setView('otp');
  };

  const verify = async (token: string) => {
    if (verifying) return;
    setVerifying(true);
    setCodeBad(false);
    recovering.current = true;
    const { error: e } = await supabase.auth.verifyOtp({ email: resetEmail.trim(), token, type: 'recovery' });
    setVerifying(false);
    if (e) {
      recovering.current = false;
      setCode('');
      setCodeBad(true);
      return;
    }
    go('new');
  };

  const backToSignIn = async () => {
    if (view === 'new' || view === 'mfa') {
      recovering.current = false;
      await signOut();
    }
    go('signin');
  };

  const verifyMfa = async (token: string) => {
    if (mfaBusy || token.length < 6) return;
    setMfaBusy(true);
    setMfaErr(null);
    try {
      const mfaApi = (supabase.auth as unknown as { mfa?: typeof supabase.auth.mfa }).mfa;
      if (!mfaApi) throw new Error('Two-factor authentication is unavailable.');
      const { data: fData, error: fErr } = await mfaApi.listFactors();
      if (fErr) throw fErr;
      const factor = fData?.totp?.find((f) => f.status === 'verified') ?? fData?.totp?.[0];
      if (!factor) throw new Error('No verified authenticator factor found.');
      const { error: vErr } = await mfaApi.challengeAndVerify({ factorId: factor.id, code: token });
      if (vErr) throw vErr;
      recovering.current = false;
      void Promise.resolve(supabase.rpc('touch_last_login')).catch(() => undefined);
      const resolvedRole = await reload();
      const target = resolvedRole ? roleHome(resolvedRole) : '/';
      scheduleIdlePrefetch(target);
      navigate(target, { replace: true });
    } catch (err) {
      setMfaCode('');
      setMfaErr(err instanceof Error ? err.message : 'Invalid 2FA code.');
    } finally {
      setMfaBusy(false);
    }
  };

  const finishNewPassword = async () => {
    recovering.current = false;
    const resolvedRole = await reload();
    navigate(resolvedRole ? roleHome(resolvedRole) : '/', { replace: true });
  };

  const slide = reduce
    ? {}
    : {
        initial: { opacity: 0, x: auth.dir === 'rtl' ? -14 : 14 },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: auth.dir === 'rtl' ? 14 : -14 },
        transition: { duration: 0.12, ease: [0.16, 1, 0.3, 1] as [number, number, number, number] },
      };

  const local = typed.split('@')[0] ?? '';
  const domainPart = typed.includes('@') ? typed.slice(typed.indexOf('@') + 1) : '';
  const chips = authConfig.emailDomains.filter((d) => d.startsWith(domainPart) && d !== domainPart);
  const showChips = emailFocus && local.length > 0 && chips.length > 0;

  return (
    <AuthFrame auth={auth}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={view} className="au-view" {...slide}>
          {view === 'signin' && (
            <>
              <div className="au-secure-pill">
                <span className="au-secure-dot" aria-hidden />
                <span>SECURE STAFF SIGN-IN</span>
              </div>
              <h1 className="au-title">{t('welcome')}</h1>
              <p className="au-sub">{t('subtitle')}</p>
              {!supabaseConfigured && (
                <p role="alert" className="au-alert">
                  {t('notConfigured')}
                </p>
              )}
              <form onSubmit={handleSubmit(onSubmit)} className="au-form" noValidate>
                <div className="au-field">
                  <label htmlFor="au-email">{t('email')}</label>
                  <div className="au-control" data-invalid={Boolean(errors.email)}>
                    <Mail className="au-icon" aria-hidden />
                    <input
                      id="au-email"
                      type="email"
                      inputMode="email"
                      autoComplete="username"
                      placeholder={t('emailPh')}
                      {...emailReg}
                      onFocus={() => setEmailFocus(true)}
                      onBlur={(e) => {
                        void emailReg.onBlur(e);
                        setEmailFocus(false);
                      }}
                    />
                  </div>
                  {errors.email && (
                    <p role="alert" className="au-err">
                      {fieldError(errors.email.message)}
                    </p>
                  )}
                  {showChips && (
                    <div className="au-chips" aria-label="Email domains">
                      {chips.map((d) => (
                        <button
                          key={d}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            setValue('email', `${local}@${d}`, { shouldValidate: true, shouldDirty: true });
                            setFocus('password');
                          }}
                        >
                          @{d}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="au-field">
                  <div className="au-label-row">
                    <label htmlFor="au-password">{t('password')}</label>
                    <button type="button" className="au-link" onClick={openForgot}>
                      {t('forgot')}
                    </button>
                  </div>
                  <div className="au-control" data-invalid={Boolean(errors.password)}>
                    <Lock className="au-icon" aria-hidden />
                    <input
                      id="au-password"
                      type={showPw ? 'text' : 'password'}
                      autoComplete="current-password"
                      placeholder={t('passwordPh')}
                      {...register('password')}
                      onKeyDown={(e) => setCaps(e.getModifierState('CapsLock'))}
                      onKeyUp={(e) => setCaps(e.getModifierState('CapsLock'))}
                    />
                    <button
                      type="button"
                      className="au-eye"
                      onClick={() => setShowPw((s) => !s)}
                      aria-label={showPw ? t('hidePw') : t('showPw')}
                      aria-pressed={showPw}
                    >
                      <motion.span
                        key={String(showPw)}
                        initial={reduce ? false : { scale: 0.55, rotate: -20 }}
                        animate={{ scale: 1, rotate: 0 }}
                        transition={{ type: 'spring', stiffness: 520, damping: 14 }}
                      >
                        {showPw ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
                      </motion.span>
                    </button>
                  </div>
                  {caps && (
                    <p role="status" className="au-caps">
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> {t('caps')}
                    </p>
                  )}
                  {errors.password && (
                    <p role="alert" className="au-err">
                      {fieldError(errors.password.message)}
                    </p>
                  )}
                </div>

                <div className="au-remember">
                  <label className="au-check">
                    <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                    <span className="au-check-box" aria-hidden>
                      <svg viewBox="0 0 16 16">
                        <path d="M3.5 8.5 6.8 11.8 12.5 4.6" />
                      </svg>
                    </span>
                    <span>{t('remember')}</span>
                  </label>
                  <small>{t('keepSigned')}</small>
                </div>

                {(error || authError) && (
                  <p role="alert" className="au-alert">
                    {error || authError}
                  </p>
                )}

                <TurnstileWidget onToken={setCaptchaToken} resetKey={captchaReset} />

                <button type="submit" className="au-primary" disabled={isSubmitting}>
                  {isSubmitting ? <Spinner /> : null}
                  <span>{isSubmitting ? t('signingIn') : t('signIn')}</span>
                  {!isSubmitting && <ArrowRight className="au-arrow h-[18px] w-[18px]" aria-hidden />}
                </button>
              </form>
              <p className="mt-4 text-center text-xs text-slate-400">
                New to SomBill?{' '}
                <Link to="/signup" className="font-bold text-orange-400 hover:underline">
                  Start 14-day free trial →
                </Link>
              </p>

              {authConfig.googleEnabled && (
                <>
                  <p className="au-or">
                    <span>{t('orWith')}</span>
                  </p>
                  <button
                    type="button"
                    className="au-social"
                    onClick={() =>
                      void supabase.auth.signInWithOAuth({
                        provider: 'google',
                        options: { redirectTo: `${window.location.origin}/` },
                      })
                    }
                  >
                    <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden>
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4 7.1-10 7.1-17.5z"
                      />
                      <path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z" />
                      <path
                        fill="#34A853"
                        d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"
                      />
                    </svg>
                    {t('google')}
                  </button>
                </>
              )}
            </>
          )}

          {view === 'email' && (
            <>
              <ResetStepper step={1} />
              <h1 className="au-title">{t('forgotTitle')}</h1>
              <p className="au-sub">{t('forgotSub')}</p>
              <form
                className="au-form"
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendCode();
                }}
              >
                <div className="au-field">
                  <label htmlFor="au-reset-email">{t('email')}</label>
                  <div className="au-control" data-invalid={Boolean(resetErr)}>
                    <Mail className="au-icon" aria-hidden />
                    <input
                      id="au-reset-email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      autoFocus
                      placeholder={t('emailPh')}
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                    />
                  </div>
                  {resetErr && (
                    <p role="alert" className="au-err">
                      {resetErr}
                    </p>
                  )}
                </div>
                <button type="submit" className="au-primary" disabled={sending}>
                  {sending ? <Spinner /> : null}
                  <span>{sending ? t('sending') : t('sendCode')}</span>
                  {!sending && <ArrowRight className="au-arrow h-[18px] w-[18px]" aria-hidden />}
                </button>
              </form>
            </>
          )}

          {view === 'otp' && (
            <>
              <ResetStepper step={2} />
              <h1 className="au-title">{t('codeTitle')}</h1>
              <p className="au-sub">{t('codeSub', { email: resetEmail.trim() })}</p>
              {notice && (
                <p role="status" className="au-ok">
                  {notice}
                </p>
              )}
              <div className="au-form">
                <OtpInput
                  value={code}
                  onChange={(v) => {
                    setCode(v);
                    setCodeBad(false);
                  }}
                  onComplete={(v) => void verify(v)}
                  label={t('codeLabel')}
                  digitLabel={(n) => t('digit', { n })}
                  disabled={verifying}
                  invalid={codeBad}
                />
                {codeBad && (
                  <p role="alert" className="au-alert">
                    {t('codeBad')}
                  </p>
                )}
                <button
                  type="button"
                  className="au-primary"
                  disabled={verifying || code.length < 6}
                  onClick={() => void verify(code)}
                >
                  {verifying ? <Spinner /> : null}
                  <span>{verifying ? t('verifying') : t('verify')}</span>
                </button>
                <p className="au-resend">
                  {left > 0 ? (
                    <span className="au-resend-wait">
                      <span className="au-resend-ring" aria-hidden />
                      {t('resendIn', { time: mmss(left) })}
                    </span>
                  ) : (
                    <button type="button" className="au-link" onClick={() => void sendCode()} disabled={sending}>
                      {t('resend')}
                    </button>
                  )}
                </p>
              </div>
            </>
          )}

          {view === 'new' && (
            <>
              <ResetStepper step={3} />
              <h1 className="au-title">{t('newTitle')}</h1>
              <p className="au-sub">{t('newSub')}</p>
              <NewPasswordForm auth={auth} onSaved={finishNewPassword} />
            </>
          )}

          {view === 'mfa' && (
            <>
              <div className="au-secure-pill">
                <span className="au-secure-dot" aria-hidden />
                <span>2FA VERIFICATION</span>
              </div>
              <h1 className="au-title">Authenticator Code</h1>
              <p className="au-sub">Enter the 6-digit code from your authenticator app to unlock your workspace.</p>
              <div className="au-form">
                <OtpInput
                  value={mfaCode}
                  onChange={(v) => {
                    setMfaErr(null);
                    setMfaCode(v);
                  }}
                  onComplete={verifyMfa}
                  label="Authenticator 6-digit code"
                  digitLabel={(n) => `Digit ${n}`}
                  disabled={mfaBusy}
                  invalid={Boolean(mfaErr)}
                />
                {mfaErr && (
                  <p role="alert" className="au-alert">
                    {mfaErr}
                  </p>
                )}
                <button
                  type="button"
                  className="au-primary"
                  disabled={mfaBusy || mfaCode.length < 6}
                  onClick={() => void verifyMfa(mfaCode)}
                >
                  {mfaBusy ? <Spinner /> : null}
                  <span>{mfaBusy ? 'Verifying…' : 'Verify & Sign In'}</span>
                </button>
              </div>
            </>
          )}

          {view !== 'signin' && (
            <button type="button" className="au-back" onClick={() => void backToSignIn()}>
              <ArrowLeft className="au-back-icon h-4 w-4" aria-hidden /> {t('back')}
            </button>
          )}
        </motion.div>
      </AnimatePresence>
    </AuthFrame>
  );
}
