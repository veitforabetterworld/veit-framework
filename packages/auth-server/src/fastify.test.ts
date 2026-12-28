import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import Fastify, { type FastifyInstance } from 'fastify';
import pg from 'pg';
import { AuthError } from './errors.js';
import { getAuthUser, registerFastifyAdminUsers, registerFastifyAuth, zitadelConsoleUrl, type AdminUsersResponse } from './fastify.js';
import { AUTH_SCHEMA_SQL, createPgAuthStore } from './pg.js';
import { AuthService } from './service.js';
import type { AuthUserRecord } from './types.js';

const databaseUrl = process.env.DATABASE_URL;
const NATIVE_TOKEN = 'native-app-token-0123456789';

const ada: AuthUserRecord = {
  id: '1',
  email: 'ada@example.org',
  firstName: 'Ada',
  lastName: 'L',
  passwordHash: null,
  isAdmin: false,
  idpSubject: 'sub-ada',
  pictureUrl: null,
  locale: 'de',
  idpRoles: ['user'],
  createdAt: new Date('2026-01-01T00:00:00Z'),
};

/** Nur die Teile des AuthService, die diese Tests brauchen. */
function fakeService(): AuthService {
  return {
    sessionLifetimeSec: 3600,
    async userForSession(token: string | null) {
      return token === 'gut' || token === NATIVE_TOKEN ? ada : null;
    },
    async signInLocally(email: string) {
      if (email !== ada.email) throw new AuthError('auth.invalid_credentials', 401);
      return { user: ada, session: { token: 'gut', expiresAt: new Date(Date.now() + 3600_000) } };
    },
    async logout() {},
    async listSessions() {
      throw new Error('db kaputt');
    },
  } as unknown as AuthService;
}

describe('registerFastifyAuth ohne Datenbank', () => {
  let app: FastifyInstance;

  before(async () => {
    app = Fastify({ logger: false });
    const auth = registerFastifyAuth(app, { service: fakeService(), cookieName: 'sid', prefix: '/v1/', localLogin: true, extendUser: () => ({ is_admin: true }) });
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
    const boom = await app.inject({ url: '/v1/me/sessions', headers: { cookie: 'sid=gut' } });
    assert.equal(boom.statusCode, 500);
    assert.deepEqual(boom.json(), { error: 'internal', code: 'internal' });
  });

  it('lässt ohne localLogin keine Anmeldung mit Passwort zu', async () => {
    const sso = Fastify({ logger: false });
    registerFastifyAuth(sso, { service: fakeService(), cookieName: 'sid' });
    const res = await sso.inject({ method: 'POST', url: '/auth/login', payload: { email: 'ada@example.org', password: 'x' } });
    assert.equal(res.statusCode, 403);
    assert.equal(res.json().code, 'auth.sso_only');
    await sso.close();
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

describe('Anmeldung und Sitzungen über postgres', { skip: databaseUrl ? false : 'DATABASE_URL is not set' }, () => {
  const schema = `auth_fastify_test_${randomBytes(4).toString('hex')}`;
  let pool: pg.Pool;
  let app: FastifyInstance;
  let service: AuthService;
  const deleted: string[] = [];
  const req = { ip: '127.0.0.1', userAgent: null };
  const identity = { subject: 'sub-1', email: 'Ada@Example.org', emailVerified: true, firstName: 'Ada', lastName: 'L', locale: 'de_CH', isAdmin: true, sid: 'sid-1' };
  const status = (error: unknown) => (error as AuthError).code;

  before(async () => {
    const admin = new pg.Pool({ connectionString: databaseUrl });
    await admin.query(`CREATE SCHEMA ${schema}`);
    await admin.end();
    pool = new pg.Pool({ connectionString: databaseUrl, options: `-c search_path=${schema}` });
    await pool.query(AUTH_SCHEMA_SQL);
    await pool.query(AUTH_SCHEMA_SQL);
    service = new AuthService({ store: createPgAuthStore(pool, { softDelete: true }), beforeDeleteUser: async (id) => void deleted.push(String(id)) });
    app = Fastify({ logger: false });
    registerFastifyAuth(app, { service, cookieName: 'sid', localLogin: true, rateLimit: false });
    await app.ready();
  });
  after(async () => {
    await app.close();
    await pool.query(`DROP SCHEMA ${schema} CASCADE`);
    await pool.end();
  });

  const me = (token: string) => app.inject({ url: '/me', headers: { cookie: `sid=${token}` } });

  it('folgt dem zentralen Konto und meldet mit ihm ab', async () => {
    const first = await service.signInWithIdp(identity, req);
    assert.equal(first.created, true);
    assert.equal(first.user.email, 'ada@example.org');
    assert.equal(first.user.locale, 'de-ch');
    const second = await service.signInWithIdp({ ...identity, email: 'neu@example.org', lastName: 'Lovelace', locale: null, isAdmin: false, sid: 'sid-2' }, req);
    assert.equal(second.created, false);
    assert.equal(second.user.id, first.user.id);
    assert.deepEqual([second.user.email, second.user.lastName, second.user.locale, second.user.isAdmin], ['neu@example.org', 'Lovelace', 'de-ch', false]);
    assert.equal(await service.logoutFromIdp({ sid: 'sid-1' }), 1);
    assert.equal((await me(first.session.token)).statusCode, 401);
    assert.equal((await me(second.session.token)).statusCode, 200);
    assert.equal(await service.logoutFromIdp({ subject: 'sub-1' }), 1);
    assert.equal((await me(second.session.token)).statusCode, 401);
  });

  it('verknüpft nur bestätigte Adressen und nie ein fremdes Konto', async () => {
    const id = await service.saveLocalAccount({ email: 'bob@example.org', password: 'lang-genug-1', firstName: 'Bob', lastName: 'B' });
    const bob = { ...identity, subject: 'sub-bob', email: 'bob@example.org' };
    await assert.rejects(service.signInWithIdp({ ...bob, emailVerified: false }, req), (e) => status(e) === 'auth.sso_email_not_verified');
    assert.equal((await service.signInWithIdp(bob, req)).user.id, id);
    await assert.rejects(service.signInWithIdp({ ...bob, subject: 'sub-dieb' }, req), (e) => status(e) === 'auth.sso_account_taken');
    await assert.rejects(service.signInWithIdp({ ...bob, email: 'kaputt' }, req), (e) => status(e) === 'auth.sso_identity_invalid');
  });

  it('meldet lokale Konten mit Passwort an, andere nicht', async () => {
    const login = (email: string, password: string) => app.inject({ method: 'POST', url: '/auth/login', payload: { email, password } });
    await service.saveLocalAccount({ email: 'Cleo@example.org', password: 'erstes-Passwort', firstName: 'Cleo', lastName: '', isAdmin: true });
    const ok = await login(' cleo@example.org', 'erstes-Passwort');
    assert.equal(ok.statusCode, 200);
    assert.equal(ok.json().user.is_admin, true);
    const token = ok.cookies[0].value;
    await service.saveLocalAccount({ email: 'cleo@example.org', password: 'zweites-Passwort', firstName: 'Cleo', lastName: '' });
    assert.equal((await me(token)).statusCode, 401);
    assert.equal((await login('cleo@example.org', 'erstes-Passwort')).json().code, 'auth.invalid_credentials');
    assert.equal((await login('cleo@example.org', 'zweites-Passwort')).json().user.is_admin, true);
    assert.equal((await login('neu@example.org', '')).statusCode, 401);
    assert.equal((await login('niemand@example.org', 'x')).statusCode, 401);
    await assert.rejects(service.saveLocalAccount({ email: 'd@example.org', password: 'kurz', firstName: 'D', lastName: '' }));
  });

  it('räumt abgelaufene Sitzungen bei der nächsten Anmeldung weg', async () => {
    const { user } = await service.signInWithIdp({ ...identity, subject: 'sub-alt', email: 'alt@example.org' }, req);
    await pool.query(`UPDATE user_sessions SET expires_at = NOW() - INTERVAL '2 days' WHERE user_id = $1`, [user.id]);
    await service.signInWithIdp({ ...identity, subject: 'sub-alt', email: 'alt@example.org' }, req);
    const { rows } = await pool.query(`SELECT count(*)::int AS n FROM user_sessions WHERE user_id = $1`, [user.id]);
    assert.equal(rows[0].n, 1);
  });

  it('löscht mit dem zentralen Konto', async () => {
    const { user, session } = await service.signInWithIdp({ ...identity, subject: 'sub-weg', email: 'weg@example.org' }, req);
    assert.equal(await service.deleteAccountFromIdp('sub-weg'), true);
    assert.deepEqual(deleted, [String(user.id)]);
    assert.equal((await me(session.token)).statusCode, 401);
    assert.equal(await service.deleteAccountFromIdp('sub-weg'), false);
    // Weich gelöscht: Die Zeile bleibt ohne persönliche Angaben, die Adresse ist wieder frei.
    const { rows } = await pool.query(`SELECT email, first_name, idp_subject, deleted_at FROM users WHERE id = $1`, [user.id]);
    assert.deepEqual({ ...rows[0], deleted_at: null }, { email: `deleted-${user.id}@invalid`, first_name: '', idp_subject: null, deleted_at: null });
    assert.notEqual(rows[0].deleted_at, null);
    assert.notEqual((await service.signInWithIdp({ ...identity, subject: 'sub-weg', email: 'weg@example.org' }, req)).user.id, user.id);
  });
});

describe('Admin-Rolle und Login-Limit ohne Datenbank', () => {
  const users: Record<string, AuthUserRecord> = {
    admin: { ...ada, id: '2', isAdmin: true },
    ok: { ...ada, id: '4' },
  };
  let app: FastifyInstance;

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
      localLogin: true,
      rateLimit: { max: 3, windowMs: 60_000 },
    });
    app.get('/admin', { preHandler: auth.requireAdmin }, async () => ({ ok: true }));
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

describe('Benutzerliste des Adminbereichs über postgres', { skip: databaseUrl ? false : 'DATABASE_URL is not set' }, () => {
  const schema = `auth_admin_users_${randomBytes(4).toString('hex')}`;
  let pool: pg.Pool;
  let app: FastifyInstance;
  let adminToken = '';
  let userToken = '';
  let userId = '';
  const req = { ip: '127.0.0.1', userAgent: null };
  const person = { emailVerified: true, lastName: 'L', sid: null };

  before(async () => {
    const admin = new pg.Pool({ connectionString: databaseUrl });
    await admin.query(`CREATE SCHEMA ${schema}`);
    await admin.end();
    pool = new pg.Pool({ connectionString: databaseUrl, options: `-c search_path=${schema}` });
    await pool.query(AUTH_SCHEMA_SQL);
    const service = new AuthService({
      store: createPgAuthStore(pool, { softDelete: true }),
    });
    const a = await service.signInWithIdp({ ...person, subject: 'sub-a', email: 'a@example.org', firstName: 'Anna', isAdmin: true, roles: ['admin', 'user'] }, req);
    const b = await service.signInWithIdp({ ...person, subject: 'sub-b', email: 'b@example.org', firstName: 'Bert', isAdmin: false, roles: ['user'] }, req);
    await service.saveLocalAccount({ email: 'lokal@example.org', password: 'lokales-Passwort', firstName: 'Lo', lastName: 'K' });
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
