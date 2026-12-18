import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  createVeitGroupsClient,
  ensureVeitUserGrantOnLogin,
  VeitGroupsAuthError,
  VeitGroupsError,
  VeitGroupsHttpError,
  VeitGroupsResponseError,
  VeitGroupsTimeoutError,
} from './client.js';

const group = { id: 'vs', name: 'Vorstand', parentId: 'v', rootId: 'v', createdAt: '2026-12-14T00:00:00Z' };

type Call = { url: string; init: RequestInit };

function fakeFetch(handler: (url: string) => { status?: number; body?: unknown; raw?: string }) {
  const calls: Call[] = [];
  const fn = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init: init ?? {} });
    const { status = 200, body, raw } = handler(url);
    return new Response(raw ?? (body === undefined ? null : JSON.stringify(body)), { status, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  return { fn, calls };
}

const client = (fetchFn: typeof fetch, timeoutMs?: number) =>
  createVeitGroupsClient({ baseUrl: 'https://account.example/', apiKey: ' key-1 ', fetch: fetchFn, timeoutMs });

describe('createVeitGroupsClient', () => {
  it('userGroups: Pfad, Bearer-Schlüssel, Rollen', async () => {
    const { fn, calls } = fakeFetch(() => ({
      body: { groups: [{ ...group, role: 'member', effectiveAdmin: true, extra: 1 }, { ...group, id: 'k', role: 'admin', effectiveAdmin: true, isMember: false }] },
    }));
    const groups = await client(fn).userGroups('user/1');
    assert.equal(calls[0]!.url, 'https://account.example/api/v1/service/users/user%2F1/groups');
    assert.equal((calls[0]!.init.headers as Record<string, string>).authorization, 'Bearer key-1');
    assert.deepEqual(groups[0], { ...group, role: 'member', effectiveAdmin: true, isMember: true });
    assert.deepEqual(groups[1], { ...group, id: 'k', role: 'admin', effectiveAdmin: true, isMember: false });
    assert.equal(groups[1]!.effectiveAdmin, true, 'admin ist immer effektiv Admin');
  });

  it('404 ergibt null bzw. leere Liste', async () => {
    const { fn } = fakeFetch(() => ({ status: 404, body: { error: 'not_found' } }));
    assert.deepEqual(await client(fn).userGroups('x'), []);
    assert.equal(await client(fn).group('x'), null);
    assert.equal(await client(fn).user('x'), null);
  });

  it('group: Mitglieder, Untergruppen, effektive Admins', async () => {
    const { fn, calls } = fakeFetch(() => ({
      body: {
        group,
        members: [{ sub: 's1', name: 'Anna', email: null, admin: true }],
        children: [{ ...group, id: 'k', parentId: 'vs' }],
        effectiveAdmins: ['s0', 's1'],
      },
    }));
    const detail = await client(fn).group('vs');
    assert.equal(calls[0]!.url, 'https://account.example/api/v1/service/groups/vs');
    assert.deepEqual(detail?.members, [{ sub: 's1', name: 'Anna', email: null, admin: true }]);
    assert.deepEqual(detail?.effectiveAdmins, ['s0', 's1']);
    assert.equal(detail?.children[0]?.parentId, 'vs');
  });

  it('groups: ohne IDs keine Anfrage, Doppelte weg, Aufteilung ab 100', async () => {
    const { fn, calls } = fakeFetch((url) => ({
      body: { groups: new URL(url).searchParams.get('ids')!.split(',').map((id) => ({ ...group, id })) },
    }));
    assert.deepEqual(await client(fn).groups([]), []);
    assert.equal(calls.length, 0);
    const ids = Array.from({ length: 150 }, (_, i) => `g${i}`);
    const result = await client(fn).groups([...ids, 'g1']);
    assert.equal(calls.length, 2);
    assert.equal(result.length, 150);
  });

  it('rootId fehlt: oberste Gruppe ist die Gruppe selbst', async () => {
    const { fn } = fakeFetch(() => ({ body: { groups: [{ id: 'h', name: 'H', parentId: null, createdAt: 'x' }] } }));
    assert.equal((await client(fn).groups(['h']))[0]!.rootId, 'h');
  });

  it('Fehlerklassen: Auth, HTTP, Antwort', async () => {
    await assert.rejects(client(fakeFetch(() => ({ status: 401, body: { error: 'bad_key' } })).fn).user('a'), (e) => {
      assert.ok(e instanceof VeitGroupsAuthError && e instanceof VeitGroupsHttpError && e instanceof VeitGroupsError);
      assert.equal(e.status, 401);
      assert.equal(e.code, 'bad_key');
      return true;
    });
    await assert.rejects(client(fakeFetch(() => ({ status: 502, raw: '<html>' })).fn).user('a'), (e) => {
      assert.ok(e instanceof VeitGroupsHttpError && !(e instanceof VeitGroupsAuthError));
      assert.equal(e.code, null);
      return true;
    });
    await assert.rejects(client(fakeFetch(() => ({ raw: 'nope' })).fn).user('a'), VeitGroupsResponseError);
    await assert.rejects(client(fakeFetch(() => ({ body: { groups: [{ id: 1 }] } })).fn).groups(['a']), VeitGroupsResponseError);
    const broken = (async () => {
      throw new TypeError('fetch failed');
    }) as typeof fetch;
    await assert.rejects(client(broken).user('a'), VeitGroupsResponseError);
  });

  it('Zeitlimit bricht die Anfrage ab', async () => {
    const hanging = ((_: unknown, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
      })) as typeof fetch;
    await assert.rejects(client(hanging, 20).userGroups('a'), VeitGroupsTimeoutError);
  });

  it('prüft die Optionen', () => {
    assert.throws(() => createVeitGroupsClient({ baseUrl: 'account.example', apiKey: 'k' }), TypeError);
    assert.throws(() => createVeitGroupsClient({ baseUrl: 'https://a', apiKey: ' ' }), TypeError);
  });
  it('ensureUserGrant: POST, Ergebnis, 404 = null', async () => {
    const { fn, calls } = fakeFetch((url) => (url.includes('/niemand/') ? { status: 404, body: { code: 'not_found' } } : { body: { role: 'user', changed: true } }));
    assert.deepEqual(await client(fn).ensureUserGrant('u1'), { role: 'user', changed: true });
    assert.equal(calls[0]!.url, 'https://account.example/api/v1/service/users/u1/grant');
    assert.equal(calls[0]!.init.method, 'POST');
    assert.equal(await client(fn).ensureUserGrant('niemand'), null);
    const none = fakeFetch(() => ({ body: { role: null, changed: false } }));
    assert.deepEqual(await client(none.fn).ensureUserGrant('u1'), { role: null, changed: false });
  });

  it('ensureVeitUserGrantOnLogin: Fehler blockieren nicht und werden einmal gemeldet', async () => {
    const warnings: string[] = [];
    const log = { warn: (m: string) => warnings.push(m), info: (m: string) => warnings.push(`info ${m}`) };
    const down = fakeFetch(() => ({ status: 502, body: {} }));
    assert.equal(await ensureVeitUserGrantOnLogin(client(down.fn), 'u1', log), null);
    assert.equal(await ensureVeitUserGrantOnLogin(client(down.fn), 'u2', log), null);
    assert.equal(warnings.length, 1);
    const up = fakeFetch(() => ({ body: { role: 'user', changed: false } }));
    assert.deepEqual(await ensureVeitUserGrantOnLogin(client(up.fn), 'u1', log), { role: 'user', changed: false });
    assert.equal(warnings.length, 2);
    assert.equal(await ensureVeitUserGrantOnLogin(null, 'u1', log), null);
    assert.equal(await ensureVeitUserGrantOnLogin(client(up.fn), '', log), null);
    assert.equal(up.calls.length, 1);
  });
});
