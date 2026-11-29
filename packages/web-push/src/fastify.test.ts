import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import Fastify from 'fastify';
import { registerFastifyWebPush } from './fastify.js';
import { WebPushService, createMemoryWebPushStore, type WebPushSender } from './index.js';

const vapid = { publicKey: 'BPub', privateKey: 'priv', subject: 'mailto:test@example.invalid' };
const sub = { endpoint: 'https://push.example.invalid/1', keys: { p256dh: 'BKey_-1', auth: 'auth1' } };

describe('fastify routes', () => {
  it('same routes and JSON as the express router', async () => {
    let status = 201;
    const sender: WebPushSender = async () => ({ statusCode: status });
    const service = new WebPushService({ store: createMemoryWebPushStore(), vapid: () => vapid, sender });
    const app = Fastify({ logger: false });
    registerFastifyWebPush(app, {
      service,
      prefix: '/v1',
      userId: (req) => (req.headers['x-user'] ? String(req.headers['x-user']) : null),
      testPayload: () => ({ title: 'Test' }),
    });
    const call = async (url: string, method: 'GET' | 'PUT' | 'POST' | 'DELETE' = 'GET', payload?: unknown, user = '1') => {
      const res = await app.inject({ url: `/v1${url}`, method, payload: payload as Record<string, unknown>, headers: user ? { 'x-user': user } : {} });
      return { status: res.statusCode, body: res.json() as Record<string, unknown>, headers: res.headers };
    };
    try {
      assert.equal((await call('/me/push', 'GET', undefined, '')).status, 401);
      const first = await call('/me/push');
      assert.deepEqual(first.body, { configured: true, public_key: 'BPub', enabled: true, devices: 0 });
      assert.equal(first.headers['cache-control'], 'no-store');
      const created = await call('/me/push/subscriptions', 'POST', sub);
      assert.equal(created.status, 201);
      assert.equal((await call('/me/push')).body.devices, 1);
      assert.equal((await call('/me/push', 'PUT', { enabled: 'ja' })).body.code, 'web_push.body_invalid');
      assert.equal((await call('/me/push', 'PUT', { enabled: false })).body.enabled, false);
      assert.deepEqual((await call('/me/push/test', 'POST', {})).body, { sent: 1, failed: 0, removed: 0 });
      status = 410;
      const gone = await call('/me/push/test', 'POST', {});
      assert.equal(gone.status, 502);
      assert.equal(gone.body.code, 'web_push.subscription_gone');
      assert.deepEqual((await call('/me/push/subscriptions', 'DELETE', { endpoint: sub.endpoint })).body, { ok: true });
    } finally {
      await app.close();
    }
  });
});
