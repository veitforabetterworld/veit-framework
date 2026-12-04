import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { describe, it } from 'node:test';
import { createZitadelClient, ZitadelError } from './index.js';

/** Against a running ZITADEL (e.g. the local prototype): ZITADEL_URL and ZITADEL_PAT of a service user with IAM_OWNER. */
const url = process.env.ZITADEL_URL;
const pat = process.env.ZITADEL_PAT;

/** RFC 6238 code, so the test needs no TOTP library. */
function totp(secretBase32: string, at = Date.now()): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of secretBase32.replace(/=+$/, '')) bits += alphabet.indexOf(c).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  const h = createHmac('sha1', key).update(counter).digest();
  const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/** Fragt nach, bis `ok` passt (Suchen laufen über Projektionen und sehen Neues erst kurz danach). */
async function eventually<T>(fn: () => Promise<T>, ok: (v: T) => boolean): Promise<T> {
  let value = await fn();
  for (let i = 0; i < 30 && !ok(value); i++) {
    await new Promise((r) => setTimeout(r, 100));
    value = await fn();
  }
  return value;
}

async function retryNotFound<T>(fn: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (!(e instanceof ZitadelError && e.notFound) || i >= 20) throw e;
      await new Promise((r) => setTimeout(r, 100));
    }
  }
}

describe('ZITADEL-Client gegen eine echte Instanz', { skip: url && pat ? false : 'ZITADEL_URL/ZITADEL_PAT not set' }, () => {
  const z = createZitadelClient({ baseUrl: url!, token: pat! });
  const t = Date.now();

  it('Nutzer mit TOTP-Geheimnis übernehmen, mit Passwort und TOTP anmelden', async () => {
    const secret = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
    const email = `client.${t}@example.org`;
    const { userId } = await z.users.addHuman({
      username: email,
      profile: { givenName: 'Cli', familyName: 'Ent' },
      email: { email, isVerified: true },
      password: { password: 'Pegel-Aurach-Regnitz-2026!' },
      totpSecret: secret,
    });
    assert.deepEqual((await eventually(() => retryNotFound(() => z.users.authMethods(userId)), (m) => m.length === 2)).sort(), ['AUTHENTICATION_METHOD_TYPE_PASSWORD', 'AUTHENTICATION_METHOD_TYPE_TOTP']);
    assert.equal((await eventually(() => z.users.byEmail(email.toUpperCase()), (r) => r.length === 1)).length, 1);
    const s = await retryNotFound(() => z.sessions.create({ user: { loginName: email }, password: { password: 'Pegel-Aurach-Regnitz-2026!' } }));
    const s2 = await z.sessions.update(s.sessionId, s.sessionToken, { totp: { code: totp(secret) } });
    assert.ok(s2.sessionToken);
    await assert.rejects(z.sessions.create({ user: { loginName: email }, password: { password: 'falsch' } }), ZitadelError);
  });

  it('Organisation, Projekt, Grant und Rolle in fremder Organisation', async () => {
    const me = await z.call<{ user: { id: string; details: { resourceOwner: string } } }>('GET', '/auth/v1/users/me');
    const home = me.user.details.resourceOwner;
    const { organizationId: orgB } = await z.orgs.add(`Client-Verein ${t}`);
    // Suche läuft über Projektionen: kurz warten, bis die neue Organisation auftaucht.
    assert.equal((await eventually(() => z.orgs.byName(`Client-Verein ${t}`), (r) => r.length > 0))[0]?.id, orgB);
    const { id: project } = await z.projects.add(home, `client-projekt-${t}`);
    await z.projects.addRoles(home, project, [{ key: 'member', displayName: 'Mitglied' }]);
    const { grantId } = await z.projects.grantToOrg(home, project, orgB, ['member']);
    const email = `grant.${t}@example.org`;
    const { userId } = await z.users.addHuman({ username: email, profile: { givenName: 'G', familyName: 'R' }, email: { email, isVerified: true } });
    await retryNotFound(() => z.grants.add(orgB, userId, project, ['member'], grantId));
    const grants = await eventually(() => z.grants.ofUser(orgB, userId), (r) => r.length > 0);
    assert.deepEqual(grants.map((g) => g.roleKeys), [['member']]);
    await assert.rejects(z.users.get('0'), (e: unknown) => e instanceof ZitadelError && e.notFound);
  });

  it('Session mit Gerät, Apps und Rollen eines Projekts, Header je Aufruf', async () => {
    const seen: string[] = [];
    const zh = createZitadelClient({
      baseUrl: url!,
      token: pat!,
      headers: { 'x-test': 'ja' },
      fetch: (input, init) => {
        seen.push(String((init?.headers as Record<string, string>)['x-test']));
        return fetch(input, init);
      },
    });
    const email = `ua.${t}@example.org`;
    const { userId } = await zh.users.addHuman({ username: email, profile: { givenName: 'U', familyName: 'A' }, email: { email, isVerified: true }, password: { password: 'Pegel-Aurach-Regnitz-2026!' } });
    // Ein eben angelegter Nutzer ist in den Projektionen der Session-API erst kurz danach zu finden.
    const s = await retryNotFound(() =>
      zh.sessions.createWith({
        checks: { user: { userId }, password: { password: 'Pegel-Aurach-Regnitz-2026!' } },
        lifetime: '3600s',
        userAgent: { description: 'Test · Linux', ip: '127.0.0.1' },
      }),
    );
    const { session } = await zh.sessions.get(s.sessionId, s.sessionToken);
    assert.equal((session.userAgent as { description?: string })?.description, 'Test · Linux');
    assert.ok(seen.length > 0 && seen.every((v) => v === 'ja'));

    const me = await zh.call<{ user: { details: { resourceOwner: string } } }>('GET', '/auth/v1/users/me');
    const org = me.user.details.resourceOwner;
    const { id: project } = await zh.projects.add(org, `apps-${t}`);
    await zh.projects.addRoles(org, project, [{ key: 'user', displayName: 'Nutzer' }]);
    assert.deepEqual((await zh.projects.roles(org, project)).map((r) => r.key), ['user']);
    const app = await zh.projects.addOidcApp(org, project, {
      name: 'web', redirectUris: ['https://example.org/cb'], responseTypes: ['OIDC_RESPONSE_TYPE_CODE'],
      grantTypes: ['OIDC_GRANT_TYPE_AUTHORIZATION_CODE'], appType: 'OIDC_APP_TYPE_WEB', authMethodType: 'OIDC_AUTH_METHOD_TYPE_BASIC',
    });
    const apps = await zh.projects.apps(org, project);
    assert.equal(apps[0]?.oidcConfig?.clientId, app.clientId);
    await zh.projects.updateOidcConfig(org, project, apps[0].id, {
      redirectUris: ['https://example.org/cb', 'https://example.org/cb2'], responseTypes: ['OIDC_RESPONSE_TYPE_CODE'],
      grantTypes: ['OIDC_GRANT_TYPE_AUTHORIZATION_CODE'], appType: 'OIDC_APP_TYPE_WEB', authMethodType: 'OIDC_AUTH_METHOD_TYPE_BASIC',
    });
    const { clientSecret } = await zh.projects.regenerateOidcSecret(org, project, apps[0].id);
    assert.ok(clientSecret && clientSecret !== app.clientSecret);
    await zh.users.removeAvatar(org, userId).catch((e: unknown) => assert.ok(e instanceof ZitadelError));
  });
});
