import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { HQ_HOME, roleHome, useAuth } from '@sombill/shared-hooks/AuthContext';
import type { SessionRole } from '@sombill/shared-types/types';
import { AccessDeniedPage } from '@/features/auth/pages/AccessDeniedPage';
import { SetupRestaurantPage } from '@/features/auth/pages/SetupRestaurantPage';

export function FullPageLoader() {
  return null;
}

/**
 * Checks whether a hydrated Supabase session is present.
 * Do NOT compare `session.expires_at` against client `Date.now()` — POS tablets and PCs
 * frequently have skewed local clocks (>1h drift), which would falsely reject valid tokens
 * and cause an infinite `/login` <-> dashboard redirect loop. Token validity is verified
 * authoritatively on the server by `supabase.auth.getUser()` in `AuthContext`.
 */
function hasActiveSession(session: { user?: { id?: string } | null } | null | undefined): boolean {
  return Boolean(session?.user?.id);
}

/**
 * Strict frontend authentication & role gate (backed by Supabase RLS & RPC checks).
 * Under NO circumstances can any dashboard route render without a valid authenticated session.
 */
function RoleRoute({ allow, hq = false }: { allow: SessionRole[]; hq?: boolean }) {
  const { session, access, role, restaurant, organization } = useAuth();
  const location = useLocation();
  if (access === 'loading') return <FullPageLoader />;
  if (access === 'signed_out' || !hasActiveSession(session)) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  if (access === 'no_restaurant') return <SetupRestaurantPage />;
  if (access === 'suspended') return <AccessDeniedPage reason="suspended" />;
  // A group owner may use the Manager app only while looking inside a branch.
  if (role === 'owner' && !hq && !restaurant) return <Navigate to={HQ_HOME} replace />;
  if (access === 'member' && role && allow.includes(role)) {
    if (hq && !organization) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
    if (!hq && !restaurant) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
    return <Outlet />;
  }
  if (role === 'owner') return <Navigate to={HQ_HOME} replace />;
  if (role === 'waiter') return <Navigate to="/waiter" replace />;
  if (role === 'cashier') return <Navigate to="/cashier" replace />;
  if (role === 'manager') return <Navigate to="/manager" replace />;
  return <AccessDeniedPage reason="wrong_app" />;
}

export const ManagerRoute = () => <RoleRoute allow={['manager', 'owner']} />;
// The group owner's HQ. Branch managers never see it.
export const OwnerRoute = () => <RoleRoute allow={['owner']} hq />;
// Managers may also use the Waiter POS (e.g. covering a shift).
export const WaiterRoute = () => <RoleRoute allow={['waiter', 'manager']} />;
// Managers may also use the Cashier POS (and approve refunds there).
export const CashierRoute = () => <RoleRoute allow={['cashier', 'manager']} />;
// Kitchen Display System (KDS) for kitchen staff and managers.
export const KitchenRoute = () => <RoleRoute allow={['kitchen', 'manager', 'owner']} />;

/** "/" – send each signed-in member to their app, otherwise strictly to /login. */
export function RoleHome() {
  const { session, access, role } = useAuth();
  if (access === 'loading') return <FullPageLoader />;
  if (access === 'signed_out' || !hasActiveSession(session)) return <Navigate to="/login" replace />;
  return <Navigate to={roleHome(role)} replace />;
}
