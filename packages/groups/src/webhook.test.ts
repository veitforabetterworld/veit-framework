import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import Fastify from 'fastify';

import { registerFastifyVeitGroupsWebhook, VEIT_GROUPS_WEBHOOK_PATH } from './fastify.js';
import { parseVeitGroupsWebhook, readVeitGroupsWebhook, signVeitGroupsWebhook, verifyVeitGroupsWebhook } from './webhook.js';
import type { VeitGroupsWebhookEvent } from './types.js';

const KEY = 'service-key';
const body = '{"event":"member.added","groupId":"vs","sub":"s1","at":"2026-12-14T10:00:00Z"}';

describe('verifyVeitGroupsWebhook', () => {
  it('akzeptiert die richtige Signatur (String und Bytes)', () => {
    const sig = signVeitGroupsWebhook(body, KEY);
    assert.match(sig, /^sha256=[0-9a-f]{64}$/);
    assert.equal(verifyVeitGroupsWebhook(body, sig, KEY), true);
    assert.equal(verifyVeitGroupsWebhook(new TextEncoder().encode(body), sig.toUpperCase().replace('SHA256', 'sha256'), KEY), true);
    assert.equal(verifyVeitGroupsWebhook(body, [sig], KEY), true);
  });
  it('lehnt falsche, fehlende und kaputte Signaturen ab', () => {
    const sig = signVeitGroupsWebhook(body, KEY);
    assert.equal(verifyVeitGroupsWebhook(`${body} `, sig, KEY), false);
    assert.equal(verifyVeitGroupsWebhook(body, sig, 'other'), false);
    assert.equal(verifyVeitGroupsWebhook(body, sig, ''), false);
    assert.equal(verifyVeitGroupsWebhook(body, undefined, KEY), false);
    assert.equal(verifyVeitGroupsWebhook(body, [sig, sig], KEY), false);
    assert.equal(verifyVeitGroupsWebhook(body, sig.slice(7), KEY), false);
    assert.equal(verifyVeitGroupsWebhook(body, 'sha256=abc', KEY), false);
  });
});

describe('parseVeitGroupsWebhook', () => {
  it('liest gültige Ereignisse', () => {
    assert.deepEqual(parseVeitGroupsWebhook(body), { event: 'member.added', groupId: 'vs', sub: 's1', at: '2026-12-14T10:00:00Z' });
    assert.deepEqual(parseVeitGroupsWebhook('{"event":"group.deleted","groupId":"g","at":"t"}'), { event: 'group.deleted', groupId: 'g', at: 't' });
  });
  it('lehnt Unbekanntes ab', () => {
    assert.equal(parseVeitGroupsWebhook('{"event":"group.moved","groupId":"g","at":"t"}'), null);
    assert.equal(parseVeitGroupsWebhook('{"event":"group.created","at":"t"}'), null);
    assert.equal(parseVeitGroupsWebhook('[1]'), null);
    assert.equal(parseVeitGroupsWebhook('nope'), null);
  });
  it('readVeitGroupsWebhook prüft erst die Signatur', () => {
    assert.equal(readVeitGroupsWebhook(body, 'sha256=' + '0'.repeat(64), KEY), null);
    assert.equal(readVeitGroupsWebhook(body, signVeitGroupsWebhook(body, KEY), KEY)?.groupId, 'vs');
  });
});

describe('registerFastifyVeitGroupsWebhook', () => {
  it('204 mit gültiger Signatur, 401 sonst; andere Routen parsen JSON weiter', async () => {
    const app = Fastify({ logger: false });
    const events: VeitGroupsWebhookEvent[] = [];
    await registerFastifyVeitGroupsWebhook(app, { apiKey: KEY, onEvent: (e) => void events.push(e) });
    app.post('/other', async (req) => req.body);
    const ok = await app.inject({
      method: 'POST',
      url: VEIT_GROUPS_WEBHOOK_PATH,
      headers: { 'content-type': 'application/json', 'x-veit-signature': signVeitGroupsWebhook(body, KEY) },
      payload: body,
    });
    assert.equal(ok.statusCode, 204);
    assert.equal(events[0]?.sub, 's1');
    const bad = await app.inject({
      method: 'POST',
      url: VEIT_GROUPS_WEBHOOK_PATH,
      headers: { 'content-type': 'application/json', 'x-veit-signature': signVeitGroupsWebhook('{}', KEY) },
      payload: body,
    });
    assert.equal(bad.statusCode, 401);
    assert.equal(events.length, 1);
    const other = await app.inject({ method: 'POST', url: '/other', payload: { a: 1 } });
    assert.deepEqual(other.json(), { a: 1 });
    await app.close();
  });
  it('500, wenn onEvent wirft (Konto stellt erneut zu)', async () => {
    const app = Fastify({ logger: false });
    await registerFastifyVeitGroupsWebhook(app, { apiKey: KEY, path: '/hook', onEvent: () => Promise.reject(new Error('db down')) });
    const res = await app.inject({
      method: 'POST',
      url: '/hook',
      headers: { 'content-type': 'application/json', 'x-veit-signature': signVeitGroupsWebhook(body, KEY) },
      payload: body,
    });
    assert.equal(res.statusCode, 500);
    await app.close();
  });
});
