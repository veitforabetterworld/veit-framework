import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import Fastify, { type FastifyInstance } from 'fastify';
import type { AuthService } from '@veit/auth-server';
import { registerFastifyAuth } from '@veit/auth-server/fastify';
import { createZitadelClient } from '@veit/zitadel';
import { registerFastifyOidc } from './index.js';

/**
 * The whole way against a real ZITADEL (ZITADEL_URL, ZITADEL_PAT of a service user with IAM_OWNER and
 * IAM_LOGIN_CLIENT, Login V2 pointing at some URL): app → ZITADEL → "our login UI" (session + finish auth request)
 * → callback → own session with roles.
 */
const url = process.env.ZITADEL_URL;
const pat = process.env.ZITADEL_PAT;

describe('SSO gegen ZITADEL', { skip: url && pat ? false : 'ZITADEL_URL/ZITADEL_PAT not set' }, () => {
  const z = createZitadelClient({ baseUrl: url!, token: pat! });
  const t = Date.now();
  const redirect = 'http://app.test/v1/auth/callback';
  const email = `sso.${t}@example.org`;
  const password = 'Pegel-Aurach-Regnitz-2026!';
  let app: FastifyInstance;
  const identities: Array<Record<string, unknown>> = [];

  before(async () => {
    const me = await z.call<{ user: { details: { resourceOwner: string } } }>('GET', '/auth/v1/users/me');
    const home = me.user.details.resourceOwner;
    const { id: project } = await z.projects.add(home, `sso-test-${t}`);
    await z.projects.addRoles(home, project, [{ key: 'admin', displayName: 'Admin' }, { key: 'user', displayName: 'Nutzer' }]);
    const oidcApp = await z.projects.addOidcApp(home, project, {
      name: 'sso-test',
      redirectUris: [redirect],
      postLogoutRedirectUris: ['http://app.test/'],
      responseTypes: ['OIDC_RESPONSE_TYPE_CODE'],
      grantTypes: ['OIDC_GRANT_TYPE_AUTHORIZATION_CODE'],
      appType: 'OIDC_APP_TYPE_WEB',
      authMethodType: 'OIDC_AUTH_METHOD_TYPE_BASIC',
      devMode: true,
      idTokenRoleAssertion: true,
      idTokenUserinfoAssertion: true,
    });
    const { userId } = await z.users.addHuman({ username: email, profile: { givenName: 'Sso', familyName: 'Test' }, email: { email, isVerified: true }, password: { password } });
    await z.grants.add(home, userId, project, ['admin', 'user']);

    const service = {
      sessionLifetimeSec: 3600,
      userForSession: async () => null,
      async signInWithIdp(identity: Record<string, unknown>) {
        identities.push(identity);
        return { user: { id: '1' }, session: { token: 'tok', expiresAt: new Date(Date.now() + 3600_000) }, created: true };
      },
    } as unknown as AuthService;
    app = Fastify({ logger: false });
    const auth = registerFastifyAuth(app, { service, cookieName: 'sid', prefix: '/v1', localLogin: false });
    registerFastifyOidc(app, {
      auth, prefix: '/v1', issuer: url!, clientId: oidcApp.clientId, clientSecret: oidcApp.clientSecret!, redirectUri: redirect,
      postLogoutRedirectUri: 'http://app.test/', requiredRoles: ['user'], allowInsecureIssuer: true,
    });
    await app.ready();
  });
  after(() => app?.close());

  it('meldet über ZITADEL und die eigene Login-UI an, mit Rollen und sid', async () => {
    const start = await app.inject({ url: '/v1/auth/login?next=/start' });
    assert.equal(start.statusCode, 302);
    const atIdp = await fetch(String(start.headers.location), { redirect: 'manual' });
    const toUi = new URL(String(atIdp.headers.get('location')), url);
    const authRequestId = toUi.searchParams.get('authRequest');
    assert.ok(authRequestId, `keine Weiterleitung zur Login-UI: ${toUi}`);
    // Was veit-konto tut: Passwort prüfen, Auth-Request mit der Session abschließen.
    const session = await z.sessions.create({ user: { loginName: email }, password: { password } });
    const { callbackUrl } = await z.oidc.finish(authRequestId, session);
    const cb = new URL(callbackUrl);
    const back = await app.inject({ url: `${cb.pathname}${cb.search}`, headers: { cookie: String(start.headers['set-cookie']).split(';')[0] } });
    assert.equal(back.headers.location, '/start', String(back.headers.location));
    assert.match(String(back.headers['set-cookie']), /sid=tok/);
    const identity = identities.at(-1)!;
    assert.equal(identity.email, email);
    assert.equal(identity.emailVerified, true);
    assert.equal(identity.isAdmin, true);
    assert.equal(identity.firstName, 'Sso');
    assert.ok(identity.sid, 'sid fehlt');
  });
});
