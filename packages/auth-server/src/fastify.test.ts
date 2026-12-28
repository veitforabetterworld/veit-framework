import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import Fastify, { type FastifyInstance } from 'fastify';
import { generateSync } from 'otplib';
import pg from 'pg';
import { AuthError } from './errors.js';
import { getAuthUser, registerFastifyAdminUsers, registerFastifyAuth, zitadelConsoleUrl, type AdminUsersResponse } from './fastify.js';
import { AUTH_SCHEMA_SQL, createPgAuthStore } from './pg.js';
import { createSecretBox } from '@veit/secret-box';
import { AuthService } from './service.js';
import type { AuthMailer, AuthUserRecord } from './types.js';

const databaseUrl = process.env.DATABASE_URL;
const NATIVE_TOKEN = 'native-app-token-0123456789';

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
      return token === 'gut' || token === NATIVE_TOKEN ? ada : null;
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

  it('nimmt das Token nativer Apps als Bearer-Header an, aber nur in gültiger Form', async () => {
    const bearer = (value: string) => ({ authorization: value });
    assert.deepEqual((await app.inject({ url: '/v1/eigen', headers: bearer(`Bearer ${NATIVE_TOKEN}`) })).json(), { id: '1' });
    assert.equal((await app.inject({ url: '/v1/eigen', headers: bearer(`Basic ${NATIVE_TOKEN}`) })).statusCode, 401);
    assert.equal((await app.inject({ url: '/v1/eigen', headers: bearer('Bearer gut') })).statusCode, 401);
    assert.equal((await app.inject({ url: '/v1/eigen', headers: bearer(`Bearer ${NATIVE_TOKEN} x`) })).statusCode, 401);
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
      secretBox: createSecretBox({ key: 'test-key', context: 'test-mfa' }),
      totpIssuer: 'Test',
    });
    app = Fastify({ logger: false });
    registerFastifyAuth(app, { service, cookieName: 'sid', rateLimit: false });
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

describe('Admin-Rolle, Bestätigungspflicht und Login-Limit ohne Datenbank', () => {
  const users: Record<string, AuthUserRecord> = {
    admin: { ...ada, id: '2', isAdmin: true, emailVerifiedAt: null },
    neu: { ...ada, id: '3', isAdmin: false, emailVerifiedAt: null },
    ok: { ...ada, id: '4', isAdmin: false, emailVerifiedAt: new Date() },
  };
  let app: FastifyInstance;
  let verify = true;

  before(async () => {
    app = Fastify({ logger: false });
    const service = {
      ...fakeService(),
      async userForSession(token: string | null) {
        return (token && users[token]) || null;
      },
    } as unknown as AuthService;
    const auth = registerFastifyAuth(app, {
      service,
      cookieName: 'sid',
      requireVerifiedEmail: () => verify,
      rateLimit: { max: 3, windowMs: 60_000 },
    });
    app.get('/eigen', { preHandler: auth.requireUser }, async () => ({ ok: true }));
    app.get('/admin', { preHandler: auth.requireAdmin }, async () => ({ ok: true }));
    app.get('/frei', async () => ({ ok: true }));
    await app.ready();
  });
  after(() => app.close());

  const get = (url: string, sid?: string) => app.inject({ url, headers: sid ? { cookie: `sid=${sid}` } : {} });

  it('requireAdmin: 401 ohne, 403 ohne Rolle, 200 mit', async () => {
    assert.equal((await get('/admin')).statusCode, 401);
    const denied = await get('/admin', 'ok');
    assert.equal(denied.statusCode, 403);
    assert.equal(denied.json().code, 'auth.admin_required');
    assert.equal((await get('/admin', 'admin')).statusCode, 200);
  });

  it('unbestätigte Konten nur, solange die Pflicht aus ist; Admins ausgenommen', async () => {
    const blocked = await get('/eigen', 'neu');
    assert.equal(blocked.statusCode, 403);
    assert.equal(blocked.json().code, 'auth.email_not_verified');
    assert.equal((await get('/admin', 'neu')).json().code, 'auth.email_not_verified');
    assert.equal((await get('/eigen', 'admin')).statusCode, 200);
    assert.equal((await get('/eigen', 'ok')).statusCode, 200);
    assert.equal((await get('/frei', 'neu')).json().code, 'auth.email_not_verified');
    assert.equal((await get('/frei')).statusCode, 200);
    assert.equal((await get('/v1/auth/session', 'neu')).statusCode, 404);
    assert.equal((await get('/auth/session', 'neu')).json().user.is_admin, false);
    verify = false;
    assert.equal((await get('/eigen', 'neu')).statusCode, 200);
    verify = true;
  });

  it('begrenzt Anmeldeversuche je IP mit 429 und Retry-After', async () => {
    const login = (ip: string) =>
      app.inject({ method: 'POST', url: '/auth/login', remoteAddress: ip, payload: { email: 'x@example.org', password: 'p' } });
    for (let i = 0; i < 3; i += 1) assert.equal((await login('10.0.0.1')).statusCode, 401);
    const blocked = await login('10.0.0.1');
    assert.equal(blocked.statusCode, 429);
    assert.equal(blocked.json().code, 'auth.rate_limited');
    assert.ok(Number(blocked.headers['retry-after']) > 0);
  });

  it('begrenzt Anmeldeversuche je Adresse auch über wechselnde IPs', async () => {
    const login = (ip: string) =>
      app.inject({ method: 'POST', url: '/auth/login', remoteAddress: ip, payload: { email: 'Ziel@Example.org', password: 'p' } });
    for (let i = 0; i < 3; i += 1) assert.equal((await login(`10.1.0.${i}`)).statusCode, 401);
    assert.equal((await login('10.1.0.9')).statusCode, 429);
  });
});

describe('Admins und Löschen über postgres', { skip: databaseUrl ? false : 'DATABASE_URL is not set' }, () => {
  const schema = `auth_admin_test_${randomBytes(4).toString('hex')}`;
  let pool: pg.Pool;
  let service: AuthService;
  const password = `Wehr-${randomBytes(9).toString('base64url')}-Regnitz`;
  const noMail = async () => {};
  const req = { ip: '127.0.0.1', userAgent: null, origin: 'http://localhost' };

  before(async () => {
    const admin = new pg.Pool({ connectionString: databaseUrl });
    await admin.query(`CREATE SCHEMA ${schema}`);
    await admin.end();
    pool = new pg.Pool({ connectionString: databaseUrl, options: `-c search_path=${schema}` });
    await pool.query(AUTH_SCHEMA_SQL);
    await pool.query(AUTH_SCHEMA_SQL); // idempotent
    service = new AuthService({
      store: createPgAuthStore(pool, { softDelete: true }),
      mailer: { sendVerification: noMail, sendPasswordReset: noMail, sendMfaLoginCode: noMail, sendMfaSetupCode: noMail },
      secretBox: createSecretBox({ key: 'test-key', context: 'test-mfa' }),
      totpIssuer: 'Test',
      firstAccountIsAdmin: true,
    });
  });

  after(async () => {
    await pool.query(`DROP SCHEMA ${schema} CASCADE`);
    await pool.end();
  });

  it('das erste Konto wird Admin, das zweite nicht; der letzte Admin bleibt', async () => {
    const first = await service.register({ email: 'erst@example.org', password, firstName: 'E', lastName: 'A' }, req);
    const second = await service.register({ email: 'zweit@example.org', password, firstName: 'Z', lastName: 'B' }, req);
    assert.equal(first.user.isAdmin, true);
    assert.equal(second.user.isAdmin, false);
    await assert.rejects(service.deleteAccount(first.user.id), { code: 'auth.last_admin' });
    // Die Rolle vergibt sonst das zentrale Konto beim Login (signInWithIdp).
    await pool.query(`UPDATE users SET is_admin = (id = $1) WHERE id IN ($1, $2)`, [second.user.id, first.user.id]);
  });

  it('Soft-Delete: Zeile bleibt, Adresse wird frei, Sitzung endet', async () => {
    const login = await service.login('erst@example.org', password, req);
    assert.equal(login.mfaRequired, false);
    const token = login.mfaRequired ? '' : login.session.token;
    const user = await service.userForSession(token);
    await service.deleteAccount(user!.id);
    assert.equal(await service.userForSession(token), null);
    const row = await pool.query(`SELECT email, deleted_at FROM users WHERE id = $1`, [user!.id]);
    assert.equal(row.rows[0].email, `deleted-${user!.id}@invalid`);
    assert.notEqual(row.rows[0].deleted_at, null);
    await assert.rejects(service.login('erst@example.org', password, req), { code: 'auth.invalid_credentials' });
    const again = await service.register({ email: 'erst@example.org', password, firstName: 'E', lastName: 'A' }, req);
    assert.notEqual(again.user.id, user!.id);
  });
});

describe('SSO-Konten über postgres', { skip: databaseUrl ? false : 'DATABASE_URL is not set' }, () => {
  const schema = `auth_sso_test_${randomBytes(4).toString('hex')}`;
  let pool: pg.Pool;
  let service: AuthService;
  const password = `Kanal-${randomBytes(9).toString('base64url')}-Aisch`;
  const noMail = async () => {};
  const req = { ip: '127.0.0.1', userAgent: null, origin: 'http://localhost' };
  const ada = { subject: 'sub-ada', email: 'Ada@Example.org', emailVerified: true, firstName: 'Ada', lastName: 'L', isAdmin: false, sid: 'sid-1' };

  before(async () => {
    const admin = new pg.Pool({ connectionString: databaseUrl });
    await admin.query(`CREATE SCHEMA ${schema}`);
    await admin.end();
    pool = new pg.Pool({ connectionString: databaseUrl, options: `-c search_path=${schema}` });
    await pool.query(AUTH_SCHEMA_SQL);
    service = new AuthService({
      store: createPgAuthStore(pool),
      mailer: { sendVerification: noMail, sendPasswordReset: noMail, sendMfaLoginCode: noMail, sendMfaSetupCode: noMail },
      secretBox: createSecretBox({ key: 'test-key', context: 'test-mfa' }),
      totpIssuer: 'Test',
    });
  });
  after(async () => {
    await pool.query(`DROP SCHEMA ${schema} CASCADE`);
    await pool.end();
  });

  it('verknüpft ein lokales Konto über die bestätigte Adresse und übernimmt Profil und Rolle', async () => {
    const local = await service.register({ email: 'ada@example.org', password, firstName: 'Alt', lastName: 'Name' }, req);
    const first = await service.signInWithIdp({ ...ada, isAdmin: true, pictureUrl: 'https://a/p.png', locale: 'en_US' }, req);
    assert.equal(first.user.id, local.user.id);
    assert.equal(first.created, false);
    assert.equal(first.user.idpSubject, 'sub-ada');
    assert.equal(first.user.firstName, 'Ada');
    assert.equal(first.user.isAdmin, true);
    assert.equal(first.user.pictureUrl, 'https://a/p.png');
    assert.equal(first.user.locale, 'en-us');
    assert.notEqual(first.user.emailVerifiedAt, null);
    // Beim nächsten Login über sub, auch mit neuer Adresse.
    const again = await service.signInWithIdp({ ...ada, email: 'ada@neu.example', isAdmin: false }, req);
    assert.equal(again.user.id, local.user.id);
    assert.equal(again.user.email, 'ada@neu.example');
    assert.equal(again.user.isAdmin, false);
    // Ohne Claim bleibt die Sprache des Kontos.
    assert.equal(again.user.locale, 'en-us');
  });

  it('legt neue Konten ohne Passwort an und verlangt eine bestätigte Adresse', async () => {
    const fresh = await service.signInWithIdp({ ...ada, subject: 'sub-bob', email: 'bob@example.org', sid: 'sid-2' }, req);
    assert.equal(fresh.created, true);
    assert.equal(fresh.user.passwordHash, null);
    await assert.rejects(service.changePassword(fresh.user.id, 'x', password, req), { code: 'auth.sso_only' });
    await assert.rejects(service.login('bob@example.org', '', req), { code: 'auth.login_credentials_required' });
    await assert.rejects(service.login('bob@example.org', password, req), { code: 'auth.invalid_credentials' });
    await assert.rejects(service.signInWithIdp({ ...ada, subject: 'sub-eve', email: 'eve@example.org', emailVerified: false }, req), {
      code: 'auth.sso_email_not_verified',
    });
    // Unbestätigt übernimmt kein vorhandenes Konto.
    await assert.rejects(service.signInWithIdp({ ...ada, subject: 'sub-mallory', email: 'bob@example.org', emailVerified: false }, req), {
      code: 'auth.sso_email_not_verified',
    });
    await assert.rejects(service.signInWithIdp({ ...ada, subject: 'sub-other', email: 'bob@example.org' }, req), { code: 'auth.sso_account_taken' });
  });

  it('Back-Channel-Logout widerruft die Sitzungen des sid bzw. des sub', async () => {
    const s1 = await service.signInWithIdp({ ...ada, sid: 'sid-x' }, req);
    const s2 = await service.signInWithIdp({ ...ada, sid: 'sid-y' }, req);
    assert.equal(await service.logoutFromIdp({ sid: 'sid-x' }), 1);
    assert.equal(await service.userForSession(s1.session.token), null);
    assert.notEqual(await service.userForSession(s2.session.token), null);
    assert.ok((await service.logoutFromIdp({ subject: 'sub-ada' })) >= 1);
    assert.equal(await service.userForSession(s2.session.token), null);
  });
});

describe('Benutzerliste des Adminbereichs über postgres', { skip: databaseUrl ? false : 'DATABASE_URL is not set' }, () => {
  const schema = `auth_admin_users_${randomBytes(4).toString('hex')}`;
  let pool: pg.Pool;
  let app: FastifyInstance;
  let adminToken = '';
  let userToken = '';
  let userId = '';
  const noMail = async () => {};
  const req = { ip: '127.0.0.1', userAgent: null, origin: 'http://localhost' };
  const person = { emailVerified: true, lastName: 'L', sid: null };

  before(async () => {
    const admin = new pg.Pool({ connectionString: databaseUrl });
    await admin.query(`CREATE SCHEMA ${schema}`);
    await admin.end();
    pool = new pg.Pool({ connectionString: databaseUrl, options: `-c search_path=${schema}` });
    await pool.query(AUTH_SCHEMA_SQL);
    const service = new AuthService({
      store: createPgAuthStore(pool, { softDelete: true }),
      mailer: { sendVerification: noMail, sendPasswordReset: noMail, sendMfaLoginCode: noMail, sendMfaSetupCode: noMail },
      secretBox: createSecretBox({ key: 'test-key', context: 'test-mfa' }),
      totpIssuer: 'Test',
    });
    const a = await service.signInWithIdp({ ...person, subject: 'sub-a', email: 'a@example.org', firstName: 'Anna', isAdmin: true, roles: ['admin', 'user'] }, req);
    const b = await service.signInWithIdp({ ...person, subject: 'sub-b', email: 'b@example.org', firstName: 'Bert', isAdmin: false, roles: ['user'] }, req);
    await service.register({ email: 'lokal@example.org', password: `Lokal-${randomBytes(9).toString('base64url')}`, firstName: 'Lo', lastName: 'K' }, req);
    await pool.query(`DELETE FROM user_sessions WHERE user_id IN (SELECT id FROM users WHERE email = 'lokal@example.org')`);
    adminToken = a.session.token;
    userToken = b.session.token;
    userId = String(b.user.id);
    app = Fastify({ logger: false });
    const auth = registerFastifyAuth(app, { service, cookieName: 'sid', prefix: '/v1' });
    registerFastifyAdminUsers(app, {
      auth,
      db: pool,
      prefix: '/v1/admin/',
      manageUrl: zitadelConsoleUrl('https://account.example.org/'),
      extend: async (ids) => new Map(ids.map((id) => [id, { lamp_count: Number(id) * 10, id: 'überschrieben' }])),
      allowDelete: true,
    });
    await app.ready();
  });
  after(async () => {
    await app.close();
    await pool.query(`DROP SCHEMA ${schema} CASCADE`);
    await pool.end();
  });

  it('listet Konten mit Rollen, letzter Anmeldung und eigenen Spalten, nur für Admins', async () => {
    assert.equal((await app.inject({ method: 'GET', url: '/v1/admin/users' })).statusCode, 401);
    assert.equal((await app.inject({ method: 'GET', url: '/v1/admin/users', headers: { cookie: `sid=${userToken}` } })).statusCode, 403);
    const res = await app.inject({ method: 'GET', url: '/v1/admin/users', headers: { cookie: `sid=${adminToken}` } });
    assert.equal(res.statusCode, 200);
    const body = res.json() as AdminUsersResponse;
    assert.equal(body.manage_url, 'https://account.example.org/ui/console');
    assert.equal(body.users.length, 3);
    const anna = body.users.find((u) => u.email === 'a@example.org')!;
    assert.deepEqual(anna.roles, ['admin', 'user']);
    assert.equal(anna.is_admin, true);
    assert.equal(anna.sso, true);
    assert.notEqual(anna.last_login_at, null);
    assert.equal(anna.lamp_count, Number(anna.id) * 10);
    assert.notEqual(anna.id, 'überschrieben');
    const lokal = body.users.find((u) => u.email === 'lokal@example.org')!;
    assert.deepEqual(lokal.roles, []);
    assert.equal(lokal.sso, false);
    assert.equal(lokal.last_login_at, null);
    // Ohne Sitzung ans Ende.
    assert.equal(body.users.at(-1)!.email, 'lokal@example.org');
  });

  it('löscht fremde Konten, nicht das eigene; Gelöschte fehlen in der Liste', async () => {
    const cookie = `sid=${adminToken}`;
    const list = (await app.inject({ method: 'GET', url: '/v1/admin/users', headers: { cookie } })).json<AdminUsersResponse>();
    const annaId = list.users.find((u) => u.email === 'a@example.org')!.id;
    const self = await app.inject({ method: 'DELETE', url: `/v1/admin/users/${annaId}`, headers: { cookie } });
    assert.equal(self.statusCode, 400);
    assert.equal(self.json().code, 'auth.admin_delete_self');
    assert.equal((await app.inject({ method: 'DELETE', url: '/v1/admin/users/999999', headers: { cookie } })).json().code, 'auth.user_not_found');
    assert.equal((await app.inject({ method: 'DELETE', url: `/v1/admin/users/${userId}`, headers: { cookie: `sid=${userToken}` } })).statusCode, 403);
    assert.equal((await app.inject({ method: 'DELETE', url: `/v1/admin/users/${userId}`, headers: { cookie } })).statusCode, 204);
    const after = (await app.inject({ method: 'GET', url: '/v1/admin/users', headers: { cookie } })).json<AdminUsersResponse>();
    assert.deepEqual(after.users.map((u) => u.email).sort(), ['a@example.org', 'lokal@example.org']);
  });
});
