/**
 * Per-tab session enforcement: SomBill stores auth sessions in sessionStorage (tab-scoped)
 * and unconditionally clears any legacy Supabase auth tokens from localStorage on startup
 * so closing a tab or opening a new tab always requires email and password.
 */
const FLAG = 'sombill.session.temp';

export function applyRememberMe(_remember: boolean): void {
  try {
    localStorage.removeItem(FLAG);
    sessionStorage.removeItem(FLAG);
  } catch {
    /* storage unavailable */
  }
}

export function enforceTemporarySession(): boolean {
  let cleared = false;
  try {
    for (const k of Object.keys(localStorage)) {
      if (k.startsWith('sb-') && k.endsWith('-auth-token')) {
        localStorage.removeItem(k);
        cleared = true;
      }
    }
    if (localStorage.getItem(FLAG) !== null) {
      localStorage.removeItem(FLAG);
    }
  } catch {
    /* storage unavailable */
  }
  return cleared;
}
