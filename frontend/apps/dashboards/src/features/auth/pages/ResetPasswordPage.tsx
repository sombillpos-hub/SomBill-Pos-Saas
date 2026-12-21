import { useNavigate } from 'react-router-dom';
import { roleHome, useAuth } from '@sombill/shared-hooks/AuthContext';
import { FullPageLoader } from '@/app/router/ProtectedRoute';
import { AuthFrame } from '../components/AuthFrame';
import { NewPasswordForm } from '../components/NewPasswordForm';
import { useAuthLang } from '../i18n';

/** Landing page for invite and password-recovery links sent by Supabase Auth. */
export function ResetPasswordPage() {
  const auth = useAuthLang();
  const { session, access, reload } = useAuth();
  const navigate = useNavigate();
  if (access === 'loading') return <FullPageLoader />;

  return (
    <AuthFrame auth={auth}>
      <h1 className="au-title">{auth.t('linkTitle')}</h1>
      {!session ? (
        <p className="au-alert" role="alert">
          {auth.t('linkInvalid')}
        </p>
      ) : (
        <>
          {session.user?.email && (
            <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/10 px-3 py-1 font-mono text-xs font-semibold text-orange-300">
              {session.user.email}
            </p>
          )}
          <p className="au-sub">{auth.t('newSub')}</p>
          <NewPasswordForm
            auth={auth}
            onSaved={async () => {
              const resolvedRole = await reload();
              navigate(resolvedRole ? roleHome(resolvedRole) : '/', { replace: true });
            }}
          />
        </>
      )}
    </AuthFrame>
  );
}
