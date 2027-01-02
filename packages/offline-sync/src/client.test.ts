import assert from 'node:assert/strict';
import { it } from 'node:test';
import { createSyncClient, type SyncStore } from './index.js';

const memory = (): SyncStore => {
  const rows = new Map<string, string>();
  return {
    get: async (key) => rows.get(key) ?? null,
    set: async (key, value) => void rows.set(key, value),
    delete: async (key) => void rows.delete(key),
    keys: async (prefix = '') => [...rows.keys()].filter((key) => key.startsWith(prefix)),
  };
};
const patch = (id: number, name: string) => ({ change: { kind: 'a' as const, id, op: 'patch' as const, fields: { name }, base: { name: '' } } });

it('sends when the connection is back, keeps lost scopes apart and reports notes', async () => {
  const net: { error: { status: number } | null } = { error: { status: 503 } };
  const sent: string[] = [];
  const store = memory();
  const client = createSyncClient<'a', 'a'>({
    store: () => store,
    name: () => 'u',
    sizes: { a: 2 },
    reserve: async () => ({ a: [1, 2] }),
    send: async (scope, changes) => {
      if (scope === 'gone') throw { status: 403 };
      if (net.error) throw net.error;
      sent.push(scope);
      return { revision: 5, results: changes.map(() => ({ status: 'ok' as const, note: 'moved' })) };
    },
    failure: (error) => ((error as { status: number }).status === 403 ? 'lost' : 'later'),
  });
  const notes: string[] = [];
  client.onNotes((codes) => notes.push(...codes));
  await client.save('gone', [patch(1, 'x')]);
  await client.save('open', [patch(1, 'x'), patch(2, 'y')]);
  await client.flush();
  assert.deepEqual([client.overview().waiting, client.overview().lost, sent], [3, ['gone'], []]);
  net.error = null;
  await client.flush();
  assert.deepEqual([client.overview().waiting, client.overview().lost, sent, notes], [1, ['gone'], ['open'], ['moved']]);
});

it('asks for big numbers of ids in parts', async () => {
  const asked: number[] = [];
  let next = 1;
  const store = memory();
  const client = createSyncClient<'a', 'a'>({
    store: () => store,
    name: () => 'u',
    sizes: { a: 10 },
    reserve: async ({ a = 0 }) => {
      asked.push(a);
      return { a: Array.from({ length: a }, () => next++) };
    },
    send: async () => ({ revision: 1, results: [] }),
    failure: () => 'later',
  });
  const ids = await client.ids.take('a', 2500);
  assert.equal(new Set(ids).size, 2500);
  assert.ok(asked.every((count) => count <= 1000));
});
