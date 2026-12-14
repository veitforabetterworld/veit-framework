import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import Fastify from 'fastify';

import {
  fetchVeitGroupContent,
  parseVeitGroupContent,
  VEIT_GROUPS_CONTENT_MAX_ITEMS,
  veitGroupContentUrl,
  veitGroupsBearerMatches,
  veitGroupsContentLocale,
} from './content.js';
import { registerFastifyVeitGroupsContent } from './fastify.js';
import type { VeitGroupContentItem } from './types.js';

const KEY = 'k'.repeat(40);
const item: VeitGroupContentItem = { id: '7', title: 'Vereinskalender', kind: 'Kalender', url: 'https://plenivo.de/tools/7', relation: 'home' };

describe('parseVeitGroupContent', () => {
  it('übernimmt gültige Einträge und verwirft unpassende', () => {
    const items = parseVeitGroupContent({
      items: [
        item,
        { ...item, id: 8, relation: 'other', updatedAt: '2026-12-14T10:00:00Z' },
        { ...item, url: 'javascript:alert(1)' },
        { ...item, url: '/tools/7' },
        { ...item, title: '  ' },
        null,
      ],
    });
    assert.deepEqual(items, [item, { ...item, id: '8', relation: 'shared', updatedAt: '2026-12-14T10:00:00Z' }]);
  });
  it('null bei falscher Form, höchstens MAX Einträge', () => {
    assert.equal(parseVeitGroupContent({}), null);
    assert.equal(parseVeitGroupContent([item]), null);
    const many = parseVeitGroupContent({ items: Array.from({ length: VEIT_GROUPS_CONTENT_MAX_ITEMS + 5 }, (_, i) => ({ ...item, id: String(i) })) });
    assert.equal(many?.length, VEIT_GROUPS_CONTENT_MAX_ITEMS);
  });
});

describe('fetchVeitGroupContent', () => {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fake =
    (status: number, body: string, delayMs = 0): typeof fetch =>
    async (input, init) => {
      calls.push({ url: String(input), init: init ?? {} });
      if (delayMs) {
        await new Promise((resolve, reject) => {
          const t = setTimeout(resolve, delayMs);
          init?.signal?.addEventListener('abort', () => {
            clearTimeout(t);
            reject(new DOMException('aborted', 'AbortError'));
          });
        });
      }
      return new Response(body, { status });
    };

  it('Pfad, Schlüssel, Sprache; liefert die Einträge', async () => {
    calls.length = 0;
    const res = await fetchVeitGroupContent('https://plenivo.de/', undefined, KEY, 'g/1', 'user 1', 'en', { fetch: fake(200, JSON.stringify({ items: [item] })) });
    assert.deepEqual(res, { items: [item], error: false });
    assert.equal(calls[0]!.url, 'https://plenivo.de/api/v1/veit/groups/g%2F1/content?sub=user%201');
    const headers = calls[0]!.init.headers as Record<string, string>;
    assert.equal(headers.authorization, `Bearer ${KEY}`);
    assert.equal(headers['accept-language'], 'en');
  });
  it('eigener Pfad', () => {
    assert.equal(veitGroupContentUrl('https://x.de', '/v1/groups/:groupId/items', 'g', 's'), 'https://x.de/v1/groups/g/items?sub=s');
  });
  it('404 = nichts, ohne Fehler', async () => {
    assert.deepEqual(await fetchVeitGroupContent('https://x.de', undefined, KEY, 'g', 's', 'de', { fetch: fake(404, '{}') }), { items: [], error: false });
  });
  it('Fehlerstatus, kaputtes JSON, falsche Form, Netzfehler, Zeitlimit → leer mit Fehler', async () => {
    const failed = { items: [], error: true };
    assert.deepEqual(await fetchVeitGroupContent('https://x.de', undefined, KEY, 'g', 's', 'de', { fetch: fake(500, '{}') }), failed);
    assert.deepEqual(await fetchVeitGroupContent('https://x.de', undefined, KEY, 'g', 's', 'de', { fetch: fake(200, '<html>') }), failed);
    assert.deepEqual(await fetchVeitGroupContent('https://x.de', undefined, KEY, 'g', 's', 'de', { fetch: fake(200, '{"x":1}') }), failed);
    const broken: typeof fetch = async () => {
      throw new TypeError('fetch failed');
    };
    assert.deepEqual(await fetchVeitGroupContent('https://x.de', undefined, KEY, 'g', 's', 'de', { fetch: broken }), failed);
    const started = Date.now();
    assert.deepEqual(await fetchVeitGroupContent('https://x.de', undefined, KEY, 'g', 's', 'de', { fetch: fake(200, '{"items":[]}', 1000), timeoutMs: 30 }), failed);
    assert.ok(Date.now() - started < 500);
    assert.deepEqual(await fetchVeitGroupContent('ftp://x.de', undefined, KEY, 'g', 's', 'de', { fetch: fake(200, '{"items":[]}') }), failed);
  });
});

describe('Hilfen für Dienste', () => {
  it('veitGroupsBearerMatches', () => {
    assert.equal(veitGroupsBearerMatches(`Bearer ${KEY}`, KEY), true);
    assert.equal(veitGroupsBearerMatches(`bearer ${KEY} `, KEY), true);
    assert.equal(veitGroupsBearerMatches(`Bearer ${KEY}x`, KEY), false);
    assert.equal(veitGroupsBearerMatches(undefined, KEY), false);
    assert.equal(veitGroupsBearerMatches(`Bearer `, ''), false);
  });
  it('veitGroupsContentLocale', () => {
    assert.equal(veitGroupsContentLocale('en-US,en;q=0.9,de;q=0.8'), 'en');
    assert.equal(veitGroupsContentLocale('DE'), 'de');
    assert.equal(veitGroupsContentLocale(undefined), 'de');
    assert.equal(veitGroupsContentLocale('*'), 'de');
  });
});

describe('registerFastifyVeitGroupsContent', () => {
  it('prüft Schlüssel und sub, ruft list mit Sprache, no-store', async () => {
    const app = Fastify();
    const seen: string[] = [];
    await registerFastifyVeitGroupsContent(app, {
      apiKey: KEY,
      list: async (groupId, sub, locale) => {
        seen.push(`${groupId}|${sub}|${locale}`);
        return [item];
      },
    });
    const ok = await app.inject({ method: 'GET', url: '/api/v1/veit/groups/g1/content?sub=s1', headers: { authorization: `Bearer ${KEY}`, 'accept-language': 'en-GB' } });
    assert.equal(ok.statusCode, 200);
    assert.deepEqual(ok.json(), { items: [item] });
    assert.equal(ok.headers['cache-control'], 'no-store');
    assert.deepEqual(seen, ['g1|s1|en']);

    const noKey = await app.inject({ method: 'GET', url: '/api/v1/veit/groups/g1/content?sub=s1', headers: { authorization: 'Bearer falsch' } });
    assert.equal(noKey.statusCode, 401);
    const noSub = await app.inject({ method: 'GET', url: '/api/v1/veit/groups/g1/content', headers: { authorization: `Bearer ${KEY}` } });
    assert.equal(noSub.statusCode, 400);
    assert.equal(seen.length, 1);
    await app.close();
  });
  it('eigener Pfad, Ende-zu-Ende mit fetchVeitGroupContent', async () => {
    const app = Fastify();
    await registerFastifyVeitGroupsContent(app, { apiKey: KEY, path: '/v1/veit/groups/:groupId/content', list: async () => [item] });
    await assert.rejects(registerFastifyVeitGroupsContent(app, { apiKey: KEY, path: '/v1/x', list: async () => [] }), TypeError);
    const base = await app.listen({ port: 0, host: '127.0.0.1' });
    try {
      assert.deepEqual(await fetchVeitGroupContent(base, '/v1/veit/groups/:groupId/content', KEY, 'g', 's', 'de'), { items: [item], error: false });
      assert.deepEqual(await fetchVeitGroupContent(base, '/v1/veit/groups/:groupId/content', 'x'.repeat(40), 'g', 's', 'de'), { items: [], error: true });
    } finally {
      await app.close();
    }
  });
});
