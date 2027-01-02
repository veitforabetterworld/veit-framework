import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { addChanges, applyChanges, createIdPool, createSyncLock, createSyncQueue, insist, mergeFields, unchangedSince, type SyncChange, type SyncEntry, type SyncResult, type SyncStore } from './index.js';

function memory(): SyncStore {
  const items = new Map<string, string>();
  return {
    get: async (key) => items.get(key) ?? null,
    set: async (key, value) => void items.set(key, value),
    delete: async (key) => void items.delete(key),
    keys: async (prefix = '') => [...items.keys()].filter((key) => key.startsWith(prefix)),
  };
}

const create = (id: number, name: string): SyncChange => ({ kind: 'note', id, op: 'create', fields: { name } });
const patch = (id: number, fields: Record<string, unknown>, base: Record<string, unknown>): SyncChange => ({ kind: 'note', id, op: 'patch', fields, base });
const remove = (id: number, base: Record<string, unknown>): SyncChange => ({ kind: 'note', id, op: 'delete', base });
const add = (entries: SyncEntry[], ...changes: SyncChange[]) => addChanges(entries, changes.map((change) => ({ change })));

describe('merging on the server', () => {
  it('applies what nobody else changed and keeps what somebody did', () => {
    const change = { fields: { a: 2, b: 2, c: 2 }, base: { a: 1, b: 1, c: 1 } };
    assert.deepEqual(mergeFields(change, { a: 1, b: 3, c: 2, d: 9 }), { apply: { a: 2 }, theirs: { b: 3 } });
  });
  it('sees no change in null against missing and in rounded numbers', () => {
    assert.deepEqual(mergeFields({ fields: { a: null, b: 1.23456 }, base: {} }, { b: 1.2346 }), { apply: {}, theirs: null });
    assert.equal(unchangedSince({ a: [1, { b: null }] }, { a: [1, {}], other: 5 }), true);
    assert.equal(unchangedSince({ a: [1] }, { a: [1, 2] }), false);
  });
});

describe('waiting changes', () => {
  it('merges changes to the same object', () => {
    const entries = add([], create(1, 'x'), patch(1, { name: 'y' }, { name: 'x' }), patch(2, { a: 2 }, { a: 1 }), patch(2, { a: 3, b: 1 }, { a: 2, b: 0 }));
    assert.deepEqual(entries.map(({ change }) => change), [create(1, 'y'), patch(2, { a: 3, b: 1 }, { a: 1, b: 0 })]);
  });
  it('forgets what was created and deleted offline, and deletes with what was seen first', () => {
    assert.deepEqual(add([], create(1, 'x'), remove(1, { name: 'x' })), []);
    assert.deepEqual(add([], patch(1, { a: 2 }, { a: 1 }), remove(1, { a: 2, b: 5 }))[0].change, remove(1, { a: 1, b: 5 }));
  });
  it('leaves alone what was already sent', () => {
    const sent: SyncEntry[] = [{ no: 1, change: create(1, 'x'), tried: true }];
    assert.equal(add(sent, patch(1, { name: 'y' }, { name: 'x' })).length, 2);
  });
  it('shows the objects with the changes', () => {
    const list = [{ id: 1, name: 'a' }, { id: 2, name: 'b' }];
    assert.deepEqual(applyChanges(list, 'note', [patch(1, { name: 'c' }, {}), remove(2, {}), create(3, 'd'), patch(9, { name: 'z' }, {})]), [{ id: 1, name: 'c' }, { id: 3, name: 'd' }]);
  });
});

describe('queue', () => {
  const setup = (answer: (changes: SyncChange[]) => SyncResult[]) => {
    const store = memory();
    const lock = createSyncLock();
    const sent: SyncChange[][] = [];
    let online = true;
    let revision = 0;
    const open = () =>
      createSyncQueue({
        store: () => store, name: () => 'anna', lock, chunk: 2,
        send: async (_, changes) => {
          if (!online) throw new TypeError('offline');
          sent.push(changes);
          return { revision: ++revision, results: answer(changes) };
        },
      });
    return { queue: open(), open, sent, connect: (value: boolean) => (online = value) };
  };
  const ok = (changes: SyncChange[]): SyncResult[] => changes.map(() => ({ status: 'ok' }));

  it('keeps changes until they arrive, also over a restart', async () => {
    const { queue, open, sent, connect } = setup(ok);
    connect(false);
    await queue.add('1', [{ change: create(1, 'x') }, { change: create(2, 'y') }, { change: create(3, 'z') }]);
    await assert.rejects(queue.flush('1'), TypeError);
    const later = open();
    assert.deepEqual(await later.scopes(), ['1']);
    await later.add('1', [{ change: patch(1, { name: 'neu' }, { name: 'x' }) }]);
    connect(true);
    assert.equal((await later.flush('1')).sent, 4);
    assert.deepEqual(sent.map((changes) => changes.map(({ id, op }) => `${op} ${id}`)), [['create 1', 'create 2'], ['create 3', 'patch 1']]);
    assert.equal(later.peek('1').length, 4, 'shown until the copy has them');
    await later.settle('1', 1);
    assert.equal(later.peek('1').length, 2);
    await later.settle('1', 2);
    assert.deepEqual(await later.scopes(), []);
  });
  it('sends each change once when flushed twice at the same time', async () => {
    const { queue, sent } = setup(ok);
    await queue.add('1', [{ change: create(1, 'x') }]);
    await Promise.all([queue.flush('1'), queue.flush('1')]);
    assert.equal(sent.length, 1);
  });
  it('asks about conflicts and sends mine again on request', async () => {
    let first = true;
    const { queue, sent } = setup((changes) => {
      if (!first) return ok(changes);
      first = false;
      return [{ status: 'conflict', theirs: { a: 3 } }];
    });
    await queue.add('1', [{ change: patch(1, { a: 2, b: 2 }, { a: 1, b: 1 }) }]);
    await queue.flush('1');
    const [entry] = queue.peek('1');
    assert.equal(entry.problem?.status, 'conflict');
    await queue.replace('1', [entry.no], [insist(entry)!]);
    await queue.flush('1');
    assert.deepEqual(sent[1], [patch(1, { a: 2 }, { a: 3 })]);
  });
  it('creates a deleted object again under a new id', () => {
    const entry: SyncEntry = { no: 1, change: patch(1, { a: 2 }, { a: 1 }), object: { id: 1, a: 1, b: 7 }, problem: { status: 'gone' } };
    assert.deepEqual(insist(entry, 50)?.change, { kind: 'note', id: 50, op: 'create', fields: { a: 2, b: 7 } });
  });
});

describe('ids', () => {
  it('gives every id once and works offline while the reserve lasts', async () => {
    let next = 1;
    let online = true;
    const store = memory();
    const pool = createIdPool({
      store: () => store, lock: createSyncLock(), name: () => 'anna', sizes: { note: 4 },
      reserve: async ({ note = 0 }) => {
        if (!online) throw new TypeError('offline');
        return { note: Array.from({ length: note }, () => next++) };
      },
    });
    await pool.refill();
    online = false;
    const taken = (await Promise.all([pool.take('note'), pool.take('note', 2), pool.take('note')])).flat();
    assert.deepEqual(taken.sort(), [1, 2, 3, 4]);
    await assert.rejects(pool.take('note'), TypeError);
    online = true;
    assert.equal((await pool.take('note', 10)).length, 10);
  });
});
