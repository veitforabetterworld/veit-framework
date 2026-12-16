import { useEffect, useMemo, type ReactElement, type ReactNode } from 'react';
import { Link, Route, useLocation, useNavigate } from 'react-router-dom';
import { VeitButton, veitButtonClass } from '@veit/react-controls';
import { useOptionalAuth } from './AuthContext.js';
import { veitLoginPathWithNext } from './ProtectedRoute.js';
import { safeNextParam } from './postLoginPath.js';
import { veitAuthT } from './messages.js';
import { VeitApiError, veitFetchJson, type VeitWireUser } from './rest.js';
import { veitMarkSilentLoginTried, veitShouldTrySilentLogin, veitSilentLoginEnv } from './silentLogin.js';
import type { AuthClient } from './types.js';
import { VeitAuthLayout, type VeitAuthFrame } from './VeitAuthLayout.js';

/**
 * Single sign-on (server: `@veit/oidc-client`). Accounts live on the central account page; the app only knows its
 * session. `login`/`register` leave the page for the identity provider, `logout` ends both sessions.
 *
 *   export const authClient = createOidcAuthClient<User>('/v1');
 *   export const AuthProvider = createAuthProvider(authClient);
 *   <ProtectedRoute loginPath="/v1/auth/login" external>…</ProtectedRoute>
 *   <Routes>… {veitSsoRoutes({ loginUrl: '/v1/auth/login', accountUrl })} …</Routes>
 *
 * Ohne Sitzung prüft der Client einmal je Browsersitzung still beim Konto (`prompt=none`, `silentLogin.ts`): wer dort
 * angemeldet ist, ist es danach auch in der App. `silentLogin: false` schaltet das ab.
 */
export function createOidcAuthClient<User = VeitWireUser>(
  baseUrl: string,
  mapUser: (wire: VeitWireUser) => User = (wire) => wire as unknown as User,
  options: { silentLogin?: boolean } = {},
): AuthClient<User> & { loginUrl: (next?: string) => string; registerUrl: (next?: string) => string; logoutUrl: string } {
  const url = (path: string) => `${baseUrl.replace(/\/$/, '')}${path}`;
  const loginUrl = (next = '/') => veitLoginPathWithNext(url('/auth/login'), next);
  const registerUrl = (next = '/') => veitSsoRegisterUrl(url('/auth/login'), next);
  /** Navigation to the identity provider; the promise never settles because the page goes away. */
  const leave = (to: string) =>
    new Promise<never>(() => {
      window.location.assign(to);
    });
  const here = () => `${window.location.pathname}${window.location.search}`;
  return {
    loginUrl,
    registerUrl,
    logoutUrl: url('/auth/logout'),
    getCurrentUser: async () => {
      const { user } = await veitFetchJson<{ user: VeitWireUser | null }>(url('/auth/session'));
      if (!user) {
        const env = options.silentLogin === false ? null : veitSilentLoginEnv();
        if (env && veitShouldTrySilentLogin(env)) {
          veitMarkSilentLoginTried();
          return leave(veitLoginPathWithNext(`${url('/auth/login')}?prompt=none`, here()));
        }
        throw new VeitApiError(401, 'auth.unauthenticated');
      }
      return mapUser(user);
    },
    login: () => leave(loginUrl(here())),
    completeMfaLogin: () => leave(loginUrl(here())),
    register: () => leave(registerUrl('/')),
    logout: () => {
      // Nach dem Abmelden keine stille Anmeldung in dieser Browsersitzung (sonst wäre man gleich wieder drin).
      if (veitSilentLoginEnv()) veitMarkSilentLoginTried();
      return leave(url('/auth/logout'));
    },
  };
}

/** The registration at the identity provider: the login route with `prompt=create`, back to `next` afterwards. */
export function veitSsoRegisterUrl(loginUrl: string, next = '/'): string {
  const hashAt = loginUrl.indexOf('#');
  const base = hashAt === -1 ? loginUrl : loginUrl.slice(0, hashAt);
  const hash = hashAt === -1 ? '' : loginUrl.slice(hashAt);
  return veitLoginPathWithNext(`${base}${base.includes('?') ? '&' : '?'}prompt=create${hash}`, next);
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

type Translate = (key: string) => string;

/** Without a `t` the built-in texts in the page's language (`<html lang>`), German unless it is English. */
function documentT(): Translate {
  const lang = typeof document === 'undefined' ? '' : document.documentElement.lang;
  return veitAuthT(lang.toLowerCase().startsWith('en') ? 'en' : 'de');
}

/** `?next=` of the current URL if it is a path of this app, else `/`. */
function nextFromQuery(params: URLSearchParams): string {
  return safeNextParam(params.get('next')) ?? '/';
}

/**
 * The login page of an SSO app: goes straight on to the central account. After a refused login (`?sso_error=`) it
 * stays, says why and offers to try again, so there is no redirect loop. Only the content; the whole page is
 * `VeitSsoLoginPage`.
 */
export function VeitSsoLogin({
  loginUrl,
  t,
  className,
}: {
  /** e.g. `/v1/auth/login` (the route of `@veit/oidc-client`). */
  loginUrl: string;
  t: Translate;
  className?: string;
}) {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const error = params.get('sso_error');
  const target = veitLoginPathWithNext(loginUrl, nextFromQuery(params));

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

/**
 * The whole login page of an SSO app, the same in every app: the auth frame (`VeitAuthLayout`) without app frame.
 * Goes straight on to `loginUrl?next=…` (spinner „Weiter zur Anmeldung …“); only after a refused login
 * (`?sso_error=`) it shows why, with „Erneut anmelden“ and a way back to the start page. `frame`: header brand,
 * legal links and locale of the app (optional).
 */
export function VeitSsoLoginPage({ loginUrl, t: tProp, frame }: { loginUrl: string; t?: Translate; frame?: VeitAuthFrame }) {
  const t = tProp ?? documentT();
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const error = params.get('sso_error');
  const next = nextFromQuery(params);
  const target = veitLoginPathWithNext(loginUrl, next);
  const auth = useOptionalAuth<unknown>();
  const navigate = useNavigate();
  // Verbrauchter State/Code, aber angemeldet: derselbe Callback lief doppelt (Android-App, Zurück), der erste hat
  // geklappt. Dann keine Fehlermeldung, sondern weiter in die App.
  const staleCallback = error === 'state_missing' || error === 'callback_invalid';
  const signedIn = staleCallback && Boolean(auth?.user);

  useEffect(() => {
    if (!error) window.location.replace(target);
    else if (signedIn) navigate(next, { replace: true });
  }, [error, target, signedIn, next, navigate]);

  if (!error || signedIn || (staleCallback && auth?.loading)) {
    return <VeitSsoWaiting label={t('auth.sso_redirecting')} title={t('auth.login')} frame={frame} />;
  }
  const key = `auth.sso_error.${SSO_ERRORS.has(error) ? error : 'internal'}`;
  return (
    <VeitAuthLayout {...frame} title={t('auth.login')} error={t(key)}>
      <div className="flex flex-col gap-2">
        <VeitButton className="w-full" onClick={() => window.location.assign(target)}>
          {t('auth.sso_retry')}
        </VeitButton>
        <Link to="/" className={`${veitButtonClass('ghost')} w-full`}>
          {t('auth.sso_home')}
        </Link>
      </div>
    </VeitAuthLayout>
  );
}

function VeitSsoWaiting({ label, title, frame }: { label: string; title: string; frame?: VeitAuthFrame }) {
  return <VeitAuthLayout {...frame} title={title} loading={{ label }} />;
}

/**
 * Old account links (register, forgot password, mail links): straight on to `to`, with a spinner. With
 * `signedInTo`, someone who is already signed in goes there in the app instead (e.g. an installed app that starts
 * on the registration page). Works with and without `AuthProvider`.
 */
export function VeitSsoAccountRedirect({
  to,
  signedInTo,
  t: tProp,
  frame,
}: {
  to: string;
  signedInTo?: string;
  t?: Translate;
  frame?: VeitAuthFrame;
}) {
  const t = tProp ?? documentT();
  const auth = useOptionalAuth<unknown>();
  const navigate = useNavigate();
  const waiting = Boolean(signedInTo) && auth?.loading === true;
  const signedIn = Boolean(signedInTo) && Boolean(auth?.user);

  useEffect(() => {
    if (waiting) return;
    if (signedIn && signedInTo) navigate(signedInTo, { replace: true });
    else window.location.replace(to);
  }, [waiting, signedIn, signedInTo, to, navigate]);

  return <VeitSsoWaiting label={t('auth.sso_redirecting')} title={t('auth.login')} frame={frame} />;
}

/** The registration with the page's `?next=` (or `/`); signed-in visitors go to that page in the app. */
function VeitSsoRegisterRedirect({
  loginUrl,
  registerUrl,
  t,
  frame,
}: {
  loginUrl: string;
  registerUrl?: string;
  t?: Translate;
  frame?: VeitAuthFrame;
}) {
  const next = nextFromQuery(new URLSearchParams(useLocation().search));
  return (
    <VeitSsoAccountRedirect to={registerUrl ?? veitSsoRegisterUrl(loginUrl, next)} signedInTo={next} t={t} frame={frame} />
  );
}

/** The old account paths of an app; `veitSsoRoutes` adds the given ones to these. */
export const VEIT_SSO_DEFAULT_PATHS = {
  login: ['/anmelden'],
  register: ['/registrieren'],
  account: ['/passwort-vergessen', '/passwort-neu', '/e-mail-bestaetigen'],
} as const;

export type VeitSsoRoutePaths = {
  /** Login page (`VeitSsoLoginPage`); also the `deniedPath` of `registerFastifyOidc`. */
  login?: readonly string[];
  /** Registration at the identity provider (`prompt=create`). */
  register?: readonly string[];
  /** Everything else about the account (password, e-mail): the central account page. */
  account?: readonly string[];
};

export type VeitSsoRoutesOptions = {
  /** The login route of `@veit/oidc-client`, e.g. `/api/v1/auth/login`. */
  loginUrl: string;
  /** The central account page, e.g. `https://account.plenivo.de/konto`. */
  accountUrl: string;
  /** Registration; default `loginUrl?prompt=create&next=<?next= or />`. */
  registerUrl?: string;
  /** Translator for the `auth.sso_*` texts (e.g. `veitAuthT(locale)`); default from `<html lang>`. */
  t?: Translate;
  /**
   * Like `t`, but a hook called inside the pages, for apps whose locale lives in a context below the `<Routes>`
   * caller: `useT: function useAuthT() { return veitAuthT(useI18n().locale); }`.
   */
  useT?: () => Translate;
  /** More paths per kind (aliases, e.g. English ones), added to `VEIT_SSO_DEFAULT_PATHS`. */
  paths?: VeitSsoRoutePaths;
  /** Header brand, actions and legal links of the waiting and error pages (`VeitAuthLayout`). */
  frame?: VeitAuthFrame;
};

/**
 * The account routes of an SSO app as `<Route>` elements, to put straight into `<Routes>` (react-router flattens the
 * array): the login page at `/anmelden`, `/registrieren` to the registration, `/passwort-vergessen`, `/passwort-neu`
 * and `/e-mail-bestaetigen` to the central account. No app has its own login page.
 *
 *   <Routes>
 *     <Route path="/" element={<Home />} />
 *     {veitSsoRoutes({ loginUrl: `${API_BASE}/auth/login`, accountUrl: ACCOUNT_URL })}
 *   </Routes>
 */
export function veitSsoRoutes({
  loginUrl,
  accountUrl,
  registerUrl,
  t,
  useT,
  paths = {},
  frame,
}: VeitSsoRoutesOptions): ReactElement[] {
  const withT = (render: (t: Translate | undefined) => ReactNode) => <WithT t={t} useT={useT} render={render} />;
  const unique = (base: readonly string[], extra: readonly string[] = []) => [...new Set([...base, ...extra])];
  return [
    ...unique(VEIT_SSO_DEFAULT_PATHS.login, paths.login).map((path) => (
      <Route key={`veit-sso:${path}`} path={path} element={withT((tt) => <VeitSsoLoginPage loginUrl={loginUrl} t={tt} frame={frame} />)} />
    )),
    ...unique(VEIT_SSO_DEFAULT_PATHS.register, paths.register).map((path) => (
      <Route
        key={`veit-sso:${path}`}
        path={path}
        element={withT((tt) => (
          <VeitSsoRegisterRedirect loginUrl={loginUrl} registerUrl={registerUrl} t={tt} frame={frame} />
        ))}
      />
    )),
    ...unique(VEIT_SSO_DEFAULT_PATHS.account, paths.account).map((path) => (
      <Route key={`veit-sso:${path}`} path={path} element={withT((tt) => <VeitSsoAccountRedirect to={accountUrl} t={tt} frame={frame} />)} />
    )),
  ];
}

function WithT({ t, useT, render }: { t?: Translate; useT?: () => Translate; render: (t: Translate | undefined) => ReactNode }) {
  return useT ? <WithHookT useT={useT} render={render} /> : <>{render(t)}</>;
}

function WithHookT({ useT, render }: { useT: () => Translate; render: (t: Translate) => ReactNode }) {
  return <>{render(useT())}</>;
}

/**
 * The href of a „Sign in“ link in the header: the login route with the current page as `?next=`, so the click goes
 * straight to the central account and back here, without an app login page in between.
 */
export function useVeitSsoLoginHref(loginUrl: string, next?: string): string {
  const location = useLocation();
  return veitLoginPathWithNext(loginUrl, next ?? `${location.pathname}${location.search}${location.hash}`);
}

/** A „Sign in“ link (plain `<a>`, full page load) to the login route with the current page as `?next=`. */
export function VeitSsoLoginLink({
  loginUrl,
  next,
  className,
  children,
}: {
  loginUrl: string;
  next?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <a href={useVeitSsoLoginHref(loginUrl, next)} className={className}>
      {children}
    </a>
  );
}
