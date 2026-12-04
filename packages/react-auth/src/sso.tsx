import React, { useEffect, useMemo } from 'react';
import { VeitButton } from '@veit/react-controls';
import { veitLoginPathWithNext } from './ProtectedRoute.js';
import { safeNextParam } from './postLoginPath.js';
import { VeitApiError, veitFetchJson, type VeitWireUser } from './rest.js';
import type { AuthClient } from './types.js';

/**
 * Single sign-on (server: `@veit/oidc-client`). Accounts live on the central account page; the app only knows its
 * session. `login`/`register` leave the page for the identity provider, `logout` ends both sessions.
 *
 *   export const authClient = createOidcAuthClient<User>('/v1');
 *   export const AuthProvider = createAuthProvider(authClient);
 *   <ProtectedRoute loginPath="/v1/auth/login" nextParam="next" external>…</ProtectedRoute>
 *   <Route path="/anmelden" element={<VeitSsoLogin loginUrl="/v1/auth/login" t={t} />} />
 */
export function createOidcAuthClient<User = VeitWireUser>(
  baseUrl: string,
  mapUser: (wire: VeitWireUser) => User = (wire) => wire as unknown as User,
): AuthClient<User> & { loginUrl: (next?: string) => string; logoutUrl: string } {
  const url = (path: string) => `${baseUrl.replace(/\/$/, '')}${path}`;
  const loginUrl = (next = '/') => veitLoginPathWithNext(url('/auth/login'), next);
  /** Navigation to the identity provider; the promise never settles because the page goes away. */
  const leave = (to: string) =>
    new Promise<never>(() => {
      window.location.assign(to);
    });
  const here = () => `${window.location.pathname}${window.location.search}`;
  return {
    loginUrl,
    logoutUrl: url('/auth/logout'),
    getCurrentUser: async () => {
      const { user } = await veitFetchJson<{ user: VeitWireUser | null }>(url('/auth/session'));
      if (!user) throw new VeitApiError(401, 'auth.unauthenticated');
      return mapUser(user);
    },
    login: () => leave(loginUrl(here())),
    completeMfaLogin: () => leave(loginUrl(here())),
    register: () => leave(`${loginUrl('/')}&prompt=create`),
    logout: () => leave(url('/auth/logout')),
  };
}

const SSO_ERRORS = new Set([
  'no_access',
  'login_required',
  'callback_invalid',
  'state_missing',
  'idp_error',
  'sso_email_not_verified',
  'sso_account_taken',
  'sso_identity_invalid',
  'internal',
]);

/**
 * The login page of an SSO app: goes straight on to the central account. After a refused login (`?sso_error=`) it
 * stays, says why and offers to try again, so there is no redirect loop.
 */
export function VeitSsoLogin({
  loginUrl,
  t,
  className,
}: {
  /** e.g. `/v1/auth/login` (the route of `@veit/oidc-client`). */
  loginUrl: string;
  t: (key: string) => string;
  className?: string;
}) {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const error = params.get('sso_error');
  const target = veitLoginPathWithNext(loginUrl, safeNextParam(params.get('next')) ?? '/');

  useEffect(() => {
    if (!error) window.location.replace(target);
  }, [error, target]);

  if (!error) return <p className={className}>{t('auth.sso_redirecting')}</p>;
  const key = `auth.sso_error.${SSO_ERRORS.has(error) ? error : 'internal'}`;
  return (
    <div className={className}>
      <p role="alert">{t(key)}</p>
      <VeitButton onClick={() => window.location.assign(target)}>{t('auth.sso_retry')}</VeitButton>
    </div>
  );
}
