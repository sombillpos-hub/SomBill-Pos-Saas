import { createContext, useContext } from 'react';
import type { Session } from '@supabase/supabase-js';
import type {
  Organization,
  Profile,
  Restaurant,
  RestaurantMember,
  SessionRole,
} from '@sombill/shared-types/types';

/**
 * loading       – resolving the session
 * signed_out    – no session
 * no_restaurant – signed in but not linked to any restaurant (first manager setup)
 * suspended     – every membership is suspended
 * member        – active member; route by `membership.role`
 */
export type AccessState = 'loading' | 'signed_out' | 'no_restaurant' | 'suspended' | 'member';

export interface SignInResult {
  mfaRequired: boolean;
  role: SessionRole | null;
}

export interface AuthValue {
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

export const AuthCtx = createContext<AuthValue | null>(null);

/** Safe optional auth hook for shared UI components that may render outside AuthProvider or mocked AuthContext. */
export function useOptionalAuth(): AuthValue | null {
  return useContext(AuthCtx);
}
