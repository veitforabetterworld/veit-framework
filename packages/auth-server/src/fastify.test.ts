import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import Fastify, { type FastifyInstance } from 'fastify';
import { generateSync } from 'otplib';
import pg from 'pg';
import { AuthError } from './errors.js';
import { getAuthUser, registerFastifyAuth } from './fastify.js';
import { AUTH_SCHEMA_SQL, createPgAuthStore } from './pg.js';
import { createAesGcmSecretBox } from './secretBox.js';
import { AuthService } from './service.js';
import type { AuthMailer, AuthUserRecord } from './types.js';

const databaseUrl = process.env.DATABASE_URL;

const ada: AuthUserRecord = {
  id: '1',
  email: 'ada@example.org',
  firstName: 'Ada',
  lastName: 'L',
  emailVerifiedAt: null,
  mfaEnabled: false,
  mfaMethod: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
} as AuthUserRecord;

/** Nur die Teile des AuthService, die diese Tests brauchen. */
function fakeService(): AuthService {
  return {
    sessionLifetimeSec: 3600,
    async userForSession(token: string | null) {
      return token === 'gut' ? ada : null;
    },
    async login(email: string) {
      if (email !== ada.email) throw new AuthError('auth.invalid_credentials', 401);
      return {
        mfaRequired: false,
        user: ada,
        session: { token: 'gut', expiresAt: new Date(Date.now() + 3600_000) },
        passwordInsecure: false,
        passwordSecurityReasons: [],
      };
    },
    async logout() {},
    async patchProfile() {
      throw new Error('db kaputt');
    },
  } as unknown as AuthService;
}

describe('registerFastifyAuth ohne Datenbank', () => {
  let app: FastifyInstance;

  before(async () => {
    app = Fastify({ logger: false });
    const auth = registerFastifyAuth(app, { service: fakeService(), cookieName: 'sid', prefix: '/v1/', extendUser: () => ({ is_admin: true }) });
    app.get('/v1/eigen', { preHandler: auth.requireUser }, async (req) => ({ id: getAuthUser(req)!.id }));
    app.get('/offen', async (req) => ({ user: getAuthUser(req)?.email ?? null }));
    await app.ready();
  });
  after(() => app.close());

  it('setzt das Cookie beim Login und löscht es beim Logout', async () => {
    const login = await app.inject({ method: 'POST', url: '/v1/auth/login', payload: { email: 'ada@example.org', password: 'x' } });
    assert.equal(login.statusCode, 200);
    assert.equal(login.json().user.is_admin, true);
    const cookie = String(login.headers['set-cookie']);
    assert.match(cookie, /^sid=gut; Path=\/; HttpOnly; SameSite=Lax; Max-Age=3600/);
    assert.doesNotMatch(cookie, /Secure/);

    const httpsLogin = await app.inject({
      method: 'POST',
      url: '/v1/auth/login',
      headers: { 'x-forwarded-proto': 'https' },
      payload: { email: 'ada@example.org' },
    });
    assert.match(String(httpsLogin.headers['set-cookie']), /; Secure$/);

    const logout = await app.inject({ method: 'POST', url: '/v1/auth/logout', headers: { cookie: 'sid=gut' } });
    assert.match(String(logout.headers['set-cookie']), /^sid=; .*Max-Age=0/);
  });

  it('bildet AuthError auf Status und Code ab, Unbekanntes auf 500', async () => {
    const wrong = await app.inject({ method: 'POST', url: '/v1/auth/login', payload: { email: 'x@example.org' } });
    assert.equal(wrong.statusCode, 401);
    assert.equal(wrong.json().code, 'auth.invalid_credentials');
    const boom = await app.inject({ method: 'PATCH', url: '/v1/me', headers: { cookie: 'sid=gut' }, payload: {} });
    assert.equal(boom.statusCode, 500);
    assert.deepEqual(boom.json(), { error: 'internal', code: 'internal' });
  });

  it('schützt eigene Routen und löst den Nutzer überall auf', async () => {
    assert.equal((await app.inject({ url: '/v1/me' })).statusCode, 401);
    assert.deepEqual((await app.inject({ url: '/v1/me' })).json(), { error: 'auth.unauthenticated', code: 'auth.unauthenticated' });
    assert.equal((await app.inject({ url: '/v1/me', headers: { cookie: 'a=b; sid=gut' } })).json().email, 'ada@example.org');
    assert.deepEqual((await app.inject({ url: '/v1/eigen', headers: { cookie: 'sid=gut' } })).json(), { id: '1' });
    assert.deepEqual((await app.inject({ url: '/offen', headers: { cookie: 'sid=gut' } })).json(), { user: 'ada@example.org' });
    assert.deepEqual((await app.inject({ url: '/v1/auth/session' })).json(), { user: null });
  });
});

describe('auth flows over fastify and postgres', { skip: databaseUrl ? false : 'DATABASE_URL is not set' }, () => {
  const schema = `auth_fastify_test_${randomBytes(4).toString('hex')}`;
  let pool: pg.Pool;
  let app: FastifyInstance;
  const mails: Array<{ kind: string; to: string; token?: string; code?: string }> = [];
  const password = `Pegel-${randomBytes(9).toString('base64url')}-Aurach`;
  const mailer: AuthMailer = {
    sendVerification: async ({ to, token }) => void mails.push({ kind: 'verify', to, token }),
    sendPasswordReset: async ({ to, token }) => void mails.push({ kind: 'reset', to, token }),
    sendMfaLoginCode: async ({ to, code }) => void mails.push({ kind: 'mfa-login', to, code }),
    sendMfaSetupCode: async ({ to, code }) => void mails.push({ kind: 'mfa-setup', to, code }),
  };
  const last = (kind: string) => [...mails].reverse().find((m) => m.kind === kind)!;

  before(async () => {
    const admin = new pg.Pool({ connectionString: databaseUrl });
    await admin.query(`CREATE SCHEMA ${schema}`);
    await admin.end();
    pool = new pg.Pool({ connectionString: databaseUrl, options: `-c search_path=${schema}` });
    await pool.query(AUTH_SCHEMA_SQL);
    const service = new AuthService({
      store: createPgAuthStore(pool),
      mailer,
      secretBox: createAesGcmSecretBox(() => 'test-key', 'test-mfa'),
      totpIssuer: 'Test',
    });
    app = Fastify({ logger: false });
    registerFastifyAuth(app, { service, cookieName: 'sid' });
    await app.ready();
  });

  after(async () => {
    await app.close();
    await pool.query(`DROP SCHEMA ${schema} CASCADE`);
    await pool.end();
  });

  function client() {
    let cookie = '';
    return async (url: string, method: 'GET' | 'POST' | 'PATCH' | 'DELETE' = 'GET', payload?: Record<string, unknown>) => {
      const res = await app.inject({ url, method, payload, headers: cookie ? { cookie } : {} });
      const set = res.headers['set-cookie'];
      if (set) {
        const first = String(set).split(';')[0];
        cookie = first.endsWith('=') ? '' : first;
      }
      return { status: res.statusCode, body: res.body ? res.json() : null };
    };
  }

  it('registriert, bestätigt, meldet an und ab', async () => {
    const c = client();
    const reg = await c('/auth/register', 'POST', { email: 'Ada@Example.org', password, first_name: 'Ada', last_name: 'L' });
    assert.equal(reg.status, 201);
    assert.equal((await c('/auth/verify-email', 'POST', { token: last('verify').token })).status, 200);
    assert.notEqual((await c('/me')).body.email_verified_at, null);
    await c('/auth/logout', 'POST');
    assert.equal((await c('/me')).status, 401);
    const login = await c('/auth/login', 'POST', { email: 'ada@example.org', password });
    assert.equal(login.body.mfa_required, false);
    // Die Sitzung der Registrierung endete mit dem Logout.
    assert.equal(((await c('/me/sessions')).body.sessions as unknown[]).length, 1);
  });

  it('TOTP an, Login mit zweitem Faktor', async () => {
    const c = client();
    await c('/auth/login', 'POST', { email: 'ada@example.org', password });
    const setup = await c('/me/mfa/totp/start', 'POST');
    const secret = setup.body.secret_base32 as string;
    assert.equal((await c('/me/mfa/totp/confirm', 'POST', { code: generateSync({ secret }) })).status, 200);
    const d = client();
    const step1 = await d('/auth/login', 'POST', { email: 'ada@example.org', password });
    assert.equal(step1.body.mfa_required, true);
    const step2 = await d('/auth/login/mfa', 'POST', { mfa_token: step1.body.mfa_token, code: generateSync({ secret }) });
    assert.equal(step2.status, 200);
    assert.equal((await d('/me', 'DELETE')).status, 200);
    assert.equal((await d('/auth/login', 'POST', { email: 'ada@example.org', password })).status, 401);
  });
});
