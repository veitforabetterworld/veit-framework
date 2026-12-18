import { createHmac } from 'node:crypto';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import Fastify, { type FastifyInstance } from 'fastify';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import type { AuthService } from '@veit/auth-server';
import { getAuthUser, registerFastifyAuth } from '@veit/auth-server/fastify';
import { oidcOptionsFromEnv, registerFastifyOidc, rolesByOrg, rolesOf, safeNext, type OidcLoginRoles } from './index.js';

const CLIENT = 'client-1';
const SECRET = 'secret-1';
const REDIRECT = 'http://app.test/v1/auth/callback';
const NATIVE_CLIENT = 'native-android';

/** A minimal identity provider: discovery, authorize (signs everyone in), token with PKCE check, JWKS, logout. */
async function fakeIdp() {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
  const codes = new Map<string, { nonce: string; challenge: string }>();
  const idp = Fastify({ logger: false });
  idp.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string' }, (_r, body, done) =>
    done(null, Object.fromEntries(new URLSearchParams(String(body)))),
  );
  let issuer = '';
  const profile = { roles: { admin: { o1: 'plenivo' } } as Record<string, unknown>, emailVerified: true };
  idp.get('/.well-known/openid-configuration', async () => ({
    issuer,
    authorization_endpoint: `${issuer}/authorize`,
    token_endpoint: `${issuer}/token`,
    jwks_uri: `${issuer}/jwks`,
    end_session_endpoint: `${issuer}/end_session`,
    response_types_supported: ['code'],
    subject_types_supported: ['public'],
    id_token_signing_alg_values_supported: ['RS256'],
    code_challenge_methods_supported: ['S256'],
  }));
  idp.get('/jwks', async () => ({ keys: [jwk] }));
  idp.get('/authorize', async (req, reply) => {
    const q = req.query as Record<string, string>;
    const code = randomUUID();
    codes.set(code, { nonce: q.nonce, challenge: q.code_challenge });
    return reply.redirect(`${q.redirect_uri}?code=${code}&state=${encodeURIComponent(q.state)}`);
  });
  idp.post('/token', async (req, reply) => {
    const b = req.body as Record<string, string>;
    const entry = codes.get(b.code);
    const verifierOk = entry && createHash('sha256').update(b.code_verifier).digest('base64url') === entry.challenge;
    if (!entry || !verifierOk) return reply.status(400).send({ error: 'invalid_grant' });
    codes.delete(b.code);
    const idToken = await new SignJWT({
      nonce: entry.nonce,
      email: 'Ada@Example.org',
      email_verified: profile.emailVerified,
      given_name: 'Ada',
      family_name: 'Lovelace',
      picture: 'https://account.test/assets/ada.png',
      locale: 'de-CH',
      sid: 'sid-1',
      'urn:zitadel:iam:org:project:roles': profile.roles,
    })
      .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
      .setIssuer(issuer)
      .setAudience(CLIENT)
      .setSubject('sub-ada')
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(privateKey);
    return { access_token: 'at', token_type: 'Bearer', expires_in: 300, id_token: idToken };
  });
  const url = await idp.listen({ port: 0, host: '127.0.0.1' });
  issuer = url;
  const logoutToken = (claims: Record<string, unknown>, key = privateKey) =>
    new SignJWT({ events: { 'http://schemas.openid.net/event/backchannel-logout': {} }, ...claims })
      .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
      .setIssuer(issuer)
      .setAudience(CLIENT)
      .setIssuedAt()
      .setJti(randomUUID())
      .sign(key);
  /** An ID token like the one a native app gets with its own client (PKCE in the system browser). */
  const nativeIdToken = (claims: Record<string, unknown>, opts: { audience?: string | string[]; key?: CryptoKey; iat?: number } = {}) =>
    new SignJWT({ email: 'ada@example.org', email_verified: true, 'urn:zitadel:iam:org:project:roles': profile.roles, ...claims })
      .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
      .setIssuer(issuer)
      .setAudience(opts.audience ?? NATIVE_CLIENT)
      .setSubject('sub-ada')
      .setIssuedAt(opts.iat)
      .setExpirationTime('1h')
      .sign(opts.key ?? privateKey);
  return { idp, issuer: url, profile, logoutToken, nativeIdToken };
}

describe('registerFastifyOidc', () => {
  let idp: Awaited<ReturnType<typeof fakeIdp>>;
  let app: FastifyInstance;
  const signedIn: Array<Record<string, unknown>> = [];
  const idpLogouts: Array<Record<string, unknown>> = [];
  const hooks: string[] = [];
  const logins: OidcLoginRoles[] = [];
  const deleted: string[] = [];

  before(async () => {
    idp = await fakeIdp();
    const service = {
      sessionLifetimeSec: 3600,
      async userForSession(token: string | null) {
        return token === 'tok-1' ? { id: '7', email: 'ada@example.org' } : null;
      },
      async signInWithIdp(identity: Record<string, unknown>) {
        signedIn.push(identity);
        return { user: { id: '7', email: identity.email }, session: { token: 'tok-1', expiresAt: new Date(Date.now() + 3600_000) }, created: false };
      },
      async logoutFromIdp(input: Record<string, unknown>) {
        idpLogouts.push(input);
        return 1;
      },
      async logout() {},
      async deleteAccountFromIdp(sub: string) {
        deleted.push(sub);
        return true;
      },
    } as unknown as AuthService;
    app = Fastify({ logger: false });
    const auth = registerFastifyAuth(app, { service, cookieName: 'sid', prefix: '/v1', localLogin: false });
    registerFastifyOidc(app, {
      auth,
      prefix: '/v1',
      issuer: idp.issuer,
      clientId: CLIENT,
      clientSecret: SECRET,
      redirectUri: REDIRECT,
      postLogoutRedirectUri: 'http://app.test/',
      deniedPath: '/anmelden',
      allowInsecureIssuer: true,
      accountWebhookKey: 'konto-key',
      nativeClientIds: [NATIVE_CLIENT],
      onLogin: (user, _claims, _req, login) => {
        hooks.push(String(user.id));
        logins.push(login);
      },
    });
    await app.ready();
  });
  after(async () => {
    await app.close();
    await idp.idp.close();
  });

  /** Login at the app, the trip over the identity provider, back to the callback. */
  async function roundTrip(next = '/konto', tamper?: (callback: URL) => void) {
    const start = await app.inject({ url: `/v1/auth/login?next=${encodeURIComponent(next)}` });
    assert.equal(start.statusCode, 302);
    const pending = String(start.headers['set-cookie']).split(';')[0];
    const authorize = new URL(String(start.headers.location));
    const atIdp = await fetch(authorize, { redirect: 'manual' });
    const callback = new URL(String(atIdp.headers.get('location')));
    tamper?.(callback);
    return app.inject({ url: `${callback.pathname}${callback.search}`, headers: { cookie: pending } });
  }

  it('meldet über den IdP an, setzt das eigene Cookie und geht zurück nach next', async () => {
    const start = await app.inject({ url: '/v1/auth/login?next=/konto' });
    const authorize = new URL(String(start.headers.location));
    assert.equal(authorize.origin, idp.issuer);
    assert.equal(authorize.searchParams.get('code_challenge_method'), 'S256');
    assert.match(authorize.searchParams.get('scope') ?? '', /urn:zitadel:iam:org:project:roles/);
    assert.match(String(start.headers['set-cookie']), /HttpOnly; SameSite=Lax/);

    const back = await roundTrip('/konto');
    assert.equal(back.statusCode, 302);
    assert.equal(back.headers.location, '/konto');
    assert.match(String(back.headers['set-cookie']), /sid=tok-1/);
    const identity = signedIn.at(-1)!;
    assert.deepEqual(
      { ...identity },
      { subject: 'sub-ada', email: 'Ada@Example.org', emailVerified: true, firstName: 'Ada', lastName: 'Lovelace', pictureUrl: 'https://account.test/assets/ada.png', locale: 'de-CH', isAdmin: true, roles: ['admin'], sid: 'sid-1' },
    );
    assert.deepEqual(hooks, ['7']);
    assert.deepEqual(logins.at(-1), { roles: ['admin'], rolesByOrg: { o1: ['admin'] } });
  });

  it('lehnt fremde Ziele, falschen State und fehlende Rollen ab', async () => {
    assert.equal((await roundTrip('https://evil.example/x')).headers.location, '/');
    const wrongState = await roundTrip('/konto', (cb) => cb.searchParams.set('state', 'falsch'));
    assert.equal(wrongState.headers.location, '/anmelden?sso_error=callback_invalid');
    const noCookie = await app.inject({ url: '/v1/auth/callback?code=x&state=y' });
    assert.equal(noCookie.headers.location, '/anmelden?sso_error=state_missing');
    const refused = await app.inject({ url: '/v1/auth/callback?error=login_required&state=y' });
    assert.equal(refused.headers.location, '/anmelden?sso_error=login_required');
  });

  it('derselbe Callback ein zweites Mal (Android-App): mit Sitzung weiter statt „abgelaufen“', async () => {
    const start = await app.inject({ url: '/v1/auth/login?next=/konto' });
    const pending = String(start.headers['set-cookie']).split(';')[0];
    const atIdp = await fetch(new URL(String(start.headers.location)), { redirect: 'manual' });
    const callback = new URL(String(atIdp.headers.get('location')));
    const url = `${callback.pathname}${callback.search}`;
    const first = await app.inject({ url, headers: { cookie: pending } });
    assert.equal(first.headers.location, '/konto');
    const sid = String(first.headers['set-cookie']).match(/sid=[^;]+/)![0];

    // State-Cookie schon gelöscht, Sitzung da: zur Startseite.
    const again = await app.inject({ url, headers: { cookie: sid } });
    assert.equal(again.statusCode, 302);
    assert.equal(again.headers.location, '/');
    // State-Cookie noch da (gleichzeitig abgeschickt), Code schon eingelöst, Sitzung da: nach next.
    const replay = await app.inject({ url, headers: { cookie: `${pending}; ${sid}` } });
    assert.equal(replay.headers.location, '/konto');
    // Ohne Sitzung bleibt es bei der Fehlerseite.
    assert.equal((await app.inject({ url })).headers.location, '/anmelden?sso_error=state_missing');
    assert.equal((await app.inject({ url, headers: { cookie: pending } })).headers.location, '/anmelden?sso_error=callback_invalid');
  });

  it('stille Prüfung (prompt=none): ohne Anmeldung am IdP zurück nach next, ohne Fehlerseite', async () => {
    const start = await app.inject({ url: '/v1/auth/login?prompt=none&next=/preise' });
    assert.equal(new URL(String(start.headers.location)).searchParams.get('prompt'), 'none');
    const pending = String(start.headers['set-cookie']).split(';')[0];
    const state = new URL(String(start.headers.location)).searchParams.get('state')!;
    const refused = await app.inject({ url: `/v1/auth/callback?error=login_required&state=${state}`, headers: { cookie: pending } });
    assert.equal(refused.statusCode, 302);
    assert.equal(refused.headers.location, '/preise');
    assert.doesNotMatch(String(refused.headers['set-cookie']), /sid=tok-1/);
  });

  it('Back-Channel-Logout beendet die Sitzungen des sid, nur mit gültigem Token', async () => {
    const ok = await app.inject({
      method: 'POST',
      url: '/v1/auth/backchannel-logout',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      payload: new URLSearchParams({ logout_token: await idp.logoutToken({ sid: 'sid-1', sub: 'sub-ada' }) }).toString(),
    });
    assert.equal(ok.statusCode, 200);
    assert.deepEqual(idpLogouts.at(-1), { sid: 'sid-1', subject: null });

    const { privateKey: other } = await generateKeyPair('RS256');
    for (const token of [await idp.logoutToken({ sid: 'sid-1' }, other), await idp.logoutToken({ sid: 'sid-1', nonce: 'n' }), 'kaputt']) {
      const bad = await app.inject({
        method: 'POST',
        url: '/v1/auth/backchannel-logout',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        payload: `logout_token=${token}`,
      });
      assert.equal(bad.statusCode, 400);
    }
    assert.equal(idpLogouts.length, 1);
  });

  it('Konto gelöscht: nur mit gültiger Signatur, unbekannte Ereignisse werden quittiert', async () => {
    const send = (body: string, signature?: string) =>
      app.inject({
        method: 'POST',
        url: '/v1/auth/account-webhook',
        headers: { 'content-type': 'application/json', ...(signature ? { 'x-veit-signature': signature } : {}) },
        payload: body,
      });
    const sign = (body: string, key = 'konto-key') => `sha256=${createHmac('sha256', key).update(body).digest('hex')}`;
    const body = JSON.stringify({ event: 'user.deleted', sub: 'sub-ada', at: '2026-12-16T12:00:00Z' });
    assert.equal((await send(body)).statusCode, 401);
    assert.equal((await send(body, sign(body, 'falsch'))).statusCode, 401);
    assert.equal(deleted.length, 0);
    assert.equal((await send(body, sign(body))).statusCode, 204);
    assert.deepEqual(deleted, ['sub-ada']);
    const other = JSON.stringify({ event: 'user.renamed', sub: 'sub-ada' });
    assert.equal((await send(other, sign(other))).statusCode, 204);
    const noSub = JSON.stringify({ event: 'user.deleted' });
    assert.equal((await send(noSub, sign(noSub))).statusCode, 400);
    assert.deepEqual(deleted, ['sub-ada']);
  });

  it('Logout beendet die lokale Sitzung und leitet zum IdP', async () => {
    const res = await app.inject({ url: '/v1/auth/logout', headers: { cookie: 'sid=tok-1' } });
    assert.equal(res.statusCode, 302);
    const to = new URL(String(res.headers.location));
    assert.equal(`${to.origin}${to.pathname}`, `${idp.issuer}/end_session`);
    assert.equal(to.searchParams.get('client_id'), CLIENT);
    assert.equal(to.searchParams.get('post_logout_redirect_uri'), 'http://app.test/');
    assert.match(String(res.headers['set-cookie']), /^sid=; .*Max-Age=0/);
  });

  it('lokale Kontowege sind im SSO-Betrieb zu, Sitzung und Abmelden bleiben', async () => {
    for (const [method, url] of [['POST', '/v1/auth/login'], ['POST', '/v1/auth/register'], ['POST', '/v1/me/password'], ['PATCH', '/v1/me']] as const) {
      const res = await app.inject({ method, url, headers: { cookie: 'sid=tok-1' }, payload: {} });
      assert.equal(res.statusCode, 403, url);
      assert.equal(res.json().code, 'auth.sso_only');
    }
    assert.equal((await app.inject({ url: '/v1/auth/session' })).statusCode, 200);
    assert.equal((await app.inject({ method: 'POST', url: '/v1/auth/logout' })).statusCode, 200);
  });

  it('nur mit Rolle, wenn requiredRoles gesetzt sind', async () => {
    const strict = Fastify({ logger: false });
    const auth = registerFastifyAuth(strict, { service: { sessionLifetimeSec: 1, userForSession: async () => null } as unknown as AuthService, cookieName: 'sid' });
    registerFastifyOidc(strict, {
      auth, issuer: idp.issuer, clientId: CLIENT, clientSecret: SECRET, redirectUri: 'http://app.test/auth/callback',
      postLogoutRedirectUri: 'http://app.test/', requiredRoles: ['user'], allowInsecureIssuer: true,
    });
    const start = await strict.inject({ url: '/auth/login' });
    const atIdp = await fetch(String(start.headers.location), { redirect: 'manual' });
    const cb = new URL(String(atIdp.headers.get('location')));
    const res = await strict.inject({ url: `${cb.pathname}${cb.search}`, headers: { cookie: String(start.headers['set-cookie']).split(';')[0] } });
    assert.equal(res.headers.location, '/?sso_error=no_access');
    await strict.close();
  });
});

describe('native Apps', () => {
  let idp: Awaited<ReturnType<typeof fakeIdp>>;
  let app: FastifyInstance;
  let plain: FastifyInstance;
  const signedIn: Array<Record<string, unknown>> = [];

  before(async () => {
    idp = await fakeIdp();
    const service = {
      sessionLifetimeSec: 3600,
      async userForSession(token: string | null) {
        return token === 'native-session-token-1' ? { id: '7', email: 'ada@example.org' } : null;
      },
      async signInWithIdp(identity: Record<string, unknown>) {
        signedIn.push(identity);
        return { user: { id: '7', email: identity.email }, session: { token: 'native-session-token-1', expiresAt: new Date('2030-01-01T00:00:00Z') }, created: false };
      },
      async logout() {},
    } as unknown as AuthService;
    const make = (nativeClientIds?: string[]) => {
      const fastify = Fastify({ logger: false });
      const auth = registerFastifyAuth(fastify, { service, cookieName: 'sid', prefix: '/v1', localLogin: false });
      registerFastifyOidc(fastify, {
        auth,
        prefix: '/v1',
        issuer: idp.issuer,
        clientId: CLIENT,
        clientSecret: SECRET,
        redirectUri: REDIRECT,
        postLogoutRedirectUri: 'http://app.test/',
        allowInsecureIssuer: true,
        requiredRoles: ['admin', 'member'],
        nativeClientIds,
      });
      fastify.get('/v1/wer', { preHandler: auth.requireUser }, async (req) => ({ id: String(getAuthUser(req)?.id) }));
      return fastify;
    };
    app = make([NATIVE_CLIENT]);
    plain = make();
    await Promise.all([app.ready(), plain.ready()]);
  });
  after(async () => {
    await Promise.all([app.close(), plain.close()]);
    await idp.idp.close();
  });

  const trade = (payload: Record<string, unknown>) => app.inject({ method: 'POST', url: '/v1/auth/native/session', payload });

  it('tauscht ein frisches ID-Token der App gegen eine Sitzung, die als Bearer gilt', async () => {
    const res = await trade({ id_token: await idp.nativeIdToken({ nonce: 'n-1' }), nonce: 'n-1' });
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers['cache-control'], 'no-store');
    assert.equal(res.headers['set-cookie'], undefined);
    assert.deepEqual(res.json(), { token: 'native-session-token-1', expires_at: '2030-01-01T00:00:00.000Z', user: { id: '7', email: 'ada@example.org' } });
    assert.deepEqual(signedIn.at(-1)?.roles, ['admin']);
    const me = await app.inject({ url: '/v1/wer', headers: { authorization: 'Bearer native-session-token-1' } });
    assert.deepEqual(me.json(), { id: '7' });
    assert.equal((await app.inject({ url: '/v1/wer' })).statusCode, 401);
  });

  it('lehnt fremde Clients, falsche Nonce, alte oder fremd signierte Tokens und fehlende Rollen ab', async () => {
    const { privateKey: other } = await generateKeyPair('RS256');
    const count = signedIn.length;
    const cases = [
      { id_token: await idp.nativeIdToken({ nonce: 'n' }, { audience: CLIENT }), nonce: 'n' },
      { id_token: await idp.nativeIdToken({ nonce: 'n', azp: 'other-app' }, { audience: [NATIVE_CLIENT, 'project'] }), nonce: 'n' },
      { id_token: await idp.nativeIdToken({ nonce: 'n' }), nonce: 'm' },
      { id_token: await idp.nativeIdToken({ nonce: 'n' }, { iat: Math.floor(Date.now() / 1000) - 3600 }), nonce: 'n' },
      { id_token: await idp.nativeIdToken({ nonce: 'n' }, { key: other }), nonce: 'n' },
      { id_token: await idp.nativeIdToken({ nonce: 'n', 'urn:zitadel:iam:org:project:roles': {} }), nonce: 'n' },
    ];
    for (const payload of cases) assert.equal((await trade(payload)).statusCode, 401);
    assert.equal((await trade({ id_token: 'x' })).statusCode, 400);
    assert.equal(signedIn.length, count, 'abgelehnte Tokens melden niemanden an');
  });

  it('ohne nativeClientIds gibt es die Route nicht', async () => {
    const res = await plain.inject({ method: 'POST', url: '/v1/auth/native/session', payload: { id_token: 'x', nonce: 'n' } });
    assert.equal(res.statusCode, 404);
  });
});

describe('Hilfen', () => {
  it('safeNext lässt nur eigene Pfade durch', () => {
    assert.equal(safeNext('/a?b=1'), '/a?b=1');
    for (const bad of ['//evil', 'https://evil', '/\\evil', '', undefined, 3]) assert.equal(safeNext(bad), '/');
  });
  it('rolesOf liest den Rollen-Claim von ZITADEL', () => {
    assert.deepEqual(rolesOf({ 'urn:zitadel:iam:org:project:roles': { admin: {}, user: {} } }), ['admin', 'user']);
    assert.deepEqual(rolesOf({}), []);
  });
  it('rolesByOrg behält die Organisation', () => {
    const claims = {
      'urn:zitadel:iam:org:project:roles': { member: { g1: 'a.test', g2: 'b.test' }, admin: { g1: 'a.test' } },
      'urn:zitadel:iam:org:project:42:roles': { member: { g3: 'c.test' } },
    };
    assert.deepEqual(rolesByOrg(claims), { g1: ['admin', 'member'], g2: ['member'] });
    assert.deepEqual(rolesByOrg(claims, 'urn:zitadel:iam:org:project:42:roles'), { g3: ['member'] });
    assert.deepEqual(rolesOf(claims), ['member', 'admin'], 'rolesOf bleibt unverändert');
    assert.deepEqual(rolesByOrg({}), {});
    assert.deepEqual(rolesByOrg({ 'urn:zitadel:iam:org:project:roles': { admin: {}, user: null, x: ['o'] } }), {});
    const odd = rolesByOrg(JSON.parse('{"urn:zitadel:iam:org:project:roles":{"member":{"__proto__":"x","constructor":"y"}}}'));
    assert.deepEqual(Object.keys(odd).sort(), ['__proto__', 'constructor']);
    assert.equal(Object.getPrototypeOf(odd), Object.prototype);
  });
  it('oidcOptionsFromEnv: Werte der Instanz, ohne sie null außer in Produktion', () => {
    const env = { SSO_ISSUER: 'https://account.plenivo.de', SSO_CLIENT_ID: 'id', SSO_CLIENT_SECRET: ' geheim ' };
    assert.deepEqual(oidcOptionsFromEnv(env), { issuer: env.SSO_ISSUER, clientId: 'id', clientSecret: 'geheim', allowInsecureIssuer: false });
    assert.deepEqual(oidcOptionsFromEnv({ ...env, SSO_NATIVE_CLIENT_IDS: ' a, ,b ' })?.nativeClientIds, ['a', 'b']);
    assert.equal(oidcOptionsFromEnv({}), null);
    assert.throws(() => oidcOptionsFromEnv({ NODE_ENV: 'production' }), /required/);
    assert.equal(oidcOptionsFromEnv({ ...env, SSO_ISSUER: 'http://localhost:8088' })?.allowInsecureIssuer, true);
    assert.throws(() => oidcOptionsFromEnv({ ...env, SSO_ISSUER: 'http://localhost:8088', NODE_ENV: 'production' }), /https/);
  });
});
