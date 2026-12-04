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
    assert.deepEqual((await z.users.authMethods(userId)).sort(), ['AUTHENTICATION_METHOD_TYPE_PASSWORD', 'AUTHENTICATION_METHOD_TYPE_TOTP']);
    assert.equal((await z.users.byEmail(email.toUpperCase())).length, 1);
    const s = await z.sessions.create({ user: { loginName: email }, password: { password: 'Pegel-Aurach-Regnitz-2026!' } });
    const s2 = await z.sessions.update(s.sessionId, s.sessionToken, { totp: { code: totp(secret) } });
    assert.ok(s2.sessionToken);
    await assert.rejects(z.sessions.create({ user: { loginName: email }, password: { password: 'falsch' } }), ZitadelError);
  });

  it('Organisation, Projekt, Grant und Rolle in fremder Organisation', async () => {
    const me = await z.call<{ user: { id: string; details: { resourceOwner: string } } }>('GET', '/auth/v1/users/me');
    const home = me.user.details.resourceOwner;
    const { organizationId: orgB } = await z.orgs.add(`Client-Verein ${t}`);
    assert.equal((await z.orgs.byName(`Client-Verein ${t}`))[0]?.id, orgB);
    const { id: project } = await z.projects.add(home, `client-projekt-${t}`);
    await z.projects.addRoles(home, project, [{ key: 'member', displayName: 'Mitglied' }]);
    const { grantId } = await z.projects.grantToOrg(home, project, orgB, ['member']);
    const email = `grant.${t}@example.org`;
    const { userId } = await z.users.addHuman({ username: email, profile: { givenName: 'G', familyName: 'R' }, email: { email, isVerified: true } });
    await z.grants.add(orgB, userId, project, ['member'], grantId);
    const grants = await z.grants.ofUser(orgB, userId);
    assert.deepEqual(grants.map((g) => g.roleKeys), [['member']]);
    await assert.rejects(z.users.get('0'), (e: unknown) => e instanceof ZitadelError && e.notFound);
  });
});
