import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';
import * as oidc from 'openid-client';
import { isAuthError, type AuthUserRecord, type RequestInfo } from '@veit/auth-server';
import type { FastifyAuth } from '@veit/auth-server/fastify';

/**
 * Single sign-on against the central account (ZITADEL on account.plenivo.de). The host stays a BFF: the browser never
 * sees a token, the host keeps its own session cookie in `user_sessions` (`registerFastifyAuth`).
 *
 *   const auth = registerFastifyAuth(app, { service, cookieName: 'sid', prefix: '/v1', localLogin: false });
 *   registerFastifyOidc(app, { auth, prefix: '/v1', issuer, clientId, clientSecret,
 *     redirectUri: 'https://tracker.plenivo.de/v1/auth/callback', postLogoutRedirectUri: 'https://tracker.plenivo.de/' });
 *
 * Routes (under `prefix`):
 *   GET  /auth/login?next=/pfad[&prompt=none]   to the identity provider (code flow, PKCE, state, nonce); with
 *                                               prompt=none a refusal goes quietly back to `next` (silent check)
 *   GET  /auth/callback                         back from there: session cookie, then to `next`
 *   GET  /auth/logout                           ends the local session and the one at the identity provider
 *   POST /auth/backchannel-logout               the identity provider ends sessions (logout token, `sid`)
 *   POST /auth/account-webhook                  the central account was deleted (`user.deleted`, HMAC-signed)
 */
export type FastifyOidcOptions = {
  /** What registerFastifyAuth returned. */
  auth: FastifyAuth;
  /** Präfix der Routen wie bei registerFastifyAuth, z. B. `/v1`. */
  prefix?: string;
  /** Issuer of the central account, e.g. `https://account.plenivo.de`. */
  issuer: string;
  clientId: string;
  clientSecret: string;
  /** The callback as the browser sees it, e.g. `https://dev.plenivo.de/api/auth/callback`. */
  redirectUri: string;
  /** Where the identity provider sends the browser after the logout. */
  postLogoutRedirectUri: string;
  /** Claim with the roles of this project; default `urn:zitadel:iam:org:project:roles`. */
  roleClaim?: string;
  /** Role that makes `users.is_admin`; default `admin`. */
  adminRole?: string;
  /**
   * Roles of which the person needs at least one to use the service (Dienste per Rolle). Empty or missing: open to
   * every account. Without one the browser goes to `deniedPath`.
   */
  requiredRoles?: readonly string[];
  /** Page for a refused login, gets `?sso_error=<code>`; default `/`. */
  deniedPath?: string;
  /** Extra scopes, e.g. `urn:zitadel:iam:user:resourceowner`. */
  scopes?: readonly string[];
  /**
   * Called after each login with the claims of the ID token, e.g. to mirror organisations or to sync groups
   * (`veitSyncUserGroups` from `@veit/groups`). `login` holds the roles of `roleClaim`, also per organisation. May throw.
   */
  onLogin?: (user: AuthUserRecord, claims: Record<string, unknown>, req: FastifyRequest, login: OidcLoginRoles) => Promise<void> | void;
  /** Label of the session in the session list (like registerFastifyAuth `deviceName`). */
  deviceName?: (req: FastifyRequest) => string | null;
  /** Only for development and tests: allows an `http://` issuer. */
  allowInsecureIssuer?: boolean;
  /**
   * Signaturschlüssel für Ereignisse des zentralen Kontos (`POST <prefix>/auth/account-webhook`, z. B. `user.deleted`).
   * Standard `VEIT_ACCOUNT_WEBHOOK_KEY`, sonst `VEIT_GROUPS_API_KEY` aus der Env. Ohne Schlüssel gibt es die Route nicht
   * (das Konto bekommt 404 und versucht es nicht erneut).
   */
  accountWebhookKey?: string;
  /**
   * Public clients of native apps at the same identity provider (Android, iOS; RFC 8252: PKCE in the system browser).
   * The app signs in with its own client and trades the fresh ID token for a session of this host:
   *
   *   POST <prefix>/auth/native/session  { id_token, nonce, access_token? }  →  { token, expires_at, user }
   *
   * The ID token must be signed by the issuer, name one of these clients as audience, carry the nonce of the app and
   * be at most `NATIVE_TOKEN_MAX_AGE` old. The app then sends `Authorization: Bearer <token>` (registerFastifyAuth
   * reads it like the cookie) and ends the session with `POST <prefix>/auth/logout`. Roles, `requiredRoles` and
   * `onLogin` apply as for the browser. Empty or missing: no such route.
   */
  nativeClientIds?: readonly string[];
};

/** `X-Veit-Signature: sha256=<hex HMAC-SHA256(rawBody, key)>` wie bei den Gruppen-Webhooks des Kontos. */
export function verifyVeitAccountWebhook(rawBody: Buffer, header: string | string[] | undefined, key: string): boolean {
  if (!key || typeof header !== 'string') return false;
  const match = /^sha256=([0-9a-f]{64})$/i.exec(header.trim());
  if (!match) return false;
  const given = Buffer.from(match[1]!.toLowerCase(), 'hex');
  const expected = createHmac('sha256', key).update(rawBody).digest();
  return given.length === expected.length && timingSafeEqual(given, expected);
}

const ROLE_CLAIM = 'urn:zitadel:iam:org:project:roles';
const BACKCHANNEL_EVENT = 'http://schemas.openid.net/event/backchannel-logout';
const PENDING_TTL_SEC = 600;
/** How old the ID token of a native app may be when it is traded for a session. */
const NATIVE_TOKEN_MAX_AGE = '10m';

function firstHeader(req: FastifyRequest, name: string): string {
  const v = req.headers[name];
  return String(Array.isArray(v) ? v[0] : (v ?? '')).split(',')[0].trim();
}

function isHttps(req: FastifyRequest): boolean {
  return req.protocol === 'https' || firstHeader(req, 'x-forwarded-proto') === 'https';
}

function readCookie(req: FastifyRequest, name: string): string | null {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const at = part.indexOf('=');
    if (at > 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim() || null;
  }
  return null;
}

/** Only paths of this host: `/x?y`, never `//host` or `https://…`. */
export function safeNext(raw: unknown): string {
  const next = typeof raw === 'string' ? raw : '';
  return next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : '/';
}

/** The roles of the project claim: `{ admin: { <orgId>: <domain> } }` → `['admin']`. */
export function rolesOf(claims: Record<string, unknown>, claim = ROLE_CLAIM): string[] {
  const value = claims[claim];
  return value && typeof value === 'object' ? Object.keys(value as Record<string, unknown>) : [];
}

/**
 * The roles per organisation: `{ admin: { <orgA>: <domain> }, member: { <orgA>: …, <orgB>: … } }` →
 * `{ orgA: ['admin', 'member'], orgB: ['member'] }` (roles sorted). With a group project claim (e.g.
 * `urn:zitadel:iam:org:project:<projectId>:roles`) these are the groups of the person with their role.
 */
export function rolesByOrg(claims: Record<string, unknown>, claim = ROLE_CLAIM): Record<string, string[]> {
  const value = claims[claim];
  const out = new Map<string, string[]>();
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  for (const [role, orgs] of Object.entries(value as Record<string, unknown>)) {
    if (!orgs || typeof orgs !== 'object' || Array.isArray(orgs)) continue;
    for (const orgId of Object.keys(orgs as Record<string, unknown>)) out.set(orgId, [...(out.get(orgId) ?? []), role]);
  }
  // fromEntries legt eigene Eigenschaften an, auch für Schlüssel wie `__proto__` aus JSON.
  return Object.fromEntries([...out].map(([orgId, roles]) => [orgId, roles.sort()]));
}

/** Roles of a login, passed to `onLogin`. `roles` like `rolesOf`, `rolesByOrg` keeps the organisation. */
export type OidcLoginRoles = { roles: string[]; rolesByOrg: Record<string, string[]> };

/** `silent`: stille Prüfung (`prompt=none`); scheitert sie, geht es ohne Fehlerseite zurück nach `next`. */
type Pending = { state: string; nonce: string; verifier: string; next: string; exp: number; silent?: boolean };

export function registerFastifyOidc(app: FastifyInstance, options: FastifyOidcOptions): void {
  const { auth } = options;
  const prefix = (options.prefix ?? '').replace(/\/$/, '');
  const p = (path: string) => `${prefix}${path}`;
  const pendingCookie = 'veit_sso_pending';
  const deniedPath = options.deniedPath ?? '/';
  const roleClaim = options.roleClaim ?? ROLE_CLAIM;
  const adminRole = options.adminRole ?? 'admin';
  const key = Buffer.from(hkdfSync('sha256', options.clientSecret, Buffer.alloc(0), 'veit-oidc-pending-v1', 32));

  const sign = (data: string) => createHmac('sha256', key).update(data).digest('base64url');
  const encodePending = (pending: Pending) => {
    const data = Buffer.from(JSON.stringify(pending)).toString('base64url');
    return `${data}.${sign(data)}`;
  };
  const decodePending = (raw: string | null): Pending | null => {
    if (!raw) return null;
    const [data, mac] = raw.split('.');
    if (!data || !mac) return null;
    const expected = Buffer.from(sign(data));
    const given = Buffer.from(mac);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
    try {
      const pending = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as Pending;
      return pending.exp > Date.now() ? pending : null;
    } catch {
      return null;
    }
  };
  const pendingHeader = (req: FastifyRequest, value: string, maxAge: number) =>
    [`${pendingCookie}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAge}`, ...(isHttps(req) ? ['Secure'] : [])].join('; ');

  let config: Promise<oidc.Configuration> | null = null;
  const configuration = () => {
    config ??= oidc
      .discovery(
        new URL(options.issuer),
        options.clientId,
        options.clientSecret,
        undefined,
        options.allowInsecureIssuer ? { execute: [oidc.allowInsecureRequests] } : undefined,
      )
      .catch((error: unknown) => {
        config = null;
        throw error;
      });
    return config;
  };
  let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

  const info = (req: FastifyRequest): RequestInfo => ({
    ip: req.ip ?? null,
    userAgent: firstHeader(req, 'user-agent') || null,
    origin: new URL(options.redirectUri).origin,
    deviceName: options.deviceName?.(req) ?? null,
  });

  const denied = (reply: FastifyReply, code: string) =>
    reply.redirect(`${deniedPath}${deniedPath.includes('?') ? '&' : '?'}sso_error=${encodeURIComponent(code)}`);

  /** Profile, roles and session from the claims of a login (browser callback and native apps alike). */
  const signIn = async (
    req: FastifyRequest,
    claims: Record<string, unknown>,
  ): Promise<{ ok: true; user: AuthUserRecord; session: { token: string; expiresAt: Date } } | { ok: false; code: string }> => {
    const roles = rolesOf(claims, roleClaim);
    if (options.requiredRoles?.length && !roles.some((role) => options.requiredRoles!.includes(role))) {
      return { ok: false, code: 'no_access' };
    }
    try {
      const { user, session } = await auth.service.signInWithIdp(
        {
          subject: String(claims.sub ?? ''),
          email: String(claims.email ?? ''),
          emailVerified: claims.email_verified === true,
          firstName: String(claims.given_name ?? claims.name ?? ''),
          lastName: String(claims.family_name ?? ''),
          pictureUrl: typeof claims.picture === 'string' ? claims.picture : null,
          locale: typeof claims.locale === 'string' ? claims.locale : null,
          isAdmin: roles.includes(adminRole),
          roles,
          sid: typeof claims.sid === 'string' ? claims.sid : null,
        },
        info(req),
      );
      await options.onLogin?.(user, claims, req, { roles, rolesByOrg: rolesByOrg(claims, roleClaim) });
      return { ok: true, user, session };
    } catch (error) {
      if (isAuthError(error)) return { ok: false, code: error.code.replace(/^auth\./, '') };
      req.log.error({ err: error }, '[sso] login failed');
      return { ok: false, code: 'internal' };
    }
  };

  app.get(p('/auth/login'), async (req, reply) => {
    const query = req.query as Record<string, string | undefined>;
    let cfg: oidc.Configuration;
    try {
      cfg = await configuration();
    } catch (error) {
      req.log.error({ err: error }, '[sso] discovery failed');
      return reply.status(503).send({ error: 'auth.sso_unavailable', code: 'auth.sso_unavailable' });
    }
    const verifier = oidc.randomPKCECodeVerifier();
    const pending: Pending = {
      state: oidc.randomState(),
      nonce: oidc.randomNonce(),
      verifier,
      next: safeNext(query.next),
      exp: Date.now() + PENDING_TTL_SEC * 1000,
      ...(query.prompt === 'none' ? { silent: true } : {}),
    };
    const params: Record<string, string> = {
      redirect_uri: options.redirectUri,
      scope: ['openid', 'profile', 'email', roleClaim === ROLE_CLAIM ? ROLE_CLAIM : '', ...(options.scopes ?? [])]
        .filter(Boolean)
        .join(' '),
      code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
      code_challenge_method: 'S256',
      state: pending.state,
      nonce: pending.nonce,
    };
    if (query.prompt === 'none' || query.prompt === 'login' || query.prompt === 'create') params.prompt = query.prompt;
    if (query.login_hint) params.login_hint = query.login_hint;
    void reply.header('set-cookie', pendingHeader(req, encodePending(pending), PENDING_TTL_SEC));
    return reply.redirect(oidc.buildAuthorizationUrl(cfg, params).href);
  });

  app.get(p('/auth/callback'), async (req, reply) => {
    const pending = decodePending(readCookie(req, pendingCookie));
    void reply.header('set-cookie', pendingHeader(req, '', 0));
    const query = req.query as Record<string, string | undefined>;
    // Stille Prüfung ohne Anmeldung am Konto (oder sonst gescheitert): Gast bleibt Gast, ohne Fehlerseite.
    const refuse = (code: string) => (pending?.silent ? reply.redirect(pending.next) : denied(reply, code));
    /**
     * Derselbe Callback ein zweites Mal (die Android-App/TWA öffnet die Adresse nach der Anmeldung oft erneut, ein
     * Zurück oder Neuladen ebenso): State und Code sind schon verbraucht, die Anmeldung hat aber geklappt. Mit gültiger
     * Sitzung geht es darum weiter statt auf die Fehlerseite „Die Anmeldung ist abgelaufen“.
     */
    const alreadySignedIn = async () => Boolean(await auth.service.userForSession(auth.sessionToken(req)).catch(() => null));
    if (query.error) return refuse(query.error === 'login_required' ? 'login_required' : 'idp_error');
    if (!pending) return (await alreadySignedIn()) ? reply.redirect('/') : denied(reply, 'state_missing');
    let claims: Record<string, unknown>;
    try {
      const cfg = await configuration();
      const current = new URL(options.redirectUri);
      current.search = new URL(req.url, 'http://x').search;
      const tokens = await oidc.authorizationCodeGrant(cfg, current, {
        pkceCodeVerifier: pending.verifier,
        expectedState: pending.state,
        expectedNonce: pending.nonce,
        idTokenExpected: true,
      });
      claims = { ...(tokens.claims() ?? {}) };
      // Profile and roles may sit only in userinfo (depends on the app settings at the identity provider).
      if (!claims.email && tokens.access_token) {
        Object.assign(claims, await oidc.fetchUserInfo(cfg, tokens.access_token, String(claims.sub)));
      }
    } catch (error) {
      if (await alreadySignedIn()) return reply.redirect(pending.next);
      req.log.warn({ err: error }, '[sso] callback refused');
      return refuse('callback_invalid');
    }
    const result = await signIn(req, claims);
    if (!result.ok) return denied(reply, result.code);
    auth.setSession(req, reply, result.session);
    return reply.redirect(pending.next);
  });


  const nativeClientIds = [...new Set((options.nativeClientIds ?? []).map((id) => id.trim()).filter(Boolean))];
  if (nativeClientIds.length) {
    app.post(p('/auth/native/session'), async (req, reply) => {
      const input = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const idToken = typeof input.id_token === 'string' ? input.id_token : '';
      const nonce = typeof input.nonce === 'string' ? input.nonce : '';
      const accessToken = typeof input.access_token === 'string' ? input.access_token : '';
      const refuse = (code: string) => reply.status(401).header('cache-control', 'no-store').send({ error: `auth.${code}`, code: `auth.${code}` });
      if (!idToken || idToken.length > 16_384 || !nonce || nonce.length > 256 || accessToken.length > 16_384) {
        return reply.status(400).send({ error: 'invalid_request', code: 'invalid_request' });
      }
      let claims: Record<string, unknown>;
      let cfg: oidc.Configuration;
      try {
        cfg = await configuration();
      } catch (error) {
        req.log.error({ err: error }, '[sso] discovery failed');
        return reply.status(503).send({ error: 'auth.sso_unavailable', code: 'auth.sso_unavailable' });
      }
      try {
        const meta = cfg.serverMetadata();
        jwks ??= createRemoteJWKSet(new URL(String(meta.jwks_uri)));
        const { payload } = await jwtVerify(idToken, jwks, { issuer: meta.issuer, audience: nativeClientIds, maxTokenAge: NATIVE_TOKEN_MAX_AGE });
        // Mehrere Zielgruppen (ZITADEL: Client und Projekt): der autorisierte Client muss eine der Apps sein.
        if (typeof payload.azp === 'string' && !nativeClientIds.includes(payload.azp)) throw new Error('azp');
        if (payload.nonce !== nonce || typeof payload.sub !== 'string' || !payload.sub) throw new Error('nonce');
        claims = { ...payload };
      } catch (error) {
        req.log.warn({ err: error }, '[sso] native token refused');
        return refuse('callback_invalid');
      }
      if (!claims.email && accessToken) {
        try {
          Object.assign(claims, await oidc.fetchUserInfo(cfg, accessToken, String(claims.sub)), { sub: claims.sub });
        } catch (error) {
          req.log.warn({ err: error }, '[sso] native userinfo failed');
        }
      }
      const result = await signIn(req, claims);
      if (!result.ok) return refuse(result.code);
      return reply.header('cache-control', 'no-store').send({
        token: result.session.token,
        expires_at: result.session.expiresAt.toISOString(),
        user: { id: String(result.user.id), email: result.user.email },
      });
    });
  }

  app.get(p('/auth/logout'), async (req, reply) => {
    await auth.service.logout(auth.sessionToken(req));
    auth.clearSession(req, reply);
    try {
      const cfg = await configuration();
      return reply.redirect(
        oidc.buildEndSessionUrl(cfg, { client_id: options.clientId, post_logout_redirect_uri: options.postLogoutRedirectUri }).href,
      );
    } catch {
      return reply.redirect(options.postLogoutRedirectUri);
    }
  });

  // The identity provider calls this server to server, form-encoded (OpenID Back-Channel Logout 1.0).
  void app.register(async (scope) => {
    if (!scope.hasContentTypeParser('application/x-www-form-urlencoded')) {
      scope.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string' }, (_req, body, done) => {
        done(null, Object.fromEntries(new URLSearchParams(String(body))));
      });
    }
    scope.post(p('/auth/backchannel-logout'), async (req, reply) => {
      const token = String(((req.body ?? {}) as Record<string, unknown>).logout_token ?? '');
      let payload: JWTPayload;
      try {
        const cfg = await configuration();
        const meta = cfg.serverMetadata();
        jwks ??= createRemoteJWKSet(new URL(String(meta.jwks_uri)));
        ({ payload } = await jwtVerify(token, jwks, { issuer: meta.issuer, audience: options.clientId }));
      } catch {
        return reply.status(400).send({ error: 'invalid_request' });
      }
      const events = payload.events as Record<string, unknown> | undefined;
      if (!events || !(BACKCHANNEL_EVENT in events) || 'nonce' in payload || (!payload.sid && !payload.sub)) {
        return reply.status(400).send({ error: 'invalid_request' });
      }
      await auth.service.logoutFromIdp({ sid: (payload.sid as string | undefined) ?? null, subject: payload.sid ? null : (payload.sub ?? null) });
      return reply.header('cache-control', 'no-store').send({ ok: true });
    });
  });
  // Das zentrale Konto meldet Ereignisse server-to-server, roh signiert (Datenschutz: Löschung des Kontos).
  const accountKey = (options.accountWebhookKey ?? process.env.VEIT_ACCOUNT_WEBHOOK_KEY ?? process.env.VEIT_GROUPS_API_KEY ?? '').trim();
  if (accountKey) {
    void app.register(async (scope) => {
      scope.removeContentTypeParser('application/json');
      scope.addContentTypeParser('application/json', { parseAs: 'buffer', bodyLimit: 4 * 1024 }, (_req, body, done) => done(null, body));
      scope.post(p('/auth/account-webhook'), async (req, reply) => {
        const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        if (!verifyVeitAccountWebhook(raw, req.headers['x-veit-signature'], accountKey)) {
          return reply.status(401).send({ error: 'invalid_signature' });
        }
        let body: { event?: unknown; sub?: unknown };
        try {
          body = JSON.parse(raw.toString('utf8')) as typeof body;
        } catch {
          return reply.status(400).send({ error: 'invalid_request' });
        }
        if (typeof body.sub !== 'string' || !body.sub || body.sub.length > 128) {
          return reply.status(400).send({ error: 'invalid_request' });
        }
        // Unbekannte Ereignisse quittieren, damit künftige Konto-Ereignisse ältere Dienste nicht brechen.
        if (body.event === 'user.deleted') await auth.service.deleteAccountFromIdp(body.sub);
        return reply.header('cache-control', 'no-store').status(204).send();
      });
    });
  }
}

/** What a host reads from its environment for `registerFastifyOidc`. */
export type OidcEnvOptions = Pick<FastifyOidcOptions, 'issuer' | 'clientId' | 'clientSecret' | 'allowInsecureIssuer' | 'nativeClientIds'>;

/**
 * `SSO_ISSUER`, `SSO_CLIENT_ID`, `SSO_CLIENT_SECRET` of the instance (`veit-konto/scripts/provision.ts` writes the
 * client into `STATE_DIR/env`). Missing values: an error under `NODE_ENV=production`, otherwise null (development and
 * tests run without single sign-on). An `http://` issuer is only allowed outside production.
 *
 *   const sso = oidcOptionsFromEnv();
 *   if (sso) registerFastifyOidc(app, { ...sso, auth, prefix: '/v1', redirectUri, postLogoutRedirectUri });
 */
export function oidcOptionsFromEnv(env: NodeJS.ProcessEnv = process.env): OidcEnvOptions | null {
  const issuer = env.SSO_ISSUER?.trim();
  const clientId = env.SSO_CLIENT_ID?.trim();
  const clientSecret = env.SSO_CLIENT_SECRET?.trim();
  const production = env.NODE_ENV === 'production';
  if (!issuer || !clientId || !clientSecret) {
    if (production) throw new Error('SSO_ISSUER, SSO_CLIENT_ID and SSO_CLIENT_SECRET are required');
    return null;
  }
  if (issuer.startsWith('http://') && production) throw new Error('SSO_ISSUER must be https in production');
  const nativeClientIds = (env.SSO_NATIVE_CLIENT_IDS ?? '').split(',').map((id) => id.trim()).filter(Boolean);
  return { issuer, clientId, clientSecret, allowInsecureIssuer: issuer.startsWith('http://'), ...(nativeClientIds.length ? { nativeClientIds } : {}) };
}
