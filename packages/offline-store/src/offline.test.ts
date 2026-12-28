import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { describe, it } from 'node:test';
import { decodeOffline, encodeOffline } from './codec';
import { createOfflineLink } from './offlineLink';
import { createOfflineStatus, isOfflineError } from './offlineStatus';
import { createSqliteStore, type SqliteDatabase } from './sqlite';
import { createMemoryStore, type OfflineStore } from './store';

function sqliteStore(): OfflineStore {
  const db = new DatabaseSync(':memory:');
  const adapter: SqliteDatabase = {
    execAsync: async (sql) => db.exec(sql),
    runAsync: async (sql, params) => db.prepare(sql).run(...params),
    getFirstAsync: async <T>(sql: string, params: string[]) => (db.prepare(sql).get(...params) as T | undefined) ?? null,
    getAllAsync: async <T>(sql: string, params: string[]) => db.prepare(sql).all(...params) as T[],
  };
  return createSqliteStore(async () => adapter);
}

describe('codec', () => {
  it('keeps dates, bigint, undefined and foreign tags', () => {
    const value = { at: new Date(5), n: 7n, list: [1, undefined, null, 'ü'], nested: { $veit: 'date', v: 'x' }, empty: {} };
    assert.deepEqual(decodeOffline(encodeOffline(value)), value);
    assert.equal(decodeOffline(encodeOffline(undefined)), undefined);
    assert.deepEqual(decodeOffline(encodeOffline({ a: undefined })), {});
    assert.ok(Number.isNaN(decodeOffline<Date>(encodeOffline(new Date(Number.NaN))).getTime()));
  });
});

for (const [name, create] of [['memory', createMemoryStore], ['sqlite', sqliteStore]] as const) {
  describe(`store: ${name}`, () => {
    it('reads, replaces, lists by prefix, deletes and clears', async () => {
      const store = create();
      assert.equal(await store.get('a'), null);
      await store.set('map/1', 'x');
      await store.set('map/1', 'y');
      await store.set('map_2', 'z');
      await store.set('ü%', 'w');
      assert.equal(await store.get('map/1'), 'y');
      assert.deepEqual(await store.keys('map/'), ['map/1']);
      assert.deepEqual(await store.keys('ü%'), ['ü%']);
      assert.equal((await store.keys()).length, 3);
      await store.delete('map/1');
      assert.equal(await store.get('map/1'), null);
      await store.clear();
      assert.deepEqual(await store.keys(), []);
    });
  });
}

describe('offline link', () => {
  const setup = (answer: () => Promise<unknown>, patienceMs = 1000) => {
    const store = createMemoryStore();
    const status = createOfflineStatus();
    const link = createOfflineLink(
      { call: (_path: readonly string[], _input: never, _options: never) => answer() },
      { store: () => store, key: (path, input) => (path[0] === 'read' ? `rpc/${JSON.stringify(input)}` : null), status, patienceMs },
    );
    return { store, status, call: (path: string, input: unknown = {}) => link.call([path], input as never, {} as never) };
  };
  const refused = (status: number) => Object.assign(new Error('refused'), { status });

  it('answers from the store when there is no connection', async () => {
    let answer: () => Promise<unknown> = async () => ({ at: new Date(1) });
    const { status, call } = setup(() => answer());
    await call('read');
    answer = async () => Promise.reject(new TypeError('Failed to fetch'));
    assert.deepEqual(await call('read'), { at: new Date(1) });
    assert.equal(status.get(), true);
    await assert.rejects(call('read', { other: 1 }), TypeError);
    await assert.rejects(call('write'), TypeError);
    answer = async () => 2;
    assert.equal(await call('read'), 2);
    assert.equal(status.get(), false);
  });

  it('passes refusals on and removes the copy', async () => {
    let answer: () => Promise<unknown> = async () => 1;
    const { store, call } = setup(() => answer());
    await call('read');
    answer = async () => Promise.reject(refused(401));
    await assert.rejects(call('read'), { status: 401 });
    assert.equal((await store.keys()).length, 1);
    answer = async () => Promise.reject(refused(403));
    await assert.rejects(call('read'), { status: 403 });
    assert.deepEqual(await store.keys(), []);
  });

  it('shows the copy on a slow connection and keeps the late answer', async () => {
    let release: (value: unknown) => void = () => undefined;
    let answer: () => Promise<unknown> = async () => 'old';
    const { store, call } = setup(() => answer(), 10);
    await call('read');
    answer = () => new Promise((resolve) => (release = resolve));
    assert.equal(await call('read'), 'old');
    release('new');
    await new Promise((resolve) => setTimeout(resolve, 5));
    assert.equal(decodeOffline((await store.get('rpc/{}'))!), 'new');
  });

  it('takes a gateway without its service for offline, other errors not', () => {
    assert.equal(isOfflineError(refused(503)), true);
    assert.equal(isOfflineError(refused(500)), false);
    assert.equal(isOfflineError(null), false);
  });
});
