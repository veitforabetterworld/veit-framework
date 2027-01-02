import assert from 'node:assert/strict';
import { createVerify, generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { createFcmSender, fcmAssertion, fcmMessage, loadFcmServiceAccount, type FcmServiceAccount } from './fcm.js';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const account: FcmServiceAccount = {
  project_id: 'mapvesa-test',
  client_email: 'push@mapvesa-test.iam.gserviceaccount.com',
  private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
};

type Call = { url: string; init: RequestInit };

/** Google OAuth und FCM als Attrappe; `fcm` bestimmt die Antwort je Token. */
function fakeGoogle(fcm: (token: string, call: number) => { status: number; body: unknown }) {
  const calls: Call[] = [];
  let sends = 0;
  let tokens = 0;
  const fetchFn = (async (url: string | URL, init: RequestInit = {}) => {
    calls.push({ url: String(url), init });
    if (String(url).includes('oauth2')) {
      tokens += 1;
      return new Response(JSON.stringify({ access_token: `at-${tokens}`, expires_in: 3600 }), { status: 200 });
    }
    const { message } = JSON.parse(String(init.body)) as { message: { token: string } };
    const { status, body } = fcm(message.token, sends++);
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
  return { fetchFn, calls };
}

describe('FCM', () => {
  it('signiert die Anmeldung als RS256-JWT für den firebase.messaging-Scope', () => {
    const jwt = fcmAssertion(account, 1_000);
    const [header, claims, signature] = jwt.split('.');
    assert.deepEqual(JSON.parse(Buffer.from(header, 'base64url').toString()), { alg: 'RS256', typ: 'JWT' });
    const c = JSON.parse(Buffer.from(claims, 'base64url').toString());
    assert.equal(c.iss, account.client_email);
    assert.equal(c.scope, 'https://www.googleapis.com/auth/firebase.messaging');
    assert.equal(c.exp - c.iat, 3600);
    assert.ok(createVerify('RSA-SHA256').update(`${header}.${claims}`).verify(publicKey, Buffer.from(signature, 'base64url')));
  });

  it('baut die Nachricht aus der Web-Push-Nutzlast; data nur mit Strings', () => {
    const msg = fcmMessage('tok', { title: 'T', body: 'B', url: '/maps/1?element=2', tag: 'map-1', data: { n: 3, skip: null } }, { urgency: 'high', ttl: 60 });
    assert.deepEqual(msg.message.notification, { title: 'T', body: 'B' });
    assert.deepEqual(msg.message.data, { n: '3', url: '/maps/1?element=2', tag: 'map-1' });
    assert.equal(msg.message.android.priority, 'HIGH');
    assert.equal(msg.message.android.ttl, '60s');
    assert.equal(msg.message.android.collapse_key, 'map-1');
  });

  it('schickt Knöpfe und das Wegräumen nur als Daten, damit die App sie verarbeitet', () => {
    const actions = [{ id: 'yes', label: 'Ja', post: '/api/a' }];
    const { message } = fcmMessage('tok', { title: 'T', body: 'B', tag: 'n-1', category: 'rsvp', actions });
    assert.equal('notification' in message, false);
    assert.deepEqual(message.data, { tag: 'n-1', title: 'T', message: 'B', categoryId: 'rsvp', actions: JSON.stringify(actions) });
    assert.deepEqual(fcmMessage('tok', { title: '', tag: 'n-1', close: true }).message.data, { tag: 'n-1', close: '1' });
  });

  it('sendet an alle Tokens, nutzt das Zugriffstoken weiter und meldet ungültige Tokens', async () => {
    const google = fakeGoogle((token) =>
      token === 'gone'
        ? { status: 404, body: { error: { status: 'NOT_FOUND', details: [{ errorCode: 'UNREGISTERED' }] } } }
        : token === 'busy'
          ? { status: 503, body: { error: { status: 'UNAVAILABLE' } } }
          : { status: 200, body: { name: `projects/x/messages/${token}` } },
    );
    const sender = createFcmSender({ account, fetch: google.fetchFn, now: () => 1_000 });
    const send1 = (token: string) => sender.send(token, { title: 'Hallo' });
    assert.deepEqual(await send1('a'), { ok: true, name: 'projects/x/messages/a' });
    assert.deepEqual(await send1('gone'), { ok: false, status: 404, code: 'UNREGISTERED', invalidToken: true });
    assert.deepEqual(await send1('busy'), { ok: false, status: 503, code: 'UNAVAILABLE', invalidToken: false });
    assert.equal(google.calls.filter((c) => c.url.includes('oauth2')).length, 1);
    const send = google.calls.find((c) => c.url.includes('fcm.googleapis.com'))!;
    assert.equal(send.url, 'https://fcm.googleapis.com/v1/projects/mapvesa-test/messages:send');
    assert.equal((send.init.headers as Record<string, string>).authorization, 'Bearer at-1');
  });

  it('holt bei 401 einmal ein neues Zugriffstoken', async () => {
    const google = fakeGoogle((_token, call) => (call === 0 ? { status: 401, body: {} } : { status: 200, body: { name: 'm' } }));
    const sender = createFcmSender({ account, fetch: google.fetchFn, now: () => 1_000 });
    assert.deepEqual(await sender.send('a', { title: 'x' }), { ok: true, name: 'm' });
    assert.equal(google.calls.filter((c) => c.url.includes('oauth2')).length, 2);
  });

  it('liest den Service-Account aus der Datei, ohne Datei null', () => {
    const dir = mkdtempSync(join(tmpdir(), 'fcm-'));
    const file = join(dir, 'sa.json');
    writeFileSync(file, JSON.stringify({ ...account, type: 'service_account' }));
    assert.equal(loadFcmServiceAccount(file)?.project_id, 'mapvesa-test');
    assert.equal(loadFcmServiceAccount(''), null);
    writeFileSync(file, JSON.stringify({ project_id: 'x' }));
    assert.throws(() => loadFcmServiceAccount(file), /required/);
  });
});
