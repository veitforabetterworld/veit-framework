import type { FastifyInstance, FastifyReply, FastifyRequest, preHandlerAsyncHookHandler } from 'fastify';
import { isAuthError } from './errors.js';
import { userJson } from './json.js';
import type { AuthService, LoginResult } from './service.js';
import type { AuthUserRecord, RequestInfo } from './types.js';
import { describeUserAgent, sessionClientFromUserAgent } from './userAgent.js';

/**
 * Fastify-Anbindung eines AuthService, gleiche Routen und gleiches JSON wie `@veit/auth-server/express`. Ein Host kann
 * so von Express auf Fastify wechseln, ohne dass sich für Web-App oder Android-App etwas ändert.
 *
 *   const auth = registerFastifyAuth(app, { service, cookieName: 'sid', prefix: '/v1' });
 *   app.get('/v1/stations', { preHandler: auth.requireUser }, async (req) => list(getAuthUser(req)!.id));
 *
 * Braucht keinen Cookie-Plugin: das Session-Cookie wird direkt gelesen und gesetzt.
 */
export type FastifyAuthOptions = {
  service: AuthService;
  cookieName: string;
  /** Präfix der Routen, z. B. `/v1` oder `/api/v1`. */
  prefix?: string;
  /** Public origin of the web app for mail links; default from X-Forwarded-Proto/Host. */
  origin?: (req: FastifyRequest) => string;
  /** Extra fields of GET /me and the login answers, e.g. { is_admin }. */
  extendUser?: (user: AuthUserRecord) => Promise<Record<string, unknown>> | Record<string, unknown>;
  deviceName?: (req: FastifyRequest) => string | null;
  /** Device names of the host's own apps (from `deviceName`); their sessions are listed with `client_kind: 'app'`. */
  appDeviceNames?: readonly string[];
  /**
   * Standard true: den Nutzer bei jeder Anfrage der Instanz auflösen (onRequest-Hook auf `app`), damit auch Routen
   * außerhalb des Präfixes `getAuthUser` nutzen können. false: nur für die Auth-Routen; andere Routen nutzen
   * `attachUser` selbst.
   */
  attachEverywhere?: boolean;
};

export type FastifyAuth = {
  /** Löst das Session-Cookie auf (`getAuthUser(req)`); idempotent. */
  attachUser: preHandlerAsyncHookHandler;
  /** 401 ohne angemeldeten Nutzer; löst ihn bei Bedarf selbst auf. */
  requireUser: preHandlerAsyncHookHandler;
};

const users = new WeakMap<FastifyRequest, AuthUserRecord | null>();

/** The signed-in user of a request after attachUser ran, or null. */
export function getAuthUser(req: FastifyRequest): AuthUserRecord | null {
  return users.get(req) ?? null;
}

export function readCookie(req: FastifyRequest, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) {
      try {
        return decodeURIComponent(part.slice(index + 1).trim()) || null;
      } catch {
        return null;
      }
    }
  }
  return null;
}

function firstHeader(req: FastifyRequest, name: string): string {
  const v = req.headers[name];
  return String(Array.isArray(v) ? v[0] : (v ?? '')).split(',')[0].trim();
}

function isHttps(req: FastifyRequest): boolean {
  return req.protocol === 'https' || firstHeader(req, 'x-forwarded-proto') === 'https';
}

function defaultOrigin(req: FastifyRequest): string {
  const host = firstHeader(req, 'x-forwarded-host') || firstHeader(req, 'host') || 'localhost';
  return `${isHttps(req) ? 'https' : 'http'}://${host}`;
}

function cookieHeader(name: string, value: string, opts: { secure: boolean; maxAgeSec: number }): string {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax'];
  if (opts.maxAgeSec > 0) {
    parts.push(`Max-Age=${opts.maxAgeSec}`, `Expires=${new Date(Date.now() + opts.maxAgeSec * 1000).toUTCString()}`);
  } else {
    parts.push('Max-Age=0', 'Expires=Thu, 01 Jan 1970 00:00:00 GMT');
  }
  if (opts.secure) parts.push('Secure');
  return parts.join('; ');
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

type Body = Record<string, unknown>;
const body = (req: FastifyRequest): Body => (req.body && typeof req.body === 'object' ? (req.body as Body) : {});

/** Registriert `/auth/*` und `/me/*` (wie `createExpressAuth`) und liefert die Hooks für eigene Routen. */
export function registerFastifyAuth(app: FastifyInstance, options: FastifyAuthOptions): FastifyAuth {
  const { service, cookieName } = options;
  const origin = options.origin ?? defaultOrigin;
  const prefix = (options.prefix ?? '').replace(/\/$/, '');

  const info = (req: FastifyRequest): RequestInfo => ({
    ip: req.ip ?? null,
    userAgent: firstHeader(req, 'user-agent') || null,
    origin: origin(req),
    deviceName: options.deviceName?.(req) ?? null,
  });

  const setSession = (req: FastifyRequest, reply: FastifyReply, session: { token: string }) => {
    void reply.header('set-cookie', cookieHeader(cookieName, session.token, { secure: isHttps(req), maxAgeSec: service.sessionLifetimeSec }));
  };
  const clearSession = (req: FastifyRequest, reply: FastifyReply) => {
    void reply.header('set-cookie', cookieHeader(cookieName, '', { secure: isHttps(req), maxAgeSec: 0 }));
  };

  const fullUser = async (user: AuthUserRecord) => ({ ...userJson(user), ...((await options.extendUser?.(user)) ?? {}) });

  const loginJson = async (result: LoginResult) =>
    result.mfaRequired
      ? { mfa_required: true, mfa_token: result.mfaToken, mfa_methods: result.mfaMethods }
      : {
          mfa_required: false,
          user: await fullUser(result.user),
          expires_at: result.session.expiresAt.toISOString(),
          password_insecure: result.passwordInsecure,
          password_security_reasons: result.passwordSecurityReasons,
        };

  const attachUser: preHandlerAsyncHookHandler = async (req) => {
    if (users.has(req)) return;
    users.set(req, await service.userForSession(readCookie(req, cookieName)));
  };

  const requireUser: preHandlerAsyncHookHandler = async (req, reply) => {
    await attachUser.call(app, req, reply);
    if (!getAuthUser(req)) {
      return reply.status(401).send({ error: 'auth.unauthenticated', code: 'auth.unauthenticated' });
    }
  };

  if (options.attachEverywhere !== false) app.addHook('onRequest', attachUser);

  type Handler = (req: FastifyRequest, reply: FastifyReply) => Promise<unknown>;
  /** AuthErrors become their status, everything else 500 (like the express adapter). */
  const handle =
    (fn: Handler): Handler =>
    async (req, reply) => {
      try {
        return await fn(req, reply);
      } catch (error) {
        if (isAuthError(error)) {
          return reply.status(error.status).send({ error: error.code, code: error.code, reasons: error.reasons });
        }
        req.log.error({ err: error }, '[auth]');
        return reply.status(500).send({ error: 'internal', code: 'internal' });
      }
    };
  const me = (req: FastifyRequest) => getAuthUser(req)!;
  const open = { preHandler: attachUser };
  const auth = { preHandler: requireUser };
  const p = (path: string) => `${prefix}${path}`;

  app.post(p('/auth/register'), open, handle(async (req, reply) => {
    const b = body(req);
    const result = await service.register(
      { email: str(b.email), password: str(b.password), firstName: str(b.first_name), lastName: str(b.last_name) },
      info(req),
    );
    setSession(req, reply, result.session);
    return reply.status(201).send({
      user: await fullUser(result.user),
      message: !result.mailSent
        ? 'auth.verification_email_failed'
        : result.resent
          ? 'auth.verification_email_resent'
          : 'auth.verification_email_sent',
    });
  }));

  app.post(p('/auth/login'), open, handle(async (req, reply) => {
    const result = await service.login(str(body(req).email), str(body(req).password), info(req));
    if (!result.mfaRequired) setSession(req, reply, result.session);
    return loginJson(result);
  }));

  app.post(p('/auth/login/mfa'), open, handle(async (req, reply) => {
    const result = await service.loginMfa(str(body(req).mfa_token), str(body(req).code), info(req));
    if (!result.mfaRequired) setSession(req, reply, result.session);
    return loginJson(result);
  }));

  app.post(p('/auth/login/mfa/email'), open, handle(async (req) => {
    await service.sendLoginMfaEmail(str(body(req).mfa_token));
    return { ok: true, message: 'auth.mfa_email_sent' };
  }));

  app.post(p('/auth/logout'), open, handle(async (req, reply) => {
    await service.logout(readCookie(req, cookieName));
    clearSession(req, reply);
    return { ok: true };
  }));

  app.post(p('/auth/verify-email'), open, handle(async (req) => {
    const user = await service.verifyEmail(str(body(req).token));
    return { user: await fullUser(user), message: 'auth.verification_success' };
  }));

  app.post(p('/auth/verification/resend'), auth, handle(async (req) => {
    await service.resendVerification(me(req).id, info(req));
    return { message: 'auth.verification_email_sent' };
  }));

  app.post(p('/auth/password-reset'), open, handle(async (req) => {
    await service.requestPasswordReset(str(body(req).email), info(req));
    return { message: 'auth.password_reset_email_sent' };
  }));

  app.post(p('/auth/password-reset/confirm'), open, handle(async (req) => {
    await service.confirmPasswordReset(str(body(req).token), str(body(req).new_password));
    return { message: 'auth.password_reset_success' };
  }));

  app.get(p('/auth/suggest-password'), open, handle(async () => ({ password: await service.suggestPassword() })));

  // The signed-in user or null, always 200: lets a page ask without an error for anonymous visitors.
  app.get(p('/auth/session'), open, handle(async (req) => {
    const user = getAuthUser(req);
    return { user: user ? await fullUser(user) : null };
  }));

  app.get(p('/me'), auth, handle(async (req) => fullUser(me(req))));

  app.patch(p('/me'), auth, handle(async (req) => {
    const b = body(req);
    const user = await service.patchProfile(
      me(req).id,
      {
        firstName: b.first_name === undefined ? undefined : str(b.first_name),
        lastName: b.last_name === undefined ? undefined : str(b.last_name),
        email: b.email === undefined ? undefined : str(b.email),
      },
      info(req),
    );
    return fullUser(user);
  }));

  app.post(p('/me/password'), auth, handle(async (req, reply) => {
    const session = await service.changePassword(me(req).id, str(body(req).current_password), str(body(req).new_password), info(req));
    setSession(req, reply, session);
    return { ok: true };
  }));

  app.get(p('/me/sessions'), auth, handle(async (req) => {
    const sessions = await service.listSessions(me(req).id, readCookie(req, cookieName));
    return {
      sessions: sessions.map((s) => {
        const client = sessionClientFromUserAgent(s.userAgent, { deviceName: s.deviceName, appDeviceNames: options.appDeviceNames });
        return {
          id: s.id,
          login_time: s.loginTime.toISOString(),
          last_used_at: (s.lastUsedAt ?? s.loginTime).toISOString(),
          expires_at: s.expiresAt.toISOString(),
          ip_address: s.ipAddress,
          device: s.deviceName || describeUserAgent(s.userAgent),
          client_kind: client.clientKind,
          ...(client.browser ? { browser: client.browser } : {}),
          is_current: s.isCurrent,
        };
      }),
    };
  }));

  app.delete(p('/me/sessions/:id'), auth, handle(async (req) => {
    await service.revokeSession(me(req).id, String((req.params as { id?: string }).id));
    return { ok: true };
  }));

  app.get(p('/me/mfa'), auth, handle(async (req) => {
    const user = me(req);
    return { mfa_enabled: user.mfaEnabled, mfa_method: user.mfaMethod };
  }));

  app.post(p('/me/mfa/totp/start'), auth, handle(async (req) => {
    const setup = await service.startTotpSetup(me(req).id);
    return { secret_base32: setup.secretBase32, otpauth_uri: setup.otpauthUri };
  }));

  app.post(p('/me/mfa/totp/confirm'), auth, handle(async (req) => {
    await service.confirmTotpSetup(me(req).id, str(body(req).code));
    return { ok: true };
  }));

  app.post(p('/me/mfa/email/start'), auth, handle(async (req) => {
    await service.startEmailMfaSetup(me(req).id);
    return { ok: true, message: 'auth.mfa_setup_email_sent' };
  }));

  app.post(p('/me/mfa/email/confirm'), auth, handle(async (req) => {
    await service.confirmEmailMfaSetup(me(req).id, str(body(req).code));
    return { ok: true };
  }));

  app.post(p('/me/mfa/disable'), auth, handle(async (req) => {
    await service.disableMfa(me(req).id, str(body(req).current_password));
    return { ok: true };
  }));

  app.delete(p('/me'), auth, handle(async (req, reply) => {
    await service.deleteAccount(me(req).id);
    clearSession(req, reply);
    return { ok: true };
  }));

  return { attachUser, requireUser };
}
