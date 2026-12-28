import type { FastifyInstance, FastifyReply, FastifyRequest, preHandlerAsyncHookHandler } from 'fastify';
import { describeUserAgent, sessionClientFromUserAgent } from '@veit/intl';
import { isAuthError } from './errors.js';
import { userJson } from './json.js';
import type { AuthService } from './service.js';
import type { AuthUserRecord, RequestInfo } from './types.js';

export {
  listAdminUsers,
  registerFastifyAdminUsers,
  zitadelConsoleUrl,
  type AdminUserJson,
  type AdminUsersDb,
  type AdminUsersResponse,
  type FastifyAdminUsersOptions,
} from './adminUsers.js';

/**
 * Die eine HTTP-Anbindung eines AuthService: Routen `/auth/*` und `/me/*`, Session-Cookie, Admin-Rolle, Login-Limit.
 *
 *   const auth = registerFastifyAuth(app, { service, cookieName: 'sid', prefix: '/v1' });
 *   app.get('/v1/stations', { preHandler: auth.requireUser }, async (req) => list(getAuthUser(req)!.id));
 *   app.get('/v1/admin/users', { preHandler: auth.requireAdmin }, …);
 *
 * Braucht keinen Cookie-Plugin: das Session-Cookie wird direkt gelesen und gesetzt.
 */
export type FastifyAuthOptions = {
  service: AuthService;
  cookieName: string;
  /** Präfix der Routen, z. B. `/v1` oder `/api/v1`. */
  prefix?: string;
  /** Extra fields of GET /me and the login answers (is_admin is already there). */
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
  /**
   * Limit der lokalen Anmeldung je IP und je Adresse. Standard { max: 10, windowMs: 15 min }, mit NODE_ENV=test aus;
   * false schaltet es ab.
   */
  rateLimit?: { max: number; windowMs: number } | false;
  /**
   * Anmeldung mit Passwort (`POST /auth/login`) ohne zentrales Konto, z. B. `process.env.LOCAL_LOGIN === '1'`. Konten
   * dafür legt `AuthService.saveLocalAccount` an. Sonst antwortet die Route 403 `auth.sso_only`. Standard: aus.
   */
  localLogin?: boolean;
};

export type FastifyAuth = {
  /** Löst das Session-Cookie auf (`getAuthUser(req)`); idempotent. */
  attachUser: preHandlerAsyncHookHandler;
  /** 401 ohne angemeldeten Nutzer; löst ihn selbst auf. */
  requireUser: preHandlerAsyncHookHandler;
  /** Wie requireUser, dazu 403 `auth.admin_required` ohne Admin-Rolle. */
  requireAdmin: preHandlerAsyncHookHandler;
  /** Setzt das Session-Cookie (z. B. nach dem SSO-Callback von `@veit/oidc-client`). */
  setSession: (req: FastifyRequest, reply: FastifyReply, session: { token: string }) => void;
  /** Löscht das Session-Cookie. */
  clearSession: (req: FastifyRequest, reply: FastifyReply) => void;
  /** Das Session-Token der Anfrage: Cookie, sonst `Authorization: Bearer` (native Apps). */
  sessionToken: (req: FastifyRequest) => string | null;
  /** Der Dienst, an dem die Routen hängen. */
  service: AuthService;
};

/** Fixed-window counter in memory, one per key. */
function createLimiter(max: number, windowMs: number) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (key: string): number => {
    const now = Date.now();
    if (hits.size > 10_000) for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    return entry.count > max ? Math.ceil((entry.resetAt - now) / 1000) : 0;
  };
}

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

/**
 * Session token of a native app (`Authorization: Bearer <token>`). Apps cannot keep the HttpOnly cookie, so they get
 * the token once (e.g. `POST <prefix>/auth/native/session` in @veit/oidc-client) and send it with every request.
 * A header is never attached by the browser on its own, so this adds no CSRF risk.
 */
export function readBearer(req: FastifyRequest): string | null {
  const header = req.headers.authorization;
  const value = Array.isArray(header) ? header[0] : header;
  const match = /^Bearer\s+([A-Za-z0-9._~+/=-]{16,512})$/.exec(value?.trim() ?? '');
  return match ? match[1] : null;
}

function firstHeader(req: FastifyRequest, name: string): string {
  const v = req.headers[name];
  return String(Array.isArray(v) ? v[0] : (v ?? '')).split(',')[0].trim();
}

function isHttps(req: FastifyRequest): boolean {
  return req.protocol === 'https' || firstHeader(req, 'x-forwarded-proto') === 'https';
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

/** Registriert `/auth/*` und `/me/*` und liefert die Hooks für eigene Routen. */
export function registerFastifyAuth(app: FastifyInstance, options: FastifyAuthOptions): FastifyAuth {
  const { service, cookieName } = options;
  /** Browser: the cookie; native apps: the bearer header. */
  const sessionToken = (req: FastifyRequest) => readCookie(req, cookieName) ?? readBearer(req);
  const prefix = (options.prefix ?? '').replace(/\/$/, '');

  const info = (req: FastifyRequest): RequestInfo => ({
    ip: req.ip ?? null,
    userAgent: firstHeader(req, 'user-agent') || null,
    deviceName: options.deviceName?.(req) ?? null,
  });

  const setSession = (req: FastifyRequest, reply: FastifyReply, session: { token: string }) => {
    void reply.header('set-cookie', cookieHeader(cookieName, session.token, { secure: isHttps(req), maxAgeSec: service.sessionLifetimeSec }));
  };
  const clearSession = (req: FastifyRequest, reply: FastifyReply) => {
    void reply.header('set-cookie', cookieHeader(cookieName, '', { secure: isHttps(req), maxAgeSec: 0 }));
  };

  const fullUser = async (user: AuthUserRecord) => ({ ...userJson(user), ...((await options.extendUser?.(user)) ?? {}) });

  const attachUser: preHandlerAsyncHookHandler = async (req) => {
    if (users.has(req)) return;
    users.set(req, await service.userForSession(sessionToken(req)));
  };

  const deny = (reply: FastifyReply, status: number, code: string) => reply.status(status).send({ error: code, code });

  const requireUser: preHandlerAsyncHookHandler = async (req, reply) => {
    await attachUser.call(app, req, reply);
    if (!getAuthUser(req)) return deny(reply, 401, 'auth.unauthenticated');
  };

  const requireAdmin: preHandlerAsyncHookHandler = async (req, reply) => {
    await requireUser.call(app, req, reply);
    if (reply.sent) return reply;
    if (!getAuthUser(req)!.isAdmin) return deny(reply, 403, 'auth.admin_required');
  };

  if (options.attachEverywhere !== false) app.addHook('onRequest', attachUser);

  const limit =
    options.rateLimit === false || (options.rateLimit === undefined && process.env.NODE_ENV === 'test')
      ? null
      : (options.rateLimit ?? { max: 10, windowMs: 15 * 60_000 });
  const byIp = limit ? createLimiter(limit.max, limit.windowMs) : null;
  const byEmail = limit ? createLimiter(limit.max, limit.windowMs) : null;
  /** Zählt gegen IP und Adresse; darüber 429 `auth.rate_limited`. */
  const limited: preHandlerAsyncHookHandler = async (req, reply) => {
    if (!byIp || !byEmail) return;
    const wait = Math.max(byIp(req.ip), byEmail(str(body(req).email).trim().toLowerCase()));
    if (wait > 0) {
      void reply.header('retry-after', String(wait));
      return deny(reply, 429, 'auth.rate_limited');
    }
  };

  type Handler = (req: FastifyRequest, reply: FastifyReply) => Promise<unknown>;
  /** AuthErrors become their status, everything else 500. */
  const handle =
    (fn: Handler): Handler =>
    async (req, reply) => {
      try {
        return await fn(req, reply);
      } catch (error) {
        if (isAuthError(error)) {
          return reply.status(error.status).send({ error: error.code, code: error.code });
        }
        req.log.error({ err: error }, '[auth]');
        return reply.status(500).send({ error: 'internal', code: 'internal' });
      }
    };
  const me = (req: FastifyRequest) => getAuthUser(req)!;
  const ssoOnly: preHandlerAsyncHookHandler = async (_req, reply) => deny(reply, 403, 'auth.sso_only');
  const open = { preHandler: attachUser };
  const auth = { preHandler: requireUser };
  const p = (path: string) => `${prefix}${path}`;

  app.post(p('/auth/login'), { preHandler: options.localLogin ? limited : ssoOnly }, handle(async (req, reply) => {
    const { user, session } = await service.signInLocally(str(body(req).email), str(body(req).password), info(req));
    setSession(req, reply, session);
    return { user: await fullUser(user) };
  }));

  app.post(p('/auth/logout'), open, handle(async (req, reply) => {
    await service.logout(sessionToken(req));
    clearSession(req, reply);
    return { ok: true };
  }));

  // The signed-in user or null, always 200: lets a page ask without an error for anonymous visitors.
  app.get(p('/auth/session'), open, handle(async (req) => {
    const user = getAuthUser(req);
    return { user: user ? await fullUser(user) : null };
  }));

  app.get(p('/me'), auth, handle(async (req) => fullUser(me(req))));

  app.get(p('/me/sessions'), auth, handle(async (req) => {
    const sessions = await service.listSessions(me(req).id, sessionToken(req));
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

  return { attachUser, requireUser, requireAdmin, setSession, clearSession, sessionToken, service };
}
