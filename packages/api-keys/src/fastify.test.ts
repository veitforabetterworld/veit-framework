import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import Fastify from 'fastify';
import { getApiKey, registerFastifyApiKeys } from './fastify.js';
import { ApiKeyError, type ApiKeyRecord, type ApiKeyService } from './index.js';

const record = (id: string, label: string): ApiKeyRecord =>
  ({
    id,
    userId: '1',
    label,
    prefix: 'tk_abc',
    permissions: ['read'],
    allResources: true,
    resources: [],
    createdAt: new Date('2026-01-01T00:00:00Z'),
    lastUsedAt: null,
    revokedAt: null,
    revealable: true,
    legacyHash: false,
  }) as ApiKeyRecord;

/** Nur was die Routen brauchen. */
function fakeService(): ApiKeyService {
  const rows = [record('1', 'eins')];
  return {
    permissions: ['read', 'write'],
    async authenticate(key: string | undefined) {
      return key === 'tk_gut' ? rows[0] : null;
    },
    async list() {
      return rows;
    },
    async create(_userId: unknown, input: { label: string }) {
      const r = record(String(rows.length + 1), input.label);
      rows.push(r);
      return { key: 'tk_neu', record: r };
    },
    async update(_userId: unknown, id: string, input: { label?: string }) {
      const r = rows.find((x) => x.id === id);
      if (!r) throw new ApiKeyError('api_keys.not_found', 404);
      return { ...r, label: input.label ?? r.label };
    },
    async reveal() {
      return 'tk_gut';
    },
    async revoke() {},
  } as unknown as ApiKeyService;
}

describe('fastify routes', () => {
  it('same routes and JSON as the express router, key per header', async () => {
    const app = Fastify({ logger: false });
    registerFastifyApiKeys(app, {
      service: fakeService(),
      prefix: '/v1',
      userId: (req) => (req.headers['x-user'] ? String(req.headers['x-user']) : null),
    });
    app.get('/v1/data', async (req) => ({ key: getApiKey(req)?.label ?? null }));
    const user = { 'x-user': '1' };
    try {
      assert.deepEqual((await app.inject({ url: '/v1/data', headers: { 'x-api-key': 'tk_gut' } })).json(), { key: 'eins' });
      assert.deepEqual((await app.inject({ url: '/v1/data', headers: { 'x-api-key': 'falsch' } })).json(), { key: null });
      assert.equal((await app.inject({ url: '/v1/me/api-keys' })).statusCode, 401);
      const list = (await app.inject({ url: '/v1/me/api-keys', headers: user })).json();
      assert.deepEqual(list.permissions, ['read', 'write']);
      assert.equal(list.keys.length, 1);
      const bad = await app.inject({ method: 'POST', url: '/v1/me/api-keys', headers: user, payload: { label: 'x' } });
      assert.equal(bad.statusCode, 400);
      assert.equal(bad.json().code, 'api_keys.body_invalid');
      const created = await app.inject({
        method: 'POST',
        url: '/v1/me/api-keys',
        headers: user,
        payload: { label: 'zwei', permissions: ['read'], all_resources: true },
      });
      assert.equal(created.statusCode, 201);
      assert.equal(created.json().key, 'tk_neu');
      const patched = await app.inject({ method: 'PATCH', url: '/v1/me/api-keys/2', headers: user, payload: { label: 'neu' } });
      assert.equal(patched.json().label, 'neu');
      assert.equal((await app.inject({ method: 'PATCH', url: '/v1/me/api-keys/9', headers: user, payload: {} })).statusCode, 404);
      const shown = await app.inject({ url: '/v1/me/api-keys/1/key', headers: user });
      assert.equal(shown.headers['cache-control'], 'no-store');
      assert.deepEqual((await app.inject({ method: 'DELETE', url: '/v1/me/api-keys/1', headers: user })).json(), { ok: true });
    } finally {
      await app.close();
    }
  });

  it('without routes only resolves the key (host manages keys itself)', async () => {
    const app = Fastify({ logger: false });
    registerFastifyApiKeys(app, { service: fakeService(), prefix: '/v1', routes: false, userId: () => '1' });
    app.get('/v1/data', async (req) => ({ key: getApiKey(req)?.label ?? null }));
    try {
      assert.deepEqual((await app.inject({ url: '/v1/data', headers: { 'x-api-key': 'tk_gut' } })).json(), { key: 'eins' });
      assert.equal((await app.inject({ url: '/v1/me/api-keys' })).statusCode, 404);
      assert.equal((await app.inject({ method: 'POST', url: '/v1/me/api-keys', payload: {} })).statusCode, 404);
    } finally {
      await app.close();
    }
  });
});
