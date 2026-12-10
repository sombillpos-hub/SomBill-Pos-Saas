import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Lock, LogOut, ShieldCheck } from 'lucide-react';
import { supabase, friendlyError } from '@sombill/api-client/supabase';
import { useAuth } from '@sombill/shared-hooks/AuthContext';

const LOCKED_KEY = 'sombill.idle_locked';
const MINUTES_KEY = 'sombill.idle_lock_minutes';
const DEFAULT_IDLE_MINUTES = 10;

const isTestEnv =
  (typeof import.meta !== 'undefined' && (import.meta as { env?: { MODE?: string } }).env?.MODE === 'test') ||
  (typeof process !== 'undefined' && Boolean(process.env?.VITEST));

function readIdleMinutes(): number {
  try {
    const raw = localStorage.getItem(MINUTES_KEY);
    if (raw === null) return DEFAULT_IDLE_MINUTES;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? n : DEFAULT_IDLE_MINUTES;
  } catch {
    return DEFAULT_IDLE_MINUTES;
  }
}

/**
 * Protects unattended POS terminals (Waiter, Cashier, Kitchen, Manager, Super Admin)
 * by locking the screen after idle inactivity or Ctrl+Shift+L, requiring account
 * password re-authentication to resume.
 */
export function IdleLockGuard() {
  const { access, session, profile, role, restaurant, signOut } = useAuth();
  const [locked, setLocked] = useState(() => {
    if (isTestEnv) return false;
    try {
      return sessionStorage.getItem(LOCKED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [password, setPassword] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const lastActivityRef = useRef(Date.now());

  const lockNow = useCallback(() => {
    if (isTestEnv || access !== 'member') return;
    try {
      sessionStorage.setItem(LOCKED_KEY, '1');
    } catch {
      /* ignore */
    }
    setPassword('');
    setErr(null);
    setLocked(true);
  }, [access]);

  useEffect(() => {
    if (access !== 'member') {
      setLocked(false);
      try {
        sessionStorage.removeItem(LOCKED_KEY);
      } catch {
        /* ignore */
      }
    }
  }, [access]);

  useEffect(() => {
    if (isTestEnv || access !== 'member') return;
    let lastStamp = 0;
    const bump = () => {
      const now = Date.now();
      if (now - lastStamp < 2000) return;
      lastStamp = now;
      lastActivityRef.current = now;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        lockNow();
        return;
      }
      bump();
    };
    window.addEventListener('pointerdown', bump, { passive: true });
    window.addEventListener('touchstart', bump, { passive: true });
    window.addEventListener('scroll', bump, { passive: true });
    window.addEventListener('keydown', onKey);

    const timer = window.setInterval(() => {
      const mins = readIdleMinutes();
      if (mins <= 0) return;
      if (Date.now() - lastActivityRef.current >= mins * 60_000) {
        lockNow();
      }
    }, 15_000);

    return () => {
      window.removeEventListener('pointerdown', bump);
      window.removeEventListener('touchstart', bump);
      window.removeEventListener('scroll', bump);
      window.removeEventListener('keydown', onKey);
      window.clearInterval(timer);
    };
  }, [access, lockNow]);

  if (isTestEnv || access !== 'member' || !locked) return null;

  const email = session?.user?.email ?? '';
  const handleUnlock = async (e: FormEvent) => {
    e.preventDefault();
    if (!password || !email || busy) return;
    setBusy(true);
    setErr(null);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setErr('Incorrect password. Please try again.');
        return;
      }
      lastActivityRef.current = Date.now();
      try {
        sessionStorage.removeItem(LOCKED_KEY);
      } catch {
        /* ignore */
      }
      setPassword('');
      setLocked(false);
    } catch (ex) {
      setErr(friendlyError(ex));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-[#090305]/92 p-4 backdrop-blur-2xl"
      role="dialog"
      aria-modal="true"
      aria-label="Session locked"
    >
      <div className="w-full max-w-md rounded-3xl border border-orange-500/25 bg-[#12070b] p-7 text-white shadow-[0_32px_80px_-16px_rgba(0,0,0,0.85)]">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-red-600 to-orange-500 shadow-lg shadow-orange-600/30">
            <Lock className="h-5 w-5 text-white" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-orange-400">
              {restaurant?.name ?? 'SomBill POS'} · {role ?? 'Staff'}
            </p>
            <h2 className="text-lg font-extrabold tracking-tight text-white">
              {profile?.full_name || email || 'Terminal Locked'}
            </h2>
          </div>
        </div>

        <p className="mb-5 flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs text-slate-300">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
          Screen locked due to inactivity. Enter your password to resume.
        </p>

        <form onSubmit={(e) => void handleUnlock(e)} className="space-y-4">
          <div>
            <label htmlFor="sb-unlock-pw" className="mb-1.5 block text-xs font-semibold text-slate-300">
              Account Password ({email})
            </label>
            <input
              id="sb-unlock-pw"
              type="password"
              autoFocus
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password to unlock…"
              className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-orange-500"
            />
          </div>

          {err && (
            <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/15 px-3 py-2 text-xs text-red-300">
              {err}
            </p>
          )}

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="submit"
              disabled={busy || !password}
              className="flex-1 rounded-xl bg-gradient-to-r from-red-600 to-orange-500 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-orange-600/25 transition hover:brightness-110 disabled:opacity-50"
            >
              {busy ? 'Unlocking…' : 'Unlock Terminal'}
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
