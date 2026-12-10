import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, supabaseConfigured, unwrap, friendlyError } from '@sombill/api-client/supabase';
import { clearQueryCache } from '@sombill/shared-hooks/useQuery';
import { normalizeSettings } from '@sombill/shared-config/settings';
import type {
  AppRole,
  Organization,
  Profile,
  Restaurant,
  RestaurantMember,
  SessionRole,
} from '@sombill/shared-types/types';

/**
 * loading      – resolving the session
 * signed_out   – no session
 * no_restaurant– signed in but not linked to any restaurant (first manager setup)
 * suspended    – every membership is suspended
 * member       – active member; route by `membership.role`
 */
export type AccessState = 'loading' | 'signed_out' | 'no_restaurant' | 'suspended' | 'member';

export interface SignInResult {
  mfaRequired: boolean;
  role: SessionRole | null;
}

interface AuthValue {
  session: Session | null;
  profile: Profile | null;
  membership: RestaurantMember | null;
  restaurant: Restaurant | null;
  access: AccessState;
  /** `owner` for a group owner; otherwise the membership role. */
  role: SessionRole | null;
  /** The group this person owns (Super Admin), if any. */
  organization: Organization | null;
  isOwner: boolean;
  /** An owner looking inside one branch (acts as its manager). */
  viewingBranch: boolean;
  enterBranch: (restaurantId: string) => Promise<void>;
  leaveBranch: () => void;
  reloadOrganization: () => Promise<void>;
  error: string | null;
  signIn: (email: string, password: string, captchaToken?: string) => Promise<SignInResult>;
  signOut: () => Promise<void>;
  reload: () => Promise<SessionRole | null>;
}

const AuthCtx = createContext<AuthValue | null>(null);
const ROLE_PRIORITY: AppRole[] = ['manager', 'cashier', 'waiter', 'kitchen'];

/** Home route for each role. */
export const HQ_HOME = '/dashboard/super-admin';
export function roleHome(role: SessionRole | null | undefined): string {
  return role === 'owner'
    ? HQ_HOME
    : role === 'waiter'
      ? '/waiter'
      : role === 'cashier'
        ? '/cashier'
        : role === 'kitchen'
          ? '/kitchen'
          : '/manager';
}
const BRANCH_KEY = 'sombill.hq.branch';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [membership, setMembership] = useState<RestaurantMember | null>(null);
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [access, setAccess] = useState<AccessState>('loading');
  const [error, setError] = useState<string | null>(null);
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [viewingBranch, setViewingBranch] = useState(false);
  const loadedUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setSessionReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setSessionReady(true);
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const load = useCallback(async (s: Session | null, opts?: { skipVerify?: boolean }): Promise<SessionRole | null> => {
    setError(null);
    if (!s?.user?.id) {
      loadedUserIdRef.current = null;
      clearQueryCache();
      setProfile(null);
      setMembership(null);
      setRestaurant(null);
      setOrganization(null);
      setViewingBranch(false);
      setAccess('signed_out');
      return null;
    }
    try {
      const uid = s.user.id;
      const shouldVerify = !opts?.skipVerify && supabaseConfigured && typeof supabase.auth.getUser === 'function';
      // Run JWT verification in parallel with profile/membership queries to eliminate a sequential RTT.
      const [verifiedRes, p, members, owned] = await Promise.all([
        shouldVerify ? supabase.auth.getUser() : Promise.resolve(null),
        supabase
          .from('profiles')
          .select('*')
          .eq('id', uid)
          .maybeSingle()
          .then(unwrap<Profile | null>),
        supabase
          .from('restaurant_members')
          .select('*')
          .eq('user_id', uid)
          .then(unwrap<RestaurantMember[]>),
        supabase
          .from('organization_members')
          .select('organization_id')
          .eq('user_id', uid)
          .eq('status', 'active')
          .then(unwrap<{ organization_id: string }[]>),
      ]);
      if (verifiedRes && (verifiedRes.error || !verifiedRes.data?.user || verifiedRes.data.user.id !== uid)) {
        loadedUserIdRef.current = null;
        await supabase.auth.signOut().catch(() => undefined);
        setSession(null);
        setProfile(null);
        setMembership(null);
        setRestaurant(null);
        setOrganization(null);
        setViewingBranch(false);
        setAccess('signed_out');
        return null;
      }
      loadedUserIdRef.current = uid;
      setProfile(p);
      // Group owner (Super Admin): the group comes first; branches are entered from the HQ dashboard.
      const ownedOrg = owned?.[0];
      if (ownedOrg) {
        let saved: string | null = null;
        try {
          saved = sessionStorage.getItem(BRANCH_KEY);
        } catch {
          /* storage unavailable */
        }
        const [org, branchRes] = await Promise.all([
          supabase
            .from('organizations')
            .select('*')
            .eq('id', ownedOrg.organization_id)
            .single()
            .then(unwrap<Organization>) as Promise<Organization>,
          saved ? supabase.from('restaurants').select('*').eq('id', saved).maybeSingle() : Promise.resolve(null),
        ]);
        setOrganization(org);
        const list0 = (members ?? []).filter((m) => m.status === 'active');
        setMembership(list0[0] ?? null);
        const branch =
          branchRes && !branchRes.error && branchRes.data
            ? { ...branchRes.data, settings: normalizeSettings(branchRes.data.settings) }
            : null;
        setRestaurant(branch);
        setViewingBranch(Boolean(branch));
        setAccess('member');
        return 'owner';
      }
      setOrganization(null);
      setViewingBranch(false);
      const list = members ?? [];
      const active = list
        .filter((m) => m.status === 'active')
        .sort((a, b) => ROLE_PRIORITY.indexOf(a.role) - ROLE_PRIORITY.indexOf(b.role));
      const chosen = active[0] ?? list[0] ?? null;
      setMembership(chosen);
      if (!chosen) {
        setRestaurant(null);
        setAccess('no_restaurant');
        return null;
      }
      if (!active.length) {
        setRestaurant(null);
        setAccess('suspended');
        return null;
      }
      const r = unwrap(
        await supabase.from('restaurants').select('*').eq('id', chosen.restaurant_id).single(),
      ) as Restaurant;
      setRestaurant({ ...r, settings: normalizeSettings(r.settings) });
      setAccess('member');
      return chosen.role;
    } catch (e) {
      loadedUserIdRef.current = null;
      setError(friendlyError(e));
      setProfile(null);
      setMembership(null);
      setRestaurant(null);
      setOrganization(null);
      setViewingBranch(false);
      setAccess('signed_out');
      return null;
    }
  }, []);

  useEffect(() => {
    if (!sessionReady) return;
    const uid = session?.user?.id ?? null;
    if (uid && loadedUserIdRef.current === uid) return;
    void load(session);
  }, [session?.user.id, sessionReady]); // eslint-disable-line react-hooks/exhaustive-deps

  const signIn = useCallback(
    async (email: string, password: string, captchaToken?: string): Promise<SignInResult> => {
      const normalized = email.trim().toLowerCase();
      const { data, error: e } = await supabase.auth.signInWithPassword({
        email: normalized,
        password,
        options: captchaToken ? { captchaToken } : undefined,
      });
      if (e) {
        const callRpc = supabase.rpc as unknown as (
          fn: string,
          args: { p_email: string; p_reason: string },
        ) => Promise<unknown>;
        void Promise.resolve(callRpc('record_failed_login', { p_email: normalized, p_reason: e.message })).catch(
          () => undefined,
        );
        throw new Error(e.message === 'Invalid login credentials' ? 'Incorrect email or password.' : friendlyError(e));
      }
      // Enforce TOTP MFA (AAL2) when the user has an enrolled factor before granting dashboard access.
      const mfaApi = (supabase.auth as unknown as { mfa?: typeof supabase.auth.mfa }).mfa;
      if (mfaApi?.getAuthenticatorAssuranceLevel) {
        const { data: aal } = await mfaApi.getAuthenticatorAssuranceLevel().catch(() => ({ data: null }));
        if (aal?.currentLevel === 'aal1' && aal?.nextLevel === 'aal2') {
          return { mfaRequired: true, role: null };
        }
      }
      // Non-blocking audit touch so login redirects in the same tick.
      void Promise.resolve(supabase.rpc('touch_last_login')).catch(() => undefined);
      if (data?.session) {
        setSession(data.session);
        setSessionReady(true);
        const role = await load(data.session, { skipVerify: true });
        return { mfaRequired: false, role };
      }
      return { mfaRequired: false, role: null };
    },
    [load],
  );

  const signOut = useCallback(async () => {
    loadedUserIdRef.current = null;
    clearQueryCache();
    await supabase.removeAllChannels();
    await supabase.auth.signOut();
    try {
      sessionStorage.removeItem(BRANCH_KEY);
      sessionStorage.removeItem('sombill.session.temp');
      localStorage.removeItem('sombill.session.temp');
      for (const k of Object.keys(localStorage)) {
        if (k.startsWith('sb-') && k.endsWith('-auth-token')) localStorage.removeItem(k);
      }
    } catch {
      /* storage unavailable */
    }
    setSession(null);
    setProfile(null);
    setMembership(null);
    setRestaurant(null);
    setOrganization(null);
    setViewingBranch(false);
    setAccess('signed_out');
  }, []);

  const reload = useCallback(() => load(session), [load, session]);
  const isOwner = organization !== null;
  const role: SessionRole | null = access === 'member' ? (isOwner ? 'owner' : (membership?.role ?? null)) : null;

  const enterBranch = useCallback(async (restaurantId: string) => {
    clearQueryCache();
    const r = unwrap(await supabase.from('restaurants').select('*').eq('id', restaurantId).single()) as Restaurant;
    try {
      sessionStorage.setItem(BRANCH_KEY, restaurantId);
    } catch {
      /* storage unavailable */
    }
    setRestaurant({ ...r, settings: normalizeSettings(r.settings) });
    setViewingBranch(true);
  }, []);
  const leaveBranch = useCallback(() => {
    clearQueryCache();
    try {
      sessionStorage.removeItem(BRANCH_KEY);
    } catch {
      /* storage unavailable */
    }
    setRestaurant(null);
    setViewingBranch(false);
  }, []);
  const reloadOrganization = useCallback(async () => {
    if (!organization) return;
    const org = unwrap(
      await supabase.from('organizations').select('*').eq('id', organization.id).single(),
    ) as Organization;
    setOrganization(org);
  }, [organization]);

  const value = useMemo<AuthValue>(
    () => ({
      session,
      profile,
      membership,
      restaurant,
      access,
      role,
      organization,
      isOwner,
      viewingBranch,
      enterBranch,
      leaveBranch,
      reloadOrganization,
      error,
      signIn,
      signOut,
      reload,
    }),
    [
      session,
      profile,
      membership,
      restaurant,
      access,
      role,
      organization,
      isOwner,
      viewingBranch,
      enterBranch,
      leaveBranch,
      reloadOrganization,
      error,
      signIn,
      signOut,
      reload,
    ],
  );
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth(): AuthValue {
  const c = useContext(AuthCtx);
  if (!c) throw new Error('useAuth must be used inside AuthProvider');
  return c;
}

/** For pages under a member guard: restaurant is guaranteed. */
export function useRestaurant(): Restaurant {
  const { restaurant } = useAuth();
  if (!restaurant) throw new Error('useRestaurant used outside protected routes');
  return restaurant;
}
